import type { StaffUser, UpdateUserRequest } from '@brewmez/shared';
import { writeAudit } from '../../audit.js';
import { withTransaction } from '../../db/tx.js';
import { ApiError } from '../../middleware/error.js';
import { closeStaffStreams } from '../../realtime/hub.js';
import { generateTemporaryPassword, hashPassword } from '../auth/password.js';
import * as authRepository from '../auth/repository.js';
import * as repository from './repository.js';

function emailInUse(): ApiError {
  return new ApiError('validation_failed', 'Invalid request', {
    email: ['Another account already uses this email'],
  });
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string }).code === '23505';
}

export async function listStaff(brandId: string): Promise<StaffUser[]> {
  return repository.listStaff(brandId);
}

export async function getStaff(brandId: string, id: string): Promise<StaffUser> {
  const user = await repository.findStaff(brandId, id);
  if (!user) throw new ApiError('not_found', 'Staff member not found');
  return user;
}

/** The temporary password is generated here and returned once; it is never stored or logged. */
export async function createStaff(input: {
  brandId: string;
  email: string;
  name: string;
  role: StaffUser['role'];
  actorId: string;
}): Promise<{ user: StaffUser; temporaryPassword: string }> {
  if (await repository.emailTaken(input.email)) throw emailInUse();

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  let userId: string;
  try {
    userId = await withTransaction(async (client) => {
      const id = await authRepository.createStaffUser(client, {
        brandId: input.brandId,
        email: input.email,
        name: input.name,
        passwordHash,
        role: input.role,
        mustChangePassword: true,
      });
      await authRepository.assignAllBranches(client, id, input.brandId);
      await writeAudit(client, {
        brandId: input.brandId,
        actorType: 'staff',
        actorId: input.actorId,
        action: 'staff.created',
        entityType: 'user',
        entityId: id,
        meta: { role: input.role },
      });
      return id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw emailInUse();
    throw error;
  }

  return { user: await getStaff(input.brandId, userId), temporaryPassword };
}

export async function updateStaff(input: {
  brandId: string;
  id: string;
  patch: UpdateUserRequest;
  actorId: string;
}): Promise<StaffUser> {
  const current = await getStaff(input.brandId, input.id);
  const demotingSelf = input.id === input.actorId && input.patch.role !== undefined;
  const disablingSelf = input.id === input.actorId && input.patch.active === false;
  if (demotingSelf || disablingSelf) {
    throw new ApiError('validation_failed', 'Invalid request', {
      id: ['You cannot change your own role or deactivate your own account'],
    });
  }

  await withTransaction(async (client) => {
    await repository.saveStaff(client, input.brandId, input.id, input.patch);
    await writeAudit(client, {
      brandId: input.brandId,
      actorType: 'staff',
      actorId: input.actorId,
      action: 'staff.updated',
      entityType: 'user',
      entityId: input.id,
      meta: { from: { role: current.role, active: current.active }, to: input.patch },
    });
  });
  if (input.patch.active === false) closeStaffStreams((owner) => owner.userId === input.id);
  return getStaff(input.brandId, input.id);
}

export async function resetStaffPassword(input: {
  brandId: string;
  id: string;
  actorId: string;
}): Promise<string> {
  await getStaff(input.brandId, input.id);
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  await withTransaction(async (client) => {
    await authRepository.setTemporaryPassword(client, input.id, passwordHash);
    await authRepository.revokeAllSessions(client, input.id);
    await writeAudit(client, {
      brandId: input.brandId,
      actorType: 'staff',
      actorId: input.actorId,
      action: 'user.password_reset',
      entityType: 'user',
      entityId: input.id,
    });
  });
  closeStaffStreams((owner) => owner.userId === input.id);
  return temporaryPassword;
}

export async function revokeStaffSessions(input: {
  brandId: string;
  id: string;
  actorId: string;
}): Promise<void> {
  await getStaff(input.brandId, input.id);
  await withTransaction(async (client) => {
    await authRepository.revokeAllSessions(client, input.id);
    await writeAudit(client, {
      brandId: input.brandId,
      actorType: 'staff',
      actorId: input.actorId,
      action: 'user.sessions_revoked',
      entityType: 'user',
      entityId: input.id,
    });
  });
  closeStaffStreams((owner) => owner.userId === input.id);
}
