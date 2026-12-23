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
 * Ghi cây câu hỏi khảo sát (seed/survey-tree.json, dựng từ migration V5–V17 của bản MySQL) vào
 * collection survey_question. Cây chỉ sửa trong file, nên mỗi lần khởi động ghi đè theo file: CSDL
 * cũ tự có câu hỏi mới.
 */
export async function seedSurveyTree(): Promise<void> {
  const tree = JSON.parse(await readFile(TREE_FILE, 'utf8')) as TreeFile;
  const docs = tree.questions.map((q) => {
    const { id, ...rest } = q;
    const options = tree.options
      .filter((o) => o.questionId === id)
      .sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id)
      .map(({ questionId: _questionId, ...o }) => o);
    return { _id: id, ...rest, options };
  });
  const { upsertedCount, modifiedCount } = await SurveyQuestionModel.bulkWrite(
    docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } }))
  );
  if (upsertedCount + modifiedCount > 0) {
    logger.info(`Đã cập nhật cây khảo sát: thêm ${upsertedCount}, sửa ${modifiedCount} câu hỏi`);
  }
}
