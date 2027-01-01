import type { AuthSession } from '@brewmez/shared';
import { changePasswordRequestSchema, loginRequestSchema } from '@brewmez/shared';
import { Router } from 'express';
import { ApiError } from '../../middleware/error.js';
import { authenticate } from '../../middleware/auth.js';
import { parse } from '../../validation.js';
import { checkLoginRate } from './login-limiter.js';
import * as service from './service.js';
import { SESSION_COOKIE, sessionCookieOptions } from './session.js';

export const authRouter = Router();

authRouter.post('/login', async (req, res, next) => {
  try {
    const rate = checkLoginRate(req.ip ?? 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      throw new ApiError('rate_limited', 'Too many login attempts, try again later');
    }

    const body = parse(loginRequestSchema, req.body);
    const { token, session } = await service.login({
      email: body.email,
      password: body.password,
      ip: req.ip ?? 'unknown',
      userAgent: req.header('user-agent'),
    });

    res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
    res.json({ data: session });
  } catch (error) {
    next(error);
  }
});

authRouter.post('/logout', authenticate, async (req, res, next) => {
  try {
    await service.logout(req.staff!.sessionId);
    const { maxAge: _maxAge, ...options } = sessionCookieOptions();
    res.clearCookie(SESSION_COOKIE, options);
    res.json({ data: { ok: true } });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', authenticate, (req, res) => {
  const staff = req.staff!;
  const session: AuthSession = {
    user: {
      id: staff.userId,
      email: staff.email,
      name: staff.name,
      role: staff.role,
      mustChangePassword: staff.mustChangePassword,
    },
    brand: { id: staff.brandId, name: staff.brandName, theme: staff.theme },
    branches: staff.branches,
  };
  res.json({ data: session });
});

authRouter.post('/change-password', authenticate, async (req, res, next) => {
  try {
    const body = parse(changePasswordRequestSchema, req.body);
    await service.changePassword({
      userId: req.staff!.userId,
      sessionId: req.staff!.sessionId,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
    res.json({ data: { ok: true } });
  } catch (error) {
    next(error);
  }
});
