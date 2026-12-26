package com.manhdn.fashionshop.service;

import static com.manhdn.fashionshop.repository.ProductSpecifications.forSale;
import static com.manhdn.fashionshop.repository.ProductSpecifications.hasBrand;
import static com.manhdn.fashionshop.repository.ProductSpecifications.hasVariantPriceBetween;
import static com.manhdn.fashionshop.repository.ProductSpecifications.idNotIn;
import static com.manhdn.fashionshop.repository.ProductSpecifications.inCategories;
import static com.manhdn.fashionshop.repository.ProductSpecifications.inStock;
import static com.manhdn.fashionshop.repository.ProductSpecifications.ofBrand;
import static com.manhdn.fashionshop.repository.ProductSpecifications.unratedOrRatingAtLeast;

import com.manhdn.fashionshop.client.MlServiceClient;
import com.manhdn.fashionshop.client.MlServiceClient.MlSuggestion;
import com.manhdn.fashionshop.client.MlServiceClient.SurveyRequest;
import com.manhdn.fashionshop.dto.BrandResponse;
import com.manhdn.fashionshop.dto.CategoryResponse;
import com.manhdn.fashionshop.dto.MySurveyResponse;
import com.manhdn.fashionshop.dto.ProductCardResponse;
import com.manhdn.fashionshop.dto.RecommendationSource;
import com.manhdn.fashionshop.dto.RelatedProductResponse;
import com.manhdn.fashionshop.dto.SurveyAnswer;
import com.manhdn.fashionshop.dto.SurveyEvaluationResponse;
import com.manhdn.fashionshop.dto.SurveyOptionResponse;
import com.manhdn.fashionshop.dto.SurveyProfileResponse;
import com.manhdn.fashionshop.dto.SurveyQuestionResponse;
import com.manhdn.fashionshop.dto.SurveyResponse;
import com.manhdn.fashionshop.entity.Account;
import com.manhdn.fashionshop.entity.Brand;
import com.manhdn.fashionshop.entity.BrandLoyalty;
import com.manhdn.fashionshop.entity.Category;
import com.manhdn.fashionshop.entity.Gender;
import com.manhdn.fashionshop.entity.Product;
import com.manhdn.fashionshop.entity.RecomputeTask;
import com.manhdn.fashionshop.entity.ShoppingStyle;
import com.manhdn.fashionshop.entity.SurveyAnswerType;
import com.manhdn.fashionshop.entity.SurveyCategoryMode;
import com.manhdn.fashionshop.entity.SurveyOption;
import com.manhdn.fashionshop.entity.SurveyPurpose;
import com.manhdn.fashionshop.entity.SurveyQuestion;
import com.manhdn.fashionshop.entity.SurveyResult;
import com.manhdn.fashionshop.entity.SurveyStatus;
import com.manhdn.fashionshop.entity.UserPreference;
import com.manhdn.fashionshop.exception.InvalidRequestException;
import com.manhdn.fashionshop.repository.AccountRepository;
import com.manhdn.fashionshop.repository.BrandRepository;
import com.manhdn.fashionshop.repository.CategoryRepository;
import com.manhdn.fashionshop.repository.ProductRepository;
import com.manhdn.fashionshop.repository.SurveyQuestionRepository;
import com.manhdn.fashionshop.repository.SurveyResultRepository;
import com.manhdn.fashionshop.repository.UserPreferenceRepository;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.domain.Sort.Order;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * Khảo sát lần đầu dạng rẽ nhánh theo phong cách mua sắm (US-23, BR-37, BR-38, BR-41, BR-42).
 *
 * <p>Cây câu hỏi lưu trong CSDL (migration V5, V11). Client gửi các câu trả lời theo đúng thứ tự đã
 * đi qua cây; service đi lại cây từ câu đầu tiên để kiểm tra và dựng hồ sơ mua sắm: mục đích, giới
 * tính, phong cách, danh mục (loại đồ cần tìm, thu hẹp theo dịp sử dụng, lọc theo đồ nam hoặc nữ),
 * từ khóa gu và dịp, thương hiệu, khoảng giá, ngưỡng đánh giá. Kết quả nhánh mua cho bản thân được
 * lưu (user_preference, survey_result) và yêu cầu tính lại gợi ý (BR-20); kết quả nhánh tìm quà chỉ
 * dùng để gợi ý ngay, không lưu (BR-42).
 *
 * <p>Sản phẩm gợi ý ngay sau khảo sát do dịch vụ học máy xếp hạng (công thức 1.4: độ tương đồng với
 * hồ sơ khảo sát, cộng điểm bán chạy và điểm theo phong cách), thiếu thì lấp bằng sản phẩm bán chạy
 * trong danh mục quan tâm. Không gọi được dịch vụ học máy thì xếp theo quy tắc của từng phong cách.
 * Khách chọn đồ nam hoặc nữ thì mọi tầng đều bỏ sản phẩm của giới tính kia ({@link ProductGender}).
 */
@Service
public class SurveyService {

  /** Mã câu hỏi đầu tiên. */
  public static final String START_QUESTION = "Q1";

  /** Số sản phẩm gợi ý trả về sau khảo sát. */
  public static final int RECOMMENDATION_LIMIT = 8;

  /** Số câu trả lời tối đa của một lần làm khảo sát (đường dài nhất hiện có 8 câu). */
  public static final int MAX_ANSWERS = 12;

  /** Số thương hiệu tối đa hiện ở câu chọn thương hiệu. */
  public static final int BRAND_CHOICE_LIMIT = 15;

  /** Số thương hiệu tối thiểu để khảo sát hỏi phong cách "theo thương hiệu" (BR-41). */
  static final int MIN_BRANDS_FOR_BRAND_STYLE = 2;

  static final String STATUS_NONE = "NONE";
  static final String REASON_PRICE = "Giá tốt trong tầm giá bạn chọn";
  static final String REASON_FAVORITE_BRAND = "Thương hiệu bạn tin dùng";
  static final String REASON_FITS_NEEDS = "Hợp với nhu cầu của bạn";
  static final String REASON_TRENDING = "Đang bán chạy trong danh mục bạn quan tâm";
  static final String REASON_GIFT_BRAND = "Món quà có thương hiệu, dễ tặng";
  static final String REASON_GIFT_FITS = "Hợp với người nhận";
  static final String REASON_CATEGORY_BEST_SELLER = "Bán chạy trong danh mục bạn quan tâm";
  static final String REASON_BEST_SELLER = "Sản phẩm bán chạy";

  /** Lý do chung dịch vụ học máy trả khi không có điểm cộng theo phong cách. */
  static final String ML_REASON_FITS_SURVEY = "Hợp với sở thích bạn chọn trong khảo sát";

  private static final String MALE_SUFFIX = " nam";
  private static final String FEMALE_SUFFIX = " nữ";
  private static final Sort PRICE_ASC_ORDER = Sort.by(Order.asc("minPrice"), Order.asc("id"));
  private static final Sort QUALITY_ORDER =
      Sort.by(
          Order.desc("ratingAverage"),
          Order.desc("soldCount"),
          Order.asc("categoryRank"),
          Order.asc("id"));
  private static final TypeReference<List<SurveyAnswer>> ANSWER_LIST = new TypeReference<>() {};

  private final SurveyQuestionRepository questionRepository;
  private final SurveyResultRepository resultRepository;
  private final UserPreferenceRepository preferenceRepository;
  private final CategoryRepository categoryRepository;
  private final BrandRepository brandRepository;
  private final ProductRepository productRepository;
  private final MlServiceClient mlServiceClient;
  private final AccountRepository accountRepository;
  private final RecomputeRequestService recomputeRequestService;
  private final TransactionRetry transactionRetry;
  private final JsonMapper jsonMapper;
  private final Clock clock;

  /** Nhận các phụ thuộc qua constructor. */
  public SurveyService(
      SurveyQuestionRepository questionRepository,
      SurveyResultRepository resultRepository,
      UserPreferenceRepository preferenceRepository,
      CategoryRepository categoryRepository,
      BrandRepository brandRepository,
      ProductRepository productRepository,
      MlServiceClient mlServiceClient,
      AccountRepository accountRepository,
      RecomputeRequestService recomputeRequestService,
      TransactionRetry transactionRetry,
      JsonMapper jsonMapper,
      Clock clock) {
    this.questionRepository = questionRepository;
    this.resultRepository = resultRepository;
    this.preferenceRepository = preferenceRepository;
    this.categoryRepository = categoryRepository;
    this.brandRepository = brandRepository;
    this.productRepository = productRepository;
    this.mlServiceClient = mlServiceClient;
    this.accountRepository = accountRepository;
    this.recomputeRequestService = recomputeRequestService;
    this.transactionRetry = transactionRetry;
    this.jsonMapper = jsonMapper;
    this.clock = clock;
  }

  /**
   * Toàn bộ cây câu hỏi để client hiển thị và rẽ nhánh. Cửa hàng có dưới {@link
   * #MIN_BRANDS_FOR_BRAND_STYLE} thương hiệu thì ẩn đáp án "Thương hiệu" (phong cách theo thương
   * hiệu), vì không còn thương hiệu nào để chọn hay so sánh; câu trả lời cũ đi qua nhánh này vẫn
   * hợp lệ.
   *
   * @return câu hỏi đầu tiên và mọi câu hỏi kèm đáp án
   */
  @Transactional(readOnly = true)
  public SurveyResponse getSurvey() {
    Tree tree = loadTree();
    boolean brandStyle = brandRepository.countWithProducts() >= MIN_BRANDS_FOR_BRAND_STYLE;
    List<SurveyQuestionResponse> questions =
        tree.byId.values().stream().map(q -> toResponse(q, tree, brandStyle)).toList();
    return new SurveyResponse(START_QUESTION, questions);
  }

  /**
   * Các thương hiệu cho câu chọn thương hiệu: thương hiệu có sản phẩm đang bán trong các danh mục
   * suy ra từ những câu đã trả lời, nhiều sản phẩm trước, tối đa {@link #BRAND_CHOICE_LIMIT}.
   *
   * @param answers các câu trả lời từ câu đầu tiên đến ngay trước câu chọn thương hiệu
   * @return danh sách thương hiệu, có thể rỗng
   * @throws InvalidRequestException nếu câu trả lời sai hoặc chưa đi tới câu chọn thương hiệu
   */
  @Transactional(readOnly = true)
  public List<BrandResponse> brandChoices(List<SurveyAnswer> answers) {
    Walk walk = walk(loadTree(), answers);
    if (walk.next == null || walk.next.getAnswerType() != SurveyAnswerType.BRAND) {
      throw new InvalidRequestException("Câu tiếp theo không phải câu chọn thương hiệu");
    }
    return brandsIn(categoryIds(walk)).stream().map(BrandResponse::from).toList();
  }

  /**
   * Dựng hồ sơ mua sắm và sản phẩm gợi ý từ câu trả lời, không lưu gì. Dùng cho cả hai nhánh, cho
   * khách chưa đăng nhập và cho trang chủ của khách đã làm khảo sát.
   *
   * @param answers câu trả lời của một lần làm hết khảo sát
   * @return hồ sơ và tối đa {@link #RECOMMENDATION_LIMIT} sản phẩm kèm lý do
   * @throws InvalidRequestException nếu câu trả lời sai hoặc chưa trả lời hết
   */
  @Transactional(readOnly = true)
  public SurveyEvaluationResponse evaluate(List<SurveyAnswer> answers) {
    Profile profile = completedProfile(answers);
    return new SurveyEvaluationResponse(profile.toResponse(), recommend(profile));
  }

  /**
   * Khảo sát của tài khoản: trạng thái, câu trả lời và hồ sơ của lần làm gần nhất.
   *
   * @param accountId mã tài khoản Khách hàng
   * @return NONE nếu chưa làm và chưa bỏ qua
   */
  @Transactional(readOnly = true)
  public MySurveyResponse getMine(long accountId) {
    return resultRepository
        .findById(accountId)
        .map(this::toMine)
        .orElseGet(() -> new MySurveyResponse(STATUS_NONE, List.of(), null));
  }

  /**
   * Lưu kết quả khảo sát nhánh mua cho bản thân: ghi đè sở thích cũ (làm lại khảo sát, BR-37), lưu
   * phong cách mua sắm và yêu cầu tính lại gợi ý sau vài giây (BR-20).
   *
   * @param accountId mã tài khoản Khách hàng
   * @param answers câu trả lời của một lần làm hết khảo sát
   * @return khảo sát của tài khoản sau khi lưu
   * @throws InvalidRequestException nếu câu trả lời sai, chưa trả lời hết hoặc là nhánh tìm quà
   */
  public MySurveyResponse saveMine(long accountId, List<SurveyAnswer> answers) {
    return transactionRetry.execute(() -> save(accountId, answers));
  }

  /**
   * Ghi nhận khách bỏ qua khảo sát để không tự hiện lại (BR-37). Tài khoản đã làm khảo sát thì giữ
   * nguyên kết quả.
   *
   * @param accountId mã tài khoản Khách hàng
   * @return khảo sát của tài khoản
   */
  public MySurveyResponse skipMine(long accountId) {
    return transactionRetry.execute(() -> {
      lockAccount(accountId);
      SurveyResult result =
          resultRepository
              .findById(accountId)
              .orElseGet(() ->
                  resultRepository.save(
                      new SurveyResult(accountId, SurveyStatus.SKIPPED, LocalDateTime.now(clock))));
      return toMine(result);
    });
  }

  private MySurveyResponse save(long accountId, List<SurveyAnswer> answers) {
    Account account = lockAccount(accountId);
    Profile profile = completedProfile(answers);
    if (profile.purpose == SurveyPurpose.GIFT) {
      throw new InvalidRequestException(
          "Kết quả tìm quà tặng chỉ dùng để gợi ý, không lưu vào sở thích của bạn");
    }
    LocalDateTime now = LocalDateTime.now(clock);
    preferenceRepository.deleteByAccountId(accountId);
    for (Category category : profile.categories) {
      preferenceRepository.save(
          new UserPreference(
              account, category, profile.brand, profile.priceMin, profile.priceMax, now));
    }
    SurveyResult result =
        resultRepository
            .findById(accountId)
            .orElseGet(() -> new SurveyResult(accountId, SurveyStatus.COMPLETED, now));
    result.complete(
        profile.gender,
        profile.style,
        profile.brandLoyalty,
        profile.minRating,
        profile.keywords,
        jsonMapper.writeValueAsString(answers),
        now);
    resultRepository.save(result);
    recomputeRequestService.request(
        accountId, RecomputeTask.RECOMMENDATION, RecomputeRequestService.STRONG_ACTION_DELAY);
    return new MySurveyResponse(SurveyStatus.COMPLETED.name(), answers, profile.toResponse());
  }

  private MySurveyResponse toMine(SurveyResult result) {
    if (result.getStatus() != SurveyStatus.COMPLETED || result.getAnswers() == null) {
      return new MySurveyResponse(result.getStatus().name(), List.of(), null);
    }
    List<SurveyAnswer> answers = jsonMapper.readValue(result.getAnswers(), ANSWER_LIST);
    SurveyProfileResponse profile;
    try {
      profile = completedProfile(answers).toResponse();
    } catch (InvalidRequestException e) {
      // Cây câu hỏi đã đổi sau lần làm khảo sát: còn trạng thái, khách có thể làm lại.
      profile = null;
    }
    return new MySurveyResponse(result.getStatus().name(), answers, profile);
  }

  private Account lockAccount(long accountId) {
    return accountRepository
        .findWithLockById(accountId)
        .orElseThrow(() -> new NoSuchElementException("Không tìm thấy tài khoản"));
  }

  // ---------------------------------------------------------------------------------------------
  // Đi qua cây câu hỏi
  // ---------------------------------------------------------------------------------------------

  private Tree loadTree() {
    List<SurveyQuestion> questions = questionRepository.findAllByOrderByIdAsc();
    return new Tree(questions);
  }

  private Profile completedProfile(List<SurveyAnswer> answers) {
    Walk walk = walk(loadTree(), answers);
    if (answers.isEmpty() || walk.next != null) {
      throw new InvalidRequestException("Bạn chưa trả lời hết khảo sát");
    }
    Brand brand =
        walk.brandId == null
            ? null
            : brandRepository
                .findById(walk.brandId)
                .orElseThrow(() -> new InvalidRequestException("Không tìm thấy thương hiệu"));
    long priceMin = walk.priceMin == null ? 0 : walk.priceMin;
    Long priceMax = walk.priceMax;
    if (priceMax != null && Boolean.TRUE.equals(walk.priceFlexible)) {
      priceMax = priceMax * 13 / 10;
    }
    List<Category> categories = profileCategories(walk, priceMin, priceMax);
    ShoppingStyle style = walk.purpose == SurveyPurpose.GIFT ? ShoppingStyle.GIFT : walk.style;
    return new Profile(
        walk.purpose,
        walk.gender,
        style,
        categories,
        brand,
        walk.brandLoyalty,
        priceMin,
        priceMax,
        walk.minRating,
        walk.keywords.isEmpty() ? null : String.join(" ", walk.keywords));
  }

  /**
   * Đi cây câu hỏi từ câu đầu tiên theo các câu trả lời, gộp thông tin của từng đáp án. Đáp án có
   * câu chi tiết (V17) thì các câu chi tiết của những đáp án đã chọn được hỏi ngay sau câu hiện
   * tại, theo thứ tự chọn, mỗi câu tối đa 1 lần, rồi mới tới câu tiếp theo.
   */
  private Walk walk(Tree tree, List<SurveyAnswer> answers) {
    Walk walk = new Walk();
    SurveyQuestion current = tree.byCode.get(START_QUESTION);
    Deque<Long> pending = new ArrayDeque<>();
    Set<Long> seen = new HashSet<>();
    for (SurveyAnswer answer : answers) {
      if (current == null) {
        throw new InvalidRequestException("Khảo sát đã kết thúc nhưng vẫn còn câu trả lời");
      }
      if (!current.getCode().equals(answer.questionCode())) {
        throw new InvalidRequestException(
            "Câu trả lời không đúng thứ tự, cần trả lời câu " + current.getCode());
      }
      seen.add(current.getId());
      Long nextId =
          current.getAnswerType() == SurveyAnswerType.BRAND
              ? applyBrand(current, answer, walk)
              : applyOptions(current, answer, walk, tree.isDetail(current));
      List<Long> upcoming = new ArrayList<>();
      if (current.getAnswerType() != SurveyAnswerType.BRAND) {
        for (SurveyOption option : chosenOptions(current, answer)) {
          Long detail = option.getDetailQuestionId();
          if (detail != null
              && !seen.contains(detail)
              && !pending.contains(detail)
              && !upcoming.contains(detail)) {
            upcoming.add(detail);
          }
        }
      }
      if (nextId != null) {
        upcoming.add(nextId);
      }
      for (int i = upcoming.size() - 1; i >= 0; i--) {
        pending.addFirst(upcoming.get(i));
      }
      Long currentId = pending.pollFirst();
      current = currentId == null ? null : tree.byId.get(currentId);
    }
    walk.next = current;
    return walk;
  }

  private Long applyBrand(SurveyQuestion question, SurveyAnswer answer, Walk walk) {
    if (!answer.chosenCodes().isEmpty()) {
      throw new InvalidRequestException("Câu chọn thương hiệu không có mã đáp án");
    }
    if (answer.brandId() != null) {
      boolean offered =
          brandsIn(categoryIds(walk)).stream().anyMatch(b -> b.getId().equals(answer.brandId()));
      if (!offered) {
        throw new InvalidRequestException("Thương hiệu không thuộc các danh mục bạn quan tâm");
      }
      walk.brandId = answer.brandId();
    }
    return question.getNextQuestionId();
  }

  private Long applyOptions(
      SurveyQuestion question, SurveyAnswer answer, Walk walk, boolean detail) {
    List<String> codes = answer.chosenCodes();
    int max = question.getAnswerType() == SurveyAnswerType.SINGLE ? 1 : question.getMaxChoices();
    if (codes.isEmpty() || codes.size() > max) {
      throw new InvalidRequestException(
          max == 1
              ? "Câu " + question.getCode() + " cần chọn đúng 1 đáp án"
              : "Câu " + question.getCode() + " cần chọn từ 1 đến " + max + " đáp án");
    }
    if (new HashSet<>(codes).size() != codes.size()) {
      throw new InvalidRequestException("Đáp án bị chọn trùng");
    }
    Map<String, SurveyOption> options =
        question.getOptions().stream()
            .collect(Collectors.toMap(SurveyOption::getCode, Function.identity()));
    Long nextId = null;
    Set<String> chosenCategories = new LinkedHashSet<>();
    for (int i = 0; i < codes.size(); i++) {
      SurveyOption option = options.get(codes.get(i));
      if (option == null) {
        throw new InvalidRequestException(
            "Đáp án " + codes.get(i) + " không có trong câu " + question.getCode());
      }
      walk.apply(option);
      if (question.getCategoryMode() == SurveyCategoryMode.ADD) {
        walk.addGroup(option.getCategoryNames());
      } else {
        chosenCategories.addAll(option.getCategoryNames());
      }
      if (i == 0) {
        nextId = option.getNextQuestionId();
      }
    }
    if (question.getCategoryMode() == SurveyCategoryMode.NARROW) {
      walk.narrow(chosenCategories, detail);
    }
    return nextId;
  }

  /** Các đáp án đã chọn của câu (đã kiểm hợp lệ ở {@link #applyOptions}), theo thứ tự chọn. */
  private static List<SurveyOption> chosenOptions(SurveyQuestion question, SurveyAnswer answer) {
    Map<String, SurveyOption> options =
        question.getOptions().stream()
            .collect(Collectors.toMap(SurveyOption::getCode, Function.identity()));
    return answer.chosenCodes().stream().map(options::get).toList();
  }

  /** Danh mục của các nhóm loại đồ và dịp đã chọn, bỏ danh mục của giới tính còn lại. */
  private List<Category> categoriesOf(Walk walk) {
    Set<String> names = new LinkedHashSet<>();
    for (Set<String> group : walk.groups) {
      group.stream().filter(walk::fitsGender).forEach(names::add);
    }
    return names.isEmpty() ? List.of() : categoryRepository.findByNameInOrderByIdAsc(names);
  }

  /**
   * Danh mục của hồ sơ khảo sát. Nhóm loại đồ đã thu hẹp theo dịp mà còn ít hơn {@link
   * #RECOMMENDATION_LIMIT} sản phẩm đang bán, còn hàng, trong tầm giá thì dùng lại cả nhóm loại đồ
   * (nếu cả nhóm có nhiều sản phẩm như vậy hơn), để gợi ý không phải lấp bằng món khác loại. Ví dụ
   * phụ kiện cho dịp đi làm chỉ còn danh mục "Gọng kính" với 2 sản phẩm. Loại quần áo khách chọn ở
   * câu chi tiết thì không nới ra loại khác: chọn áo thun trên 1 triệu vẫn gợi ý áo thun, xếp món
   * trong tầm giá lên trước.
   */
  private List<Category> profileCategories(Walk walk, long priceMin, Long priceMax) {
    Set<String> names = new LinkedHashSet<>();
    for (int i = 0; i < walk.groups.size(); i++) {
      Set<String> narrowed = walk.groups.get(i);
      Set<String> whole = walk.wholeGroups.get(i);
      Set<String> chosen = narrowed;
      if (!narrowed.equals(whole)) {
        long narrowedCount = matchingProducts(walk, narrowed, priceMin, priceMax);
        if (narrowedCount < RECOMMENDATION_LIMIT
            && matchingProducts(walk, whole, priceMin, priceMax) > narrowedCount) {
          chosen = whole;
        }
      }
      chosen.stream().filter(walk::fitsGender).forEach(names::add);
    }
    return names.isEmpty() ? List.of() : categoryRepository.findByNameInOrderByIdAsc(names);
  }

  /** Số sản phẩm đang bán, còn hàng, có biến thể trong tầm giá thuộc các danh mục hợp giới tính. */
  private long matchingProducts(Walk walk, Set<String> names, long priceMin, Long priceMax) {
    List<String> fitting = names.stream().filter(walk::fitsGender).toList();
    List<Long> ids =
        fitting.isEmpty()
            ? List.of()
            : categoryRepository.findByNameInOrderByIdAsc(fitting).stream()
                .map(Category::getId)
                .toList();
    if (ids.isEmpty()) {
      return 0;
    }
    return productRepository.count(
        forSale()
            .and(inStock())
            .and(inCategories(ids))
            .and(hasVariantPriceBetween(priceMin, priceMax)));
  }

  private List<Long> categoryIds(Walk walk) {
    return categoriesOf(walk).stream().map(Category::getId).toList();
  }

  private List<Brand> brandsIn(List<Long> categoryIds) {
    return categoryIds.isEmpty()
        ? List.of()
        : brandRepository.findTopInCategories(categoryIds, PageRequest.of(0, BRAND_CHOICE_LIMIT));
  }

  // ---------------------------------------------------------------------------------------------
  // Gợi ý theo hồ sơ khảo sát: dịch vụ học máy xếp hạng, không gọi được thì theo quy tắc
  // ---------------------------------------------------------------------------------------------

  private List<RelatedProductResponse> recommend(Profile profile) {
    List<Long> categoryIds = profile.categories.stream().map(Category::getId).toList();
    Specification<Product> inInterest = forSale().and(inStock()).and(inCategories(categoryIds));
    Picks picks = new Picks(profile.gender);
    Optional<List<MlSuggestion>> suggestions =
        categoryIds.isEmpty() ? Optional.empty() : mlServiceClient.forSurvey(toRequest(profile));
    if (suggestions.isPresent()) {
      picks.addSuggestions(suggestions.get(), profile.purpose == SurveyPurpose.GIFT);
    } else {
      addRulePicks(picks, profile, inInterest);
    }
    picks.add(
        inInterest,
        ProductCatalogService.POPULAR_ORDER,
        REASON_CATEGORY_BEST_SELLER,
        RecommendationSource.POPULAR);
    picks.add(
        forSale().and(inStock()),
        ProductCatalogService.POPULAR_ORDER,
        REASON_BEST_SELLER,
        RecommendationSource.POPULAR);
    return picks.result;
  }

  /** Hồ sơ gửi dịch vụ học máy; tìm quà không cộng điểm theo phong cách của người mua. */
  private static SurveyRequest toRequest(Profile profile) {
    String style = profile.style == ShoppingStyle.GIFT ? null : profile.style.name();
    return new SurveyRequest(
        profile.categories.stream().map(Category::getId).toList(),
        profile.brand == null ? null : profile.brand.getId(),
        profile.priceMin,
        profile.priceMax,
        style,
        profile.minRating == null ? null : profile.minRating.doubleValue(),
        profile.gender == null ? null : profile.gender.name(),
        profile.keywords,
        List.of(),
        RECOMMENDATION_LIMIT);
  }

  /** Các tầng theo quy tắc của từng phong cách, dùng khi không gọi được dịch vụ học máy. */
  private static void addRulePicks(
      Picks picks, Profile profile, Specification<Product> inInterest) {
    Specification<Product> matching =
        inInterest.and(
            hasVariantPriceBetween(
                profile.priceMin > 0 ? profile.priceMin : null, profile.priceMax));
    switch (profile.style) {
      case SAVER -> picks.add(matching, PRICE_ASC_ORDER, REASON_PRICE, RecommendationSource.RULE);
      case BRAND -> {
        if (profile.brand != null) {
          picks.add(
              matching.and(ofBrand(profile.brand.getId())),
              ProductCatalogService.POPULAR_ORDER,
              REASON_FAVORITE_BRAND,
              RecommendationSource.RULE);
        }
        picks.add(
            matching,
            ProductCatalogService.POPULAR_ORDER,
            REASON_FITS_NEEDS,
            RecommendationSource.RULE);
      }
      case QUALITY -> {
        double threshold = profile.minRating == null ? 0 : profile.minRating.doubleValue();
        picks.add(
            matching.and(unratedOrRatingAtLeast(threshold)),
            QUALITY_ORDER,
            null,
            RecommendationSource.RULE);
      }
      case TREND ->
          picks.add(
              matching,
              ProductCatalogService.POPULAR_ORDER,
              REASON_TRENDING,
              RecommendationSource.RULE);
      default -> {
        // GIFT: quà có thương hiệu trước.
        picks.add(
            matching.and(hasBrand()),
            ProductCatalogService.POPULAR_ORDER,
            REASON_GIFT_BRAND,
            RecommendationSource.RULE);
        picks.add(
            matching,
            ProductCatalogService.POPULAR_ORDER,
            REASON_GIFT_FITS,
            RecommendationSource.RULE);
      }
    }
  }

  /** Lý do cho Người cầu toàn: điểm đánh giá nếu có, chưa có thì nói là bán chạy. */
  private static String qualityReason(Product product) {
    Double rating = product.getRatingAverage();
    return rating == null
        ? REASON_CATEGORY_BEST_SELLER
        : "Được đánh giá " + String.valueOf(rating).replace('.', ',') + " sao";
  }

  /**
   * Danh sách gợi ý đang dựng: thêm theo từng tầng đến khi đủ, không lặp sản phẩm, bỏ sản phẩm của
   * giới tính khác giới tính khách chọn.
   */
  private final class Picks {
    /** Số lần đọc thêm tối đa của một tầng khi sản phẩm đọc được bị loại vì khác giới tính. */
    private static final int MAX_ROUNDS = 5;

    private final List<RelatedProductResponse> result = new ArrayList<>();
    private final Set<Long> chosen = new HashSet<>();
    private final Set<Long> rejected = new HashSet<>();
    private final Gender gender;

    Picks(Gender gender) {
      this.gender = gender;
    }

    /**
     * Thêm sản phẩm dịch vụ học máy gợi ý (còn bán, còn hàng) theo đúng thứ tự. Với quà tặng, lý do
     * chung "hợp với sở thích bạn chọn" đổi thành "hợp với người nhận".
     */
    void addSuggestions(List<MlSuggestion> suggestions, boolean gift) {
      Map<Long, ProductCardResponse> cards =
          AvailableProducts.byId(
              productRepository, suggestions.stream().map(MlSuggestion::productId).toList());
      for (MlSuggestion s : suggestions) {
        ProductCardResponse card = cards.get(s.productId());
        if (card != null
            && result.size() < RECOMMENDATION_LIMIT
            && ProductGender.fits(gender, card.categoryName(), card.name())
            && chosen.add(card.id())) {
          String reason =
              gift && ML_REASON_FITS_SURVEY.equals(s.reason()) ? REASON_GIFT_FITS : s.reason();
          result.add(new RelatedProductResponse(card, reason, s.source()));
        }
      }
    }

    /** Thêm sản phẩm thỏa điều kiện theo thứ tự cho trước; lý do null = lý do theo đánh giá. */
    void add(Specification<Product> filter, Sort order, String reason, String source) {
      for (int round = 0; round < MAX_ROUNDS; round++) {
        int missing = RECOMMENDATION_LIMIT - result.size();
        if (missing <= 0) {
          return;
        }
        // Đọc dư để bù sản phẩm bị loại vì khác giới tính.
        int fetch = gender == null ? missing : missing * 3;
        Set<Long> skip = new HashSet<>(chosen);
        skip.addAll(rejected);
        Specification<Product> spec = filter.and(idNotIn(skip));
        List<Product> found =
            order.equals(ProductCatalogService.POPULAR_ORDER)
                ? productRepository.findPopular(spec, fetch)
                : productRepository.findBy(spec, q -> q.sortBy(order).limit(fetch).all());
        for (Product p : found) {
          if (result.size() >= RECOMMENDATION_LIMIT) {
            return;
          }
          if (!ProductGender.fits(gender, p.getCategory().getName(), p.getName())) {
            rejected.add(p.getId());
            continue;
          }
          chosen.add(p.getId());
          result.add(
              new RelatedProductResponse(
                  ProductCardResponse.from(p), reason == null ? qualityReason(p) : reason, source));
        }
        if (found.size() < fetch) {
          return;
        }
      }
    }
  }

  private static SurveyQuestionResponse toResponse(
      SurveyQuestion q, Tree tree, boolean brandStyle) {
    List<SurveyOptionResponse> options =
        q.getOptions().stream()
            .filter(o -> brandStyle || o.getStyle() != ShoppingStyle.BRAND)
            .map(o ->
                new SurveyOptionResponse(
                    o.getCode(),
                    o.getLabel(),
                    tree.codeOf(o),
                    tree.codeOf(o.getDetailQuestionId())))
            .toList();
    return new SurveyQuestionResponse(
        q.getCode(),
        q.getContent(),
        q.getHint(),
        q.getAnswerType(),
        q.getMaxChoices(),
        tree.codeOf(q.getNextQuestionId()),
        options);
  }

  /** Cây câu hỏi đã nạp, tra theo mã và theo id. */
  private static final class Tree {
    private final Map<Long, SurveyQuestion> byId = new LinkedHashMap<>();
    private final Map<String, SurveyQuestion> byCode = new HashMap<>();
    private final Set<Long> detailIds = new HashSet<>();

    Tree(List<SurveyQuestion> questions) {
      for (SurveyQuestion q : questions) {
        byId.put(q.getId(), q);
        byCode.put(q.getCode(), q);
        q.getOptions().stream()
            .map(SurveyOption::getDetailQuestionId)
            .filter(Objects::nonNull)
            .forEach(detailIds::add);
      }
    }

    /** Câu chi tiết của một loại đồ (V17), chỉ hỏi khi khách đã chọn loại đồ đó. */
    boolean isDetail(SurveyQuestion question) {
      return detailIds.contains(question.getId());
    }

    String codeOf(SurveyOption option) {
      return codeOf(option.getNextQuestionId());
    }

    String codeOf(Long questionId) {
      SurveyQuestion q = questionId == null ? null : byId.get(questionId);
      return q == null ? null : q.getCode();
    }
  }

  /** Thông tin gộp được khi đi qua cây câu hỏi. */
  private static final class Walk {
    private SurveyPurpose purpose;
    private Gender gender;
    private ShoppingStyle style;

    /** Các nhóm danh mục: mỗi loại đồ đã chọn 1 nhóm, hoặc 1 nhóm theo dịp nếu chưa chọn loại. */
    private final List<Set<String>> groups = new ArrayList<>();

    /**
     * Các nhóm như lúc khách chọn loại đồ và loại chi tiết, trước khi thu hẹp theo dịp; cùng thứ tự
     * với groups.
     */
    private final List<Set<String>> wholeGroups = new ArrayList<>();

    private final Set<String> keywords = new LinkedHashSet<>();
    private Long priceMin;
    private Long priceMax;
    private Boolean priceFlexible;
    private Long brandId;
    private BrandLoyalty brandLoyalty;
    private BigDecimal minRating;
    private SurveyQuestion next;

    void apply(SurveyOption option) {
      if (option.getPurpose() != null) {
        purpose = option.getPurpose();
      }
      if (option.getGender() != null) {
        gender = option.getGender();
      }
      if (option.getStyle() != null) {
        style = option.getStyle();
      }
      if (option.getKeywords() != null) {
        keywords.addAll(List.of(option.getKeywords().trim().split("\\s+")));
      }
      if (option.getPriceMin() != null || option.getPriceMax() != null) {
        priceMin = option.getPriceMin();
        priceMax = option.getPriceMax();
      }
      if (option.getPriceFlexible() != null) {
        priceFlexible = option.getPriceFlexible();
      }
      if (option.getBrandLoyalty() != null) {
        brandLoyalty = option.getBrandLoyalty();
      }
      if (option.getMinRating() != null) {
        minRating = option.getMinRating();
      }
    }

    /** Thêm 1 nhóm danh mục (câu ADD); đáp án không có danh mục nào thì không thêm. */
    void addGroup(Set<String> names) {
      if (!names.isEmpty()) {
        groups.add(new LinkedHashSet<>(names.stream().sorted().toList()));
        wholeGroups.add(new LinkedHashSet<>(names.stream().sorted().toList()));
      }
    }

    /**
     * Thu hẹp theo các danh mục của dịp đã chọn (câu NARROW): mỗi nhóm chỉ giữ danh mục hợp dịp,
     * nhóm không còn danh mục hợp dịp và hợp giới tính thì giữ nguyên, để loại đồ khách đã chọn
     * không bị mất. Chưa có nhóm nào (khách chưa chọn loại đồ) thì các danh mục này là 1 nhóm mới.
     *
     * @param names danh mục của các đáp án đã chọn
     * @param detail câu chi tiết của loại đồ: khách nói rõ loại cần tìm, nên nhóm gốc cũng thu hẹp
     */
    void narrow(Set<String> names, boolean detail) {
      if (groups.isEmpty()) {
        addGroup(names);
        return;
      }
      for (int i = 0; i < groups.size(); i++) {
        Set<String> kept = new LinkedHashSet<>(groups.get(i));
        kept.retainAll(names);
        if (kept.stream().anyMatch(this::fitsGender)) {
          groups.get(i).retainAll(kept);
          if (detail) {
            wholeGroups.get(i).retainAll(kept);
          }
        }
      }
    }

    /** Danh mục dùng chung hoặc đúng giới tính đã chọn ở câu đầu (đồ nam / đồ nữ). */
    boolean fitsGender(String categoryName) {
      return !((gender == Gender.MALE && categoryName.endsWith(FEMALE_SUFFIX))
          || (gender == Gender.FEMALE && categoryName.endsWith(MALE_SUFFIX)));
    }
  }

  /** Hồ sơ mua sắm của một lần làm hết khảo sát. */
  private record Profile(
      SurveyPurpose purpose,
      Gender gender,
      ShoppingStyle style,
      List<Category> categories,
      Brand brand,
      BrandLoyalty brandLoyalty,
      long priceMin,
      Long priceMax,
      BigDecimal minRating,
      String keywords) {

    SurveyProfileResponse toResponse() {
      return new SurveyProfileResponse(
          purpose,
          style,
          style.displayName(),
          summary(),
          categories.stream().map(CategoryResponse::from).toList(),
          BrandResponse.from(brand),
          brandLoyalty,
          priceMin,
          priceMax,
          minRating);
    }

    private String summary() {
      String head = "Bạn là " + style.displayName() + ": ";
      return switch (style) {
        case SAVER -> head + "ưu tiên món đáng tiền" + pricePhrase() + ".";
        case BRAND ->
            brand == null
                ? head + "ưu tiên sản phẩm có thương hiệu" + pricePhrase() + "."
                : head
                    + "ưu tiên "
                    + brand.getName()
                    + (brandLoyalty == BrandLoyalty.OPEN ? " và sẵn sàng thử thương hiệu mới" : "")
                    + pricePhrase()
                    + ".";
        case QUALITY ->
            head
                + "ưu tiên món bền, "
                + (minRating == null
                    ? "chất lượng tốt"
                    : "được đánh giá từ "
                        + minRating.stripTrailingZeros().toPlainString().replace('.', ',')
                        + " sao")
                + pricePhrase()
                + ".";
        case TREND -> head + "ưu tiên món đang được nhiều người mua" + pricePhrase() + ".";
        case GIFT -> "Bạn đang tìm quà: ưu tiên món có thương hiệu, dễ tặng" + pricePhrase() + ".";
      };
    }

    private String pricePhrase() {
      if (priceMin <= 0 && priceMax == null) {
        return "";
      }
      if (priceMin <= 0) {
        return ", giá dưới " + vnd(priceMax);
      }
      if (priceMax == null) {
        return ", giá từ " + vnd(priceMin) + " trở lên";
      }
      return ", giá từ " + vnd(priceMin) + " đến " + vnd(priceMax);
    }

    private static String vnd(long amount) {
      NumberFormat format = NumberFormat.getIntegerInstance(Locale.forLanguageTag("vi-VN"));
      return format.format(amount) + "đ";
    }
  }
}
