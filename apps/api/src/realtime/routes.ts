import { Router } from 'express';
import { currentBranchId, rejectPasswordChangePending } from '../middleware/auth.js';
import { authenticateDevice } from '../middleware/auth-device.js';
import { ApiError } from '../middleware/error.js';
import { branchChannel, deviceChannel, subscribe } from './hub.js';

/** Section 9: staff join their branch channels, a device joins only its own session channel. */
export const staffEventsRouter = Router();

staffEventsRouter.get('/events', rejectPasswordChangePending, (req, res, next) => {
  try {
    if (!req.staff) throw new ApiError('unauthorized', 'Sign in required');
    const branchId = currentBranchId(req);
    subscribe(res, branchChannel(branchId), {
      userId: req.staff.userId,
      sessionId: req.staff.sessionId,
    });
  } catch (error) {
    next(error);
  }
});

export const customerEventsRouter = Router();
customerEventsRouter.use(authenticateDevice);

customerEventsRouter.get('/events', (req, res, next) => {
  try {
    if (!req.device) throw new ApiError('session_expired', 'Scan the QR code again');
    subscribe(res, deviceChannel(req.device.sessionId));
  } catch (error) {
    next(error);
  }
});
