package com.manhdn.fashionshop.repository;

import com.manhdn.fashionshop.entity.Product;
import java.util.List;

/** Truy vấn gợi ý sản phẩm khi tìm theo từ khóa không thấy kết quả (US-02). */
public interface ProductSuggestionRepository {

  /**
   * Sản phẩm đang bán, còn hàng, khớp ít nhất 1 điều kiện của từ khóa (cách khớp như {@link
   * ProductSpecifications#matchesAllTerms}); khớp nhiều hơn đứng trước, rồi theo thứ tự "phổ biến"
   * (số đã bán giảm dần, vị trí trong danh mục, id).
   *
   * @param terms các điều kiện của từ khóa, xem {@link ProductSpecifications#searchTerms}
   * @param limit số sản phẩm tối đa
   * @return các sản phẩm gợi ý, rỗng nếu không có điều kiện nào hoặc không sản phẩm nào khớp
   */
  List<Product> findSuggestions(List<SearchTerm> terms, int limit);
}
