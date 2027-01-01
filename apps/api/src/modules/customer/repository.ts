import type { BrandTheme } from '@brewmez/shared';
import type { OpeningHours, TaxRule } from '@brewmez/shared';
import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';

export interface TableRow {
  tableId: string;
  brandId: string;
  branchId: string;
  tableLabel: string;
  branchName: string;
  timezone: string;
  orderingEnabled: boolean;
  brandName: string;
  theme: BrandTheme;
  logoUrl: string | null;
  primaryColor: string;
  showPoweredBy: boolean;
  currency: string;
  deviceIdleExpiryMin: number;
  deviceHardExpiryMin: number;
  sessionCreatesPerIpHour: number;
  pendingOrderTtlMin: number;
  maxOrderTotalMinor: string;
  businessDayCutoffHour: number;
  openingHours: OpeningHours | null;
  taxRules: TaxRule[];
}

export interface DeviceSessionRow extends TableRow {
  sessionId: string;
  clientDeviceId: string;
  idleExpiresAt: Date;
  hardExpiresAt: Date;
  lastSeenAt: Date;
}

const TABLE_FIELDS = `
  t.id as "tableId", t.brand_id as "brandId", t.branch_id as "branchId", t.label as "tableLabel",
  br.name as "branchName", br.timezone, br.ordering_enabled as "orderingEnabled",
  b.name as "brandName", b.theme, b.logo_url as "logoUrl", b.primary_color as "primaryColor",
  b.show_powered_by as "showPoweredBy", b.currency,
  coalesce(bs.device_idle_expiry_min, 60) as "deviceIdleExpiryMin",
  coalesce(bs.device_hard_expiry_min, 240) as "deviceHardExpiryMin",
  coalesce(bs.session_creates_per_ip_hour, 120) as "sessionCreatesPerIpHour",
  coalesce(bs.pending_order_ttl_min, 10) as "pendingOrderTtlMin",
  coalesce(bs.max_order_total_minor, 1000000) as "maxOrderTotalMinor",
  coalesce(bs.business_day_cutoff_hour, 4) as "businessDayCutoffHour",
  bs.opening_hours as "openingHours",
  coalesce((
    select json_agg(json_build_object('paymentMethod', r.payment_method, 'rateBps', r.rate_bps)
             order by r.payment_method)
    from branch_tax_rules r where r.branch_id = br.id
  ), '[]') as "taxRules"`;

const ACTIVE_JOINS = `
  from dining_tables t
  join branches br on br.id = t.branch_id and br.active
  join brands b on b.id = t.brand_id and b.active
  left join branch_settings bs on bs.branch_id = br.id`;

/** Unknown, inactive and foreign tokens all return null, so ids cannot be probed (7.1). */
export async function findTableByQrToken(qrToken: string): Promise<TableRow | null> {
  const { rows } = await pool.query<TableRow>(
    `select ${TABLE_FIELDS} ${ACTIVE_JOINS} where t.qr_token = $1 and t.active`,
    [qrToken],
  );
  return rows[0] ?? null;
}

export async function isDeviceBlocked(
  branchId: string,
  clientDeviceId: string,
): Promise<boolean> {
  const { rowCount } = await pool.query(
    `select 1 from blocked_devices
     where branch_id = $1 and client_device_id = $2
       and (expires_at is null or expires_at > now())`,
    [branchId, clientDeviceId],
  );
  return (rowCount ?? 0) > 0;
}

export async function findLiveSessionForTable(
  tokenHash: string,
  tableId: string,
): Promise<{ sessionId: string; idleExpiresAt: Date; hardExpiresAt: Date } | null> {
  const { rows } = await pool.query<{
    sessionId: string;
    idleExpiresAt: Date;
    hardExpiresAt: Date;
  }>(
    `select id as "sessionId", idle_expires_at as "idleExpiresAt",
       hard_expires_at as "hardExpiresAt"
     from device_sessions
     where token_hash = $1 and table_id = $2 and revoked_at is null
       and idle_expires_at > now() and hard_expires_at > now()`,
    [tokenHash, tableId],
  );
  return rows[0] ?? null;
}

export async function findSessionByTokenHash(
  tokenHash: string,
): Promise<DeviceSessionRow | null> {
  const { rows } = await pool.query<DeviceSessionRow>(
    `select ${TABLE_FIELDS}, s.id as "sessionId", s.client_device_id as "clientDeviceId",
       s.idle_expires_at as "idleExpiresAt", s.hard_expires_at as "hardExpiresAt",
       s.last_seen_at as "lastSeenAt"
     from device_sessions s
     join dining_tables t on t.id = s.table_id and t.active
     join branches br on br.id = s.branch_id and br.active
     join brands b on b.id = s.brand_id and b.active
     left join branch_settings bs on bs.branch_id = br.id
     where s.token_hash = $1 and s.revoked_at is null`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function insertDeviceSession(
  client: PoolClient,
  input: {
    brandId: string;
    branchId: string;
    tableId: string;
    tokenHash: string;
    clientDeviceId: string;
    label: string;
    ipHash: string;
    idleExpiresAt: Date;
    hardExpiresAt: Date;
  },
): Promise<void> {
  await client.query(
    `insert into device_sessions
       (brand_id, branch_id, table_id, token_hash, client_device_id, label, ip_hash,
        idle_expires_at, hard_expires_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      input.brandId,
      input.branchId,
      input.tableId,
      input.tokenHash,
      input.clientDeviceId,
      input.label,
      input.ipHash,
      input.idleExpiresAt,
      input.hardExpiresAt,
    ],
  );
}

export async function touchDeviceSession(
  sessionId: string,
  idleExpiresAt: Date,
): Promise<void> {
  await pool.query(
    'update device_sessions set idle_expires_at = $2, last_seen_at = now() where id = $1',
    [sessionId, idleExpiresAt],
  );
}

// ---------------------------------------------------------------------------
// Menu with branch availability (8.1, 7.6)
// ---------------------------------------------------------------------------

export interface MenuCategoryRow {
  id: string;
  name: string;
}

export interface MenuItemRow {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
}

export interface MenuSizeRow {
  id: string;
  itemId: string;
  name: string;
  priceMinor: string;
  sortOrder: number;
  isDefault: boolean;
}

export interface MenuOptionGroupRow {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  sortOrder: number;
}

export interface MenuOptionRow {
  id: string;
  groupId: string;
  name: string;
  priceDeltaMinor: string;
  sortOrder: number;
}

export interface MenuLinkRow {
  itemId: string;
  groupId: string;
  sortOrder: number;
}

export interface MenuRows {
  categories: MenuCategoryRow[];
  items: MenuItemRow[];
  sizes: MenuSizeRow[];
  groups: MenuOptionGroupRow[];
  options: MenuOptionRow[];
  links: MenuLinkRow[];
  unavailableItems: Set<string>;
  unavailableOptions: Set<string>;
}

export async function listMenuRows(brandId: string, branchId: string): Promise<MenuRows> {
  const [categories, items, sizes, groups, options, links, itemAvailability, optionAvailability] =
    await Promise.all([
      pool.query<MenuCategoryRow>(
        'select id, name from categories where brand_id = $1 and active order by sort_order, name',
        [brandId],
      ),
      pool.query<MenuItemRow>(
        `select id, category_id as "categoryId", name, description,
           image_url as "imageUrl", sort_order as "sortOrder"
         from items where brand_id = $1 and active order by sort_order, name`,
        [brandId],
      ),
      pool.query<MenuSizeRow>(
        `select id, item_id as "itemId", name, price_minor as "priceMinor",
           sort_order as "sortOrder", is_default as "isDefault"
         from item_sizes where brand_id = $1 and active order by sort_order, name`,
        [brandId],
      ),
      pool.query<MenuOptionGroupRow>(
        `select id, name, min_select as "minSelect", max_select as "maxSelect",
           sort_order as "sortOrder"
         from option_groups where brand_id = $1 and active order by sort_order, name`,
        [brandId],
      ),
      pool.query<MenuOptionRow>(
        `select id, group_id as "groupId", name, price_delta_minor as "priceDeltaMinor",
           sort_order as "sortOrder"
         from options where brand_id = $1 and active order by sort_order, name`,
        [brandId],
      ),
      pool.query<MenuLinkRow>(
        `select iog.item_id as "itemId", iog.group_id as "groupId",
           iog.sort_order as "sortOrder"
         from item_option_groups iog
         join items i on i.id = iog.item_id and i.brand_id = $1 and i.active
         join option_groups g on g.id = iog.group_id and g.brand_id = $1 and g.active
         order by iog.sort_order`,
        [brandId],
      ),
      pool.query<{ id: string }>(
        `select item_id as id from branch_item_availability
         where branch_id = $1 and available = false`,
        [branchId],
      ),
      pool.query<{ id: string }>(
        `select option_id as id from branch_option_availability
         where branch_id = $1 and available = false`,
        [branchId],
      ),
    ]);

  return {
    categories: categories.rows,
    items: items.rows,
    sizes: sizes.rows,
    groups: groups.rows,
    options: options.rows,
    links: links.rows,
    unavailableItems: new Set(itemAvailability.rows.map((row) => row.id)),
    unavailableOptions: new Set(optionAvailability.rows.map((row) => row.id)),
  };
}

export interface BranchMenuContext {
  theme: BrandTheme;
  brandId: string;
  branchId: string;
  currency: string;
  orderingEnabled: boolean;
  openingHours: OpeningHours | null;
  timezone: string;
}

/** The staff menu (S7) needs the same payload as a device, without a device session. */
export async function findBranchMenuContext(
  brandId: string,
  branchId: string,
): Promise<BranchMenuContext | null> {
  const { rows } = await pool.query<BranchMenuContext>(
    `select br.brand_id as "brandId", br.id as "branchId", t.theme, t.currency,
       br.ordering_enabled as "orderingEnabled", bs.opening_hours as "openingHours",
       br.timezone
     from branches br
     join brands t on t.id = br.brand_id
     left join branch_settings bs on bs.branch_id = br.id
     where br.id = $1 and br.brand_id = $2 and br.active and t.active`,
    [branchId, brandId],
  );
  return rows[0] ?? null;
}
