package com.manhdn.fashionshop.service;

import static com.manhdn.fashionshop.repository.ProductSpecifications.forSale;
import static com.manhdn.fashionshop.repository.ProductSpecifications.hasVariantPriceBetween;
import static com.manhdn.fashionshop.repository.ProductSpecifications.idNotIn;
import static com.manhdn.fashionshop.repository.ProductSpecifications.inCategory;
import static com.manhdn.fashionshop.repository.ProductSpecifications.inStock;
import static com.manhdn.fashionshop.repository.ProductSpecifications.matchesAllTerms;
import static com.manhdn.fashionshop.repository.ProductSpecifications.notInCategory;
import static com.manhdn.fashionshop.repository.ProductSpecifications.notOfBrand;
import static com.manhdn.fashionshop.repository.ProductSpecifications.ofBrand;
import static com.manhdn.fashionshop.repository.ProductSpecifications.ratingAtLeast;

import com.manhdn.fashionshop.client.MlServiceClient;
import com.manhdn.fashionshop.client.MlServiceClient.MlSuggestion;
import com.manhdn.fashionshop.dto.PageResponse;
import com.manhdn.fashionshop.dto.ProductCardResponse;
import com.manhdn.fashionshop.dto.ProductDetailResponse;
import com.manhdn.fashionshop.dto.ProductSearchCriteria;
import com.manhdn.fashionshop.dto.ProductSort;
import com.manhdn.fashionshop.dto.RecommendationSource;
import com.manhdn.fashionshop.dto.RelatedProductResponse;
import com.manhdn.fashionshop.entity.Brand;
import com.manhdn.fashionshop.entity.Product;
import com.manhdn.fashionshop.exception.InvalidRequestException;
import com.manhdn.fashionshop.repository.ProductRepository;
import com.manhdn.fashionshop.repository.ProductSpecifications;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.domain.Sort.Order;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nghiệp vụ xem sản phẩm của trang người dùng, không cần đăng nhập (US-01, US-02, US-03, US-12;
 * BR-21, BR-22). Chỉ đọc; chỉ trả sản phẩm đang bán (chưa xóa mềm). Sản phẩm liên quan lấy từ dịch
 * vụ học máy, không gọi được thì theo quy tắc.
 *
 * <p>"Bán chạy" và "phổ biến" cùng một nghĩa: tổng số lượng đã bán trong các đơn chưa bị hủy
 * ({@link Product#getSoldCount}). Khi số đã bán bằng nhau (vd chưa có đơn nào), sản phẩm đứng đầu
 * mỗi danh mục xếp trước, rồi tới sản phẩm thứ hai của mỗi danh mục..., nên danh sách xen kẽ các
 * danh mục thay vì chỉ toàn sản phẩm của danh mục được thêm đầu tiên.
 */
@Service
@Transactional(readOnly = true)
public class ProductCatalogService {

  /** Độ dài tối đa của từ khóa tìm kiếm. */
  public static final int MAX_KEYWORD_LENGTH = 100;

  /** Số trang lớn nhất được phép (tránh vượt giới hạn offset của truy vấn). */
  public static final int MAX_PAGE = 10_000;

  /** Số sản phẩm tối đa mỗi trang. */
  public static final int MAX_PAGE_SIZE = 48;

  /** Số sản phẩm gợi ý khi tìm không thấy kết quả (US-02). */
  public static final int SUGGESTION_LIMIT = 4;

  /** Số sản phẩm gợi ý liên quan trên trang chi tiết, cố định là 4 (BR-21). */
  public static final int RELATED_LIMIT = 4;

  static final String SAME_CATEGORY_AND_BRAND =
      "Cùng danh mục và thương hiệu với sản phẩm bạn đang xem";
  static final String SAME_CATEGORY = "Cùng danh mục với sản phẩm bạn đang xem";
  static final String SAME_BRAND = "Cùng thương hiệu với sản phẩm bạn đang xem";
  static final String BEST_SELLER = "Sản phẩm bán chạy";
  static final String BOUGHT_TOGETHER = "Thường được mua cùng sản phẩm trong giỏ";

  /**
   * Số sản phẩm tối đa trong giỏ khi xin gợi ý "Thường được mua cùng" (bằng số dòng giỏ tối đa).
   */
  public static final int MAX_CART_PRODUCTS = 50;

  private static final String ID = "id";
  private static final String MIN_PRICE = "minPrice";

  /** Thứ tự "phổ biến": bán chạy trước, hòa thì theo vị trí trong danh mục, rồi theo id. */
  static final Sort POPULAR_ORDER =
      Sort.by(Order.desc("soldCount"), Order.asc("categoryRank"), Order.asc(ID));

  private final ProductRepository productRepository;
  private final MlServiceClient mlServiceClient;

  /** Nhận repository và client của dịch vụ học máy qua constructor. */
  public ProductCatalogService(
      ProductRepository productRepository, MlServiceClient mlServiceClient) {
    this.productRepository = productRepository;
    this.mlServiceClient = mlServiceClient;
  }

  /**
   * Tìm sản phẩm đang bán theo từ khóa và bộ lọc, có phân trang (US-01, US-02).
   *
   * <p>Từ khóa được tách thành các từ; mỗi từ phải khớp đầu một từ trong tên sản phẩm, tên danh mục
   * hoặc tên thương hiệu, không phân biệt hoa thường và dấu (xem {@link ProductSpecifications});
   * cách gọi thông dụng được đổi sang chữ có trong dữ liệu ("mũ" thành "nón"). Từ khóa chỉ có ký tự
   * đặc biệt không khớp sản phẩm nào. Lọc theo giá là có ít nhất 1 biến thể giá nằm trong khoảng;
   * lọc theo đánh giá loại sản phẩm chưa có đánh giá.
   *
   * @param criteria từ khóa, bộ lọc, cách sắp xếp và trang
   * @return một trang thẻ sản phẩm
   * @throws InvalidRequestException nếu từ khóa dài quá 100 ký tự, giá âm hoặc giá thấp nhất lớn
   *     hơn giá cao nhất, mức đánh giá ngoài 1 đến 5, số trang ngoài 0 đến 10000, hoặc số sản phẩm
   *     mỗi trang ngoài 1 đến 48
   */
  public PageResponse<ProductCardResponse> search(ProductSearchCriteria criteria) {
    validate(criteria);
    PageRequest pageable =
        PageRequest.of(criteria.page(), criteria.size(), sortOf(criteria.sort()));
    Specification<Product> filter = toSpecification(criteria);
    Page<Product> page =
        criteria.sort() == ProductSort.POPULAR
            ? productRepository.findPopular(filter, pageable)
            : productRepository.findAll(filter, pageable);
    return PageResponse.from(page, ProductCardResponse::from);
  }

  /**
   * Gợi ý khi tìm theo từ khóa không thấy kết quả (US-02 "kèm gợi ý liên quan"): tối đa 4 sản phẩm
   * đang bán, còn hàng, khớp ít nhất 1 từ của từ khóa, khớp nhiều từ hơn đứng trước. Không có từ
   * nào hoặc không sản phẩm nào khớp thì trả sản phẩm bán chạy còn hàng (như BR-22).
   *
   * @param keyword từ khóa đã tìm, có thể trống
   * @return tối đa 4 thẻ sản phẩm
   * @throws InvalidRequestException nếu từ khóa dài quá 100 ký tự
   */
  public List<ProductCardResponse> suggestions(String keyword) {
    validateKeyword(keyword);
    List<Product> products =
        productRepository.findSuggestions(
            ProductSpecifications.searchTerms(keyword), SUGGESTION_LIMIT);
    if (products.isEmpty()) {
      products = bestSellers(Set.of(), Specification.unrestricted(), SUGGESTION_LIMIT);
    }
    return products.stream().map(ProductCardResponse::from).toList();
  }

  /**
   * Chi tiết một sản phẩm đang bán (US-03).
   *
   * @param id mã sản phẩm
   * @return chi tiết kèm biến thể, giá, tồn kho
   * @throws NoSuchElementException nếu không có sản phẩm hoặc sản phẩm đã ngừng bán
   */
  public ProductDetailResponse getDetail(Long id) {
    return ProductDetailResponse.from(getForSale(id));
  }

  /**
   * Gợi ý sản phẩm liên quan trên trang chi tiết (US-12): tối đa 4 sản phẩm (BR-21) đang bán, còn
   * hàng, không gồm chính sản phẩm đang xem, mỗi sản phẩm kèm 1 lý do.
   *
   * <p>Lấy từ dịch vụ học máy (giống về nội dung theo cosine trên vector thuộc tính, cộng điểm sản
   * phẩm hay được mua cùng), thiếu thì lấp bằng sản phẩm bán chạy (BR-22). Không gọi được dịch vụ
   * học máy thì lấy theo quy tắc, lần lượt theo các tầng cho đến khi đủ 4, mỗi tầng xếp theo thứ tự
   * "phổ biến": (1) cùng danh mục và cùng thương hiệu, (2) cùng danh mục, thương hiệu khác hoặc
   * không có, (3) cùng thương hiệu, danh mục khác, (4) sản phẩm bán chạy. Sản phẩm không có thương
   * hiệu thì bỏ tầng 1 và 3.
   *
   * @param id mã sản phẩm đang xem
   * @return tối đa 4 sản phẩm kèm lý do
   * @throws NoSuchElementException nếu không có sản phẩm hoặc sản phẩm đã ngừng bán
   */
  public List<RelatedProductResponse> related(Long id) {
    Product product = getForSale(id);
    List<RelatedProductResponse> result = new ArrayList<>();
    Set<Long> chosen = new HashSet<>(Set.of(product.getId()));
    Optional<List<MlSuggestion>> suggestions = mlServiceClient.related(id, RELATED_LIMIT);
    if (suggestions.isPresent()) {
      addSuggestions(result, chosen, suggestions.get());
    } else {
      addRuleTiers(result, chosen, product);
    }
    addTier(
        result, chosen, Specification.unrestricted(), BEST_SELLER, RecommendationSource.POPULAR);
    return result;
  }

  /**
   * "Thường được mua cùng" ở trang giỏ hàng (chức năng 20, mở rộng US-12): tối đa 4 sản phẩm còn
   * hàng hay được mua kèm các sản phẩm trong giỏ, không gồm chính các sản phẩm đó. Dùng mô hình
   * "hay mua cùng" của ml-service (theo khách); không gọi được thì đếm số đơn chung (quy tắc).
   * Không lấp bằng sản phẩm bán chạy: chưa ai mua cùng thì trả danh sách rỗng và trang giỏ ẩn khối
   * này.
   *
   * @param productIds mã các sản phẩm trong giỏ, từ 1 đến 50 mã
   * @return tối đa 4 sản phẩm kèm lý do
   * @throws InvalidRequestException nếu không có mã nào hoặc quá 50 mã
   */
  public List<RelatedProductResponse> boughtTogether(List<Long> productIds) {
    if (productIds == null || productIds.isEmpty() || productIds.contains(null)) {
      throw new InvalidRequestException("Cần ít nhất 1 mã sản phẩm");
    }
    Set<Long> inCart = new LinkedHashSet<>(productIds);
    if (inCart.size() > MAX_CART_PRODUCTS) {
      throw new InvalidRequestException("Tối đa " + MAX_CART_PRODUCTS + " sản phẩm");
    }
    List<RelatedProductResponse> result = new ArrayList<>();
    Set<Long> chosen = new HashSet<>(inCart);
    Optional<List<MlSuggestion>> suggestions =
        mlServiceClient.boughtTogether(List.copyOf(inCart), RELATED_LIMIT);
    if (suggestions.isPresent()) {
      addSuggestions(result, chosen, suggestions.get());
      return result;
    }
    // Lấy dư vì vài sản phẩm có thể đã hết hàng hoặc ngừng bán.
    List<Long> found = productRepository.findBoughtTogether(inCart, RELATED_LIMIT * 5);
    Map<Long, ProductCardResponse> cards = AvailableProducts.byId(productRepository, found);
    for (Long id : found) {
      ProductCardResponse card = cards.get(id);
      if (card != null && result.size() < RELATED_LIMIT) {
        result.add(new RelatedProductResponse(card, BOUGHT_TOGETHER, RecommendationSource.RULE));
      }
    }
    return result;
  }

  /**
   * Thẻ của một sản phẩm đang bán (tên, giá, ảnh, điểm đánh giá), dùng khi cần nêu tên sản phẩm
   * trong khối gợi ý.
   *
   * @param id mã sản phẩm
   * @return thẻ sản phẩm
   * @throws NoSuchElementException nếu không có sản phẩm hoặc sản phẩm đã ngừng bán
   */
  public ProductCardResponse getCard(Long id) {
    return ProductCardResponse.from(getForSale(id));
  }

  /** Thêm sản phẩm dịch vụ học máy gợi ý (còn bán, còn hàng) theo đúng thứ tự, kèm lý do. */
  private void addSuggestions(
      List<RelatedProductResponse> result, Set<Long> chosen, List<MlSuggestion> suggestions) {
    Map<Long, ProductCardResponse> cards =
        AvailableProducts.byId(
            productRepository, suggestions.stream().map(MlSuggestion::productId).toList());
    for (MlSuggestion s : suggestions) {
      ProductCardResponse card = cards.get(s.productId());
      if (card != null && result.size() < RELATED_LIMIT && chosen.add(card.id())) {
        result.add(new RelatedProductResponse(card, s.reason(), s.source()));
      }
    }
  }

  /** Các tầng theo quy tắc (1) đến (3), dùng khi không gọi được dịch vụ học máy. */
  private void addRuleTiers(
      List<RelatedProductResponse> result, Set<Long> chosen, Product product) {
    Long categoryId = product.getCategory().getId();
    Brand brand = product.getBrand();
    if (brand != null) {
      addTier(
          result,
          chosen,
          inCategory(categoryId).and(ofBrand(brand.getId())),
          SAME_CATEGORY_AND_BRAND,
          RecommendationSource.RULE);
      addTier(
          result,
          chosen,
          inCategory(categoryId).and(notOfBrand(brand.getId())),
          SAME_CATEGORY,
          RecommendationSource.RULE);
      addTier(
          result,
          chosen,
          ofBrand(brand.getId()).and(notInCategory(categoryId)),
          SAME_BRAND,
          RecommendationSource.RULE);
    } else {
      addTier(result, chosen, inCategory(categoryId), SAME_CATEGORY, RecommendationSource.RULE);
    }
  }

  /** Thêm sản phẩm của một tầng gợi ý liên quan cho đến khi đủ {@link #RELATED_LIMIT}. */
  private void addTier(
      List<RelatedProductResponse> result,
      Set<Long> chosen,
      Specification<Product> tier,
      String reason,
      String source) {
    int missing = RELATED_LIMIT - result.size();
    if (missing <= 0) {
      return;
    }
    for (Product p : bestSellers(chosen, tier, missing)) {
      chosen.add(p.getId());
      result.add(new RelatedProductResponse(ProductCardResponse.from(p), reason, source));
    }
  }

  /** Sản phẩm đang bán, còn hàng, thỏa điều kiện, theo thứ tự "phổ biến", trừ các mã cho trước. */
  private List<Product> bestSellers(
      Set<Long> excludedIds, Specification<Product> filter, int limit) {
    Specification<Product> spec =
        forSale().and(inStock()).and(idNotIn(Set.copyOf(excludedIds))).and(filter);
    return productRepository.findPopular(spec, limit);
  }

  private Product getForSale(Long id) {
    return productRepository
        .findById(id)
        .filter(p -> !p.isDeleted())
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy sản phẩm"));
  }

  private static Specification<Product> toSpecification(ProductSearchCriteria c) {
    Specification<Product> spec = forSale();
    if (c.keyword() != null && !c.keyword().isBlank()) {
      spec = spec.and(matchesAllTerms(ProductSpecifications.searchTerms(c.keyword())));
    }
    if (c.categoryId() != null) {
      spec = spec.and(inCategory(c.categoryId()));
    }
    if (c.brandId() != null) {
      spec = spec.and(ofBrand(c.brandId()));
    }
    if (c.minPrice() != null || c.maxPrice() != null) {
      spec = spec.and(hasVariantPriceBetween(c.minPrice(), c.maxPrice()));
    }
    if (c.minRating() != null) {
      spec = spec.and(ratingAtLeast(c.minRating()));
    }
    return spec;
  }

  private static Sort sortOf(ProductSort sort) {
    return switch (sort) {
      case POPULAR -> POPULAR_ORDER;
      case NEWEST -> Sort.by(Order.desc(ID));
      case PRICE_ASC -> Sort.by(Order.asc(MIN_PRICE), Order.asc(ID));
      case PRICE_DESC -> Sort.by(Order.desc(MIN_PRICE), Order.asc(ID));
    };
  }

  private static void validate(ProductSearchCriteria c) {
    validateKeyword(c.keyword());
    validatePrices(c.minPrice(), c.maxPrice());
    if (c.minRating() != null && (c.minRating() < 1 || c.minRating() > 5)) {
      throw new InvalidRequestException("Mức đánh giá phải từ 1 đến 5 sao");
    }
    if (c.page() < 0 || c.page() > MAX_PAGE) {
      throw new InvalidRequestException("Số trang phải từ 0 đến %d".formatted(MAX_PAGE));
    }
    if (c.size() < 1 || c.size() > MAX_PAGE_SIZE) {
      throw new InvalidRequestException(
          "Số sản phẩm mỗi trang phải từ 1 đến %d".formatted(MAX_PAGE_SIZE));
    }
  }

  private static void validateKeyword(String keyword) {
    if (keyword != null && keyword.length() > MAX_KEYWORD_LENGTH) {
      throw new InvalidRequestException("Từ khóa tối đa %d ký tự".formatted(MAX_KEYWORD_LENGTH));
    }
  }

  private static void validatePrices(Long minPrice, Long maxPrice) {
    if ((minPrice != null && minPrice < 0) || (maxPrice != null && maxPrice < 0)) {
      throw new InvalidRequestException("Giá không được âm");
    }
    if (minPrice != null && maxPrice != null && minPrice > maxPrice) {
      throw new InvalidRequestException("Giá thấp nhất không được lớn hơn giá cao nhất");
    }
  }
}
