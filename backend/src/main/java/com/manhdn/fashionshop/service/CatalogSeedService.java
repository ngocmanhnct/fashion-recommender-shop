package com.manhdn.fashionshop.service;

import com.manhdn.fashionshop.dto.CatalogSeed;
import com.manhdn.fashionshop.dto.CatalogSeed.SeedProduct;
import com.manhdn.fashionshop.dto.NameRequest;
import com.manhdn.fashionshop.dto.ProductCreateRequest;
import com.manhdn.fashionshop.dto.VariantRequest;
import com.manhdn.fashionshop.entity.Brand;
import com.manhdn.fashionshop.entity.Category;
import com.manhdn.fashionshop.exception.ConflictException;
import com.manhdn.fashionshop.exception.InvalidRequestException;
import com.manhdn.fashionshop.repository.BrandRepository;
import com.manhdn.fashionshop.repository.CategoryRepository;
import com.manhdn.fashionshop.repository.ProductRepository;
import com.manhdn.fashionshop.repository.ProductVariantRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Nạp danh mục sản phẩm mẫu (dữ liệu H&M hoặc Tiki đã chọn lọc) vào cửa hàng.
 *
 * <p>Mỗi sản phẩm được kiểm tra như dữ liệu gửi lên API quản trị (Bean Validation) rồi tạo qua
 * {@link ProductService#create}, nên chịu đúng các quy tắc như khi Quản trị viên tự thêm (BR-05,
 * BR-11). Cả lần nạp nằm trong 1 giao dịch: một sản phẩm sai thì không sản phẩm nào được lưu.
 *
 * <p>Cứ {@link #CLEAR_EVERY} sản phẩm thì ghi xuống CSDL và bỏ các entity đã nạp khỏi bộ nhớ của
 * Hibernate: mỗi truy vấn kiểm tra mã SKU tự flush, mà flush phải so lại mọi entity đang giữ, nên
 * giữ cả hàng nghìn sản phẩm (bộ H&M có quần áo: 4.212 sản phẩm, 42.472 biến thể) làm lần nạp chậm
 * theo bình phương số sản phẩm (hơn 10 phút thay vì khoảng 1 phút).
 */
@Service
public class CatalogSeedService {

  /** Số sản phẩm nạp giữa 2 lần dọn bộ nhớ của Hibernate. */
  static final int CLEAR_EVERY = 50;

  private final ProductRepository productRepository;
  private final ProductVariantRepository productVariantRepository;
  private final CategoryRepository categoryRepository;
  private final BrandRepository brandRepository;
  private final ProductService productService;
  private final Validator validator;
  private final JsonMapper jsonMapper;
  @PersistenceContext private EntityManager entityManager;

  /** Nhận các thành phần cần thiết qua constructor. */
  public CatalogSeedService(
      ProductRepository productRepository,
      ProductVariantRepository productVariantRepository,
      CategoryRepository categoryRepository,
      BrandRepository brandRepository,
      ProductService productService,
      Validator validator,
      JsonMapper jsonMapper) {
    this.productRepository = productRepository;
    this.productVariantRepository = productVariantRepository;
    this.categoryRepository = categoryRepository;
    this.brandRepository = brandRepository;
    this.productService = productService;
    this.validator = validator;
    this.jsonMapper = jsonMapper;
  }

  /**
   * Nạp danh mục mẫu nếu cửa hàng chưa có sản phẩm nào, kể cả sản phẩm đã xóa mềm. Nhờ vậy khởi
   * động lại nhiều lần không nạp trùng, và không đè lên sản phẩm Quản trị viên đã thêm hoặc sửa.
   *
   * @param resource file JSON danh mục mẫu, chỉ được đọc khi cần nạp
   * @return số sản phẩm đã nạp, 0 nếu bỏ qua vì đã có sản phẩm
   * @throws UncheckedIOException nếu không đọc được file
   * @throws IllegalArgumentException nếu một sản phẩm trong file không hợp lệ
   */
  @Transactional
  public int seedIfEmpty(Resource resource) {
    if (productRepository.count() > 0) {
      return 0;
    }
    return importCatalog(read(resource));
  }

  /**
   * Gắn ảnh thật của file mẫu cho các sản phẩm đã nạp từ trước mà chưa có ảnh nào (CSDL nạp bộ H&M
   * trước khi file có {@code imageUrls}), để không phải xóa CSDL nạp lại. Sản phẩm được nhận ra qua
   * mã SKU của biến thể (bộ H&M: {@code HM<article_id>}), nên sản phẩm Quản trị viên tự thêm với mã
   * khác hoặc sản phẩm đã có ảnh không bị đụng tới. Sản phẩm đã xóa mềm bị bỏ qua.
   *
   * @param resource file JSON danh mục mẫu
   * @return số sản phẩm vừa được gắn ảnh, 0 nếu cửa hàng chưa có sản phẩm hoặc không còn gì để gắn
   * @throws UncheckedIOException nếu không đọc được file
   */
  @Transactional
  public int attachMissingImages(Resource resource) {
    if (productRepository.count() == 0) {
      return 0;
    }
    Map<String, List<String>> imagesBySku = new HashMap<>();
    for (SeedProduct product : read(resource).products()) {
      if (product.images().isEmpty()) {
        continue;
      }
      for (VariantRequest variant : product.variants()) {
        if (variant.skuCode() != null) {
          imagesBySku.put(variant.skuCode(), product.images());
        }
      }
    }
    if (imagesBySku.isEmpty()) {
      return 0;
    }
    Map<Long, List<String>> imagesByProduct = new LinkedHashMap<>();
    for (Object[] row : productVariantRepository.findSkusOfProductsWithoutImages()) {
      List<String> images = imagesBySku.get((String) row[1]);
      if (images != null) {
        imagesByProduct.putIfAbsent((Long) row[0], images);
      }
    }
    int attached = 0;
    for (Map.Entry<Long, List<String>> entry : imagesByProduct.entrySet()) {
      productRepository.findById(entry.getKey()).ifPresent(p -> p.replaceImages(entry.getValue()));
      if (++attached % CLEAR_EVERY == 0) {
        entityManager.flush();
        entityManager.clear();
      }
    }
    return attached;
  }

  /**
   * Đọc file JSON danh mục mẫu.
   *
   * @param resource file JSON
   * @return danh mục mẫu
   * @throws UncheckedIOException nếu không đọc được file
   */
  public CatalogSeed read(Resource resource) {
    try (InputStream in = resource.getInputStream()) {
      return jsonMapper.readValue(in, CatalogSeed.class);
    } catch (IOException ex) {
      throw new UncheckedIOException(
          "Không đọc được danh mục mẫu " + resource.getDescription(), ex);
    }
  }

  /**
   * Nạp mọi sản phẩm của danh mục mẫu. Danh mục, thương hiệu chưa có thì tạo mới; đã có (so tên
   * theo collation của MySQL: không phân biệt hoa thường và dấu) thì dùng lại.
   *
   * @param seed danh mục mẫu
   * @return số sản phẩm đã nạp
   * @throws IllegalArgumentException nếu một sản phẩm không hợp lệ; thông báo có tên sản phẩm
   */
  @Transactional
  public int importCatalog(CatalogSeed seed) {
    Map<String, Long> categoryIds = new HashMap<>();
    Map<String, Long> brandIds = new HashMap<>();
    int imported = 0;
    for (SeedProduct product : seed.products()) {
      String label = "Sản phẩm mẫu \"" + product.name() + "\": ";
      checkValid(new NameRequest(product.category()), label + "danh mục ");
      Long categoryId =
          categoryIds.computeIfAbsent(
              TextNormalizer.nfc(product.category().trim()), this::categoryId);
      Long brandId = null;
      if (product.brand() != null && !product.brand().isBlank()) {
        checkValid(new NameRequest(product.brand()), label + "thương hiệu ");
        brandId =
            brandIds.computeIfAbsent(TextNormalizer.nfc(product.brand().trim()), this::brandId);
      }
      ProductCreateRequest request =
          new ProductCreateRequest(
              product.name(),
              product.description(),
              product.variationName1(),
              product.variationName2(),
              categoryId,
              brandId,
              product.images(),
              product.variants());
      checkValid(request, label);
      try {
        productService.create(request);
      } catch (InvalidRequestException | ConflictException ex) {
        throw new IllegalArgumentException(label + ex.getMessage(), ex);
      }
      if (++imported % CLEAR_EVERY == 0) {
        entityManager.flush();
        entityManager.clear();
      }
    }
    return seed.products().size();
  }

  private Long categoryId(String name) {
    return categoryRepository
        .findByName(name)
        .orElseGet(() -> categoryRepository.save(new Category(name)))
        .getId();
  }

  private Long brandId(String name) {
    return brandRepository
        .findByName(name)
        .orElseGet(() -> brandRepository.save(new Brand(name)))
        .getId();
  }

  private void checkValid(Object request, String label) {
    Set<ConstraintViolation<Object>> violations = validator.validate(request);
    if (!violations.isEmpty()) {
      throw new IllegalArgumentException(
          label
              + violations.stream()
                  .map(v -> v.getPropertyPath() + ": " + v.getMessage())
                  .sorted()
                  .collect(Collectors.joining("; ")));
    }
  }
}
