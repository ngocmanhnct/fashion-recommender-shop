import { type Request, type Response, Router } from 'express';
import { currentAccountId, requireRole } from '../../core/auth/guards.js';
import { parseBody } from '../../core/http/validate.js';
import { answersSchema, surveyService } from './survey.service.js';

/** API /api/survey: cây câu hỏi và đánh giá công khai, kết quả của tài khoản chỉ CUSTOMER. */
export const surveyController = {
  async get(_req: Request, res: Response) {
    res.json(await surveyService.getSurvey());
  },
  async brands(req: Request, res: Response) {
    res.json(await surveyService.brandChoices(parseBody(answersSchema, req).answers));
  },
  async evaluate(req: Request, res: Response) {
    res.json(await surveyService.evaluate(parseBody(answersSchema, req).answers));
  },
  async getMine(req: Request, res: Response) {
    res.json(await surveyService.getMine(currentAccountId(req)));
  },
  async saveMine(req: Request, res: Response) {
    res.json(
      await surveyService.saveMine(currentAccountId(req), parseBody(answersSchema, req).answers)
    );
  },
  async skipMine(req: Request, res: Response) {
    res.json(await surveyService.skipMine(currentAccountId(req)));
  },
};

export const surveyRouter = Router();
surveyRouter.get('/', surveyController.get);
surveyRouter.post('/brands', surveyController.brands);
surveyRouter.post('/evaluate', surveyController.evaluate);
surveyRouter.get('/me', requireRole('CUSTOMER'), surveyController.getMine);
surveyRouter.put('/me', requireRole('CUSTOMER'), surveyController.saveMine);
surveyRouter.post('/me/skip', requireRole('CUSTOMER'), surveyController.skipMine);
