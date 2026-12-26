package com.manhdn.fashionshop.repository;

import com.manhdn.fashionshop.entity.Product;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

/**
 * Cài đặt {@link ProductPopularityRepository} bằng 3 truy vấn nhỏ: (1) mã các sản phẩm thỏa điều
 * kiện, (2) thứ tự "phổ biến" của cả danh mục, tính gộp một lần, (3) nạp đầy đủ chỉ các sản phẩm
 * của trang cần trả.
 *
 * <p>Vì sao: sắp xếp thẳng theo các trường {@code @Formula} làm MySQL chạy lại truy vấn con đếm số
 * đã bán, vị trí trong danh mục, giá thấp nhất cho từng sản phẩm. Với 4.212 sản phẩm H&amp;M, mỗi
 * lần mở trang danh sách phải đọc hơn 430.000 dòng (đo ngày 27/12/2026, {@code perf/README.md}).
 */
class ProductPopularityRepositoryImpl implements ProductPopularityRepository {

  /** Mọi sản phẩm theo thứ tự "phổ biến"; số đã bán chỉ tính đơn chưa bị hủy. */
  private static final String POPULAR_IDS =
      """
      SELECT p.id
      FROM (
        SELECT id, ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY id) AS category_rank
        FROM product
      ) p
      LEFT JOIN (
        SELECT v.product_id, SUM(oi.quantity) AS sold
        FROM order_item oi
        JOIN orders o ON o.id = oi.order_id
        JOIN product_variant v ON v.id = oi.variant_id
        WHERE o.status <> 'CANCELLED'
        GROUP BY v.product_id
      ) s ON s.product_id = p.id
      ORDER BY COALESCE(s.sold, 0) DESC, p.category_rank, p.id
      """;

  /** Số sản phẩm đầu danh sách được xét trước khi chỉ cần vài sản phẩm. */
  private static final int HEAD_SIZE = 200;

  private final EntityManager entityManager;

  /** Nhận EntityManager dùng chung của Spring qua constructor. */
  ProductPopularityRepositoryImpl(EntityManager entityManager) {
    this.entityManager = entityManager;
  }

  @Override
  public Page<Product> findPopular(Specification<Product> filter, Pageable pageable) {
    Set<Long> matching = matchingIds(filter);
    List<Long> pageIds =
        pageable.getOffset() >= matching.size()
            ? List.of()
            : popularIds().stream()
                .filter(matching::contains)
                .skip(pageable.getOffset())
                .limit(pageable.getPageSize())
                .toList();
    return new PageImpl<>(load(pageIds), pageable, matching.size());
  }

  @Override
  public List<Product> findPopular(Specification<Product> filter, int limit) {
    List<Long> ordered = popularIds();
    // Thường vài chục sản phẩm đầu đã đủ: chỉ xét điều kiện (vd còn hàng) trên phần đầu trước.
    List<Long> head = ordered.subList(0, Math.min(HEAD_SIZE, ordered.size()));
    Set<Long> matching = matchingIds(filter.and((root, query, cb) -> root.get("id").in(head)));
    if (matching.size() < limit && head.size() < ordered.size()) {
      matching = matchingIds(filter);
    }
    return load(ordered.stream().filter(matching::contains).limit(limit).toList());
  }

  private Set<Long> matchingIds(Specification<Product> filter) {
    CriteriaBuilder cb = entityManager.getCriteriaBuilder();
    CriteriaQuery<Long> query = cb.createQuery(Long.class);
    Root<Product> root = query.from(Product.class);
    query.select(root.get("id"));
    Predicate condition = filter.toPredicate(root, query, cb);
    if (condition != null) {
      query.where(condition);
    }
    return new HashSet<>(entityManager.createQuery(query).getResultList());
  }

  private List<Long> popularIds() {
    List<?> ordered = entityManager.createNativeQuery(POPULAR_IDS, Long.class).getResultList();
    return ordered.stream().map(Long.class::cast).toList();
  }

  private List<Product> load(List<Long> ids) {
    if (ids.isEmpty()) {
      return List.of();
    }
    Map<Long, Product> byId = HashMap.newHashMap(ids.size());
    entityManager
        .createQuery("SELECT p FROM Product p WHERE p.id IN :ids", Product.class)
        .setParameter("ids", ids)
        .getResultList()
        .forEach(p -> byId.put(p.getId(), p));
    return ids.stream().map(byId::get).toList();
  }
}
