import type { BrandTheme } from '@brewmez/shared';
import type { StaffRole } from '@brewmez/shared';
import { can, type Action } from '@brewmez/shared';
import type { Request, RequestHandler } from 'express';
import type { BranchRef } from '../modules/auth/repository.js';
import { findStaffBySession, touchSession } from '../modules/auth/repository.js';
import { hashSessionToken, SESSION_COOKIE } from '../modules/auth/session.js';
import { ApiError } from './error.js';

/** Tenant context: built only from the session cookie, never from request bodies or URLs. */
export interface StaffContext {
  sessionId: string;
  userId: string;
  brandId: string;
  branchIds: string[];
  role: StaffRole;
  mustChangePassword: boolean;
  email: string;
  name: string;
  brandName: string;
  theme: BrandTheme;
  branches: BranchRef[];
}

declare global {
  namespace Express {
    interface Request {
      staff?: StaffContext;
    }
  }
}

export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    if (typeof token !== 'string' || token.length === 0) {
      throw new ApiError('unauthorized', 'Sign in required');
    }

    const record = await findStaffBySession(hashSessionToken(token));
    if (!record) throw new ApiError('unauthorized', 'Sign in required');

    await touchSession(record.sessionId);
    req.staff = {
      sessionId: record.sessionId,
      userId: record.id,
      brandId: record.brandId,
      branchIds: record.branches.map((branch) => branch.id),
      role: record.role,
      mustChangePassword: record.mustChangePassword,
      email: record.email,
      name: record.name,
      brandName: record.brandName,
      theme: record.theme,
      branches: record.branches,
    };
    next();
  } catch (error) {
    next(error);
  }
};

export function requirePermission(action: Action): RequestHandler {
  return (req, _res, next) => {
    const staff = req.staff;
    if (!staff) return next(new ApiError('unauthorized', 'Sign in required'));
    if (!can(staff.role, action)) {
      return next(new ApiError('forbidden', 'You do not have access to this action'));
    }
    next();
  };
}

/** For routes shared by roles that hold different actions (e.g. stations and serving). */
export function requireAnyPermission(...actions: Action[]): RequestHandler {
  return (req, _res, next) => {
    const staff = req.staff;
    if (!staff) return next(new ApiError('unauthorized', 'Sign in required'));
    if (!actions.some((action) => can(staff.role, action))) {
      return next(new ApiError('forbidden', 'You do not have access to this action'));
    }
    next();
  };
}

/** Apply after authenticate on every staff route except change-password, me and logout. */
export const rejectPasswordChangePending: RequestHandler = (req, _res, next) => {
  if (req.staff?.mustChangePassword) {
    return next(new ApiError('password_change_required', 'Change your password first'));
  }
  next();
};

// shortcut: the branch comes from the staff member's first branch; R1 has one branch per brand.
// Replace with an explicit branch picker when a brand runs more than one branch.
export function currentBranchId(req: Request): string {
  const id = req.staff!.branchIds[0];
  if (!id) throw new ApiError('forbidden', 'No branch is assigned to this user');
  return id;
}
