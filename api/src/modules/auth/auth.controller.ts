import type { Request, Response } from 'express';
import { currentAccountId } from '../../core/auth/guards.js';
import { parseBody } from '../../core/http/validate.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  profileSchema,
  registerSchema,
  resetPasswordSchema,
} from './auth.schemas.js';
import { authService } from './auth.service.js';

/** API /api/auth: đăng ký, đăng nhập, hồ sơ, đổi/quên mật khẩu. */
export const authController = {
  async register(req: Request, res: Response) {
    res.status(201).json(await authService.register(parseBody(registerSchema, req)));
  },
  async login(req: Request, res: Response) {
    res.json(await authService.login(parseBody(loginSchema, req)));
  },
  async me(req: Request, res: Response) {
    res.json(await authService.getAccount(currentAccountId(req)));
  },
  async updateProfile(req: Request, res: Response) {
    res.json(await authService.updateProfile(currentAccountId(req), parseBody(profileSchema, req)));
  },
  async changePassword(req: Request, res: Response) {
    await authService.changePassword(currentAccountId(req), parseBody(changePasswordSchema, req));
    res.status(204).end();
  },
  async forgotPassword(req: Request, res: Response) {
    await authService.requestReset(parseBody(forgotPasswordSchema, req).email);
    res.status(202).end();
  },
  async resetPassword(req: Request, res: Response) {
    const body = parseBody(resetPasswordSchema, req);
    await authService.resetPassword(body.token, body.newPassword);
    res.status(204).end();
  },
};
