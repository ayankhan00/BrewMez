import type { BrandTheme } from '@brewmez/shared';
import type { StaffRole } from '@brewmez/shared';
import type { PoolClient } from 'pg';
import { pool } from '../../db/pool.js';

export interface BranchRef {
  id: string;
  name: string;
}

export interface StaffRecord {
  id: string;
  brandId: string;
  brandName: string;
  theme: BrandTheme;
  email: string;
  name: string;
  passwordHash: string;
  role: StaffRole;
  active: boolean;
  failedLogins: number;
  lockedUntil: Date | null;
  mustChangePassword: boolean;
}

export interface SessionRecord extends StaffRecord {
  sessionId: string;
  branches: BranchRef[];
}

const STAFF_FIELDS = `
  u.id, u.brand_id as "brandId", b.name as "brandName", b.theme, u.email, u.name,
  u.password_hash as "passwordHash", u.role, u.active,
  u.failed_logins as "failedLogins", u.locked_until as "lockedUntil",
  u.must_change_password as "mustChangePassword"
`;

export async function findStaffByEmail(email: string): Promise<StaffRecord | null> {
  const { rows } = await pool.query<StaffRecord>(
    `select ${STAFF_FIELDS}
     from users u join brands b on b.id = u.brand_id
     where lower(u.email) = lower($1)
     limit 1`,
    [email],
  );
  return rows[0] ?? null;
}

export async function findStaffById(id: string): Promise<StaffRecord | null> {
  const { rows } = await pool.query<StaffRecord>(
    `select ${STAFF_FIELDS}
     from users u join brands b on b.id = u.brand_id
     where u.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

/**
 * Loads the user's branches through the session token. Branches are filtered by the
 * user's own brand, so a corrupt user_branches row cannot leak another brand.
 */
export async function findStaffBySession(tokenHash: string): Promise<SessionRecord | null> {
  const { rows } = await pool.query<SessionRecord>(
    `select ${STAFF_FIELDS}, s.id as "sessionId",
       coalesce(json_agg(json_build_object('id', br.id, 'name', br.name) order by br.name)
         filter (where br.id is not null), '[]'::json) as branches
     from staff_sessions s
     join users u on u.id = s.user_id
     join brands b on b.id = u.brand_id
     left join user_branches ub on ub.user_id = u.id
     left join branches br on br.id = ub.branch_id and br.brand_id = u.brand_id and br.active
     where s.token_hash = $1 and s.revoked_at is null and s.expires_at > now() and u.active
     group by u.id, b.name, b.theme, s.id`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function listBranchesForUser(userId: string, brandId: string): Promise<BranchRef[]> {
  const { rows } = await pool.query<{ branches: BranchRef[] }>(
    `select coalesce(json_agg(json_build_object('id', b.id, 'name', b.name) order by b.name)
       filter (where b.id is not null), '[]'::json) as branches
     from user_branches ub
     join branches b on b.id = ub.branch_id
     where ub.user_id = $1 and b.brand_id = $2 and b.active`,
    [userId, brandId],
  );
  return rows[0]?.branches ?? [];
}

/** Sliding lifetime: refreshed at most once an hour to keep reads cheap. */
export async function touchSession(sessionId: string): Promise<void> {
  await pool.query(
    `update staff_sessions
     set last_seen_at = now(), expires_at = now() + interval '14 days'
     where id = $1 and revoked_at is null and expires_at > now()
       and last_seen_at < now() - interval '1 hour'`,
    [sessionId],
  );
}

export async function insertSession(
  client: PoolClient,
  input: {
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    ipHash: string;
    userAgent: string | null;
  },
): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into staff_sessions (user_id, token_hash, expires_at, ip_hash, user_agent)
     values ($1, $2, $3, $4, $5) returning id`,
    [input.userId, input.tokenHash, input.expiresAt, input.ipHash, input.userAgent],
  );
  return rows[0]!.id;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await pool.query(
    'update staff_sessions set revoked_at = now() where id = $1 and revoked_at is null',
    [sessionId],
  );
}

export async function revokeOtherSessions(
  client: PoolClient,
  userId: string,
  keepSessionId: string,
): Promise<void> {
  await client.query(
    `update staff_sessions set revoked_at = now()
     where user_id = $1 and id <> $2 and revoked_at is null`,
    [userId, keepSessionId],
  );
}

export async function revokeAllSessions(client: PoolClient, userId: string): Promise<void> {
  await client.query(
    'update staff_sessions set revoked_at = now() where user_id = $1 and revoked_at is null',
    [userId],
  );
}

export async function recordLoginFailure(client: PoolClient, userId: string): Promise<void> {
  await client.query(
    `update users set
       failed_logins = case when failed_logins + 1 >= 5 then 0 else failed_logins + 1 end,
       locked_until = case when failed_logins + 1 >= 5 then now() + interval '15 minutes' else locked_until end,
       updated_at = now()
     where id = $1`,
    [userId],
  );
}

export async function recordLoginSuccess(client: PoolClient, userId: string): Promise<void> {
  await client.query(
    `update users set failed_logins = 0, locked_until = null, last_login_at = now(), updated_at = now()
     where id = $1`,
    [userId],
  );
}

export async function updatePassword(
  client: PoolClient,
  userId: string,
  passwordHash: string,
): Promise<void> {
  await client.query(
    `update users set password_hash = $2, must_change_password = false, updated_at = now()
     where id = $1`,
    [userId, passwordHash],
  );
}

export async function setTemporaryPassword(
  client: PoolClient,
  userId: string,
  passwordHash: string,
): Promise<void> {
  await client.query(
    `update users set password_hash = $2, must_change_password = true, updated_at = now()
     where id = $1`,
    [userId, passwordHash],
  );
}

export async function listBrands(): Promise<{ id: string; name: string; slug: string }[]> {
  const { rows } = await pool.query<{ id: string; name: string; slug: string }>(
    'select id, name, slug from brands order by created_at, id',
  );
  return rows;
}

export async function createStaffUser(
  client: PoolClient,
  input: {
    brandId: string;
    email: string;
    name: string;
    passwordHash: string;
    role: StaffRole;
    mustChangePassword: boolean;
  },
): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `insert into users (brand_id, email, name, password_hash, role, must_change_password)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [
      input.brandId,
      input.email,
      input.name,
      input.passwordHash,
      input.role,
      input.mustChangePassword,
    ],
  );
  return rows[0]!.id;
}

export async function assignAllBranches(
  client: PoolClient,
  userId: string,
  brandId: string,
): Promise<void> {
  await client.query(
    `insert into user_branches (user_id, branch_id)
     select $1, id from branches where brand_id = $2 and active
     on conflict do nothing`,
    [userId, brandId],
  );
}
