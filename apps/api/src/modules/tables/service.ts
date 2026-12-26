import type { AdminTable } from '@brewmez/shared';
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { writeAudit } from '../../audit.js';
import { config } from '../../config.js';
import { withTransaction } from '../../db/tx.js';
import { ApiError } from '../../middleware/error.js';
import { notifyBranch, notifyDevice } from '../../realtime/notify.js';
import { byLabel } from '../../sort.js';
import * as repository from './repository.js';
import type { TableRow } from './repository.js';

function toTable(row: TableRow): AdminTable {
  const base = config.publicBaseUrl.replace(/\/+$/, '');
  return { id: row.id, label: row.label, active: row.active, qrUrl: `${base}/t/${row.qrToken}` };
}

function newQrToken(): string {
  return randomBytes(24).toString('base64url');
}

function labelInUse(): ApiError {
  return new ApiError('validation_failed', 'Invalid request', {
    label: ['Another table already uses this label'],
  });
}

export async function listTables(brandId: string, branchId: string): Promise<AdminTable[]> {
  return (await repository.listTables(brandId, branchId)).sort(byLabel).map(toTable);
}

export async function createTable(input: {
  brandId: string;
  branchId: string;
  label: string;
  actorId: string;
}): Promise<AdminTable> {
  if (await repository.labelTaken(input.brandId, input.branchId, input.label)) throw labelInUse();

  const table = await withTransaction(async (client) => {
    const row = await repository.insertTable(client, {
      brandId: input.brandId,
      branchId: input.branchId,
      label: input.label,
      qrToken: newQrToken(),
    });
    await writeAudit(client, {
      brandId: input.brandId,
      branchId: input.branchId,
      actorType: 'staff',
      actorId: input.actorId,
      action: 'table.created',
      entityType: 'dining_table',
      entityId: row.id,
      meta: { label: row.label },
    });
    return toTable(row);
  });
  notifyBranch(input.branchId, 'table.updated', { tableId: table.id });
  return table;
}

export async function updateTable(input: {
  brandId: string;
  branchId: string;
  id: string;
  label?: string;
  active?: boolean;
  actorId: string;
}): Promise<AdminTable> {
  const current = await repository.findTable(input.brandId, input.branchId, input.id);
  if (!current) throw new ApiError('not_found', 'Table not found');
  if (input.label && input.label !== current.label) {
    if (await repository.labelTaken(input.brandId, input.branchId, input.label, input.id)) {
      throw labelInUse();
    }
  }

  const next = {
    id: current.id,
    label: input.label ?? current.label,
    active: input.active ?? current.active,
  };
  await withTransaction(async (client) => {
    if (current.active && !next.active && (await repository.tableInUse(client, input.id))) {
      const message = `Close ${current.label} and clear its waiting orders before deactivating it`;
      throw new ApiError('validation_failed', message, { active: [message] });
    }
    await repository.saveTable(client, input.brandId, input.branchId, next);
  });
  notifyBranch(input.branchId, 'table.updated', { tableId: input.id });
  return { ...toTable(current), ...next };
}

export async function rotateQr(input: {
  brandId: string;
  branchId: string;
  id: string;
  actorId: string;
}): Promise<AdminTable> {
  const current = await repository.findTable(input.brandId, input.branchId, input.id);
  if (!current) throw new ApiError('not_found', 'Table not found');

  const qrToken = newQrToken();
  const revoked = await withTransaction(async (client) => {
    await repository.setQrToken(client, input.brandId, input.branchId, input.id, qrToken);
    const deviceSessionIds = await repository.revokeTableDevices(client, input.id);
    await writeAudit(client, {
      brandId: input.brandId,
      branchId: input.branchId,
      actorType: 'staff',
      actorId: input.actorId,
      action: 'table.qr_rotated',
      entityType: 'dining_table',
      entityId: input.id,
    });
    return deviceSessionIds;
  });
  for (const deviceSessionId of revoked) {
    notifyDevice(deviceSessionId, 'session.revoked', { reason: 'qr_rotated' });
  }
  return toTable({ ...current, qrToken });
}

export async function tableQrPng(
  brandId: string,
  branchId: string,
  id: string,
): Promise<{ label: string; png: Buffer }> {
  const table = await repository.findTable(brandId, branchId, id);
  if (!table) throw new ApiError('not_found', 'Table not found');
  const png = await QRCode.toBuffer(toTable(table).qrUrl, {
    type: 'png',
    errorCorrectionLevel: 'M',
    margin: 2,
    scale: 12,
  });
  return { label: table.label, png };
}
