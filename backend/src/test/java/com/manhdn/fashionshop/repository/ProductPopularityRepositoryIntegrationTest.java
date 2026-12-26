package com.manhdn.fashionshop.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.manhdn.fashionshop.dto.ProductCreateRequest;
import com.manhdn.fashionshop.dto.ProductResponse;
import com.manhdn.fashionshop.dto.VariantRequest;
import com.manhdn.fashionshop.entity.Account;
import com.manhdn.fashionshop.entity.Product;
import com.manhdn.fashionshop.entity.Role;
import com.manhdn.fashionshop.service.CategoryService;
import com.manhdn.fashionshop.service.ProductService;
import jakarta.persistence.EntityManager;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

/**
 * Kiểm tra thứ tự "phổ biến" tính gộp một lần với MySQL thật: phải giống hệt cách sắp xếp theo các
 * trường {@code @Formula} trước đây. Mọi kiểm tra chỉ xét danh mục riêng của test, mỗi test
 * rollback ở cuối.
 */
@SpringBootTest
@Transactional
class ProductPopularityRepositoryIntegrationTest {

  /** Thứ tự cũ, sắp xếp bằng các trường tính trong truy vấn con. */
  private static final Sort FORMULA_ORDER =
      Sort.by(Sort.Order.desc("soldCount"), Sort.Order.asc("categoryRank"), Sort.Order.asc("id"));

  @Autowired private ProductRepository productRepository;
  @Autowired private CategoryService categoryService;
  @Autowired private ProductService productService;
  @Autowired private AccountRepository accountRepository;
  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private EntityManager entityManager;

  @Test
  void sameOrderAsFormulaFieldsAndCancelledOrdersDoNotCount() {
    long firstCategory = category();
    long secondCategory = category();
    final ProductResponse first = product(firstCategory, 5);
    final ProductResponse second = product(firstCategory, 5);
    final ProductResponse third = product(firstCategory, 5);
    final ProductResponse other = product(secondCategory, 5);
    sell(third, 4, "DELIVERED");
    sell(second, 1, "PENDING");
    sell(first, 9, "CANCELLED");
    reload();
    Specification<Product> filter =
        ProductSpecifications.inCategories(List.of(firstCategory, secondCategory));

    Page<Product> popular = productRepository.findPopular(filter, PageRequest.of(0, 10));

    // Hai sản phẩm chưa bán được: cùng vị trí 1 trong danh mục của mình, mã nhỏ hơn đứng trước.
    assertThat(ids(popular.getContent()))
        .containsExactly(third.id(), second.id(), first.id(), other.id())
        .isEqualTo(
            ids(
                productRepository
                    .findAll(filter, PageRequest.of(0, 10, FORMULA_ORDER))
                    .getContent()));
    assertThat(ids(productRepository.findPopular(filter, 2)))
        .containsExactly(third.id(), second.id());
  }

  @Test
  void pagesAreCutInOrderAndPageBeyondTheEndIsEmpty() {
    long category = category();
    List<Long> created = new ArrayList<>();
    for (int i = 0; i < 5; i++) {
      created.add(product(category, 1).id());
    }
    reload();
    Specification<Product> filter = ProductSpecifications.inCategory(category);

    Page<Product> second = productRepository.findPopular(filter, PageRequest.of(1, 2));
    Page<Product> beyond = productRepository.findPopular(filter, PageRequest.of(9, 2));

    assertThat(ids(second.getContent())).isEqualTo(created.subList(2, 4));
    assertThat(second.getTotalElements()).isEqualTo(5);
    assertThat(beyond.getContent()).isEmpty();
    assertThat(beyond.getTotalElements()).isEqualTo(5);
  }

  @Test
  void limitLooksPastTheHeadOfTheListWhenTheHeadDoesNotMatch() {
    long category = category();
    // Hơn 200 sản phẩm hết hàng đứng trước (danh mục có mã nhỏ hơn thì vị trí 1 cũng đứng trước).
    for (int i = 0; i < 205; i++) {
      product(category, 0);
    }
    long lastInStock = product(category, 3).id();
    reload();
    Specification<Product> filter =
        ProductSpecifications.inCategory(category).and(ProductSpecifications.inStock());

    assertThat(ids(productRepository.findPopular(filter, 4))).containsExactly(lastInStock);
  }

  private long category() {
    return categoryService.create("Phổ biến " + UUID.randomUUID()).id();
  }

  private ProductResponse product(long categoryId, int stock) {
    return productService.create(
        new ProductCreateRequest(
            "Sản phẩm " + UUID.randomUUID(),
            null,
            null,
            null,
            categoryId,
            null,
            List.of(),
            List.of(new VariantRequest(null, null, 100000L, stock, null))));
  }

  private void sell(ProductResponse product, int quantity, String status) {
    long accountId =
        accountRepository
            .saveAndFlush(
                new Account(
                    UUID.randomUUID() + "@test.local", "khong-dung", "Khách thử", Role.CUSTOMER))
            .getId();
    entityManager.flush();
    String key = UUID.randomUUID().toString();
    jdbcTemplate.update(
        """
        INSERT INTO orders (account_id, status, payment_method, idempotency_key,
            recipient_name_snapshot, phone_snapshot, address_detail_snapshot,
            subtotal_amount, total_amount, created_at, updated_at)
        VALUES (?, ?, 'COD', ?, 'Người nhận thử', '0900000000', 'Địa chỉ thử', 0, 0, NOW(), NOW())
        """,
        accountId,
        status,
        key);
    jdbcTemplate.update(
        """
        INSERT INTO order_item (order_id, variant_id, product_name_snapshot,
            unit_price_snapshot, quantity, line_total)
        SELECT id, ?, 'Sản phẩm thử', 1000, ?, 1000 FROM orders WHERE idempotency_key = ?
        """,
        product.variants().get(0).id(),
        quantity,
        key);
  }

  private void reload() {
    entityManager.flush();
    entityManager.clear();
  }

  private static List<Long> ids(List<Product> products) {
    return products.stream().map(Product::getId).toList();
  }
}
