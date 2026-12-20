import { describe, expect, it } from 'vitest';
import { nextQuestionCode, selectionOf } from '../../src/services/surveyFlow';

const option = (code, nextQuestionCode = null, detailQuestionCode = null) => ({
  code,
  label: code,
  nextQuestionCode,
  detailQuestionCode,
});

// Loại đồ (chọn nhiều) → gu; quần áo và túi có câu chi tiết; quần áo hỏi tiếp dáng mặc.
const QUESTIONS = [
  {
    code: 'N1',
    answerType: 'MULTIPLE',
    options: [
      option('CLOTHES', 'AM', 'NC'),
      option('BAG', 'AM', 'BS'),
      option('BACKPACK', 'AM', 'BS'),
      option('ANY', 'AM'),
    ],
  },
  { code: 'NC', answerType: 'MULTIPLE', options: [option('TSHIRT', 'CF')] },
  { code: 'CF', answerType: 'SINGLE', options: [option('SLIM')] },
  { code: 'BS', answerType: 'SINGLE', options: [option('SMALL')] },
  { code: 'AM', answerType: 'SINGLE', options: [option('BASIC')] },
];
const byCode = new Map(QUESTIONS.map((q) => [q.code, q]));
const answer = (questionCode, ...optionCodes) => ({ questionCode, optionCodes });

describe('nextQuestionCode', () => {
  it('asks the detail questions of the chosen types in order, then the next question', () => {
    const answers = [answer('N1', 'BAG', 'CLOTHES')];
    expect(nextQuestionCode(byCode, 'N1', answers)).toBe('BS');
    answers.push(answer('BS', 'SMALL'));
    expect(nextQuestionCode(byCode, 'N1', answers)).toBe('NC');
    answers.push(answer('NC', 'TSHIRT'));
    expect(nextQuestionCode(byCode, 'N1', answers)).toBe('CF');
    answers.push(answer('CF', 'SLIM'));
    expect(nextQuestionCode(byCode, 'N1', answers)).toBe('AM');
    answers.push(answer('AM', 'BASIC'));
    expect(nextQuestionCode(byCode, 'N1', answers)).toBeNull();
  });

  it('asks a shared detail question once', () => {
    const answers = [answer('N1', 'BAG', 'BACKPACK'), answer('BS', 'SMALL')];
    expect(nextQuestionCode(byCode, 'N1', answers)).toBe('AM');
  });

  it('goes straight on when no chosen type has a detail question', () => {
    expect(nextQuestionCode(byCode, 'N1', [answer('N1', 'ANY')])).toBe('AM');
  });

  it('starts at the first question without answers', () => {
    expect(nextQuestionCode(byCode, 'N1', [])).toBe('N1');
  });
});

describe('selectionOf', () => {
  it('reads option codes or the brand choice', () => {
    expect(selectionOf(answer('N1', 'BAG'))).toEqual(['BAG']);
    expect(selectionOf({ questionCode: 'B1', brandId: 7 })).toEqual(['7']);
    expect(selectionOf({ questionCode: 'B1', brandId: null })).toEqual(['NO_BRAND']);
  });
});
