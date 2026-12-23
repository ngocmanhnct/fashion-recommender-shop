/**
 * Đường đi của khảo sát lần đầu ở trình duyệt, làm giống SurveyService.walk của backend.
 */

/** Giá trị đáp án "không chọn thương hiệu" ở câu chọn thương hiệu. */
export const NO_BRAND = 'NO_BRAND';

/** Các mã đã chọn của một câu trả lời (câu thương hiệu: mã thương hiệu hoặc NO_BRAND). */
export function selectionOf(answer) {
  if (answer.optionCodes) return answer.optionCodes;
  return [answer.brandId == null ? NO_BRAND : String(answer.brandId)];
}

/** Câu tiếp theo sau khi chọn: câu chọn thương hiệu đi theo câu hỏi, còn lại theo đáp án đầu. */
function nextCodeOf(question, selected) {
  if (question.answerType === 'BRAND') return question.nextQuestionCode;
  const first = question.options.find((option) => option.code === selected[0]);
  return first?.nextQuestionCode ?? null;
}

/**
 * Câu cần hỏi sau các câu trả lời đã có, đi như SurveyService.walk của backend: câu chi tiết của
 * các đáp án đã chọn hỏi ngay sau câu hiện tại (theo thứ tự chọn, mỗi câu tối đa 1 lần), rồi mới
 * tới câu tiếp theo. null = hết khảo sát.
 */
export function nextQuestionCode(byCode, startCode, answers) {
  const pending = [];
  const seen = new Set();
  let current = startCode;
  for (const answer of answers) {
    const question = byCode.get(current);
    if (!question) return null;
    seen.add(current);
    const selected = selectionOf(answer);
    const upcoming = [];
    if (question.answerType !== 'BRAND') {
      for (const code of selected) {
        const detail = question.options.find((o) => o.code === code)?.detailQuestionCode;
        if (
          detail &&
          !seen.has(detail) &&
          !pending.includes(detail) &&
          !upcoming.includes(detail)
        ) {
          upcoming.push(detail);
        }
      }
    }
    const next = nextCodeOf(question, selected);
    if (next) upcoming.push(next);
    pending.unshift(...upcoming);
    current = pending.shift() ?? null;
  }
  return current;
}
