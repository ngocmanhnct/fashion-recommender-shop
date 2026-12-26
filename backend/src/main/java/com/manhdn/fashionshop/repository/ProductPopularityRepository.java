package com.manhdn.fashionshop.repository;

import com.manhdn.fashionshop.entity.Product;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

/**
 * Lấy sản phẩm theo thứ tự "phổ biến" (số đã bán giảm dần, hòa thì theo vị trí trong danh mục, rồi
 * theo id), dùng cho trang danh sách và phần lấp bằng hàng bán chạy (US-01, BR-22).
 *
 * <p>Kết quả giống hệt sắp xếp theo {@code soldCount}, {@code categoryRank} của {@link Product},
 * nhưng không bắt MySQL chạy các truy vấn con đó cho từng sản phẩm của cả danh mục.
 */
public interface ProductPopularityRepository {

  /**
   * Một trang sản phẩm thỏa điều kiện, theo thứ tự "phổ biến".
   *
   * @param filter điều kiện lọc
   * @param pageable số trang và số sản phẩm mỗi trang; phần sắp xếp trong đó bị bỏ qua
   * @return trang sản phẩm kèm tổng số sản phẩm thỏa điều kiện
   */
  Page<Product> findPopular(Specification<Product> filter, Pageable pageable);

  /**
   * Các sản phẩm phổ biến nhất thỏa điều kiện.
   *
   * @param filter điều kiện lọc
   * @param limit số sản phẩm tối đa
   * @return danh sách theo thứ tự "phổ biến"
   */
  List<Product> findPopular(Specification<Product> filter, int limit);
}
