import type { CustomerMenu, DeviceSession } from '@brewmez/shared';
import { createHash } from 'node:crypto';
import { config } from '../../config.js';
import { withTransaction } from '../../db/tx.js';
import { logger } from '../../logger.js';
import { ApiError } from '../../middleware/error.js';
import { hashIp } from '../auth/session.js';
import { getOrderingState } from './ordering.js';
import * as repository from './repository.js';
import { deviceLabelFromUserAgent, hashDeviceToken, newDeviceToken } from './session.js';
import { checkSessionRate, noteBranchSessionCreated } from './session-limiter.js';

function sessionData(row: repository.TableRow | repository.DeviceSessionRow): DeviceSession {
  return {
    brand: {
      name: row.brandName,
      logoUrl: row.logoUrl,
      primaryColor: row.primaryColor,
      showPoweredBy: row.showPoweredBy,
    },
    branchName: row.branchName,
    tableLabel: row.tableLabel,
    currency: row.currency,
    ordering: getOrderingState({
      orderingEnabled: row.orderingEnabled,
      openingHours: row.openingHours,
      timeZone: row.timezone,
    }),
    taxRules: row.taxRules,
  };
}

export type CreateSessionResult =
  | { kind: 'ok'; token: string | null; data: DeviceSession }
  | { kind: 'rate_limited'; retryAfterSeconds: number };

/** Section 7.1: find the table, refuse a blocked device, reuse a live session or create one. */
export async function createSession(input: {
  qrToken: string;
  clientDeviceId: string;
  ip: string;
  userAgent: string | undefined;
  cookieToken: string | undefined;
}): Promise<CreateSessionResult> {
  const table = await repository.findTableByQrToken(input.qrToken);
  if (!table) throw new ApiError('table_not_found', 'This table code is not active');

  if (await repository.isDeviceBlocked(table.branchId, input.clientDeviceId)) {
    throw new ApiError('device_blocked', 'Ordering is not available on this device');
  }

  const rate = checkSessionRate(
    `${table.branchId}:${input.ip}`,
    table.sessionCreatesPerIpHour,
  );
  if (!rate.allowed) {
    return { kind: 'rate_limited', retryAfterSeconds: rate.retryAfterSeconds };
  }

  const now = Date.now();
  if (input.cookieToken) {
    const live = await repository.findLiveSessionForTable(
      hashDeviceToken(input.cookieToken),
      table.tableId,
    );
    if (live) {
      const idle = Math.min(
        now + table.deviceIdleExpiryMin * 60_000,
        live.hardExpiresAt.getTime(),
      );
      await repository.touchDeviceSession(live.sessionId, new Date(idle));
      return { kind: 'ok', token: null, data: sessionData(table) };
    }
  }

  const token = newDeviceToken();
  await withTransaction((client) =>
    repository.insertDeviceSession(client, {
      brandId: table.brandId,
      branchId: table.branchId,
      tableId: table.tableId,
      tokenHash: hashDeviceToken(token),
      clientDeviceId: input.clientDeviceId,
      label: deviceLabelFromUserAgent(input.userAgent),
      ipHash: hashIp(input.ip, config.ipHashSecret),
      idleExpiresAt: new Date(now + table.deviceIdleExpiryMin * 60_000),
      hardExpiresAt: new Date(now + table.deviceHardExpiryMin * 60_000),
    }),
  );

  if (noteBranchSessionCreated(table.branchId)) {
    logger.warn({ branchId: table.branchId }, 'more than 30 sessions created in one minute');
  }

  return { kind: 'ok', token, data: sessionData(table) };
}

interface BuiltItem {
  categoryId: string;
  item: CustomerMenu['categories'][number]['items'][number];
}

function groupBy<T>(rows: T[], keyOf: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return map;
}

function buildMenu(
  rows: repository.MenuRows,
  context: Pick<
    repository.DeviceSessionRow,
    'theme' | 'currency' | 'orderingEnabled' | 'openingHours' | 'timezone'
  >,
): CustomerMenu {
  const sizesByItem = groupBy(rows.sizes, (row) => row.itemId);
  const optionsByGroup = groupBy(rows.options, (row) => row.groupId);
  const linksByItem = groupBy(rows.links, (row) => row.itemId);
  const groupsById = new Map(rows.groups.map((group) => [group.id, group]));

  const items: BuiltItem[] = [];
  for (const item of rows.items) {
    const sizes = (sizesByItem.get(item.id) ?? []).map((size) => ({
      id: size.id,
      name: size.name,
      priceMinor: Number(size.priceMinor),
      isDefault: size.isDefault,
    }));
    // An item whose sizes are all inactive cannot be ordered, so it is not shown.
    if (sizes.length === 0) continue;

    const optionGroups = (linksByItem.get(item.id) ?? [])
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .flatMap((link) => {
        const group = groupsById.get(link.groupId);
        if (!group) return [];
        return [
          {
            id: group.id,
            name: group.name,
            minSelect: group.minSelect,
            maxSelect: group.maxSelect,
            options: (optionsByGroup.get(group.id) ?? []).map((option) => ({
              id: option.id,
              name: option.name,
              priceDeltaMinor: Number(option.priceDeltaMinor),
              available: !rows.unavailableOptions.has(option.id),
            })),
          },
        ];
      });

    items.push({
      categoryId: item.categoryId,
      item: {
        id: item.id,
        name: item.name,
        description: item.description,
        imageUrl: item.imageUrl,
        available: !rows.unavailableItems.has(item.id),
        sizes,
        optionGroups,
      },
    });
  }

  return {
    theme: context.theme,
    currency: context.currency,
    ordering: getOrderingState({
      orderingEnabled: context.orderingEnabled,
      openingHours: context.openingHours,
      timeZone: context.timezone,
    }),
    categories: rows.categories.map((category) => ({
      id: category.id,
      name: category.name,
      items: items
        .filter((built) => built.categoryId === category.id)
        .map((built) => built.item),
    })),
  };
}

export interface MenuResult {
  etag: string;
  notModified: boolean;
  data: CustomerMenu;
}

export async function getMenu(
  device: repository.DeviceSessionRow,
  ifNoneMatch: string | undefined,
): Promise<MenuResult> {
  const data = buildMenu(await repository.listMenuRows(device.brandId, device.branchId), device);
  const etag = `"${createHash('sha256').update(JSON.stringify(data)).digest('base64url').slice(0, 27)}"`;
  return { etag, notModified: ifNoneMatch === etag, data };
}

/** S7 (16.5): staff browse the same menu without a device session. */
export async function getMenuForStaff(
  brandId: string,
  branchId: string,
): Promise<CustomerMenu> {
  const context = await repository.findBranchMenuContext(brandId, branchId);
  if (!context) throw new ApiError('not_found', 'Branch not found');
  return buildMenu(await repository.listMenuRows(brandId, branchId), context);
}
