import type { UpdateBranchSettingsRequest } from '@brewmez/shared';
import { can, updateBranchSettingsRequestSchema } from '@brewmez/shared';
import type { Request } from 'express';
import { Router } from 'express';
import {
  currentBranchId,
  rejectPasswordChangePending,
  requirePermission,
} from '../../middleware/auth.js';
import { ApiError } from '../../middleware/error.js';
import { announceMenuChange } from '../../realtime/announce.js';
import { parse } from '../../validation.js';
import * as service from './service.js';

/** Section 11.2: only the owner changes expiry, order cap, session rate and the powered-by line. */
const SECURITY_SETTINGS = [
  'maxOrderTotalMinor',
  'deviceIdleExpiryMin',
  'deviceHardExpiryMin',
  'sessionCreatesPerIpHour',
] as const;

function assertSecurityFields(req: Request, patch: UpdateBranchSettingsRequest): void {
  if (patch.brand?.theme !== undefined && req.staff!.role !== 'owner') {
    throw new ApiError('forbidden', 'Only the owner can change the theme');
  }
  if (can(req.staff!.role, 'settings.security')) return;
  const touchesSettings =
    patch.settings !== undefined && SECURITY_SETTINGS.some((field) => patch.settings![field] !== undefined);
  if (touchesSettings || patch.brand?.showPoweredBy !== undefined || patch.taxRules !== undefined) {
    throw new ApiError('forbidden', 'Only the owner can change security settings');
  }
}

export const adminSettingsRouter = Router();
adminSettingsRouter.use(rejectPasswordChangePending, requirePermission('settings.other'));

adminSettingsRouter.use('/branch-settings', announceMenuChange);

adminSettingsRouter.get('/branch-settings', async (req, res, next) => {
  try {
    res.json({
      data: await service.getSettings(req.staff!.brandId, currentBranchId(req)),
    });
  } catch (error) {
    next(error);
  }
});

adminSettingsRouter.patch('/branch-settings', async (req, res, next) => {
  try {
    const patch = parse(updateBranchSettingsRequestSchema, req.body);
    if (Object.keys(patch).length === 0) {
      throw new ApiError('validation_failed', 'Invalid request', {
        _: ['Provide at least one field'],
      });
    }
    assertSecurityFields(req, patch);
    res.json({
      data: await service.updateSettings({
        brandId: req.staff!.brandId,
        branchId: currentBranchId(req),
        patch,
      }),
    });
  } catch (error) {
    next(error);
  }
});
