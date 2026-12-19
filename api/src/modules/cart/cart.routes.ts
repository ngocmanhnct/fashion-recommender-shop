import { Router } from 'express';
import { requireRole } from '../../core/auth/guards.js';
import { cartController } from './cart.controller.js';

export const cartRouter = Router();
const customer = requireRole('CUSTOMER');
cartRouter.post('/preview', cartController.preview);
cartRouter.get('/', customer, cartController.get);
cartRouter.post('/items', customer, cartController.add);
cartRouter.put('/items/:variantId', customer, cartController.update);
cartRouter.delete('/items/:variantId', customer, cartController.remove);
cartRouter.post('/merge', customer, cartController.merge);
