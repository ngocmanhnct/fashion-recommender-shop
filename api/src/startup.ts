import { authService } from './modules/auth/auth.service.js';
import { seedService } from './modules/catalog/seed.service.js';
import { seedSurveyTree } from './modules/survey/survey-seed.js';

/** Việc chạy 1 lần sau khi kết nối CSDL, trước khi nhận request. */
export async function startup(): Promise<void> {
  await authService.ensureAdminAccount();
  await seedService.run();
  await seedSurveyTree();
}
