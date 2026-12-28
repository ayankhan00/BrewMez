import { randomUUID } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { StaffRole, Station } from '@brewmez/shared';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { resetLoginRateLimiter } from '../src/modules/auth/login-limiter.js';
import { resetDeviceLimits } from '../src/modules/customer/device-limit.js';
import { resetSessionRateLimiter } from '../src/modules/customer/session-limiter.js';
import { clearHub } from '../src/realtime/hub.js';
import {
  CSRF_HEADERS,
  createAuthUser,
  createTenant,
  loginAgent,
  sessionCookie,
  type StaffAgent,
  type Tenant,
} from './auth-fixtures.js';
import { resetDb, testPool } from './db.js';
import { createTable } from './fixtures.js';

/** One test per bug found in the pre-pilot review (2026-12-24). */

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await resetDb();
  resetLoginRateLimiter();
  resetSessionRateLimiter();
  resetDeviceLimits();
  clearHub();
});

async function insertId(sql: string, params: unknown[]): Promise<string> {
  return (await testPool.query<{ id: string }>(`${sql} returning id`, params)).rows[0]!.id;
}

interface Item {
  categoryId: string;
  itemId: string;
  sizeId: string;
}

async function createStationItem(brandId: string, station: Station, name: string): Promise<Item> {
  const categoryId = await insertId(
    'insert into categories (brand_id, name, station) values ($1, $2, $3)',
    [brandId, `${station} ${name}`, station],
  );
  const itemId = await insertId(
    'insert into items (brand_id, category_id, name) values ($1, $2, $3)',
    [brandId, categoryId, name],
  );
  const sizeId = await insertId(
    `insert into item_sizes (brand_id, item_id, name, price_minor, is_default)
     values ($1, $2, 'Regular', 30000, true)`,
    [brandId, itemId],
  );
  return { categoryId, itemId, sizeId };
}

interface Shop {
  tenant: Tenant;
  tableId: string;
  latte: Item;
  croissant: Item;
}

async function createShop(): Promise<Shop> {
  const tenant = await createTenant('owner');
  return {
    tenant,
    tableId: await createTable(tenant.brandId, tenant.branchId, 'T7'),
    latte: await createStationItem(tenant.brandId, 'bar', 'Latte'),
    croissant: await createStationItem(tenant.brandId, 'kitchen', 'Croissant'),
  };
}

function line(item: Item, optionIds: string[] = [], quantity = 1) {
  return { itemId: item.itemId, sizeId: item.sizeId, quantity, optionIds };
}

function staffOrder(shop: Shop, items: unknown[], key: string = randomUUID()) {
  return shop.tenant.agent
    .post('/api/s/orders')
    .set(CSRF_HEADERS)
    .set('idempotency-key', key)
    .send({ tableId: shop.tableId, items, paymentPref: 'table' });
}

async function openPhone(shop: Shop, clientDeviceId = 'device-regression'): Promise<string> {
  const { rows } = await testPool.query<{ qr_token: string }>(
    'select qr_token from dining_tables where id = $1',
    [shop.tableId],
  );
  const response = await request(app)
    .post('/api/c/session')
    .set(CSRF_HEADERS)
    .send({ qrToken: rows[0]!.qr_token, clientDeviceId });
  expect(response.status).toBe(200);
  return sessionCookie(response);
}

function customerOrder(cookie: string, items: unknown[], key: string = randomUUID()) {
  return request(app)
    .post('/api/c/orders')
    .set(CSRF_HEADERS)
    .set('cookie', cookie)
    .set('idempotency-key', key)
    .send({ items, paymentPref: 'table' });
}

async function moveTicket(shop: Shop, orderId: string, station: Station, to: string) {
  const { rows } = await testPool.query<{ id: string }>(
    'select id from order_tickets where order_id = $1 and station = $2',
    [orderId, station],
  );
  const response = await shop.tenant.agent
    .post(`/api/s/tickets/${rows[0]!.id}/status`)
    .set(CSRF_HEADERS)
    .send({ to });
  expect(response.status).toBe(200);
}

async function loginRole(tenant: Tenant, role: StaffRole) {
  const user = await createAuthUser({
    brandId: tenant.brandId,
    branchIds: [tenant.branchId],
    role,
  });
  const { agent, response } = await loginAgent(user.email);
  return { id: user.id, agent, cookie: sessionCookie(response) };
}

interface LiveStream {
  status: number;
  text: () => string;
  ended: () => boolean;
}

/** Runs against a real socket, because supertest cannot hold an event stream open. */
async function withStreams(
  run: (open: (path: string, cookie: string) => Promise<LiveStream>) => Promise<void>,
): Promise<void> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(
      (path, cookie) =>
        new Promise((resolve, reject) => {
          const req = http.get({ host: '127.0.0.1', port, path, headers: { cookie } }, (res) => {
            let text = '';
            let ended = false;
            res.on('data', (chunk: Buffer) => (text += chunk.toString()));
            res.on('end', () => (ended = true));
            res.on('error', () => undefined);
            resolve({ status: res.statusCode!, text: () => text, ended: () => ended });
          });
          req.on('error', reject);
        }),
    );
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('orders', () => {
  async function shareMilk(shop: Shop): Promise<string> {
    const { brandId } = shop.tenant;
    const groupId = await insertId(
      "insert into option_groups (brand_id, name, min_select, max_select) values ($1, 'Milk', 0, 1)",
      [brandId],
    );
    for (const item of [shop.latte, shop.croissant]) {
      await testPool.query('insert into item_option_groups (item_id, group_id) values ($1, $2)', [
        item.itemId,
        groupId,
      ]);
    }
    return insertId(
      "insert into options (brand_id, group_id, name, price_delta_minor) values ($1, $2, 'Oat', 5000)",
      [brandId, groupId],
    );
  }

  it('accepts an option that two items in the same order share', async () => {
    const shop = await createShop();
    const oat = await shareMilk(shop);

    for (const [first, second, total] of [
      [[oat], [oat], 70000],
      [[oat], [], 65000],
      [[], [oat], 65000],
    ] as const) {
      const response = await staffOrder(shop, [
        line(shop.latte, [...first]),
        line(shop.croissant, [...second]),
      ]);
      expect(response.status).toBe(201);
      expect(response.body.data.totalMinor).toBe(total);
    }
  });

  it('still refuses an option that belongs only to another item', async () => {
    const shop = await createShop();
    const oat = await shareMilk(shop);
    await testPool.query('delete from item_option_groups where item_id = $1', [
      shop.croissant.itemId,
    ]);

    const response = await staffOrder(shop, [line(shop.latte), line(shop.croissant, [oat])]);
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('option_invalid');
  });

  it('keeps the lines in the order they were added', async () => {
    const shop = await createShop();
    const items = [shop.latte, shop.croissant, shop.latte, shop.croissant, shop.latte].map(
      (item, index) => line(item, [], index + 1),
    );
    const response = await staffOrder(shop, items);
    const quantities = response.body.data.items.map((entry: { quantity: number }) => entry.quantity);
    expect(quantities).toEqual([1, 2, 3, 4, 5]);
  });

  it('refuses a reused key when the customer cart changed', async () => {
    const shop = await createShop();
    const cookie = await openPhone(shop);
    const first = await customerOrder(cookie, [line(shop.latte)], 'same-key-1');
    expect(first.status).toBe(201);

    const retry = await customerOrder(cookie, [line(shop.latte)], 'same-key-1');
    expect(retry.status).toBe(200);
    expect(retry.body.data.id).toBe(first.body.data.id);

    const changed = await customerOrder(
      cookie,
      [line(shop.latte), line(shop.croissant)],
      'same-key-1',
    );
    expect(changed.status).toBe(409);
    expect(changed.body.error.code).toBe('idempotency_conflict');
  });

  it('refuses a reused staff key with a new cart and survives a double tap', async () => {
    const shop = await createShop();
    const taps = await Promise.all([
      staffOrder(shop, [line(shop.latte)], 'tap-1'),
      staffOrder(shop, [line(shop.latte)], 'tap-1'),
    ]);
    expect(taps.map((response) => response.status).sort()).toEqual([200, 201]);
    expect(taps[0]!.body.data.id).toBe(taps[1]!.body.data.id);

    const changed = await staffOrder(shop, [line(shop.latte, [], 2)], 'tap-1');
    expect(changed.status).toBe(409);

    const { brandId, branchId } = shop.tenant;
    const otherTable = { ...shop, tableId: await createTable(brandId, branchId, 'T8') };
    expect((await staffOrder(otherTable, [line(shop.latte)], 'tap-1')).status).toBe(409);
  });

  it('dates staff orders with the branch timezone and cutoff', async () => {
    const shop = await createShop();
    // 14 hours ahead and 11 hours behind UTC are never on the same date.
    for (const timezone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
      await shop.tenant.agent
        .patch('/api/a/branch-settings')
        .set(CSRF_HEADERS)
        .send({ branch: { timezone }, settings: { businessDayCutoffHour: 0 } });
      const response = await staffOrder(shop, [line(shop.latte)]);
      const { rows } = await testPool.query<{ matches: boolean }>(
        'select business_date = (now() at time zone $2)::date as matches from orders where id = $1',
        [response.body.data.id, timezone],
      );
      expect(rows[0]!.matches).toBe(true);
    }
  });

  it('rejects the waiting order of a blocked phone', async () => {
    const shop = await createShop();
    const cookie = await openPhone(shop, 'device-to-block');
    const order = await customerOrder(cookie, [line(shop.latte)]);

    const blocked = await shop.tenant.agent
      .post('/api/s/devices/block')
      .set(CSRF_HEADERS)
      .send({ clientDeviceId: 'device-to-block' });
    expect(blocked.status).toBe(200);

    expect((await shop.tenant.agent.get('/api/s/floor')).body.data.pending).toEqual([]);
    const stored = await shop.tenant.agent.get(`/api/s/orders/${order.body.data.id}`);
    expect(stored.body.data.status).toBe('rejected');
  });
});

describe('floor and tables', () => {
  it('counts an order once when both of its stations are ready', async () => {
    const shop = await createShop();
    const { id } = (await staffOrder(shop, [line(shop.latte), line(shop.croissant)])).body.data;
    await moveTicket(shop, id, 'bar', 'ready');
    await moveTicket(shop, id, 'kitchen', 'ready');

    const [table] = (await shop.tenant.agent.get('/api/s/floor')).body.data.tables;
    expect(table).toMatchObject({ runningTotalMinor: 60000, readyCount: 2, state: 'ready' });
  });

  it('completes an order when voiding removes its last open ticket', async () => {
    const shop = await createShop();
    const order = (await staffOrder(shop, [line(shop.latte), line(shop.croissant)])).body.data;
    await moveTicket(shop, order.id, 'bar', 'served');

    const response = await shop.tenant.agent
      .post(`/api/s/order-items/${order.items[1].id}/void`)
      .set(CSRF_HEADERS)
      .send({ reason: 'dropped' });
    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('completed');
  });

  it('will not deactivate a table with an open bill or a waiting order', async () => {
    const shop = await createShop();
    const deactivate = () =>
      shop.tenant.agent
        .patch(`/api/a/tables/${shop.tableId}`)
        .set(CSRF_HEADERS)
        .send({ active: false });

    const cookie = await openPhone(shop);
    const waiting = await customerOrder(cookie, [line(shop.latte)]);
    expect((await deactivate()).status).toBe(400);

    await shop.tenant.agent
      .post(`/api/s/orders/${waiting.body.data.id}/accept`)
      .set(CSRF_HEADERS);
    const refused = await deactivate();
    expect(refused.status).toBe(400);
    expect(refused.body.error.message).toContain('T7');

    const bill = await shop.tenant.agent.get(`/api/s/tables/${shop.tableId}/bill`);
    await shop.tenant.agent
      .post(`/api/s/table-sessions/${bill.body.data.sessionId}/close`)
      .set(CSRF_HEADERS)
      .send({ reason: 'abandoned', note: 'left' });
    expect((await deactivate()).status).toBe(200);
  });

  it('sorts table labels by number', async () => {
    const { tenant } = await createShop();
    for (const label of ['T10', 'T2', 'T1']) {
      await createTable(tenant.brandId, tenant.branchId, label);
    }
    const labels = (rows: { label: string }[]) => rows.map((row) => row.label);
    const floor = await tenant.agent.get('/api/s/floor');
    const admin = await tenant.agent.get('/api/a/tables');
    expect(labels(floor.body.data.tables)).toEqual(['T1', 'T2', 'T7', 'T10']);
    expect(labels(admin.body.data)).toEqual(['T1', 'T2', 'T7', 'T10']);
  });
});

describe('menu admin', () => {
  it('keeps the default size active and accepts a later size as default', async () => {
    const { tenant, latte } = await createShop();
    const patchSize = (id: string, body: object) =>
      tenant.agent.patch(`/api/a/sizes/${id}`).set(CSRF_HEADERS).send(body);

    const added = await tenant.agent
      .post(`/api/a/items/${latte.itemId}/sizes`)
      .set(CSRF_HEADERS)
      .send({ name: 'Large', priceMinor: 40000 });
    const largeId = added.body.data.id as string;
    expect((await patchSize(largeId, { active: false })).status).toBe(200);
    expect((await patchSize(largeId, { isDefault: true })).status).toBe(400);
    expect((await patchSize(largeId, { isDefault: true, active: true })).status).toBe(200);

    const created = await tenant.agent
      .post('/api/a/items')
      .set(CSRF_HEADERS)
      .send({
        name: 'Mocha',
        categoryId: latte.categoryId,
        sizes: [
          { name: 'S', priceMinor: 100 },
          { name: 'L', priceMinor: 200, isDefault: true },
        ],
      });
    expect(created.status).toBe(201);
    const defaults = created.body.data.sizes.map((size: { isDefault: boolean }) => size.isDefault);
    expect(defaults).toEqual([false, true]);
  });

  it('adds a new category after the existing ones', async () => {
    const { tenant } = await createShop();
    await testPool.query('update categories set sort_order = 5 where brand_id = $1', [
      tenant.brandId,
    ]);
    const created = await tenant.agent
      .post('/api/a/categories')
      .set(CSRF_HEADERS)
      .send({ name: 'AAA', station: 'bar' });
    expect(created.body.data.sortOrder).toBe(6);
  });
});

describe('live updates (section 9)', () => {
  it('lets every staff role listen and tells bar and kitchen about a new ticket', async () => {
    const shop = await createShop();
    await withStreams(async (open) => {
      const streams: LiveStream[] = [];
      for (const role of ['bar', 'kitchen', 'floor', 'manager'] as const) {
        streams.push(await open('/api/s/events', (await loginRole(shop.tenant, role)).cookie));
      }
      expect(streams.map((stream) => stream.status)).toEqual([200, 200, 200, 200]);

      expect((await staffOrder(shop, [line(shop.latte)])).status).toBe(201);
      await vi.waitFor(() => {
        for (const stream of streams) expect(stream.text()).toContain('event: ticket.updated');
      });
    });
  });

  it('tells the phone that ordered when its drink is being prepared and ready', async () => {
    const shop = await createShop();
    const cookie = await openPhone(shop);
    const orderId = (await customerOrder(cookie, [line(shop.latte)])).body.data.id as string;
    const accepted = await shop.tenant.agent
      .post(`/api/s/orders/${orderId}/accept`)
      .set(CSRF_HEADERS);
    expect(accepted.status).toBe(200);

    await withStreams(async (open) => {
      const phone = await open('/api/c/events', cookie);
      for (const status of ['preparing', 'ready']) {
        await moveTicket(shop, orderId, 'bar', status);
        await vi.waitFor(() => expect(phone.text()).toContain(`"status":"${status}"`));
      }
    });
  });

  it('publishes menu.changed to staff and phones after menu and settings edits', async () => {
    const shop = await createShop();
    const edits: [string, object][] = [
      [`/api/a/sizes/${shop.latte.sizeId}`, { priceMinor: 45000 }],
      [`/api/a/items/${shop.latte.itemId}`, { name: 'Flat White' }],
      ['/api/a/branch-settings', { branch: { name: 'Main' } }],
    ];
    await withStreams(async (open) => {
      const staff = await open('/api/s/events', (await loginRole(shop.tenant, 'bar')).cookie);
      const phone = await open('/api/c/events', await openPhone(shop));
      const count = (stream: LiveStream) => stream.text().split('event: menu.changed').length - 1;

      for (const [index, [path, body]] of edits.entries()) {
        expect((await shop.tenant.agent.patch(path).set(CSRF_HEADERS).send(body)).status).toBe(200);
        await vi.waitFor(() => {
          expect([count(staff), count(phone)]).toEqual([index + 1, index + 1]);
        });
      }
    });
  });

  it('cuts the stream of a login that signs out, is deactivated or is revoked', async () => {
    const { tenant } = await createShop();
    const post = (agent: StaffAgent, path: string) => agent.post(path).set(CSRF_HEADERS);
    await withStreams(async (open) => {
      const kept = await open('/api/s/events', (await loginRole(tenant, 'bar')).cookie);
      const endings: ((user: { id: string; agent: StaffAgent }) => request.Test)[] = [
        (user) => post(user.agent, '/api/s/auth/logout'),
        (user) =>
          tenant.agent.patch(`/api/a/users/${user.id}`).set(CSRF_HEADERS).send({ active: false }),
        (user) => post(tenant.agent, `/api/a/users/${user.id}/revoke-sessions`),
      ];
      for (const end of endings) {
        const user = await loginRole(tenant, 'floor');
        const stream = await open('/api/s/events', user.cookie);
        expect((await end(user)).status).toBe(200);
        await vi.waitFor(() => expect(stream.ended()).toBe(true));
      }
      expect(kept.ended()).toBe(false);
    });
  });

  it('tells phones when their QR code is rotated', async () => {
    const shop = await createShop();
    await withStreams(async (open) => {
      const phone = await open('/api/c/events', await openPhone(shop));
      const rotated = await shop.tenant.agent
        .post(`/api/a/tables/${shop.tableId}/rotate-qr`)
        .set(CSRF_HEADERS);
      expect(rotated.status).toBe(200);
      await vi.waitFor(() => {
        expect(phone.text()).toContain('event: session.revoked');
        expect(phone.ended()).toBe(true);
      });
    });
  });
});
