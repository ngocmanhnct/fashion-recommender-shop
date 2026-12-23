import { z } from 'zod';
import { type MlSuggestion, mlServiceClient } from '../../clients/ml-service.client.js';
import { nextId } from '../../core/db/counters.js';
import { withTransaction } from '../../core/db/transaction.js';
import { InvalidRequestError, NotFoundError } from '../../core/http/errors.js';
import { nonBlank } from '../../core/http/schemas.js';
import { now } from '../../core/time/clock.js';
import { accountRepository } from '../auth/account.repository.js';
import type { Brand, Category, Product } from '../catalog/catalog.model.js';
import {
  type ProductFilter,
  type ProductSortSpec,
  productRepository,
  taxonomyRepository,
} from '../catalog/catalog.repository.js';
import {
  availableCards,
  FOR_SALE_IN_STOCK,
  POPULAR_ORDER,
  type RelatedProduct,
  toCards,
} from '../catalog/catalog.service.js';
import { toBrandResponse, toCategoryResponse } from '../catalog/product.mapper.js';
import { requestRecompute, STRONG_ACTION_DELAY_MS } from '../recompute/recompute.service.js';
import { money } from '../voucher/voucher.service.js';
import { fitsGender } from './product-gender.js';
import {
  type BrandLoyalty,
  type Purpose,
  type ShoppingStyle,
  type SurveyAnswer,
  type SurveyGender,
  type SurveyOption,
  type SurveyQuestion,
  SurveyQuestionModel,
  type SurveyResult,
  SurveyResultModel,
  UserPreferenceModel,
} from './survey.model.js';
import { seedSurveyTree } from './survey-seed.js';

export const START_QUESTION = 'Q1';
export const RECOMMENDATION_LIMIT = 8;
export const MAX_ANSWERS = 12;
export const BRAND_CHOICE_LIMIT = 15;
/** Số thương hiệu tối thiểu để khảo sát hỏi phong cách "theo thương hiệu" (BR-41). */
const MIN_BRANDS_FOR_BRAND_STYLE = 2;

const REASON_PRICE = 'Giá tốt trong tầm giá bạn chọn';
const REASON_FAVORITE_BRAND = 'Thương hiệu bạn tin dùng';
const REASON_FITS_NEEDS = 'Hợp với nhu cầu của bạn';
const REASON_TRENDING = 'Đang bán chạy trong danh mục bạn quan tâm';
const REASON_GIFT_BRAND = 'Món quà có thương hiệu, dễ tặng';
const REASON_GIFT_FITS = 'Hợp với người nhận';
const REASON_CATEGORY_BEST_SELLER = 'Bán chạy trong danh mục bạn quan tâm';
const REASON_BEST_SELLER = 'Sản phẩm bán chạy';
/** Lý do chung ml-service trả khi không có điểm cộng theo phong cách. */
const ML_REASON_FITS_SURVEY = 'Hợp với sở thích bạn chọn trong khảo sát';

const PRICE_ASC_ORDER: ProductSortSpec = { minPrice: 1, _id: 1 };
const QUALITY_ORDER: ProductSortSpec = {
  ratingAverage: -1,
  soldCount: -1,
  categoryRank: 1,
  _id: 1,
};

export const STYLE_NAMES: Record<ShoppingStyle, string> = {
  SAVER: 'Người mua tiết kiệm',
  BRAND: 'Tín đồ thương hiệu',
  QUALITY: 'Người cầu toàn',
  TREND: 'Người theo xu hướng',
  GIFT: 'Người tặng quà',
};

const answerSchema = z.object(
  {
    questionCode: nonBlank('Thiếu mã câu hỏi').refine((v) => v.length <= 10, {
      message: 'Mã câu hỏi không hợp lệ',
    }),
    optionCodes: z
      .array(nonBlank('Mã đáp án không được để trống'))
      .max(10, { message: 'Chọn quá nhiều đáp án' })
      .nullish(),
    brandId: z.number().int().nullish(),
  },
  { error: 'Câu trả lời không được để trống' }
);

export const answersSchema = z.object({
  answers: z
    .array(answerSchema, { error: 'Danh sách câu trả lời không được để trống' })
    .max(MAX_ANSWERS, { message: 'Quá nhiều câu trả lời' }),
});

type AnswerInput = z.infer<typeof answerSchema>;

/** Câu trả lời lưu lại đúng như khách gửi (trường thiếu thành null). */
const toAnswer = (a: AnswerInput): SurveyAnswer => ({
  questionCode: a.questionCode,
  optionCodes: a.optionCodes ?? null,
  brandId: a.brandId ?? null,
});

// ---------------------------------------------------------------------------------------------
// Cây câu hỏi
// ---------------------------------------------------------------------------------------------

class Tree {
  readonly byId = new Map<number, SurveyQuestion>();
  readonly byCode = new Map<string, SurveyQuestion>();
  /** Câu chi tiết của một loại đồ, chỉ hỏi khi khách đã chọn loại đồ đó. */
  readonly detailIds = new Set<number>();

  constructor(questions: SurveyQuestion[]) {
    for (const q of questions) {
      this.byId.set(q._id, q);
      this.byCode.set(q.code, q);
      for (const o of q.options) {
        if (o.detailQuestionId !== null) this.detailIds.add(o.detailQuestionId);
      }
    }
  }

  codeOf(questionId: number | null): string | null {
    return questionId === null ? null : (this.byId.get(questionId)?.code ?? null);
  }
}

async function loadTree(): Promise<Tree> {
  const read = () => SurveyQuestionModel.find().sort({ _id: 1 }).lean<SurveyQuestion[]>();
  let questions = await read();
  if (questions.length === 0) {
    await seedSurveyTree();
    questions = await read();
  }
  return new Tree(questions);
}

/** Thông tin gộp được khi đi qua cây câu hỏi. */
class Walk {
  purpose: Purpose | null = null;
  gender: SurveyGender | null = null;
  style: Exclude<ShoppingStyle, 'GIFT'> | null = null;
  /** Mỗi loại đồ đã chọn 1 nhóm danh mục, hoặc 1 nhóm theo dịp nếu chưa chọn loại. */
  readonly groups: Set<string>[] = [];
  /** Các nhóm như lúc khách chọn loại đồ và loại chi tiết, trước khi thu hẹp theo dịp. */
  readonly wholeGroups: Set<string>[] = [];
  readonly keywords = new Set<string>();
  priceMin: number | null = null;
  priceMax: number | null = null;
  priceFlexible: boolean | null = null;
  brandId: number | null = null;
  brandLoyalty: BrandLoyalty | null = null;
  minRating: number | null = null;
  next: SurveyQuestion | null = null;

  apply(o: SurveyOption): void {
    if (o.purpose) this.purpose = o.purpose;
    if (o.gender) this.gender = o.gender;
    if (o.style) this.style = o.style;
    if (o.keywords)
      o.keywords
        .trim()
        .split(/\s+/)
        .forEach((k) => this.keywords.add(k));
    if (o.priceMin !== null || o.priceMax !== null) {
      this.priceMin = o.priceMin;
      this.priceMax = o.priceMax;
    }
    if (o.priceFlexible !== null) this.priceFlexible = o.priceFlexible;
    if (o.brandLoyalty) this.brandLoyalty = o.brandLoyalty;
    if (o.minRating !== null) this.minRating = o.minRating;
  }

  /** Thêm 1 nhóm danh mục (câu ADD); đáp án không có danh mục thì không thêm. */
  addGroup(names: Iterable<string>): void {
    const sorted = [...names].sort();
    if (sorted.length > 0) {
      this.groups.push(new Set(sorted));
      this.wholeGroups.push(new Set(sorted));
    }
  }

  /**
   * Thu hẹp theo danh mục của dịp đã chọn (câu NARROW): nhóm không còn danh mục hợp dịp và hợp giới
   * tính thì giữ nguyên. Chưa có nhóm nào thì các danh mục này là 1 nhóm mới. Câu chi tiết của loại
   * đồ (detail): khách nói rõ loại cần tìm, nên nhóm gốc cũng thu hẹp.
   */
  narrow(names: Set<string>, detail: boolean): void {
    if (this.groups.length === 0) {
      this.addGroup(names);
      return;
    }
    const keepOnly = (group: Set<string>, kept: Set<string>) => {
      for (const n of [...group]) if (!kept.has(n)) group.delete(n);
    };
    this.groups.forEach((group, i) => {
      const kept = new Set([...group].filter((n) => names.has(n)));
      if ([...kept].some((n) => this.fitsGender(n))) {
        keepOnly(group, kept);
        if (detail) keepOnly(this.wholeGroups[i], kept);
      }
    });
  }

  /** Danh mục dùng chung hoặc đúng giới tính đã chọn (đồ nam / đồ nữ). */
  fitsGender(categoryName: string): boolean {
    return !(
      (this.gender === 'MALE' && categoryName.endsWith(' nữ')) ||
      (this.gender === 'FEMALE' && categoryName.endsWith(' nam'))
    );
  }
}

const sameSet = (a: Set<string>, b: Set<string>) =>
  a.size === b.size && [...a].every((x) => b.has(x));

/** Danh mục của các nhóm đã chọn, bỏ danh mục của giới tính còn lại. */
async function categoriesOf(walk: Walk): Promise<Category[]> {
  const names = new Set<string>();
  for (const group of walk.groups) for (const n of group) if (walk.fitsGender(n)) names.add(n);
  return taxonomyRepository.categoriesByNames([...names]);
}

/** Sản phẩm đang bán, còn hàng, có biến thể trong tầm giá. */
function priceFilter(min: number | null, max: number | null): ProductFilter {
  if (min === null && max === null) return {};
  const range: Record<string, number> = {};
  if (min !== null) range.$gte = min;
  if (max !== null) range.$lte = max;
  return { variantPrices: { $elemMatch: range } };
}

async function matchingProducts(
  walk: Walk,
  names: Set<string>,
  priceMin: number,
  priceMax: number | null
): Promise<number> {
  const fitting = [...names].filter((n) => walk.fitsGender(n));
  const ids = (await taxonomyRepository.categoriesByNames(fitting)).map((c) => c._id);
  if (ids.length === 0) return 0;
  return productRepository.countWhere({
    ...FOR_SALE_IN_STOCK,
    categoryId: { $in: ids },
    ...priceFilter(priceMin, priceMax),
  });
}

/**
 * Danh mục của hồ sơ: nhóm đã thu hẹp theo dịp mà còn ít hơn 8 sản phẩm hợp tầm giá thì dùng lại cả
 * nhóm loại đồ (nếu cả nhóm có nhiều hơn), để gợi ý không phải lấp bằng món khác loại. Loại quần áo
 * khách chọn ở câu chi tiết thì không nới ra loại khác.
 */
async function profileCategories(
  walk: Walk,
  priceMin: number,
  priceMax: number | null
): Promise<Category[]> {
  const names = new Set<string>();
  for (let i = 0; i < walk.groups.length; i++) {
    const narrowed = walk.groups[i];
    const whole = walk.wholeGroups[i];
    let chosen = narrowed;
    if (!sameSet(narrowed, whole)) {
      const narrowedCount = await matchingProducts(walk, narrowed, priceMin, priceMax);
      if (
        narrowedCount < RECOMMENDATION_LIMIT &&
        (await matchingProducts(walk, whole, priceMin, priceMax)) > narrowedCount
      ) {
        chosen = whole;
      }
    }
    for (const n of chosen) if (walk.fitsGender(n)) names.add(n);
  }
  return taxonomyRepository.categoriesByNames([...names]);
}

/** Thương hiệu có nhiều sản phẩm đang bán nhất trong các danh mục, tối đa 15. */
async function brandsIn(categoryIds: number[]): Promise<Brand[]> {
  if (categoryIds.length === 0) return [];
  const counts = await productRepository.aggregate<{ _id: number; n: number }>([
    { $match: { categoryId: { $in: categoryIds }, deletedAt: null, brandId: { $ne: null } } },
    { $group: { _id: '$brandId', n: { $sum: 1 } } },
  ]);
  const brands = await taxonomyRepository.brandsByIds(counts.map((c) => c._id));
  const collator = new Intl.Collator('vi', { sensitivity: 'base' });
  return counts
    .filter((c) => brands.has(c._id))
    .sort((a, b) => b.n - a.n || collator.compare(brands.get(a._id)!.name, brands.get(b._id)!.name))
    .slice(0, BRAND_CHOICE_LIMIT)
    .map((c) => brands.get(c._id)!);
}

/**
 * Đi cây từ câu đầu tiên theo các câu trả lời, gộp thông tin của từng đáp án. Câu chi tiết của các
 * đáp án đã chọn được hỏi ngay sau câu hiện tại, theo thứ tự chọn, mỗi câu tối đa 1 lần, rồi mới tới
 * câu tiếp theo.
 */
async function walk(tree: Tree, answers: SurveyAnswer[]): Promise<Walk> {
  const w = new Walk();
  let current = tree.byCode.get(START_QUESTION) ?? null;
  const pending: number[] = [];
  const seen = new Set<number>();
  for (const answer of answers) {
    if (!current) throw new InvalidRequestError('Khảo sát đã kết thúc nhưng vẫn còn câu trả lời');
    if (current.code !== answer.questionCode) {
      throw new InvalidRequestError(
        `Câu trả lời không đúng thứ tự, cần trả lời câu ${current.code}`
      );
    }
    seen.add(current._id);
    const nextId =
      current.answerType === 'BRAND'
        ? await applyBrand(current, answer, w)
        : applyOptions(current, answer, w, tree.detailIds.has(current._id));
    const upcoming: number[] = [];
    for (const code of answer.optionCodes ?? []) {
      const detail = current.options.find((o) => o.code === code)?.detailQuestionId ?? null;
      if (detail !== null && ![...seen, ...pending, ...upcoming].includes(detail)) {
        upcoming.push(detail);
      }
    }
    if (nextId !== null) upcoming.push(nextId);
    pending.unshift(...upcoming);
    const currentId = pending.shift();
    current = currentId === undefined ? null : (tree.byId.get(currentId) ?? null);
  }
  w.next = current;
  return w;
}

async function applyBrand(q: SurveyQuestion, answer: SurveyAnswer, w: Walk) {
  if ((answer.optionCodes ?? []).length > 0) {
    throw new InvalidRequestError('Câu chọn thương hiệu không có mã đáp án');
  }
  if (answer.brandId !== null) {
    const offered = (await brandsIn((await categoriesOf(w)).map((c) => c._id))).some(
      (b) => b._id === answer.brandId
    );
    if (!offered)
      throw new InvalidRequestError('Thương hiệu không thuộc các danh mục bạn quan tâm');
    w.brandId = answer.brandId;
  }
  return q.nextQuestionId;
}

function applyOptions(
  q: SurveyQuestion,
  answer: SurveyAnswer,
  w: Walk,
  detail: boolean
): number | null {
  const codes = answer.optionCodes ?? [];
  const max = q.answerType === 'SINGLE' ? 1 : q.maxChoices;
  if (codes.length === 0 || codes.length > max) {
    throw new InvalidRequestError(
      max === 1
        ? `Câu ${q.code} cần chọn đúng 1 đáp án`
        : `Câu ${q.code} cần chọn từ 1 đến ${max} đáp án`
    );
  }
  if (new Set(codes).size !== codes.length) throw new InvalidRequestError('Đáp án bị chọn trùng');
  const options = new Map(q.options.map((o) => [o.code, o]));
  let nextId: number | null = null;
  const chosenCategories = new Set<string>();
  codes.forEach((code, i) => {
    const option = options.get(code);
    if (!option) throw new InvalidRequestError(`Đáp án ${code} không có trong câu ${q.code}`);
    w.apply(option);
    if (q.categoryMode === 'ADD') w.addGroup(option.categories);
    else option.categories.forEach((c) => chosenCategories.add(c));
    if (i === 0) nextId = option.nextQuestionId;
  });
  if (q.categoryMode === 'NARROW') w.narrow(chosenCategories, detail);
  return nextId;
}

// ---------------------------------------------------------------------------------------------
// Hồ sơ mua sắm
// ---------------------------------------------------------------------------------------------

interface Profile {
  purpose: Purpose;
  gender: SurveyGender | null;
  style: ShoppingStyle;
  categories: Category[];
  brand: Brand | null;
  brandLoyalty: BrandLoyalty | null;
  priceMin: number;
  priceMax: number | null;
  minRating: number | null;
  keywords: string | null;
}

async function completedProfile(answers: SurveyAnswer[]): Promise<Profile> {
  const w = await walk(await loadTree(), answers);
  if (answers.length === 0 || w.next !== null) {
    throw new InvalidRequestError('Bạn chưa trả lời hết khảo sát');
  }
  let brand: Brand | null = null;
  if (w.brandId !== null) {
    brand = (await taxonomyRepository.findBrand(w.brandId)) ?? null;
    if (!brand) throw new InvalidRequestError('Không tìm thấy thương hiệu');
  }
  const priceMin = w.priceMin ?? 0;
  let priceMax = w.priceMax;
  if (priceMax !== null && w.priceFlexible === true) priceMax = Math.floor((priceMax * 13) / 10);
  const categories = await profileCategories(w, priceMin, priceMax);
  const style: ShoppingStyle = w.purpose === 'GIFT' ? 'GIFT' : w.style!;
  return {
    purpose: w.purpose!,
    gender: w.gender,
    style,
    categories,
    brand,
    brandLoyalty: w.brandLoyalty,
    priceMin,
    priceMax,
    minRating: w.minRating,
    keywords: w.keywords.size === 0 ? null : [...w.keywords].join(' '),
  };
}

function pricePhrase(p: Profile): string {
  if (p.priceMin <= 0 && p.priceMax === null) return '';
  if (p.priceMin <= 0) return `, giá dưới ${money(p.priceMax!)}đ`;
  if (p.priceMax === null) return `, giá từ ${money(p.priceMin)}đ trở lên`;
  return `, giá từ ${money(p.priceMin)}đ đến ${money(p.priceMax)}đ`;
}

function summary(p: Profile): string {
  const head = `Bạn là ${STYLE_NAMES[p.style]}: `;
  const price = pricePhrase(p);
  switch (p.style) {
    case 'SAVER':
      return `${head}ưu tiên món đáng tiền${price}.`;
    case 'BRAND':
      return p.brand === null
        ? `${head}ưu tiên sản phẩm có thương hiệu${price}.`
        : `${head}ưu tiên ${p.brand.name}${
            p.brandLoyalty === 'OPEN' ? ' và sẵn sàng thử thương hiệu mới' : ''
          }${price}.`;
    case 'QUALITY':
      return `${head}ưu tiên món bền, ${
        p.minRating === null
          ? 'chất lượng tốt'
          : `được đánh giá từ ${String(p.minRating).replace('.', ',')} sao`
      }${price}.`;
    case 'TREND':
      return `${head}ưu tiên món đang được nhiều người mua${price}.`;
    case 'GIFT':
      return `Bạn đang tìm quà: ưu tiên món có thương hiệu, dễ tặng${price}.`;
  }
}

function toProfileResponse(p: Profile) {
  return {
    purpose: p.purpose,
    style: p.style,
    styleName: STYLE_NAMES[p.style],
    summary: summary(p),
    categories: p.categories.map(toCategoryResponse),
    brand: toBrandResponse(p.brand),
    brandLoyalty: p.brandLoyalty,
    priceMin: p.priceMin,
    priceMax: p.priceMax,
    minRating: p.minRating,
  };
}

// ---------------------------------------------------------------------------------------------
// Gợi ý theo hồ sơ: ml-service xếp hạng, không gọi được thì theo quy tắc của từng phong cách
// ---------------------------------------------------------------------------------------------

/** Số Double của Java in kèm ".0" khi là số nguyên (vd 4.0), giữ đúng chữ của bản cũ. */
const javaDouble = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

const qualityReason = (p: Product) =>
  p.ratingAverage === null
    ? REASON_CATEGORY_BEST_SELLER
    : `Được đánh giá ${javaDouble(p.ratingAverage).replace('.', ',')} sao`;

/** Danh sách gợi ý đang dựng: thêm từng tầng đến khi đủ, không lặp, bỏ đồ của giới tính khác. */
class Picks {
  private static readonly MAX_ROUNDS = 5;
  readonly result: RelatedProduct[] = [];
  private readonly chosen = new Set<number>();
  private readonly rejected = new Set<number>();

  constructor(private readonly gender: SurveyGender | null) {}

  async addSuggestions(suggestions: MlSuggestion[], gift: boolean): Promise<void> {
    const cards = await availableCards(suggestions.map((s) => s.productId));
    for (const s of suggestions) {
      const card = cards.get(s.productId);
      if (
        card &&
        this.result.length < RECOMMENDATION_LIMIT &&
        fitsGender(this.gender, card.categoryName, card.name) &&
        !this.chosen.has(card.id)
      ) {
        this.chosen.add(card.id);
        const reason = gift && s.reason === ML_REASON_FITS_SURVEY ? REASON_GIFT_FITS : s.reason;
        this.result.push({ product: card, reason, source: s.source });
      }
    }
  }

  /** Thêm sản phẩm thỏa điều kiện theo thứ tự; lý do null = lý do theo điểm đánh giá. */
  async add(
    filter: ProductFilter,
    order: ProductSortSpec,
    reason: string | null,
    source: string
  ): Promise<void> {
    for (let round = 0; round < Picks.MAX_ROUNDS; round++) {
      const missing = RECOMMENDATION_LIMIT - this.result.length;
      if (missing <= 0) return;
      // Đọc dư để bù sản phẩm bị loại vì khác giới tính.
      const fetch = this.gender === null ? missing : missing * 3;
      const skip = [...this.chosen, ...this.rejected];
      const query: ProductFilter = skip.length
        ? { $and: [filter, { _id: { $nin: skip } }] }
        : filter;
      const found = await productRepository.find(query, order, fetch);
      const cards = await toCards(found);
      for (let i = 0; i < found.length; i++) {
        if (this.result.length >= RECOMMENDATION_LIMIT) return;
        const p = found[i];
        const card = cards[i];
        if (!fitsGender(this.gender, card.categoryName, p.name)) {
          this.rejected.add(p._id);
          continue;
        }
        this.chosen.add(p._id);
        this.result.push({ product: card, reason: reason ?? qualityReason(p), source });
      }
      if (found.length < fetch) return;
    }
  }
}

async function addRulePicks(picks: Picks, p: Profile, inInterest: ProductFilter): Promise<void> {
  const matching: ProductFilter = {
    $and: [inInterest, priceFilter(p.priceMin > 0 ? p.priceMin : null, p.priceMax)],
  };
  switch (p.style) {
    case 'SAVER':
      await picks.add(matching, PRICE_ASC_ORDER, REASON_PRICE, 'RULE');
      return;
    case 'BRAND':
      if (p.brand !== null) {
        await picks.add(
          { $and: [matching, { brandId: p.brand._id }] },
          POPULAR_ORDER,
          REASON_FAVORITE_BRAND,
          'RULE'
        );
      }
      await picks.add(matching, POPULAR_ORDER, REASON_FITS_NEEDS, 'RULE');
      return;
    case 'QUALITY': {
      const threshold = p.minRating ?? 0;
      await picks.add(
        {
          $and: [
            matching,
            { $or: [{ ratingAverage: null }, { ratingAverage: { $gte: threshold } }] },
          ],
        },
        QUALITY_ORDER,
        null,
        'RULE'
      );
      return;
    }
    case 'TREND':
      await picks.add(matching, POPULAR_ORDER, REASON_TRENDING, 'RULE');
      return;
    case 'GIFT':
      await picks.add(
        { $and: [matching, { brandId: { $ne: null } }] },
        POPULAR_ORDER,
        REASON_GIFT_BRAND,
        'RULE'
      );
      await picks.add(matching, POPULAR_ORDER, REASON_GIFT_FITS, 'RULE');
  }
}

async function recommend(p: Profile): Promise<RelatedProduct[]> {
  const categoryIds = p.categories.map((c) => c._id);
  const inInterest: ProductFilter = { ...FOR_SALE_IN_STOCK, categoryId: { $in: categoryIds } };
  const picks = new Picks(p.gender);
  const suggestions =
    categoryIds.length === 0
      ? null
      : await mlServiceClient.forSurvey({
          categoryIds,
          brandId: p.brand?._id ?? null,
          priceMin: p.priceMin,
          priceMax: p.priceMax,
          style: p.style === 'GIFT' ? null : p.style,
          minRating: p.minRating,
          gender: p.gender,
          keywords: p.keywords,
          excludeProductIds: [],
          limit: RECOMMENDATION_LIMIT,
        });
  if (suggestions) await picks.addSuggestions(suggestions, p.purpose === 'GIFT');
  else await addRulePicks(picks, p, inInterest);
  await picks.add(inInterest, POPULAR_ORDER, REASON_CATEGORY_BEST_SELLER, 'POPULAR');
  await picks.add(FOR_SALE_IN_STOCK, POPULAR_ORDER, REASON_BEST_SELLER, 'POPULAR');
  return picks.result;
}

// ---------------------------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------------------------

async function toMine(result: SurveyResult) {
  if (result.status !== 'COMPLETED' || !result.answers) {
    return { status: result.status, answers: [], profile: null };
  }
  let profile = null;
  try {
    profile = toProfileResponse(await completedProfile(result.answers));
  } catch (err) {
    // Cây câu hỏi đã đổi sau lần làm khảo sát: còn trạng thái, khách có thể làm lại.
    if (!(err instanceof InvalidRequestError)) throw err;
  }
  return { status: result.status, answers: result.answers, profile };
}

async function lockAccount(accountId: number): Promise<void> {
  if (!(await accountRepository.lock(accountId)))
    throw new NotFoundError('Không tìm thấy tài khoản');
}

/** Khảo sát lần đầu rẽ nhánh theo phong cách mua sắm (US-23; BR-37, BR-38, BR-41, BR-42). */
export const surveyService = {
  /**
   * Toàn bộ cây câu hỏi để client hiển thị và rẽ nhánh. Cửa hàng có dưới 2 thương hiệu thì ẩn đáp án
   * phong cách "Thương hiệu"; câu trả lời cũ đi qua nhánh này vẫn hợp lệ.
   */
  async getSurvey() {
    const tree = await loadTree();
    const brands = await productRepository.distinctBrandIds();
    const brandStyle = brands.length >= MIN_BRANDS_FOR_BRAND_STYLE;
    const questions = [...tree.byId.values()].map((q) => ({
      code: q.code,
      content: q.content,
      hint: q.hint,
      answerType: q.answerType,
      maxChoices: q.maxChoices,
      nextQuestionCode: tree.codeOf(q.nextQuestionId),
      options: q.options
        .filter((o) => brandStyle || o.style !== 'BRAND')
        .map((o) => ({
          code: o.code,
          label: o.label,
          nextQuestionCode: tree.codeOf(o.nextQuestionId),
          detailQuestionCode: tree.codeOf(o.detailQuestionId),
        })),
    }));
    return { startQuestionCode: START_QUESTION, questions };
  },

  /** Thương hiệu cho câu chọn thương hiệu, theo các danh mục suy ra từ câu đã trả lời. */
  async brandChoices(input: AnswerInput[]) {
    const w = await walk(await loadTree(), input.map(toAnswer));
    if (!w.next || w.next.answerType !== 'BRAND') {
      throw new InvalidRequestError('Câu tiếp theo không phải câu chọn thương hiệu');
    }
    return (await brandsIn((await categoriesOf(w)).map((c) => c._id))).map(toBrandResponse);
  },

  /** Hồ sơ và gợi ý từ câu trả lời, không lưu gì. */
  async evaluate(input: AnswerInput[]) {
    const profile = await completedProfile(input.map(toAnswer));
    return { profile: toProfileResponse(profile), products: await recommend(profile) };
  },

  async getMine(accountId: number) {
    const result = await SurveyResultModel.findById(accountId).lean<SurveyResult>();
    return result ? toMine(result) : { status: 'NONE', answers: [], profile: null };
  },

  /** Lưu khảo sát nhánh mua cho bản thân: ghi đè sở thích cũ, yêu cầu tính lại gợi ý (BR-20). */
  saveMine(accountId: number, input: AnswerInput[]) {
    const answers = input.map(toAnswer);
    return withTransaction(async () => {
      await lockAccount(accountId);
      const profile = await completedProfile(answers);
      if (profile.purpose === 'GIFT') {
        throw new InvalidRequestError(
          'Kết quả tìm quà tặng chỉ dùng để gợi ý, không lưu vào sở thích của bạn'
        );
      }
      const at = now();
      await UserPreferenceModel.deleteMany({ accountId });
      if (profile.categories.length > 0) {
        const first = await nextId('user_preference', profile.categories.length);
        await UserPreferenceModel.insertMany(
          profile.categories.map((c, i) => ({
            _id: first + i,
            accountId,
            categoryId: c._id,
            brandId: profile.brand?._id ?? null,
            priceMin: profile.priceMin,
            priceMax: profile.priceMax,
            createdAt: at,
            updatedAt: at,
          }))
        );
      }
      await SurveyResultModel.updateOne(
        { _id: accountId },
        {
          $set: {
            status: 'COMPLETED',
            gender: profile.gender,
            style: profile.style,
            brandLoyalty: profile.brandLoyalty,
            minRating: profile.minRating,
            keywords: profile.keywords,
            answers,
            updatedAt: at,
          },
          $setOnInsert: { createdAt: at },
        },
        { upsert: true }
      );
      requestRecompute(accountId, 'RECOMMENDATION', STRONG_ACTION_DELAY_MS);
      return { status: 'COMPLETED', answers, profile: toProfileResponse(profile) };
    });
  },

  /** Ghi nhận khách bỏ qua khảo sát; đã làm rồi thì giữ nguyên kết quả. */
  skipMine(accountId: number) {
    return withTransaction(async () => {
      await lockAccount(accountId);
      let result = await SurveyResultModel.findById(accountId).lean<SurveyResult>();
      if (!result) {
        const at = now();
        result = (
          await SurveyResultModel.create({
            _id: accountId,
            status: 'SKIPPED',
            answers: null,
            createdAt: at,
            updatedAt: at,
          })
        ).toObject();
      }
      return toMine(result);
    });
  },
};
