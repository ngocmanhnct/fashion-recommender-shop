import { Router } from 'express';
import { segmentController as c } from './segment.controller.js';

/** /api/admin/segments. */
export const segmentAdminRouter = Router();
segmentAdminRouter.get('/', c.overview);
segmentAdminRouter.get('/:code', c.profile);
segmentAdminRouter.post('/:code/campaigns', c.createCampaign);

/** /api/admin/campaigns. */
export const campaignAdminRouter = Router();
campaignAdminRouter.get('/', c.listCampaigns);
campaignAdminRouter.post('/:id/stop', c.stopCampaign);
