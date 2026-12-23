"""Đi cây câu hỏi khảo sát lần đầu như khách thật, để lưu kết quả mô phỏng.

Cây câu hỏi đọc từ CSDL; cách gộp thông tin từ đáp án và lọc danh mục theo giới tính làm giống
SurveyService của backend, nên trang /survey của khách mô phỏng hiện đúng hồ sơ đã lưu.
"""

import math
import random
from collections.abc import Callable
from dataclasses import dataclass, field

from pymongo.database import Database

from app.simulation.catalog import Catalog, category_gender

START_QUESTION = "Q1"
BRAND_CHOICE_LIMIT = 15  # SurveyService.BRAND_CHOICE_LIMIT


@dataclass
class Option:
    """Một đáp án và thông tin nó đóng góp vào hồ sơ khách."""

    code: str
    next_question_id: int | None
    detail_question_id: int | None
    purpose: str | None
    gender: str | None
    style: str | None
    price_min: int | None
    price_max: int | None
    price_flexible: bool | None
    brand_loyalty: str | None
    min_rating: float | None
    keywords: str | None = None
    category_names: list[str] = field(default_factory=list)


@dataclass
class Question:
    """Một câu hỏi: SINGLE, MULTIPLE (tối đa `max_choices`) hoặc BRAND."""

    id: int
    code: str
    answer_type: str
    max_choices: int
    next_question_id: int | None
    category_mode: str = "ADD"
    """ADD: mỗi đáp án thêm 1 nhóm danh mục; NARROW: thu hẹp các nhóm đã có (dịp sử dụng)."""
    options: dict[str, Option] = field(default_factory=dict)


@dataclass
class SurveyTree:
    """Cây câu hỏi theo mã và theo id."""

    by_code: dict[str, Question]
    by_id: dict[int, Question]


@dataclass
class SurveyOutcome:
    """Kết quả đi hết khảo sát: câu trả lời (lưu JSON) và hồ sơ ghi vào user_preference."""

    answers: list[dict]
    gender: str | None
    keywords: str | None
    style: str | None
    brand_loyalty: str | None
    min_rating: float | None
    category_ids: list[int]
    brand_id: int | None
    price_min: int
    price_max: int | None


def load_tree(db: Database) -> SurveyTree:
    """Đọc toàn bộ câu hỏi kèm đáp án và danh mục của đáp án (backend nạp lúc khởi động)."""
    questions = [
        Question(
            id=int(q["_id"]),
            code=q["code"],
            answer_type=q["answerType"],
            max_choices=int(q["maxChoices"]),
            next_question_id=_integer(q.get("nextQuestionId")),
            category_mode=q["categoryMode"],
            options={
                o["code"]: _option(o)
                for o in sorted(q["options"], key=lambda o: (o["displayOrder"], o["id"]))
            },
        )
        for q in db.survey_question.find({}).sort("_id", 1)
    ]
    return SurveyTree({q.code: q for q in questions}, {q.id: q for q in questions})


def _integer(value: float | None) -> int | None:
    """Số nguyên, hoặc None nếu trống."""
    return None if value is None else int(value)


def _option(o: dict) -> Option:
    """Đáp án nhúng trong câu hỏi."""
    rating = o.get("minRating")
    return Option(
        code=o["code"],
        next_question_id=_integer(o.get("nextQuestionId")),
        detail_question_id=_integer(o.get("detailQuestionId")),
        purpose=o.get("purpose"),
        gender=o.get("gender"),
        style=o.get("style"),
        price_min=_integer(o.get("priceMin")),
        price_max=_integer(o.get("priceMax")),
        price_flexible=o.get("priceFlexible"),
        brand_loyalty=o.get("brandLoyalty"),
        min_rating=None if rating is None else float(rating),
        keywords=o.get("keywords"),
        category_names=sorted(o["categories"]),
    )


Chooser = Callable[[Question, list[int]], list[str] | int | None]
"""Chọn đáp án cho 1 câu: danh sách mã đáp án, hoặc mã thương hiệu (câu BRAND, None = bỏ qua).

Tham số thứ 2 là các danh mục đã gộp tới lúc đó (để biết thương hiệu nào được đề nghị).
"""


def brand_choices(db: Database, category_ids: list[int]) -> list[int]:
    """Thương hiệu backend đề nghị ở câu chọn thương hiệu (SurveyService): nhiều sản phẩm trước,
    bằng nhau thì theo tên."""
    if not category_ids:
        return []
    counts = {
        int(r["_id"]): int(r["n"])
        for r in db.product.aggregate(
            [
                {
                    "$match": {
                        "categoryId": {"$in": category_ids},
                        "deletedAt": None,
                        "brandId": {"$ne": None},
                    }
                },
                {"$group": {"_id": "$brandId", "n": {"$sum": 1}}},
            ]
        )
    }
    brands = db.brand.find({"_id": {"$in": list(counts)}}, {"nameKey": 1})
    ranked = sorted((-counts[int(b["_id"])], b["nameKey"], int(b["_id"])) for b in brands)
    return [brand_id for _, _, brand_id in ranked[:BRAND_CHOICE_LIMIT]]


def walk(tree: SurveyTree, catalog: Catalog, choose: Chooser) -> SurveyOutcome:
    """Trả lời từ câu đầu đến hết theo `choose`, gộp thông tin như SurveyService.walk.

    Câu MULTIPLE đi tiếp theo đáp án chọn đầu tiên; câu BRAND theo câu tiếp theo của câu hỏi. Câu
    chi tiết của các đáp án đã chọn (V17) hỏi ngay sau câu hiện tại, theo thứ tự chọn, mỗi câu tối
    đa 1 lần, rồi mới tới câu tiếp theo.
    """
    answers: list[dict] = []
    state: dict = {"groups": [], "keywords": []}
    pending: list[int] = []
    seen: set[int] = set()
    current = tree.by_code[START_QUESTION]
    while current is not None:
        seen.add(current.id)
        upcoming: list[int] = []
        if current.answer_type == "BRAND":
            brand_id = choose(current, _category_ids(catalog, state))
            answers.append({"questionCode": current.code, "optionCodes": [], "brandId": brand_id})
            if brand_id is not None:
                state["brand_id"] = brand_id
            next_id = current.next_question_id
        else:
            codes = choose(current, _category_ids(catalog, state))
            limit = 1 if current.answer_type == "SINGLE" else current.max_choices
            if not codes or len(codes) > limit or len(set(codes)) != len(codes):
                raise ValueError(f"Chọn đáp án không hợp lệ ở câu {current.code}: {codes}")
            answers.append({"questionCode": current.code, "optionCodes": codes, "brandId": None})
            chosen: list[str] = []
            for code in codes:
                option = current.options[code]
                _apply(state, option)
                if current.category_mode == "ADD":
                    if option.category_names:
                        state["groups"].append(sorted(option.category_names))
                else:
                    chosen += [n for n in option.category_names if n not in chosen]
            if current.category_mode == "NARROW":
                _narrow(state, chosen)
            for code in codes:
                detail = current.options[code].detail_question_id
                if detail is not None and detail not in seen | set(pending) | set(upcoming):
                    upcoming.append(detail)
            next_id = current.options[codes[0]].next_question_id
        if next_id is not None:
            upcoming.append(next_id)
        pending[:0] = upcoming
        current = tree.by_id[pending.pop(0)] if pending else None

    if state.get("purpose") == "GIFT":
        raise ValueError("Nhánh tìm quà không lưu kết quả (BR-42)")
    price_max = state.get("price_max")
    if price_max is not None and state.get("price_flexible"):
        price_max = price_max * 13 // 10
    return SurveyOutcome(
        answers=answers,
        gender=state.get("gender"),
        keywords=" ".join(state["keywords"]) or None,
        style=state.get("style"),
        brand_loyalty=state.get("brand_loyalty"),
        min_rating=state.get("min_rating"),
        category_ids=_category_ids(catalog, state),
        brand_id=state.get("brand_id"),
        price_min=state.get("price_min") or 0,
        price_max=price_max,
    )


def _apply(state: dict, option: Option) -> None:
    """Gộp thông tin của 1 đáp án vào hồ sơ đang đi (SurveyService.Walk.apply)."""
    for key in ("purpose", "gender", "style", "brand_loyalty", "min_rating"):
        value = getattr(option, key)
        if value is not None:
            state[key] = value
    if option.keywords:
        for word in option.keywords.split():
            if word not in state["keywords"]:
                state["keywords"].append(word)
    if option.price_min is not None or option.price_max is not None:
        state["price_min"] = option.price_min
        state["price_max"] = option.price_max
    if option.price_flexible is not None:
        state["price_flexible"] = option.price_flexible


def _fits_gender(state: dict, name: str) -> bool:
    """Danh mục dùng chung hoặc đúng giới tính đã chọn (SurveyService.Walk.fitsGender)."""
    gender = state.get("gender")
    return not (
        (gender == "MALE" and category_gender(name) == "FEMALE")
        or (gender == "FEMALE" and category_gender(name) == "MALE")
    )


def _narrow(state: dict, names: list[str]) -> None:
    """Thu hẹp các nhóm theo danh mục của dịp đã chọn (SurveyService.Walk.narrow)."""
    if not state["groups"]:
        if names:
            state["groups"].append(sorted(names))
        return
    for group in state["groups"]:
        kept = [n for n in group if n in names]
        if any(_fits_gender(state, n) for n in kept):
            group[:] = kept


def _category_ids(catalog: Catalog, state: dict) -> list[int]:
    """Danh mục của các nhóm đã chọn, bỏ danh mục của giới tính còn lại (SurveyService)."""
    names = {n for group in state["groups"] for n in group if _fits_gender(state, n)}
    return sorted(cid for cid, name in catalog.categories.items() if name in names)


def make_runner(db: Database, tree: SurveyTree, catalog: Catalog) -> Callable:
    """Hàm đi khảo sát cho 1 khách mô phỏng, chọn đáp án khớp với hồ sơ ẩn của khách.

    Chọn theo thông tin của đáp án (giới tính, phong cách, khoảng giá...) chứ không theo mã cố
    định, nên vẫn chạy nếu cây câu hỏi đổi chữ hay thêm đáp án.
    """

    def run(customer, rng: random.Random) -> SurveyOutcome:
        budget = _typical_price(catalog, customer)

        def choose(question: Question, category_ids: list[int]) -> list[str] | int | None:
            if question.answer_type == "BRAND":
                offered = brand_choices(db, category_ids)
                favourites = [b for b in offered if b in customer.favourite_brands]
                if favourites:
                    return favourites[0]
                if offered and customer.style == "BRAND":
                    return offered[0]
                return None
            options = list(question.options.values())
            if question.answer_type == "MULTIPLE" and question.category_mode == "ADD":
                return _choose_types(options, question.max_choices, catalog, customer, rng)
            if question.answer_type == "MULTIPLE":
                picked = [o.code for o in options if o.code in customer.occasions]
                if picked:
                    return picked[: question.max_choices]
                # Câu chi tiết thu hẹp (loại quần áo, V17): chọn loại có danh mục khách quan tâm.
                return _choose_types(options, question.max_choices, catalog, customer, rng)
            return [_choose_single(options, customer, budget, rng).code]

        return walk(tree, catalog, choose)

    return run


def _choose_types(
    options: list[Option], limit: int, catalog: Catalog, customer, rng: random.Random
) -> list[str]:
    """Loại đồ (câu ADD chọn nhiều): các đáp án có danh mục khách quan tâm, nhiều danh mục trước;
    không có thì đáp án không mang danh mục ("chưa biết") để câu dịp sử dụng chọn danh mục."""
    interest = {catalog.categories[cid] for cid in customer.interest if cid in catalog.categories}
    overlap = {o.code: len(interest & set(o.category_names)) for o in options}
    picked = sorted((o for o in options if overlap[o.code]), key=lambda o: -overlap[o.code])
    if picked:
        return [o.code for o in picked[:limit]]
    blank = [o.code for o in options if not o.category_names]
    return blank[:1] or [rng.choice(options).code]


def _choose_single(options: list[Option], customer, budget: int, rng: random.Random) -> Option:
    """Đáp án của câu chọn 1, theo loại thông tin mà các đáp án của câu đó mang."""
    gender = customer.gender if customer.gender != "OTHER" else rng.choice(("MALE", "FEMALE"))
    rules = (
        (lambda o: o.purpose is not None, lambda o: o.purpose == "SELF" and o.gender == gender),
        (lambda o: o.style is not None, lambda o: o.style == customer.style),
        (
            lambda o: o.price_min is not None or o.price_max is not None,
            lambda o: (o.price_min or 0) <= budget < (o.price_max or 10**12),
        ),
        (
            lambda o: o.price_flexible is not None,
            lambda o: o.price_flexible == (customer.style != "SAVER"),
        ),
        (
            lambda o: o.brand_loyalty is not None,
            lambda o: o.brand_loyalty == ("STRONG" if customer.style == "BRAND" else "OPEN"),
        ),
        (
            lambda o: o.min_rating is not None,
            lambda o: (
                o.min_rating is not None
                and math.isclose(o.min_rating, 4.5 if customer.style == "QUALITY" else 4.0)
            ),
        ),
    )
    for applies, matches in rules:
        if any(applies(o) for o in options):
            fitting = [o for o in options if matches(o)]
            return rng.choice(fitting) if fitting else rng.choice(options)
    return rng.choice(options)


def _typical_price(catalog: Catalog, customer) -> int:
    """Giá 1 món khách hay mua: giá ở vị trí ưa thích của khách, trung bình các danh mục."""
    prices = []
    for cid in customer.interest:
        sorted_prices = sorted(p.price for p in catalog.by_category[cid])
        prices.append(sorted_prices[round(customer.price_target * (len(sorted_prices) - 1))])
    return round(sum(prices) / len(prices)) if prices else 0
