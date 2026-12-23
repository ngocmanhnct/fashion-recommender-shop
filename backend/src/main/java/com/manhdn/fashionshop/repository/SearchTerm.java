package com.manhdn.fashionshop.repository;

import java.util.List;

/**
 * Một điều kiện của từ khóa tìm kiếm: sản phẩm khớp khi khớp ít nhất 1 cách trong danh sách. Từ
 * khóa gồm nhiều điều kiện thì sản phẩm phải khớp mọi điều kiện.
 *
 * @param alternatives các cách khớp, ít nhất 1
 */
public record SearchTerm(List<Match> alternatives) {

  /** Nơi và cách so khớp. */
  public enum Field {
    /** Đầu một từ trong tên sản phẩm, danh mục hoặc thương hiệu ("sneak" khớp "Sneaker"). */
    NAME_PREFIX,
    /** Nguyên từ (hoặc cụm từ) trong tên sản phẩm, danh mục hoặc thương hiệu. */
    NAME_WORD,
    /** Đầu một từ trong mô tả sản phẩm. */
    DESCRIPTION,
    /** Một phân loại của sản phẩm bắt đầu bằng giá trị này, vd "xanh" khớp màu "Xanh navy". */
    COLOR,
    /** Danh mục dùng chung: tên danh mục không có từ "nam" hay "nữ", vd "Kính mát". */
    UNISEX_CATEGORY
  }

  /**
   * Một cách khớp.
   *
   * @param field nơi và cách so
   * @param text chữ cần khớp, các từ cách nhau 1 khoảng trắng
   */
  public record Match(Field field, String text) {}

  /** Điều kiện chỉ có 1 cách khớp. */
  static SearchTerm of(Field field, String text) {
    return new SearchTerm(List.of(new Match(field, text)));
  }
}
