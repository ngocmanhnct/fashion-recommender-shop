import mongoose, { Schema } from 'mongoose';

export type AnswerType = 'SINGLE' | 'MULTIPLE' | 'BRAND';
export type CategoryMode = 'ADD' | 'NARROW';
export type Purpose = 'SELF' | 'GIFT';
export type SurveyGender = 'MALE' | 'FEMALE';
export type ShoppingStyle = 'SAVER' | 'BRAND' | 'QUALITY' | 'TREND' | 'GIFT';
export type BrandLoyalty = 'STRONG' | 'OPEN';

/** 1 đáp án của câu hỏi khảo sát; danh mục nối theo tên. */
export interface SurveyOption {
  id: number;
  code: string;
  label: string;
  displayOrder: number;
  nextQuestionId: number | null;
  /** Câu chi tiết hỏi ngay sau câu này khi chọn đáp án, null nếu không có. */
  detailQuestionId: number | null;
  purpose: Purpose | null;
  gender: SurveyGender | null;
  style: Exclude<ShoppingStyle, 'GIFT'> | null;
  priceMin: number | null;
  priceMax: number | null;
  priceFlexible: boolean | null;
  brandLoyalty: BrandLoyalty | null;
  minRating: number | null;
  keywords: string | null;
  categories: string[];
}

/** Câu hỏi của cây khảo sát (collection survey_question, đáp án nằm trong câu hỏi). */
export interface SurveyQuestion {
  _id: number;
  code: string;
  content: string;
  hint: string | null;
  answerType: AnswerType;
  maxChoices: number;
  categoryMode: CategoryMode;
  nextQuestionId: number | null;
  options: SurveyOption[];
}

const optionSchema = new Schema<SurveyOption>(
  {
    id: Number,
    code: String,
    label: String,
    displayOrder: Number,
    nextQuestionId: { type: Number, default: null },
    detailQuestionId: { type: Number, default: null },
    purpose: { type: String, default: null },
    gender: { type: String, default: null },
    style: { type: String, default: null },
    priceMin: { type: Number, default: null },
    priceMax: { type: Number, default: null },
    priceFlexible: { type: Boolean, default: null },
    brandLoyalty: { type: String, default: null },
    minRating: { type: Number, default: null },
    keywords: { type: String, default: null },
    categories: { type: [String], default: [] },
  },
  { _id: false }
);

const questionSchema = new Schema<SurveyQuestion>(
  {
    _id: { type: Number, required: true },
    code: { type: String, required: true, unique: true },
    content: { type: String, required: true },
    hint: { type: String, default: null },
    answerType: { type: String, required: true },
    maxChoices: { type: Number, default: 1 },
    categoryMode: { type: String, default: 'ADD' },
    nextQuestionId: { type: Number, default: null },
    options: { type: [optionSchema], default: [] },
  },
  { versionKey: false }
);

export const SurveyQuestionModel = mongoose.model<SurveyQuestion>(
  'SurveyQuestion',
  questionSchema,
  'survey_question'
);

/** 1 câu trả lời như client gửi. */
export interface SurveyAnswer {
  questionCode: string;
  optionCodes: string[] | null;
  brandId: number | null;
}

/** Kết quả khảo sát của khách (collection survey_result, _id = mã tài khoản). */
export interface SurveyResult {
  _id: number;
  status: 'COMPLETED' | 'SKIPPED';
  gender: SurveyGender | null;
  style: ShoppingStyle | null;
  brandLoyalty: BrandLoyalty | null;
  minRating: number | null;
  keywords: string | null;
  answers: SurveyAnswer[] | null;
  createdAt: Date;
  updatedAt: Date;
}

const resultSchema = new Schema<SurveyResult>(
  {
    _id: { type: Number, required: true },
    status: { type: String, required: true },
    gender: { type: String, default: null },
    style: { type: String, default: null },
    brandLoyalty: { type: String, default: null },
    minRating: { type: Number, default: null },
    keywords: { type: String, default: null },
    answers: { type: Schema.Types.Mixed, default: null },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { versionKey: false }
);

export const SurveyResultModel = mongoose.model<SurveyResult>(
  'SurveyResult',
  resultSchema,
  'survey_result'
);

/** Sở thích rút từ khảo sát: 1 dòng mỗi danh mục (collection user_preference). */
export interface UserPreference {
  _id: number;
  accountId: number;
  categoryId: number;
  brandId: number | null;
  priceMin: number;
  priceMax: number | null;
  createdAt: Date;
  updatedAt: Date;
}

const preferenceSchema = new Schema<UserPreference>(
  {
    _id: { type: Number, required: true },
    accountId: { type: Number, required: true },
    categoryId: { type: Number, required: true },
    brandId: { type: Number, default: null },
    priceMin: { type: Number, default: 0 },
    priceMax: { type: Number, default: null },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { versionKey: false }
);
preferenceSchema.index({ accountId: 1 });

export const UserPreferenceModel = mongoose.model<UserPreference>(
  'UserPreference',
  preferenceSchema,
  'user_preference'
);
