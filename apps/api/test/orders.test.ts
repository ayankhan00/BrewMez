import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { resetDeviceLimits } from '../src/modules/customer/device-limit.js';
import { resetSessionRateLimiter } from '../src/modules/customer/session-limiter.js';
import { runOrderExpiry } from '../src/modules/orders/expiry.js';
import { CSRF_HEADERS } from './auth-fixtures.js';
import { resetDb, testPool } from './db.js';
import { createBrand, createBranch, createItem } from './fixtures.js';

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await resetDb();
  resetSessionRateLimiter();
  resetDeviceLimits();
});

interface Shop {
  brandId: string;
  branchId: string;
  tableId: string;
  qrToken: string;
}

interface Menu {
  categoryId: string;
  itemId: string;
  sizeId: string;
  groupId: string;
  optionId: string;
}

async function createShop(): Promise<Shop> {
  const brandId = await createBrand();
  const branchId = await createBranch(brandId);
  const qrToken = `qr-${brandId}`;
  const { rows } = await testPool.query<{ id: string }>(
    `insert into dining_tables (brand_id, branch_id, label, qr_token)
     values ($1, $2, 'T4', $3) returning id`,
    [brandId, branchId, qrToken],
  );
  return { brandId, branchId, tableId: rows[0]!.id, qrToken };
}

async function startSession(
  qrToken: string,
  clientDeviceId = 'device-12345678',
): Promise<string> {
  const response = await request(app)
    .post('/api/c/session')
    .set(CSRF_HEADERS)
    .send({ qrToken, clientDeviceId });
  expect(response.status).toBe(200);
  return (response.headers['set-cookie']?.[0] ?? '').split(';')[0] ?? '';
}

async function createMenu(brandId: string): Promise<Menu> {
  const { categoryId, itemId, sizeId } = await createItem(brandId);
  const group = await testPool.query<{ id: string }>(
    "insert into option_groups (brand_id, name, min_select, max_select) values ($1, 'Milk', 0, 1) returning id",
    [brandId],
  );
  const groupId = group.rows[0]!.id;
  const option = await testPool.query<{ id: string }>(
    `insert into options (brand_id, group_id, name, price_delta_minor)
     values ($1, $2, 'Oat Milk', 50000) returning id`,
    [brandId, groupId],
  );
  const optionId = option.rows[0]!.id;
  await testPool.query(
    'insert into item_option_groups (item_id, group_id, sort_order) values ($1, $2, 0)',
    [itemId, groupId],
  );
  return { categoryId, itemId, sizeId, groupId, optionId };
}

async function addGroup(
  brandId: string,
  itemId: string,
  minSelect: number,
  maxSelect: number,
  optionNames: string[],
): Promise<{ groupId: string; optionIds: string[] }> {
  const group = await testPool.query<{ id: string }>(
    'insert into option_groups (brand_id, name, min_select, max_select) values ($1, $2, $3, $4) returning id',
    [brandId, `Group ${randomUUID()}`, minSelect, maxSelect],
  );
  const groupId = group.rows[0]!.id;
  const optionIds: string[] = [];
  for (const name of optionNames) {
    const option = await testPool.query<{ id: string }>(
      `insert into options (brand_id, group_id, name, price_delta_minor)
       values ($1, $2, $3, 0) returning id`,
      [brandId, groupId, name],
    );
    optionIds.push(option.rows[0]!.id);
  }
  await testPool.query(
    'insert into item_option_groups (item_id, group_id, sort_order) values ($1, $2, 1)',
    [itemId, groupId],
  );
  return { groupId, optionIds };
}

function validBody(menu: Menu, overrides: Record<string, unknown> = {}) {
  return {
    items: [
      {
        itemId: menu.itemId,
        sizeId: menu.sizeId,
        quantity: 1,
        optionIds: [],
        ...overrides,
      },
    ],
    paymentPref: 'table',
  };
}

function place(cookie: string, body: object, key: string | null = 'order-key-1') {
  const call = request(app)
    .post('/api/c/orders')
    .set(CSRF_HEADERS)
    .set('cookie', cookie);
  if (key !== null) call.set('idempotency-key', key);
  return call.send(body);
}

async function cancelDirect(orderId: string): Promise<void> {
  await testPool.query("update orders set status = 'cancelled' where id = $1", [orderId]);
}

describe('POST /api/c/orders: the 7.2 pipeline', () => {
  it('places an order, snapshots names and prices, writes the audit row and is idempotent', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    const body = {
      items: [
        {
          itemId: menu.itemId,
          sizeId: menu.sizeId,
          quantity: 2,
          optionIds: [menu.optionId],
          note: 'extra hot',
        },
      ],
      note: 'table by the window',
      paymentPref: 'counter',
    };
    const created = await place(cookie, body, 'first-order');
    expect(created.status).toBe(201);
    const order = created.body.data;
    expect(order).toMatchObject({
      status: 'pending',
      paymentPref: 'counter',
      subtotalMinor: 204000,
      discountMinor: 0,
      taxMinor: 0,
      totalMinor: 204000,
      note: 'table by the window',
      rejectReason: null,
      tickets: [],
    });
    expect(order.shortCode).toMatch(/^#\d+$/);
    expect(order.items).toHaveLength(1);
    expect(order.items[0]).toMatchObject({
      itemId: menu.itemId,
      sizeId: menu.sizeId,
      optionIds: [menu.optionId],
      itemName: 'Latte',
      sizeName: 'Regular',
      quantity: 2,
      unitPriceMinor: 102000,
      lineTotalMinor: 204000,
      voided: false,
      note: 'extra hot',
      options: [{ name: 'Oat Milk', priceDeltaMinor: 50000 }],
    });

    const stored = await testPool.query<{
      status: string;
      source: string;
      table_session_id: string | null;
      short_code: string;
      business_date: string;
      total_minor: string;
      expires_at: Date;
    }>(
      `select status, source, table_session_id, short_code, business_date::text,
         total_minor, expires_at
       from orders where id = $1`,
      [order.id],
    );
    expect(stored.rows[0]).toMatchObject({
      status: 'pending',
      source: 'customer',
      table_session_id: null,
      short_code: order.shortCode,
      total_minor: '204000',
    });
    const ttlMinutes = (stored.rows[0]!.expires_at.getTime() - Date.now()) / 60_000;
    expect(ttlMinutes).toBeGreaterThan(9);
    expect(ttlMinutes).toBeLessThan(11);

    const line = await testPool.query<{
      item_name: string;
      size_name: string;
      station: string;
      unit_price_minor: string;
      line_total_minor: string;
    }>(
      `select item_name, size_name, station, unit_price_minor, line_total_minor
       from order_items where order_id = $1`,
      [order.id],
    );
    expect(line.rows[0]).toEqual({
      item_name: 'Latte',
      size_name: 'Regular',
      station: 'bar',
      unit_price_minor: '102000',
      line_total_minor: '204000',
    });

    const audit = await testPool.query<{ action: string; actor_type: string }>(
      'select action, actor_type from audit_log where entity_id = $1',
      [order.id],
    );
    expect(audit.rows).toEqual([{ action: 'order.created', actor_type: 'device' }]);

    // Step 3 runs before body validation: a retry with a broken body still returns the order.
    const retried = await place(cookie, {}, 'first-order');
    expect(retried.status).toBe(200);
    expect(retried.body.data.id).toBe(order.id);

    const count = await testPool.query<{ count: number }>(
      'select count(*)::int as count from orders',
    );
    expect(count.rows[0]!.count).toBe(1);
  });

  it('blocks a blocked device and an inactive table', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    await testPool.query(
      `insert into blocked_devices (brand_id, branch_id, client_device_id)
       values ($1, $2, 'device-12345678')`,
      [shop.brandId, shop.branchId],
    );
    const blocked = await place(cookie, validBody(menu));
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('device_blocked');

    await testPool.query('delete from blocked_devices');
    await testPool.query('update dining_tables set active = false where id = $1', [shop.tableId]);
    const inactive = await place(cookie, validBody(menu));
    expect(inactive.status).toBe(401);
    expect(inactive.body.error.code).toBe('session_expired');

    await testPool.query('update dining_tables set active = true where id = $1', [shop.tableId]);
    await testPool.query('update branches set active = false where id = $1', [shop.branchId]);
    const inactiveBranch = await place(cookie, validBody(menu));
    expect(inactiveBranch.body.error.code).toBe('session_expired');

    await testPool.query('update branches set active = true where id = $1', [shop.branchId]);
    await testPool.query('update brands set active = false where id = $1', [shop.brandId]);
    const inactiveBrand = await place(cookie, validBody(menu));
    expect(inactiveBrand.body.error.code).toBe('session_expired');
  });

  it('validates the body and the Idempotency-Key header', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    const missingKey = await place(cookie, validBody(menu), null);
    expect(missingKey.status).toBe(400);
    expect(missingKey.body.error.fields).toHaveProperty('idempotencyKey');

    const line = { itemId: menu.itemId, sizeId: menu.sizeId, quantity: 1, optionIds: [] };
    const cases: object[] = [
      { items: [], paymentPref: 'table' },
      { items: Array.from({ length: 31 }, () => line), paymentPref: 'table' },
      { items: [{ ...line, quantity: 0 }], paymentPref: 'table' },
      { items: [{ ...line, quantity: 21 }], paymentPref: 'table' },
      { items: [{ ...line, note: 'x'.repeat(201) }], paymentPref: 'table' },
      { items: [line], note: 'x'.repeat(301), paymentPref: 'table' },
      { items: [line], paymentPref: 'cash' },
    ];

    for (const body of cases) {
      const response = await place(cookie, body, `bad-${randomUUID()}`);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('validation_failed');
    }

    const count = await testPool.query<{ count: number }>(
      'select count(*)::int as count from orders',
    );
    expect(count.rows[0]!.count).toBe(0);
  });

  it('refuses a second pending order and another order after five in an hour', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    const first = await place(cookie, validBody(menu), 'pending-1');
    expect(first.status).toBe(201);

    const second = await place(cookie, validBody(menu), 'pending-2');
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('pending_limit');

    await cancelDirect(first.body.data.id);
    for (let index = 2; index <= 5; index += 1) {
      const placed = await place(cookie, validBody(menu), `limit-${index}`);
      expect(placed.status).toBe(201);
      await cancelDirect(placed.body.data.id);
    }

    const limited = await place(cookie, validBody(menu), 'limit-6');
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('rate_limited');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('rejects an unknown item, an inactive item, a foreign size, an inactive size and an unknown option', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const other = await createItem(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    const unknownItem = await place(
      cookie,
      { items: [{ ...validBody(menu).items[0], itemId: randomUUID() }], paymentPref: 'table' },
      'bad-item',
    );
    expect(unknownItem.status).toBe(422);
    expect(unknownItem.body.error.code).toBe('item_invalid');

    await testPool.query('update items set active = false where id = $1', [menu.itemId]);
    const inactiveItem = await place(cookie, validBody(menu), 'inactive-item');
    expect(inactiveItem.body.error.code).toBe('item_invalid');
    await testPool.query('update items set active = true where id = $1', [menu.itemId]);

    await testPool.query('update categories set active = false where id = $1', [menu.categoryId]);
    const inactiveCategory = await place(cookie, validBody(menu), 'inactive-category');
    expect(inactiveCategory.body.error.code).toBe('item_invalid');
    await testPool.query('update categories set active = true where id = $1', [menu.categoryId]);

    const foreignSize = await place(
      cookie,
      {
        items: [{ ...validBody(menu).items[0], sizeId: other.sizeId }],
        paymentPref: 'table',
      },
      'foreign-size',
    );
    expect(foreignSize.status).toBe(422);
    expect(foreignSize.body.error.code).toBe('size_invalid');

    await testPool.query('update item_sizes set active = false where id = $1', [menu.sizeId]);
    const inactiveSize = await place(cookie, validBody(menu), 'inactive-size');
    expect(inactiveSize.body.error.code).toBe('size_invalid');
    await testPool.query('update item_sizes set active = true where id = $1', [menu.sizeId]);

    const unknownOption = await place(
      cookie,
      { items: [{ ...validBody(menu).items[0], optionIds: [randomUUID()] }], paymentPref: 'table' },
      'unknown-option',
    );
    expect(unknownOption.status).toBe(422);
    expect(unknownOption.body.error.code).toBe('option_invalid');

    await testPool.query('update options set active = false where id = $1', [menu.optionId]);
    const inactiveOption = await place(
      cookie,
      { items: [{ ...validBody(menu).items[0], optionIds: [menu.optionId] }], paymentPref: 'table' },
      'inactive-option',
    );
    expect(inactiveOption.body.error.code).toBe('option_invalid');
    await testPool.query('update options set active = true where id = $1', [menu.optionId]);

    await testPool.query('update option_groups set active = false where id = $1', [menu.groupId]);
    const inactiveGroup = await place(
      cookie,
      { items: [{ ...validBody(menu).items[0], optionIds: [menu.optionId] }], paymentPref: 'table' },
      'inactive-group',
    );
    expect(inactiveGroup.body.error.code).toBe('option_invalid');
  });

  it('returns item_unavailable and option_unavailable with the affected ids', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    await testPool.query(
      `insert into branch_item_availability (branch_id, item_id, available) values ($1, $2, false)`,
      [shop.branchId, menu.itemId],
    );
    const item = await place(cookie, validBody(menu), 'sold-out-item');
    expect(item.status).toBe(409);
    expect(item.body.error.code).toBe('item_unavailable');
    expect(item.body.error.fields.itemIds).toEqual([menu.itemId]);

    await testPool.query(
      'update branch_item_availability set available = true where item_id = $1',
      [menu.itemId],
    );
    await testPool.query(
      `insert into branch_option_availability (branch_id, option_id, available) values ($1, $2, false)`,
      [shop.branchId, menu.optionId],
    );
    const option = await place(
      cookie,
      { items: [{ ...validBody(menu).items[0], optionIds: [menu.optionId] }], paymentPref: 'table' },
      'sold-out-option',
    );
    expect(option.status).toBe(409);
    expect(option.body.error.code).toBe('option_unavailable');
    expect(option.body.error.fields.optionIds).toEqual([menu.optionId]);
  });

  it('enforces min, max and duplicate option rules', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    const duplicate = await place(
      cookie,
      {
        items: [{ ...validBody(menu).items[0], optionIds: [menu.optionId, menu.optionId] }],
        paymentPref: 'table',
      },
      'duplicate-option',
    );
    expect(duplicate.status).toBe(422);
    expect(duplicate.body.error.code).toBe('option_rules_violated');
    expect(duplicate.body.error.fields.groupId).toEqual([menu.groupId]);

    const required = await addGroup(shop.brandId, menu.itemId, 1, 1, ['Whole milk']);
    const missing = await place(cookie, validBody(menu), 'missing-required');
    expect(missing.body.error.code).toBe('option_rules_violated');
    expect(missing.body.error.fields.groupId).toEqual([required.groupId]);

    await testPool.query('update options set active = false where id = $1', [
      required.optionIds[0],
    ]);
    const missingWithNoOptions = await place(cookie, validBody(menu), 'missing-with-no-options');
    expect(missingWithNoOptions.body.error.code).toBe('option_rules_violated');
    expect(missingWithNoOptions.body.error.fields.groupId).toEqual([required.groupId]);
    await testPool.query('update options set active = true where id = $1', [
      required.optionIds[0],
    ]);

    const capped = await addGroup(shop.brandId, menu.itemId, 0, 1, ['Vanilla', 'Caramel']);
    const tooMany = await place(
      cookie,
      {
        items: [
          {
            ...validBody(menu).items[0],
            optionIds: [required.optionIds[0]!, ...capped.optionIds],
          },
        ],
        paymentPref: 'table',
      },
      'too-many-options',
    );
    expect(tooMany.body.error.code).toBe('option_rules_violated');
    expect(tooMany.body.error.fields.groupId).toEqual([capped.groupId]);
  });

  it('enforces the order cap and blocks paused or closed ordering', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    await testPool.query(
      `insert into branch_settings (branch_id, max_order_total_minor) values ($1, 1000)`,
      [shop.branchId],
    );
    const capped = await place(cookie, validBody(menu), 'cap');
    expect(capped.status).toBe(422);
    expect(capped.body.error.code).toBe('order_cap_exceeded');

    await testPool.query('update branch_settings set max_order_total_minor = 1000000');
    await testPool.query('update branches set ordering_enabled = false where id = $1', [
      shop.branchId,
    ]);
    const paused = await place(cookie, validBody(menu), 'paused');
    expect(paused.status).toBe(409);
    expect(paused.body.error.code).toBe('ordering_closed');

    await testPool.query('update branches set ordering_enabled = true where id = $1', [
      shop.branchId,
    ]);
    const local = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Karachi',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date())
      .filter((part) => part.type === 'hour' || part.type === 'minute')
      .map((part) => Number(part.value));
    const pad = (value: number) => String(value).padStart(2, '0');
    const window = { open: `${pad((local[0]! + 1) % 24)}:00`, close: `${pad((local[0]! + 2) % 24)}:00` };
    await testPool.query(
      `update branch_settings set opening_hours = $2 where branch_id = $1`,
      [
        shop.branchId,
        JSON.stringify({
          mon: window,
          tue: window,
          wed: window,
          thu: window,
          fri: window,
          sat: window,
          sun: window,
        }),
      ],
    );
    const closed = await place(cookie, validBody(menu), 'closed');
    expect(closed.body.error.code).toBe('ordering_closed');

    const count = await testPool.query<{ count: number }>(
      'select count(*)::int as count from orders',
    );
    expect(count.rows[0]!.count).toBe(0);
  });

  it('increments short codes and restarts them for a new business date', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    const expected = await testPool.query<{ businessDate: string }>(
      // A shop without branch settings uses the default 04:00 local cutoff.
      `select (((now() at time zone 'Asia/Karachi') - interval '4 hours')::date)::text as "businessDate"`,
    );
    const businessDate = expected.rows[0]!.businessDate;
    const yesterday = await testPool.query<{ d: string }>(
      `select ($1::date - 1)::text as d`,
      [businessDate],
    );
    await testPool.query(
      `insert into branch_order_counters (branch_id, business_date, last_number)
       values ($1, $2, 41)`,
      [shop.branchId, yesterday.rows[0]!.d],
    );

    const first = await place(cookie, validBody(menu), 'code-1');
    expect(first.status).toBe(201);
    expect(first.body.data.shortCode).toBe('#1');
    const stored = await testPool.query<{ business_date: string }>(
      'select business_date::text from orders where id = $1',
      [first.body.data.id],
    );
    expect(stored.rows[0]!.business_date).toBe(businessDate);

    await cancelDirect(first.body.data.id);
    const second = await place(cookie, validBody(menu), 'code-2');
    expect(second.body.data.shortCode).toBe('#2');
  });

  it('limits device requests to 60 per minute', async () => {
    const shop = await createShop();
    const cookie = await startSession(shop.qrToken);

    for (let index = 0; index < 60; index += 1) {
      const response = await request(app).get('/api/c/menu').set('cookie', cookie);
      expect(response.status).toBe(200);
    }

    const limited = await request(app).get('/api/c/menu').set('cookie', cookie);
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('rate_limited');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe('customer order read and cancel', () => {
  it('lists, reads and cancels only this device’s orders', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    const created = await place(cookie, validBody(menu), 'read-cancel');
    const orderId = created.body.data.id as string;

    const list = await request(app).get('/api/c/orders').set('cookie', cookie);
    expect(list.status).toBe(200);
    expect(list.body.data.map((order: { id: string }) => order.id)).toEqual([orderId]);

    const detail = await request(app).get(`/api/c/orders/${orderId}`).set('cookie', cookie);
    expect(detail.status).toBe(200);
    expect(detail.body.data.id).toBe(orderId);

    const otherCookie = await startSession(shop.qrToken, 'device-other-12345678');
    const foreign = await request(app)
      .get(`/api/c/orders/${orderId}`)
      .set('cookie', otherCookie);
    expect(foreign.status).toBe(404);
    expect(foreign.body.error.code).toBe('not_found');

    const cancelled = await request(app)
      .post(`/api/c/orders/${orderId}/cancel`)
      .set(CSRF_HEADERS)
      .set('cookie', cookie);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe('cancelled');

    const again = await request(app)
      .post(`/api/c/orders/${orderId}/cancel`)
      .set(CSRF_HEADERS)
      .set('cookie', cookie);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('invalid_transition');

    const missing = await request(app)
      .get(`/api/c/orders/${randomUUID()}`)
      .set('cookie', cookie);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('not_found');
  });

  it('the expiry job moves a pending order past expires_at to expired', async () => {
    const shop = await createShop();
    const menu = await createMenu(shop.brandId);
    const cookie = await startSession(shop.qrToken);

    const created = await place(cookie, validBody(menu), 'expire-me');
    await testPool.query(
      "update orders set expires_at = now() - interval '1 minute' where id = $1",
      [created.body.data.id],
    );

    expect(await runOrderExpiry()).toBe(1);
    expect(await runOrderExpiry()).toBe(0);

    const detail = await request(app)
      .get(`/api/c/orders/${created.body.data.id}`)
      .set('cookie', cookie);
    expect(detail.body.data.status).toBe('expired');
  });
});
