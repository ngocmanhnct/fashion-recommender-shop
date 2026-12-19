import { Router } from 'express';
import { requireAuth } from '../../core/auth/guards.js';
import { authController as c } from './auth.controller.js';

export const authRouter = Router();
authRouter.post('/register', c.register);
authRouter.post('/login', c.login);
authRouter.get('/me', requireAuth, c.me);
authRouter.put('/me', requireAuth, c.updateProfile);
authRouter.put('/me/password', requireAuth, c.changePassword);
authRouter.post('/forgot-password', c.forgotPassword);
authRouter.post('/reset-password', c.resetPassword);
