import type { AuthSession } from '@brewmez/shared';
import { config } from '../../config.js';
import { writeAudit } from '../../audit.js';
import { withTransaction } from '../../db/tx.js';
import { ApiError } from '../../middleware/error.js';
import { DUMMY_HASH, hashPassword, verifyPassword } from './password.js';
import { closeStaffStreams } from '../../realtime/hub.js';
import * as repository from './repository.js';
import type { BranchRef, StaffRecord } from './repository.js';
import {
  hashIp,
  hashSessionToken,
  newSessionToken,
  SESSION_LIFETIME_MS,
} from './session.js';

function toSession(user: StaffRecord, branches: BranchRef[]): AuthSession {
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    },
    brand: { id: user.brandId, name: user.brandName, theme: user.theme },
    branches,
  };
}

export interface LoginInput {
  email: string;
  password: string;
  ip: string;
  userAgent: string | undefined;
}

export async function login(input: LoginInput): Promise<{ token: string; session: AuthSession }> {
  const user = await repository.findStaffByEmail(input.email);

  // Always spend the same argon2 work, so an unknown email cannot be detected by timing.
  const passwordOk = await verifyPassword(user?.passwordHash ?? DUMMY_HASH, input.password);

  if (!user) throw new ApiError('unauthorized', 'Invalid email or password');

  const locked = user.lockedUntil !== null && user.lockedUntil.getTime() > Date.now();
  if (!passwordOk || !user.active || locked) {
    await withTransaction(async (client) => {
      if (user.active && !locked) await repository.recordLoginFailure(client, user.id);
      await writeAudit(client, {
        brandId: user.brandId,
        actorType: 'staff',
        actorId: user.id,
        action: 'login.failed',
        entityType: 'user',
        entityId: user.id,
        meta: { reason: !passwordOk ? 'wrong_password' : locked ? 'locked' : 'inactive' },
      });
    });
    throw new ApiError('unauthorized', 'Invalid email or password');
  }

  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
  await withTransaction(async (client) => {
    await repository.recordLoginSuccess(client, user.id);
    await repository.insertSession(client, {
      userId: user.id,
      tokenHash: hashSessionToken(token),
      expiresAt,
      ipHash: hashIp(input.ip, config.ipHashSecret),
      userAgent: input.userAgent?.slice(0, 512) ?? null,
    });
    await writeAudit(client, {
      brandId: user.brandId,
      actorType: 'staff',
      actorId: user.id,
      action: 'login.succeeded',
      entityType: 'user',
      entityId: user.id,
    });
  });

  const branches = await repository.listBranchesForUser(user.id, user.brandId);
  return { token, session: toSession(user, branches) };
}

export async function logout(sessionId: string): Promise<void> {
  await repository.revokeSession(sessionId);
  closeStaffStreams((owner) => owner.sessionId === sessionId);
}

export async function changePassword(input: {
  userId: string;
  sessionId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const user = await repository.findStaffById(input.userId);
  if (!user) throw new ApiError('unauthorized', 'Sign in required');

  if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
    throw new ApiError('unauthorized', 'Current password is wrong');
  }

  const passwordHash = await hashPassword(input.newPassword);
  await withTransaction(async (client) => {
    await repository.updatePassword(client, user.id, passwordHash);
    await repository.revokeOtherSessions(client, user.id, input.sessionId);
    await writeAudit(client, {
      brandId: user.brandId,
      actorType: 'staff',
      actorId: user.id,
      action: 'user.password_changed',
      entityType: 'user',
      entityId: user.id,
    });
  });
  closeStaffStreams(
    (owner) => owner.userId === user.id && owner.sessionId !== input.sessionId,
  );
}
