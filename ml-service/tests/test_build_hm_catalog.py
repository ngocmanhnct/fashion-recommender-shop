import json
import zipfile

from scripts.build_hm_catalog import (
    COLOR_TIER,
    MIN_PRICE_VND,
    SIZE_TIER,
    Article,
    Sales,
    attach_images,
    category_of,
    clean_description,
    clean_name,
    color_vi,
    count_sales,
    load_articles,
    main,
    price_vnd,
    select,
    sizes_of,
    stock_of,
)


def row(article_id, code, type_name, index_group="Ladieswear", name="Item", group="Shoes", **kw):
    return {
        "article_id": str(article_id),
        "product_code": str(code),
        "prod_name": name,
        "product_type_name": type_name,
        "product_group_name": group,
        "index_group_name": index_group,
        "colour_group_name": kw.get("colour", "Black"),
        "detail_desc": kw.get("desc", "Soft shoes."),
    }


def test_category_of_maps_type_and_gender():
    assert category_of(row(1, 1, "Sneakers")) == "Giày thể thao nữ"
    assert category_of(row(1, 1, "Sneakers", "Menswear")) == "Giày thể thao nam"
    assert category_of(row(1, 1, "Sneakers", "Divided")) == "Giày thể thao nữ"


def test_category_of_skips_children_unknown_groups_and_wrong_gender():
    assert category_of(row(1, 1, "Sneakers", "Baby/Children")) is None
    assert category_of(row(1, 1, "Sneakers", group="Unknown")) is None
    assert category_of(row(1, 1, "Earring", group="Accessories")) is None
    assert category_of(row(1, 1, "Heels", "Menswear")) is None


def test_category_of_maps_clothing_with_gender_rules():
    upper = {"group": "Garment Upper body"}
    assert category_of(row(1, 1, "T-shirt", "Menswear", **upper)) == "Áo thun nam"
    assert category_of(row(1, 1, "Hoodie", "Divided", **upper)) == "Áo len, áo nỉ nữ"
    assert category_of(row(1, 1, "Dress", group="Garment Full body")) == "Váy đầm nữ"
    assert category_of(row(1, 1, "Dress", "Menswear", group="Garment Full body")) is None
    assert category_of(row(1, 1, "Trousers", "Menswear", group="Garment Lower body")) == (
        "Quần dài nam"
    )
    assert category_of(row(1, 1, "Bra", group="Underwear")) == "Đồ lót nữ"
    assert category_of(row(1, 1, "T-shirt", "Baby/Children", **upper)) is None
    assert sizes_of("Áo thun nam") == ("S", "M", "L", "XL")
    assert sizes_of("Chân váy nữ") == ("S", "M", "L", "XL")


def test_category_of_uses_name_keywords_for_bags_and_other_shoes():
    bag = {"group": "Accessories"}
    assert category_of(row(1, 1, "Bag", name="Nav back pack", **bag)) == "Balo thời trang"
    assert category_of(row(1, 1, "Bag", name="Tuva bumbag", **bag)) == "Túi đeo chéo nữ"
    assert category_of(row(1, 1, "Bag", name="Ginko shopper", **bag)) == "Túi tote nữ"
    assert category_of(row(1, 1, "Bag", "Menswear", name="Shopper", **bag)) == "Túi xách nam"
    assert category_of(row(1, 1, "Other shoe", "Menswear", name="Ryder loafer")) == "Giày lười nam"
    assert category_of(row(1, 1, "Other shoe", "Menswear", name="Emil Derby Shoe")) == (
        "Giày tây nam"
    )
    assert category_of(row(1, 1, "Other shoe", name="Akram")) is None


def test_text_helpers():
    assert clean_name("  NAV MINI  BACK PACK ") == "Nav Mini Back Pack"
    assert clean_name("Kate sneaker") == "Kate sneaker"
    assert color_vi("Dark Blue") == "Xanh navy"
    assert color_vi("Unknown Hue") == "Unknown Hue"
    assert color_vi("") == "Khác"
    assert clean_description("  ") is None
    long = "word " * 100
    cut = clean_description(long)
    assert cut.endswith("…") and len(cut) <= 301


def test_price_stock_and_sizes():
    assert price_vnd([0.0339, 0.0339, 0.05]) == 339_000
    assert price_vnd([0.0001]) == MIN_PRICE_VND
    assert 0 <= stock_of(123, "38") <= 40
    assert len({stock_of(123, "38") for _ in range(3)}) == 1
    assert sizes_of("Giày thể thao nam")[0] == "39"
    assert sizes_of("Sandal nữ")[0] == "35"
    assert sizes_of("Túi xách nữ") == ()


def test_load_articles_and_count_sales_window():
    articles = load_articles(
        [
            row(11, 1, "Sneakers", colour="Black"),
            row(12, 1, "Sneakers", colour="White"),
            row(21, 2, "Belt", group="Accessories"),
            row(31, 3, "Sneakers", "Baby/Children"),
            {
                "article_id": "x",
                "product_type_name": "Sneakers",
                "product_group_name": "Shoes",
                "index_group_name": "Menswear",
            },
        ]
    )
    assert set(articles) == {11, 12, 21}
    rows = [
        {"t_dat": "2019-01-01", "article_id": "11", "price": "0.05"},
        {"t_dat": "2020-09-20", "article_id": "11", "price": "0.05"},
        {"t_dat": "2020-09-22", "article_id": "12", "price": "0.03"},
        {"t_dat": "2020-09-22", "article_id": "31", "price": "0.03"},
        {"t_dat": "2020-09-22", "article_id": "21", "price": "bad"},
    ]
    sales = count_sales(rows, articles, window_days=7)
    assert sales.by_article == {11: 1, 12: 1}
    assert sorted(sales.prices[1]) == [0.03, 0.05]
    everything = count_sales(rows, articles)
    assert everything.by_article == {11: 2, 12: 1}
    assert sorted(everything.prices[1]) == [0.03, 0.05, 0.05]
    assert count_sales([], articles).by_article == {}


def test_select_ranks_products_and_builds_variants():
    a = Article(11, 1, "Kate sneaker", "Soft.", "Giày thể thao nữ", "Đen")
    b = Article(12, 1, "Kate sneaker", "Soft.", "Giày thể thao nữ", "Đen")
    c = Article(13, 1, "Kate sneaker", "Soft.", "Giày thể thao nữ", "Trắng")
    d = Article(21, 2, "Belt", "", "Thắt lưng nữ", "Nâu")
    e = Article(31, 3, "Mia sneaker", "", "Giày thể thao nữ", "Đen")
    articles = {x.article_id: x for x in (a, b, c, d, e)}
    sales = Sales({11: 5, 12: 1, 13: 2, 21: 1, 31: 1}, {1: [0.05], 2: [0.02], 3: [0.04]})
    products = select(articles, sales, per_category=1)
    assert [p["category"] for p in products] == ["Giày thể thao nữ", "Thắt lưng nữ"]
    shoe, belt = products
    assert shoe["hmQuantitySold"] == 8
    assert shoe["variationName1"] == COLOR_TIER and shoe["variationName2"] == SIZE_TIER
    assert [v["option1Value"] for v in shoe["variants"][::5]] == ["Đen", "Trắng"]
    assert shoe["variants"][0]["skuCode"] == "HM11-35"
    assert belt["variationName1"] is None and belt["variationName2"] is None
    assert belt["variants"][0]["option1Value"] is None
    assert belt["variants"][0]["skuCode"] == "HM21"
    assert belt["description"] is None


def test_main_writes_json(tmp_path):
    raw = tmp_path / "raw"
    raw.mkdir()
    header = "article_id,product_code,prod_name,product_type_name,product_group_name,"
    header += "index_group_name,colour_group_name,detail_desc\n"
    (raw / "articles.csv").write_text(
        header + "11,1,KATE SNEAKER,Sneakers,Shoes,Menswear,Black,Soft shoes.\n", encoding="utf-8"
    )
    with zipfile.ZipFile(raw / "transactions_train.csv.zip", "w") as archive:
        archive.writestr(
            "transactions_train.csv", "t_dat,customer_id,article_id,price\n2020-09-22,c,11,0.05\n"
        )
    out = tmp_path / "out" / "hm.json"
    assert main(["--raw", str(raw)], out=out, image_dir=tmp_path / "anh") == 0
    data = json.loads(out.read_text(encoding="utf-8"))
    assert data["products"][0]["name"] == "Kate Sneaker"
    assert data["products"][0]["category"] == "Giày thể thao nam"


def test_attach_images_uses_first_color_with_photo(tmp_path):
    (tmp_path / "0000000012.webp").write_bytes(b"x")
    products = [
        {
            "name": "A",
            "description": "d",
            "imageUrls": ["/cu.webp"],
            "variants": [{"skuCode": "HM11-35"}, {"skuCode": "HM12-35"}, {"skuCode": "HM12-36"}],
        },
        {
            "name": "B",
            "description": None,
            "imageUrls": ["/cu.webp"],
            "variants": [{"skuCode": "HM21"}],
        },
    ]
    assert attach_images(products, tmp_path) == 1
    assert products[0]["imageUrls"] == ["/anh-hm/0000000012.webp"]
    assert list(products[0]) == ["name", "description", "imageUrls", "variants"]
    assert "imageUrls" not in products[1]
