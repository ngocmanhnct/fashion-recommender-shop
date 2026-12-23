import { Router } from 'express';
import { dateParam } from '../../core/http/page.js';
import { dashboardService } from './dashboard.service.js';

/** /api/admin/dashboard (US-26). */
export const dashboardAdminRouter = Router();
dashboardAdminRouter.get('/', async (req, res) => {
  res.json(await dashboardService.overview(dateParam(req, 'from'), dateParam(req, 'to')));
});
