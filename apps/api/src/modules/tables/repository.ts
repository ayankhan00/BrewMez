import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';

export interface TableRow {
  id: string;
  label: string;
  active: boolean;
  qrToken: string;
}

const TABLE_FIELDS = 'id, label, active, qr_token as "qrToken"';

export async function listTables(brandId: string, branchId: string): Promise<TableRow[]> {
  const { rows } = await pool.query<TableRow>(
    `select ${TABLE_FIELDS} from dining_tables
     where brand_id = $1 and branch_id = $2`,
    [brandId, branchId],
  );
  return rows;
}

export async function findTable(
  brandId: string,
  branchId: string,
  id: string,
): Promise<TableRow | null> {
  const { rows } = await pool.query<TableRow>(
    `select ${TABLE_FIELDS} from dining_tables
     where brand_id = $1 and branch_id = $2 and id = $3`,
    [brandId, branchId, id],
  );
  return rows[0] ?? null;
}

/** Label uniqueness is enforced per branch, case-sensitively, by the database. */
export async function labelTaken(
  brandId: string,
  branchId: string,
  label: string,
  exceptId: string | null = null,
): Promise<boolean> {
  const { rowCount } = await pool.query(
    `select 1 from dining_tables
     where brand_id = $1 and branch_id = $2 and label = $3
       and ($4::uuid is null or id <> $4)`,
    [brandId, branchId, label, exceptId],
  );
  return (rowCount ?? 0) > 0;
}

export async function insertTable(
  client: PoolClient,
  input: { brandId: string; branchId: string; label: string; qrToken: string },
): Promise<TableRow> {
  const { rows } = await client.query<TableRow>(
    `insert into dining_tables (brand_id, branch_id, label, qr_token)
     values ($1, $2, $3, $4) returning ${TABLE_FIELDS}`,
    [input.brandId, input.branchId, input.label, input.qrToken],
  );
  return rows[0]!;
}

export async function saveTable(
  client: PoolClient,
  brandId: string,
  branchId: string,
  table: { id: string; label: string; active: boolean },
): Promise<void> {
  await client.query(
    `update dining_tables set label = $4, active = $5, updated_at = now()
     where brand_id = $1 and branch_id = $2 and id = $3`,
    [brandId, branchId, table.id, table.label, table.active],
  );
}

/** Locks the table row, then reports an open bill or an order still waiting for approval. */
export async function tableInUse(client: PoolClient, tableId: string): Promise<boolean> {
  await client.query('select 1 from dining_tables where id = $1 for update', [tableId]);
  const { rows } = await client.query<{ inUse: boolean }>(
    `select exists (select 1 from table_sessions where table_id = $1 and status = 'open')
         or exists (select 1 from orders where table_id = $1 and status = 'pending') as "inUse"`,
    [tableId],
  );
  return rows[0]!.inUse;
}

export async function setQrToken(
  client: PoolClient,
  brandId: string,
  branchId: string,
  id: string,
  qrToken: string,
): Promise<void> {
  await client.query(
    `update dining_tables set qr_token = $4, updated_at = now()
     where brand_id = $1 and branch_id = $2 and id = $3`,
    [brandId, branchId, id, qrToken],
  );
}

/** Rotating the QR is for a leaked code, so every device already inside is ejected too. */
export async function revokeTableDevices(client: PoolClient, tableId: string): Promise<string[]> {
  const { rows } = await client.query<{ id: string }>(
    `update device_sessions set revoked_at = now(), revoked_reason = 'qr_rotated'
     where table_id = $1 and revoked_at is null
     returning id`,
    [tableId],
  );
  return rows.map((row) => row.id);
}
