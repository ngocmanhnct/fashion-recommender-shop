import { Router } from 'express';
import { requireRole } from '../../core/auth/guards.js';
import { addressController as c } from './address.controller.js';

export const addressRouter = Router();
addressRouter.use(requireRole('CUSTOMER'));
addressRouter.get('/', c.list);
addressRouter.post('/', c.create);
addressRouter.put('/:id', c.update);
addressRouter.delete('/:id', c.delete);
