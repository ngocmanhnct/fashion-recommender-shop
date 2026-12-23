import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from '../../core/logger.js';
import { type SurveyOption, type SurveyQuestion, SurveyQuestionModel } from './survey.model.js';

interface TreeFile {
  questions: (Omit<SurveyQuestion, '_id' | 'options'> & { id: number })[];
  options: (SurveyOption & { questionId: number })[];
}

const TREE_FILE = join(dirname(fileURLToPath(import.meta.url)), '../../../seed/survey-tree.json');

/**
 * Nạp cây câu hỏi khảo sát (seed/survey-tree.json, dựng từ migration V5–V16 của bản MySQL) khi
 * collection survey_question còn trống.
 */
export async function seedSurveyTree(): Promise<void> {
  // exists chứ không estimatedDocumentCount: MongoDB cấm lệnh count trong giao dịch (lưu khảo sát).
  if ((await SurveyQuestionModel.exists({})) !== null) return;
  const tree = JSON.parse(await readFile(TREE_FILE, 'utf8')) as TreeFile;
  const docs = tree.questions.map((q) => {
    const { id, ...rest } = q;
    const options = tree.options
      .filter((o) => o.questionId === id)
      .sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id)
      .map(({ questionId: _questionId, ...o }) => o);
    return { _id: id, ...rest, options };
  });
  await SurveyQuestionModel.insertMany(docs);
  logger.info(`Đã nạp cây khảo sát: ${docs.length} câu hỏi`);
}
