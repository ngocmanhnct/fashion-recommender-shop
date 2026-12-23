"""Test mô hình gợi ý không cần CSDL: vector sản phẩm, hay mua cùng, trộn nguồn, lý do."""

from dataclasses import replace
from datetime import UTC, datetime, timedelta

import numpy as np
import pytest

from app.recommendation import copurchase
from app.recommendation.copurchase import build_copurchase
from app.recommendation.data import ProductStats, SurveyProfile, UserSignals
from app.recommendation.features import CatalogItem, ItemVectors, normalize_text
from app.recommendation.gender import product_gender
from app.recommendation.model import (
    INTEREST_REASON,
    SOURCE_BEHAVIOUR,
    SOURCE_SURVEY,
    SURVEY_FRESH_HALF_LIFE_DAYS,
    SURVEY_WEIGHT,
    TRENDING_REASON,
    Recommender,
    Weights,
    short_name,
    survey_weight_for,
)
from app.recommendation.trending import TRENDING_FULL_VOLUME, SalesHistory

SHOES, BAGS, SOCKS = 1, 2, 3
BITIS, ADIDAS = 10, 11
BRANDS = {BITIS: "Biti's", ADIDAS: "Adidas"}

ITEMS = [
    CatalogItem(1, SHOES, BITIS, "Giày thể thao nam Biti's Hunter chạy bộ", "êm chân", 500_000),
    CatalogItem(2, SHOES, BITIS, "Giày thể thao nam Biti's Hunter đi phố", "êm chân", 550_000),
    CatalogItem(3, SHOES, ADIDAS, "Giày thể thao nam Adidas chạy bộ", "nhẹ", 1_500_000),
    CatalogItem(4, BAGS, None, "Túi xách nữ da công sở", "túi xách da", 400_000),
    CatalogItem(5, BAGS, None, "Túi xách nữ vải canvas", "túi xách vải đi học", 150_000),
    CatalogItem(6, SOCKS, None, "Vớ nam cổ ngắn cotton", "vớ thể thao", 30_000),
    CatalogItem(7, SOCKS, None, "Vớ nam cổ cao", "vớ thể thao cotton", 40_000),
    CatalogItem(8, SHOES, ADIDAS, "Giày thể thao nam Adidas đi phố", "nhẹ", 1_200_000),
]

STATS = {
    1: ProductStats(500_000, True, 40, 4.0, 10),
    2: ProductStats(550_000, True, 10, 4.9, 30),
    3: ProductStats(1_500_000, True, 5, 3.0, 2),
    4: ProductStats(400_000, True, 20, None),
    5: ProductStats(150_000, True, 1, 5.0, 1),
    6: ProductStats(30_000, True, 60, None),
    7: ProductStats(40_000, True, 3, None),
    8: ProductStats(1_200_000, False, 8, None),  # hết hàng
}

# Khách 100–104 mua giày 1 cùng vớ 6; khách 105 mua túi 4 và túi 5.
PAIRS = [(100, 1), (100, 6), (101, 1), (101, 6), (102, 1), (102, 6), (103, 1), (103, 6)]
PAIRS += [(104, 2), (104, 6), (105, 4), (105, 5)]


@pytest.fixture(scope="module")
def vectors():
    return ItemVectors(ITEMS)


@pytest.fixture
def model(vectors):
    copurchase = build_copurchase(PAIRS, vectors.index, len(ITEMS))
    return Recommender(vectors, ITEMS, STATS, copurchase, BRANDS)


def similarity(vectors, a, b):
    m = vectors.matrix
    return float((m[vectors.index[a]] @ m[vectors.index[b]].T).toarray()[0, 0])


# ---- vector sản phẩm ----


def test_vectors_have_unit_length_and_similar_products_are_closer(vectors):
    norms = np.sqrt(np.asarray(vectors.matrix.multiply(vectors.matrix).sum(axis=1)).ravel())
    assert np.allclose(norms, 1.0)
    assert similarity(vectors, 1, 2) > similarity(vectors, 1, 3) > similarity(vectors, 1, 4)
    assert similarity(vectors, 1, 1) == pytest.approx(1.0)


def test_normalize_text_composes_decomposed_vietnamese():
    assert normalize_text("Giày") == "giày"
    assert normalize_text(None) == ""


def test_empty_catalog_is_rejected():
    with pytest.raises(ValueError):
        ItemVectors([])


@pytest.mark.parametrize("count", [1, 3, 6])
def test_small_catalog_still_builds_vectors(count):
    """Danh mục ít sản phẩm: bộ lọc min_df/max_df của TF-IDF bỏ hết từ, vẫn phải dựng được."""
    items = [CatalogItem(i, SHOES, BITIS, "Giày", "", 100_000 * i) for i in range(1, count + 1)]
    small = ItemVectors(items)
    norms = np.linalg.norm(small.matrix.toarray(), axis=1)
    assert np.allclose(norms, 1.0)
    assert small.survey_vector([SHOES], None, 0, None) is not None


def test_catalog_without_usable_words_drops_text_block():
    """Tên không có từ nào đủ 2 chữ cái: bỏ khối chữ, vẫn dựng được từ danh mục, giá."""
    items = [CatalogItem(i, SHOES, None, "A 1", "", 100_000 * i) for i in range(1, 4)]
    small = ItemVectors(items)
    assert small.text_width == 0 and small.vectorizer is None
    assert np.allclose(np.linalg.norm(small.matrix.toarray(), axis=1), 1.0)


def test_survey_vector_matches_chosen_category_and_price(vectors):
    vector = vectors.survey_vector([SHOES], BITIS, 400_000, 600_000)
    assert np.linalg.norm(vector) == pytest.approx(1.0)
    scores = vectors.matrix @ vector
    by_id = dict(zip(vectors.ids.tolist(), scores, strict=True))
    assert by_id[1] > by_id[3] > by_id[4]
    assert vectors.survey_vector([999], None, 0, None) is None


def test_price_buckets_give_neighbours_half_weight(vectors):
    weights = vectors.price_bucket_weights(np.log10(30_000))
    assert weights[0] == 1.0 and weights[1] == 0.5 and weights[2:].sum() == 0
    open_range = vectors._price_range_weights(0, None)
    assert open_range.sum() == len(open_range)


# ---- hay mua cùng ----


def test_copurchase_links_products_bought_by_the_same_customers(vectors):
    matrix = build_copurchase(PAIRS + [(106, 999)], vectors.index, len(ITEMS))
    i, j = vectors.index[1], vectors.index[6]
    assert matrix[i, j] > 0 and matrix[i, j] == pytest.approx(matrix[j, i])
    assert matrix.diagonal().sum() == 0
    # 1 khách chung bị co nhiều hơn 4 khách chung.
    assert matrix[vectors.index[4], vectors.index[5]] < matrix[i, j]


def test_copurchase_without_purchases_is_empty(vectors):
    assert build_copurchase([], vectors.index, len(ITEMS)).nnz == 0


def test_copurchase_in_blocks_keeps_the_same_neighbours(vectors, monkeypatch):
    # 1 khách mua 4 sản phẩm: mọi cặp giống nhau như nhau.
    pairs = [(1, p) for p in (1, 2, 3, 4)]
    monkeypatch.setattr(copurchase, "TOP_NEIGHBOURS", 2)
    whole = build_copurchase(pairs, vectors.index, len(ITEMS))
    monkeypatch.setattr(copurchase, "BLOCK_PRODUCTS", 3)
    blocks = build_copurchase(pairs, vectors.index, len(ITEMS))
    assert (whole != blocks).nnz == 0
    rows = sorted(vectors.index[p] for p in (1, 2, 3, 4))
    # Bằng nhau thì giữ sản phẩm đứng trước trong danh mục.
    assert sorted(whole[rows[0]].indices) == rows[1:3]
    assert sorted(whole[rows[3]].indices) == rows[:2]


# ---- trang chủ ----


def test_behaviour_excludes_bought_cart_and_out_of_stock(model):
    signals = UserSignals(1, purchased={1}, cart={2}, delivered_orders=1)
    result = model.for_account(signals, limit=6)
    ids = [s.product_id for s in result]
    assert ids and not {1, 2, 8} & set(ids)
    assert all(s.source == SOURCE_BEHAVIOUR for s in result)
    assert len(ids) == len(set(ids)) <= 6


def test_behaviour_reason_names_the_product_bought_together(model):
    result = model.for_account(UserSignals(1, purchased={1}, delivered_orders=1), limit=3)
    socks = next(s for s in result if s.product_id == 6)
    assert socks.reason.startswith("Khách mua Giày thể thao nam Biti's Hunter")
    assert socks.reason.endswith("cũng hay mua sản phẩm này")


def test_behaviour_reason_names_the_most_similar_viewed_product(model):
    signals = UserSignals(1, viewed={3, 4, 5, 6, 7})
    assert signals.has_enough_behaviour
    result = {s.product_id: s.reason for s in model.for_account(signals, limit=8)}
    # Sản phẩm đã xem vẫn được gợi ý lại; sản phẩm hết hàng thì không.
    assert set(result) == {1, 2, 3, 4, 5, 6, 7}
    assert result[2] == "Giống Giày thể thao nam Adidas chạy bộ bạn đã xem"
    assert result[3] == "Bạn đã xem sản phẩm này gần đây"
    assert result[1] == "Khách mua Vớ nam cổ ngắn cotton cũng hay mua sản phẩm này"


NOW = datetime(2026, 10, 30, 14, 0, tzinfo=UTC).replace(tzinfo=None)


def test_recent_interaction_outweighs_older_ones(model):
    # Đã mua vớ từ lâu, vừa thêm giày Adidas vào giỏ: giày lên đầu, lý do ghi "vừa".
    signals = UserSignals(1, purchased={7}, cart={3}, delivered_orders=1, now=NOW)
    signals.touch(7, NOW - timedelta(days=60))
    signals.touch(3, NOW - timedelta(minutes=2))
    result = model.for_account(signals, limit=3)
    assert result[0].product_id == 1
    assert result[0].reason == "Giống Giày thể thao nam Adidas chạy bộ bạn vừa thêm vào giỏ"

    # Cùng dữ liệu nhưng không có thời điểm: vớ đã mua (trọng số 5) lấn giày trong giỏ (3).
    plain = UserSignals(1, purchased={7}, cart={3}, delivered_orders=1)
    first = model.for_account(plain, limit=1)[0]
    assert first.product_id == 6
    assert first.reason == "Giống Vớ nam cổ cao bạn đã mua"


def test_recency_factor_halves_each_half_life(model):
    assert model._recency(None, NOW) == 1.0
    assert model._recency(NOW, None) == 1.0
    assert model._recency(NOW, NOW) == pytest.approx(4.0)
    assert model._recency(NOW, NOW - timedelta(days=1)) == pytest.approx(2.5)
    assert model._recency(NOW, NOW + timedelta(hours=1)) == pytest.approx(4.0)  # lệch giờ máy
    model.weights = Weights(recent_boost=0)
    assert model._recency(NOW, NOW) == 1.0


# ---- đang bán chạy ----

INDEX = {1: 0, 2: 1, 3: 2}


def test_trending_decays_with_age_and_skips_sales_outside_the_window():
    sales = SalesHistory(
        [
            (1, NOW - timedelta(days=1), 30),
            (2, NOW - timedelta(days=4), 30),
            (3, NOW + timedelta(hours=1), 50),  # sau thời điểm gợi ý
            (3, NOW - timedelta(days=31), 50),  # ngoài 30 ngày
            (9, NOW - timedelta(days=1), 5),  # sản phẩm không còn bán
        ],
        INDEX,
        3,
    )
    trend = sales.trending(NOW, 3.0)
    top = 30 * 0.5 ** (1 / 3)  # ≈ 23,8 lượt, đủ TRENDING_FULL_VOLUME nên không thu nhỏ
    assert trend[0] == pytest.approx(1.0)
    assert trend[1] == pytest.approx(np.log1p(30 * 0.5 ** (4 / 3)) / np.log1p(top))
    assert trend[2] == 0


def test_trending_shrinks_when_the_shop_sells_little():
    sales = SalesHistory(
        [(1, NOW - timedelta(days=3), 2), (2, NOW - timedelta(days=3), 1)], INDEX, 3
    )
    trend = sales.trending(NOW, 3.0)
    assert trend[0] == pytest.approx(1 / TRENDING_FULL_VOLUME)  # 2 lượt, 3 ngày trước: còn 1
    assert trend[1] == pytest.approx(np.log1p(0.5) / np.log1p(1) / TRENDING_FULL_VOLUME)
    assert not SalesHistory([], INDEX, 3).trending(NOW, 3.0).any()


def test_trending_product_comes_first_with_its_own_reason(vectors):
    copurchase = build_copurchase(PAIRS, vectors.index, len(ITEMS))
    sales = SalesHistory([(4, NOW - timedelta(hours=5), 25)], vectors.index, len(ITEMS))
    model = Recommender(vectors, ITEMS, STATS, copurchase, BRANDS, sales=sales)
    signals = UserSignals(1, purchased={7}, delivered_orders=1, now=NOW)
    first = model.for_account(signals, limit=1)[0]
    assert (first.product_id, first.reason) == (4, TRENDING_REASON)
    assert model.trending(NOW) is model.trending(NOW)  # cùng thời điểm thì không tính lại
    # Không biết thời điểm gợi ý, hoặc trọng số 0: túi xách không còn được đẩy lên.
    assert model.for_account(replace(signals, now=None), limit=1)[0].product_id != 4
    model.weights = Weights(trending=0)
    assert model.for_account(signals, limit=1)[0].product_id != 4


def test_touch_keeps_the_latest_time():
    signals = UserSignals(1)
    signals.touch(5, NOW - timedelta(days=2))
    signals.touch(5, NOW - timedelta(days=5))
    signals.touch(5, None)
    assert signals.last_at == {5: NOW - timedelta(days=2)}
    signals.touch(5, NOW)
    assert signals.last_at[5] == NOW


def test_wishlisted_product_can_come_back(model):
    signals = UserSignals(1, purchased={4}, wishlist={5}, delivered_orders=1)
    result = {s.product_id: s.reason for s in model.for_account(signals, limit=8)}
    assert result[5] == "Có trong danh sách yêu thích của bạn"


def test_survey_is_used_until_there_is_enough_behaviour(model):
    survey = SurveyProfile((SHOES,), ADIDAS, 1_000_000, None, "BRAND")
    signals = UserSignals(1, viewed={4}, survey=survey)
    result = model.for_account(signals, limit=3)
    assert result[0].product_id == 3
    assert result[0].reason == "Thương hiệu bạn yêu thích: Adidas"
    assert {s.source for s in result} == {SOURCE_SURVEY}


def test_behaviour_also_counts_the_survey(model):
    survey = SurveyProfile((SOCKS,), None, 0, None, "TREND")
    plain = model.for_account(UserSignals(1, purchased={4}, delivered_orders=1), limit=3)
    mixed = model.for_account(
        UserSignals(1, purchased={4}, delivered_orders=1, survey=survey), limit=3
    )
    assert 6 in [s.product_id for s in mixed]
    assert mixed != plain


def test_fresh_survey_weighs_as_much_as_behaviour_then_fades():
    now = datetime(2026, 12, 21, 9, 0)
    survey = SurveyProfile((SOCKS,), None, 0, None, "TREND", answered_at=now)
    assert survey_weight_for(survey, now, 10.0) == pytest.approx(SURVEY_WEIGHT + 10.0)
    week = now + timedelta(days=SURVEY_FRESH_HALF_LIFE_DAYS)
    assert survey_weight_for(survey, week, 10.0) == pytest.approx(SURVEY_WEIGHT + 5.0)
    assert survey_weight_for(survey, now + timedelta(days=90), 10.0) < SURVEY_WEIGHT + 0.2


def test_survey_without_time_or_after_now_keeps_the_base_weight():
    now = datetime(2026, 12, 21, 9, 0)
    survey = SurveyProfile((SOCKS,), None, 0, None, "TREND")
    assert survey_weight_for(survey, now, 10.0) == SURVEY_WEIGHT
    later = replace(survey, answered_at=now + timedelta(hours=1))
    assert survey_weight_for(later, now, 10.0) == SURVEY_WEIGHT
    assert survey_weight_for(replace(survey, answered_at=now), None, 10.0) == SURVEY_WEIGHT


def test_retaken_survey_moves_a_heavy_buyer_towards_the_new_answers(model):
    now = datetime(2026, 12, 21, 9, 0)
    old = SurveyProfile((SOCKS,), None, 0, None, "TREND", answered_at=now - timedelta(days=90))
    fresh = replace(old, answered_at=now)

    def rank_of_sock(survey):
        signals = UserSignals(1, purchased={4, 5}, delivered_orders=2, survey=survey, now=now)
        ids = [s.product_id for s in model.for_account(signals, limit=8)]
        return ids.index(7) if 7 in ids else len(ids)

    assert rank_of_sock(fresh) < rank_of_sock(old)


def test_no_behaviour_and_no_survey_means_best_sellers_elsewhere(model):
    assert model.for_account(UserSignals(1, viewed={1, 2})) == []


def test_quality_style_skips_low_rated_products_and_explains_rating(model):
    survey = SurveyProfile((SHOES,), None, 0, None, "QUALITY", min_rating=4.0)
    result = model.for_survey(survey, limit=3)
    ids = [s.product_id for s in result]
    assert 3 not in ids  # 3,0 sao
    reasons = {s.product_id: s.reason for s in result}
    assert reasons[2] == "Được đánh giá 4,9 sao"


def test_saver_and_trend_reasons(model):
    saver = model.for_survey(SurveyProfile((BAGS,), None, 0, None, "SAVER"), limit=1)
    assert saver[0].product_id == 5
    assert saver[0].reason == "Giá tốt trong nhóm sản phẩm bạn quan tâm"
    trend = model.for_survey(SurveyProfile((SOCKS,), None, 0, None, "TREND"), limit=1)
    assert trend[0].product_id == 6
    assert trend[0].reason == "Đang bán chạy trong nhóm sản phẩm bạn quan tâm"
    plain = model.for_survey(SurveyProfile((SOCKS,), None, 0, None, None), limit=1)
    assert plain[0].reason == "Hợp với sở thích bạn chọn trong khảo sát"


def test_survey_keeps_to_the_budget_then_fills_from_outside(model):
    survey = SurveyProfile((SHOES,), None, 0, 600_000, "TREND")
    assert [s.product_id for s in model.for_survey(survey, limit=2)] == [1, 2]
    # Giày 3 (1,5 triệu, ngoài khoảng giá) vẫn đứng trước sản phẩm của danh mục khác; giày 8 hết
    # hàng.
    ids = [s.product_id for s in model.for_survey(survey, limit=8)]
    assert ids[:3] == [1, 2, 3] and len(ids) == 7
    cheap = SurveyProfile((BAGS,), None, 200_000, None, "SAVER")
    assert model.for_survey(cheap, limit=1)[0].product_id == 4


CATEGORY_NAMES = {SHOES: "Giày thể thao nam", BAGS: "Túi xách nữ", SOCKS: "Vớ nam"}
GENDERED_ITEMS = [
    replace(item, gender=product_gender(CATEGORY_NAMES[item.category_id], item.name))
    for item in ITEMS
]


@pytest.fixture
def gendered():
    vectors = ItemVectors(GENDERED_ITEMS)
    copurchase = build_copurchase(PAIRS, vectors.index, len(GENDERED_ITEMS))
    return Recommender(vectors, GENDERED_ITEMS, STATS, copurchase, BRANDS)


def test_survey_only_suggests_the_chosen_gender(gendered):
    female = SurveyProfile((BAGS, SOCKS), None, 0, None, None, gender="FEMALE")
    assert [s.product_id for s in gendered.for_survey(female, limit=8)] in ([4, 5], [5, 4])
    anyone = SurveyProfile((BAGS,), None, 0, None, None)
    ids = [s.product_id for s in gendered.for_survey(anyone, limit=8)]
    assert set(ids[:2]) == {4, 5} and len(ids) == 7  # đủ cả đồ nam để lấp


def test_survey_keywords_move_matching_products_up(gendered):
    plain = SurveyProfile((SHOES,), None, 0, None, None, gender="MALE")
    assert gendered.for_survey(plain, limit=1)[0].product_id == 1
    outing = replace(plain, keywords="đi phố")
    assert gendered.for_survey(outing, limit=1)[0].product_id == 2


def test_behaviour_keeps_to_the_survey_gender_unless_customer_chose_otherwise(gendered):
    survey = SurveyProfile((BAGS,), None, 0, None, None, gender="FEMALE")
    signals = UserSignals(1, purchased={4}, delivered_orders=1, survey=survey)
    assert [s.product_id for s in gendered.for_account(signals, limit=8)] == [5]
    # Chỉ xem đồ nam thì vẫn không gợi ý đồ nam.
    signals = UserSignals(1, purchased={4}, viewed={6}, delivered_orders=1, survey=survey)
    assert 7 not in [s.product_id for s in gendered.for_account(signals, limit=8)]
    # Khách đã mua vớ nam (vd quà) thì đồ nam vẫn được gợi ý.
    signals = UserSignals(1, purchased={4, 6}, delivered_orders=1, survey=survey)
    assert 7 in [s.product_id for s in gendered.for_account(signals, limit=8)]


def test_survey_with_unknown_categories_gives_nothing(model):
    assert model.for_survey(SurveyProfile((999,), None, 0, None, "SAVER")) == []


def test_brand_style_without_brand_has_no_bonus(model):
    bonus = model.style_bonus(SurveyProfile((SHOES,), None, 0, None, "BRAND"))
    assert not bonus.any()
    assert not model.style_bonus(None).any()


def test_diversity_spreads_categories(vectors):
    copurchase = build_copurchase(PAIRS, vectors.index, len(ITEMS))
    signals = UserSignals(1, purchased={1}, delivered_orders=1)
    spread = Recommender(vectors, ITEMS, STATS, copurchase, BRANDS, Weights(diversity=1.0))
    first_three = [s.product_id for s in spread.for_account(signals, limit=3)]
    categories = {ITEMS[vectors.index[p]].category_id for p in first_three}
    assert len(categories) == 3


# ---- trang chi tiết ----


def test_related_products(model):
    result = model.related(1)
    ids = [s.product_id for s in result]
    assert 1 not in ids and 8 not in ids and len(ids) == 4
    reasons = {s.product_id: s.reason for s in result}
    assert reasons[2] == "Cùng danh mục và thương hiệu Biti's"
    assert reasons[6] == "Thường được mua cùng sản phẩm này"
    assert model.related(3, limit=1)[0].reason in {
        "Cùng danh mục với sản phẩm bạn đang xem",
        "Cùng thương hiệu Adidas",
    }
    with pytest.raises(KeyError):
        model.related(999)


def test_related_reason_for_other_category(model):
    assert model._related_reason(model.vectors.index[4], model.vectors.index[6], 0.1, 0.0) == (
        "Tương tự sản phẩm bạn đang xem"
    )
    assert model._related_reason(model.vectors.index[1], model.vectors.index[3], 0.1, 0.0) == (
        "Cùng danh mục với sản phẩm bạn đang xem"
    )


def test_short_name():
    assert short_name("Vớ nam") == "Vớ nam"
    long = "Giày thể thao nam Biti's Hunter X phiên bản giới hạn màu đen trắng"
    assert short_name(long) == "Giày thể thao nam Biti's Hunter X phiên…"
    assert len(short_name(long)) <= 41


def test_bought_together_sums_copurchase_with_cart_items(model):
    result = model.bought_together([1])
    assert [s.product_id for s in result] == [6]
    assert result[0].reason == "Khách mua Giày thể thao nam Biti's Hunter chạy bộ cũng hay mua"
    assert result[0].source == "RELATED"
    # Giỏ có giày 1 và túi 4: lấy cả vớ 6 (mua cùng giày) và túi 5 (mua cùng túi 4).
    assert {s.product_id for s in model.bought_together([1, 4])} == {5, 6}
    # Sản phẩm đã trong giỏ không được gợi ý lại; vớ 6 được mua cùng giày 1 nhiều hơn giày 2.
    assert [s.product_id for s in model.bought_together([6])] == [1, 2]
    assert [s.product_id for s in model.bought_together([1, 6])] == [2]
    assert model.bought_together([6], limit=1)[0].product_id == 1


def test_bought_together_without_copurchase_is_empty(model):
    assert model.bought_together([999]) == []
    assert model.bought_together([3]) == []  # chưa ai mua giày 3
    assert model.bought_together([1], limit=0) == []


# ---- loại hàng quan tâm ----


def test_interest_prefers_the_category_the_customer_uses_then_popular_then_fitting_price(vectors):
    stats = dict(STATS)
    # Túi 4 nhiều lượt xem hơn túi 5 nhưng đắt hơn tầm giá khách hay xem; vớ 6 nhiều lượt xem
    # hơn vớ 7.
    stats[4] = replace(STATS[4], views=50)
    stats[5] = replace(STATS[5], views=10)
    stats[6] = replace(STATS[6], views=30)
    stats[7] = replace(STATS[7], views=2)
    model = Recommender(vectors, ITEMS, stats, build_copurchase([], vectors.index, 8), BRANDS)
    row = vectors.index
    # Khách xem 2 lần vớ, 1 lần giày rẻ nhất: vớ (danh mục hay xem) đứng trên giày.
    value = model.interest(np.array([row[6], row[7], row[1]]), np.array([1.0, 1.0, 1.0]))
    assert value.max() == pytest.approx(1.0)
    assert value[row[6]] > max(value[row[2]], value[row[3]], value[row[8]])
    assert value[row[4]] == pytest.approx(0.0) and value[row[5]] == pytest.approx(0.0)
    # Vớ 6 được xem nhiều hơn vớ 7: phổ biến hơn thì điểm cao hơn.
    assert value[row[6]] > value[row[7]]
    # Chỉ xem túi rẻ (5): túi 5 hợp giá đứng trên túi 4 dù túi 4 nhiều lượt xem hơn.
    bags = model.interest(np.array([row[5]]), np.array([1.0]))
    assert bags[row[5]] > bags[row[4]]


def test_interest_is_zero_without_any_view(model, vectors):
    # Dữ liệu chỉ có lượt mua (vd H&M): không tính loại hàng quan tâm, công thức như trước.
    row = vectors.index
    value = model.interest(np.array([row[6], row[1]]), np.array([5.0, 1.0]))
    assert not value.any()


def test_interest_reason_only_when_nothing_interacted_is_similar(model, vectors):
    row = vectors.index
    anchors = np.array([row[6]])
    weights = {row[6]: (5.0, "PURCHASE")}
    signals = UserSignals(1, purchased={6})

    def reason(product_id, interest):
        return model._behaviour_reason(
            row[product_id], anchors, np.array([5.0]), weights, (0.0, 0.0, 0.0), signals, interest
        )

    # Túi không giống vớ đã mua: lý do là loại hàng quan tâm (nếu phần đó lớn hơn nội dung).
    assert reason(4, 1.0) == INTEREST_REASON
    assert reason(4, 0.0).startswith("Giống ")
    # Vớ 7 giống vớ 6: lý do cụ thể "Giống …" dù phần loại hàng quan tâm lớn.
    assert reason(7, 1.0).startswith("Giống Vớ nam cổ ngắn")


def test_reason_names_the_similar_product_even_when_another_weighs_more(model, vectors):
    # Vừa xem túi 4, vừa thêm vớ 6 vào giỏ (trọng số lớn hơn nhiều): túi 5 giống túi 4 chứ không
    # giống vớ, lý do phải nhắc túi đã xem.
    row = vectors.index
    anchors = np.array([row[4], row[6]])
    weights = {row[4]: (1.0, "VIEW"), row[6]: (30.0, "CART")}
    signals = UserSignals(1, viewed={4}, cart={6})
    reason = model._behaviour_reason(
        row[5], anchors, np.array([1.0, 30.0]), weights, (0.5, 0.0, 0.0), signals
    )
    assert reason == "Giống Túi xách nữ da công sở bạn đã xem"
