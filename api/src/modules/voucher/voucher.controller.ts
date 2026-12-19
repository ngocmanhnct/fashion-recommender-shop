import type { Request, Response } from 'express';
import { currentAccountId } from '../../core/auth/guards.js';
import { optionalInt, optionalString } from '../../core/http/page.js';
import { idParam, parseBody } from '../../core/http/validate.js';
import { voucherActiveSchema, voucherSchema } from './voucher.schemas.js';
import { voucherService } from './voucher.service.js';

/** API mã giảm giá: quản trị (US-22) và "Ưu đãi của bạn" (US-24). */
export const voucherController = {
  async list(req: Request, res: Response) {
    res.json(
      await voucherService.list(
        optionalString(req, 'keyword'),
        optionalInt(req, 'page') ?? 0,
        optionalInt(req, 'size') ?? 20
      )
    );
  },
  async create(req: Request, res: Response) {
    res.status(201).json(await voucherService.create(parseBody(voucherSchema, req)));
  },
  async update(req: Request, res: Response) {
    res.json(await voucherService.update(idParam(req), parseBody(voucherSchema, req)));
  },
  async setActive(req: Request, res: Response) {
    res.json(
      await voucherService.setActive(idParam(req), parseBody(voucherActiveSchema, req).active)
    );
  },
  async mine(req: Request, res: Response) {
    res.json(await voucherService.myVouchers(currentAccountId(req)));
  },
};
