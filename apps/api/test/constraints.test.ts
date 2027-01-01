import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDb, testPool } from './db.js';
import {
  createBrand,
  createBranch,
  createDeviceSession,
  createItem,
  createOptionGroup,
  createOrder,
  createTable,
  createTableSession,
  createUser,
} from './fixtures.js';

beforeEach(resetDb);
afterAll(async () => {
  await testPool.end();
});

async function rejectsWith(promise: Promise<unknown>, code: string): Promise<void> {
  await expect(promise).rejects.toMatchObject({ code });
}

async function orderContext() {
  const brandId = await createBrand();
  const branchId = await createBranch(brandId);
  const tableId = await createTable(brandId, branchId);
  const deviceSessionId = await createDeviceSession(brandId, branchId, tableId);
  const orderId = await createOrder({ brandId, branchId, tableId, deviceSessionId });
  const { itemId, sizeId } = await createItem(brandId);
  return { brandId, branchId, tableId, deviceSessionId, orderId, itemId, sizeId };
}

function addLine(
  ctx: Awaited<ReturnType<typeof orderContext>>,
  quantity = 1,
  unitPriceMinor = 52000,
) {
  return testPool.query(
    `insert into order_items
       (brand_id, order_id, item_id, size_id, item_name, size_name, unit_price_minor, quantity, line_total_minor, station)
     values ($1, $2, $3, $4, 'Latte', 'Regular', $5, $6, $7, 'bar')`,
    [ctx.brandId, ctx.orderId, ctx.itemId, ctx.sizeId, unitPriceMinor, quantity, unitPriceMinor * quantity],
  );
}

describe('migrations', () => {
  it('applied every migration on a clean database', async () => {
    const { rows } = await testPool.query<{ name: string }>(
      'select name from schema_migrations order by name',
    );
    expect(rows.map((row) => row.name)).toEqual([
      '001_tenancy.sql',
      '002_staff.sql',
      '003_tables_devices.sql',
      '004_menu.sql',
      '005_orders_billing.sql',
      '006_audit_indexes.sql',
      '007_amendments.sql',
      '008_line_positions.sql',
      '009_brand_theme.sql',
    ]);
  });
});

describe('invariant 6.8.1: one open table session per table', () => {
  it('rejects a second open session and allows one after closing', async () => {
    const brandId = await createBrand();
    const branchId = await createBranch(brandId);
    const tableId = await createTable(brandId, branchId);

    const first = await createTableSession(brandId, branchId, tableId);
    await rejectsWith(createTableSession(brandId, branchId, tableId), '23505');

    await testPool.query("update table_sessions set status = 'closed' where id = $1", [first]);
    await expect(createTableSession(brandId, branchId, tableId)).resolves.toBeTruthy();
  });
});

describe('invariant 6.8.2: one pending order per device', () => {
  it('rejects a second pending order until the first is handled', async () => {
    const brandId = await createBrand();
    const branchId = await createBranch(brandId);
    const tableId = await createTable(brandId, branchId);
    const deviceSessionId = await createDeviceSession(brandId, branchId, tableId);
    const base = { brandId, branchId, tableId, deviceSessionId };

    const first = await createOrder(base);
    await rejectsWith(createOrder(base), '23505');

    await testPool.query("update orders set status = 'rejected' where id = $1", [first]);
    await expect(createOrder(base)).resolves.toBeTruthy();
  });

  it('rejects a reused idempotency key on the same device', async () => {
    const brandId = await createBrand();
    const branchId = await createBranch(brandId);
    const tableId = await createTable(brandId, branchId);
    const deviceSessionId = await createDeviceSession(brandId, branchId, tableId);
    const base = { brandId, branchId, tableId, deviceSessionId, idempotencyKey: 'same-key' };

    const first = await createOrder(base);
    await testPool.query("update orders set status = 'cancelled' where id = $1", [first]);
    await rejectsWith(createOrder(base), '23505');
  });
});

describe('invariant 6.8.7: money is never negative, quantities are 1 to 20', () => {
  it('rejects a negative order subtotal', async () => {
    const ctx = await orderContext();
    await rejectsWith(
      testPool.query('update orders set subtotal_minor = -1 where id = $1', [ctx.orderId]),
      '23514',
    );
  });

  it('rejects quantity 0 and 21, accepts 1 and 20', async () => {
    const ctx = await orderContext();
    await rejectsWith(addLine(ctx, 0), '23514');
    await rejectsWith(addLine(ctx, 21), '23514');
    await expect(addLine(ctx, 1)).resolves.toBeTruthy();
    await expect(addLine(ctx, 20)).resolves.toBeTruthy();
  });

  it('rejects a negative line price and a negative option delta', async () => {
    const ctx = await orderContext();
    await rejectsWith(addLine(ctx, 1, -100), '23514');

    const groupId = await createOptionGroup(ctx.brandId);
    await rejectsWith(
      testPool.query(
        "insert into options (brand_id, group_id, name, price_delta_minor) values ($1, $2, 'Oat', -1)",
        [ctx.brandId, groupId],
      ),
      '23514',
    );
  });

  it('rejects a negative payment amount', async () => {
    const brandId = await createBrand();
    const branchId = await createBranch(brandId);
    const tableId = await createTable(brandId, branchId);
    const userId = await createUser(brandId);
    const sessionId = await createTableSession(brandId, branchId, tableId);

    await rejectsWith(
      testPool.query(
        `insert into payments (brand_id, branch_id, table_session_id, method, subtotal_minor, amount_minor, recorded_by)
         values ($1, $2, $3, 'cash', 0, -1, $4)`,
        [brandId, branchId, sessionId, userId],
      ),
      '23514',
    );
  });
});

describe('invariant 6.8.9: one default active size per item', () => {
  it('rejects a second default size and allows non-default sizes', async () => {
    const brandId = await createBrand();
    const { itemId } = await createItem(brandId);

    await rejectsWith(
      testPool.query(
        "insert into item_sizes (brand_id, item_id, name, price_minor, is_default) values ($1, $2, 'Large', 62000, true)",
        [brandId, itemId],
      ),
      '23505',
    );

    await expect(
      testPool.query(
        "insert into item_sizes (brand_id, item_id, name, price_minor) values ($1, $2, 'Large', 62000)",
        [brandId, itemId],
      ),
    ).resolves.toBeTruthy();
  });

  it('lets another size become the default once the first is deactivated', async () => {
    const brandId = await createBrand();
    const { itemId } = await createItem(brandId);

    await testPool.query('update item_sizes set active = false where item_id = $1', [itemId]);
    await expect(
      testPool.query(
        "insert into item_sizes (brand_id, item_id, name, price_minor, is_default) values ($1, $2, 'Large', 62000, true)",
        [brandId, itemId],
      ),
    ).resolves.toBeTruthy();
  });
});

describe('column constraints', () => {
  it('rejects out-of-range tax rates', async () => {
    const brandId = await createBrand();
    await rejectsWith(
      testPool.query(
        "insert into branches (brand_id, name, slug, tax_rate_bps) values ($1, 'B', 'b', 10001)",
        [brandId],
      ),
      '23514',
    );
  });

  it('rejects option groups where min exceeds max', async () => {
    const brandId = await createBrand();
    await rejectsWith(createOptionGroup(brandId, 2, 1), '23514');
  });

  it('rejects unknown order statuses and payment preferences', async () => {
    const brandId = await createBrand();
    const branchId = await createBranch(brandId);
    const tableId = await createTable(brandId, branchId);
    const deviceSessionId = await createDeviceSession(brandId, branchId, tableId);

    await rejectsWith(
      createOrder({ brandId, branchId, tableId, deviceSessionId, status: 'cooking' }),
      '23514',
    );
    await rejectsWith(
      testPool.query(
        `insert into orders
           (brand_id, branch_id, table_id, device_session_id, payment_pref,
            subtotal_minor, total_minor, currency, idempotency_key, expires_at, short_code, business_date)
         values ($1, $2, $3, $4, 'bitcoin', 0, 0, 'PKR', 'k', now(), '#2', current_date)`,
        [brandId, branchId, tableId, deviceSessionId],
      ),
      '23514',
    );
  });

  it('allows one ticket per station per order', async () => {
    const ctx = await orderContext();
    const insertTicket = () =>
      testPool.query(
        "insert into order_tickets (brand_id, branch_id, order_id, station) values ($1, $2, $3, 'bar')",
        [ctx.brandId, ctx.branchId, ctx.orderId],
      );

    await expect(insertTicket()).resolves.toBeTruthy();
    await rejectsWith(insertTicket(), '23505');
  });

  it('treats staff email as case-insensitive unique', async () => {
    const brandId = await createBrand();
    await createUser(brandId, 'Owner@Example.com');
    await rejectsWith(createUser(brandId, 'owner@example.com'), '23505');
  });

  it('keeps table labels unique within a branch and allows them across branches', async () => {
    const brandId = await createBrand();
    const branchA = await createBranch(brandId);
    const branchB = await createBranch(brandId);

    await createTable(brandId, branchA, 'T1');
    await rejectsWith(createTable(brandId, branchA, 'T1'), '23505');
    await expect(createTable(brandId, branchB, 'T1')).resolves.toBeTruthy();
  });

  it('uses RESTRICT foreign keys', async () => {
    const brandId = await createBrand();
    await createBranch(brandId);
    await rejectsWith(
      testPool.query('delete from brands where id = $1', [brandId]),
      '23503',
    );
  });
});
