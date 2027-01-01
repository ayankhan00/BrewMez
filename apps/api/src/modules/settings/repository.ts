import type { BrandTheme } from '@brewmez/shared';
import type {
  OpeningHours,
  PaymentMethod,
  TaxRule,
  UpdateBranchSettingsRequest,
} from '@brewmez/shared';
import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';

export interface SettingsRow {
  branchId: string;
  branchName: string;
  timezone: string;
  taxRateBps: number;
  taxInclusive: boolean;
  brandId: string;
  brandName: string;
  theme: BrandTheme;
  primaryColor: string;
  logoUrl: string | null;
  showPoweredBy: boolean;
  pendingOrderTtlMin: number;
  maxOrderTotalMinor: string;
  deviceIdleExpiryMin: number;
  deviceHardExpiryMin: number;
  sessionCreatesPerIpHour: number;
  businessDayCutoffHour: number;
  staleTableHours: number;
  reopenWindowMin: number;
  openingHours: OpeningHours | null;
}

const SELECT_SETTINGS = `
  select br.id as "branchId", br.name as "branchName", br.timezone,
    br.tax_rate_bps as "taxRateBps", br.tax_inclusive as "taxInclusive",
    b.id as "brandId", b.name as "brandName", b.theme, b.primary_color as "primaryColor",
    b.logo_url as "logoUrl", b.show_powered_by as "showPoweredBy",
    coalesce(bs.pending_order_ttl_min, 10) as "pendingOrderTtlMin",
    coalesce(bs.max_order_total_minor, 1000000) as "maxOrderTotalMinor",
    coalesce(bs.device_idle_expiry_min, 60) as "deviceIdleExpiryMin",
    coalesce(bs.device_hard_expiry_min, 240) as "deviceHardExpiryMin",
    coalesce(bs.session_creates_per_ip_hour, 120) as "sessionCreatesPerIpHour",
    coalesce(bs.business_day_cutoff_hour, 4) as "businessDayCutoffHour",
    coalesce(bs.stale_table_hours, 3) as "staleTableHours",
    coalesce(bs.reopen_window_min, 30) as "reopenWindowMin",
    bs.opening_hours as "openingHours"
  from branches br
  join brands b on b.id = br.brand_id
  left join branch_settings bs on bs.branch_id = br.id
  where br.brand_id = $1 and br.id = $2`;

export async function ensureBranchSettings(branchId: string): Promise<void> {
  await pool.query(
    'insert into branch_settings (branch_id) values ($1) on conflict (branch_id) do nothing',
    [branchId],
  );
}

export async function findSettings(
  brandId: string,
  branchId: string,
): Promise<SettingsRow | null> {
  const { rows } = await pool.query<SettingsRow>(SELECT_SETTINGS, [brandId, branchId]);
  return rows[0] ?? null;
}

export async function saveBranch(
  client: PoolClient,
  brandId: string,
  branchId: string,
  patch: NonNullable<UpdateBranchSettingsRequest['branch']>,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [brandId, branchId];
  const add = (column: string, value: unknown) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  if (patch.name !== undefined) add('name', patch.name);
  if (patch.timezone !== undefined) add('timezone', patch.timezone);
  if (patch.taxRateBps !== undefined) add('tax_rate_bps', patch.taxRateBps);
  if (patch.taxInclusive !== undefined) add('tax_inclusive', patch.taxInclusive);
  if (sets.length === 0) return;

  await client.query(
    `update branches set ${sets.join(', ')}, updated_at = now() where brand_id = $1 and id = $2`,
    values,
  );
}

export async function saveBrand(
  client: PoolClient,
  brandId: string,
  patch: NonNullable<UpdateBranchSettingsRequest['brand']>,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [brandId];
  const add = (column: string, value: unknown) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  if (patch.theme !== undefined) add('theme', patch.theme);
  if (patch.primaryColor !== undefined) add('primary_color', patch.primaryColor);
  if (patch.logoUrl !== undefined) add('logo_url', patch.logoUrl);
  if (patch.showPoweredBy !== undefined) add('show_powered_by', patch.showPoweredBy);
  if (sets.length === 0) return;

  await client.query(
    `update brands set ${sets.join(', ')}, updated_at = now() where id = $1`,
    values,
  );
}

export async function saveSettings(
  client: PoolClient,
  branchId: string,
  patch: NonNullable<UpdateBranchSettingsRequest['settings']>,
): Promise<void> {
  const sets: string[] = [];
  const values: unknown[] = [branchId];
  const add = (column: string, value: unknown) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  if (patch.pendingOrderTtlMin !== undefined) add('pending_order_ttl_min', patch.pendingOrderTtlMin);
  if (patch.maxOrderTotalMinor !== undefined) add('max_order_total_minor', patch.maxOrderTotalMinor);
  if (patch.deviceIdleExpiryMin !== undefined) {
    add('device_idle_expiry_min', patch.deviceIdleExpiryMin);
  }
  if (patch.deviceHardExpiryMin !== undefined) {
    add('device_hard_expiry_min', patch.deviceHardExpiryMin);
  }
  if (patch.sessionCreatesPerIpHour !== undefined) {
    add('session_creates_per_ip_hour', patch.sessionCreatesPerIpHour);
  }
  if (patch.businessDayCutoffHour !== undefined) {
    add('business_day_cutoff_hour', patch.businessDayCutoffHour);
  }
  if (patch.staleTableHours !== undefined) add('stale_table_hours', patch.staleTableHours);
  if (patch.reopenWindowMin !== undefined) add('reopen_window_min', patch.reopenWindowMin);
  if (patch.openingHours !== undefined) add('opening_hours', JSON.stringify(patch.openingHours));
  if (sets.length === 0) return;

  await client.query(
    `update branch_settings set ${sets.join(', ')}, updated_at = now() where branch_id = $1`,
    values,
  );
}

export async function listTaxRules(branchId: string): Promise<TaxRule[]> {
  const { rows } = await pool.query<{ paymentMethod: PaymentMethod; rateBps: number }>(
    `select payment_method as "paymentMethod", rate_bps as "rateBps"
     from branch_tax_rules where branch_id = $1`,
    [branchId],
  );
  return rows;
}

export async function saveTaxRule(
  client: PoolClient,
  branchId: string,
  rule: TaxRule,
): Promise<void> {
  await client.query(
    `insert into branch_tax_rules (branch_id, payment_method, rate_bps)
     values ($1, $2, $3)
     on conflict (branch_id, payment_method) do update set rate_bps = excluded.rate_bps`,
    [branchId, rule.paymentMethod, rule.rateBps],
  );
}
