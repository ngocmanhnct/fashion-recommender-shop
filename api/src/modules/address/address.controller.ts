import type { Request, Response } from 'express';
import { currentAccountId } from '../../core/auth/guards.js';
import { idParam, parseBody } from '../../core/http/validate.js';
import { addressSchema, addressService } from './address.service.js';

/** API /api/addresses (chỉ CUSTOMER). */
export const addressController = {
  async list(req: Request, res: Response) {
    res.json(await addressService.list(currentAccountId(req)));
  },
  async create(req: Request, res: Response) {
    res
      .status(201)
      .json(await addressService.create(currentAccountId(req), parseBody(addressSchema, req)));
  },
  async update(req: Request, res: Response) {
    res.json(
      await addressService.update(
        currentAccountId(req),
        idParam(req),
        parseBody(addressSchema, req)
      )
    );
  },
  async delete(req: Request, res: Response) {
    await addressService.delete(currentAccountId(req), idParam(req));
    res.status(204).end();
  },
};
