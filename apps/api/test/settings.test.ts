import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { resetLoginRateLimiter } from '../src/modules/auth/login-limiter.js';
import { CSRF_HEADERS, createTenant, type Tenant } from './auth-fixtures.js';
import { resetDb, testPool } from './db.js';

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await resetDb();
  resetLoginRateLimiter();
});

function patchSettings(tenant: Tenant, body: Record<string, unknown>) {
  return tenant.agent.patch('/api/a/branch-settings').set(CSRF_HEADERS).send(body);
}

describe('branch settings', () => {
  it('persists a validated theme per brand and refuses manager writes atomically', async () => {
    const owner = await createTenant('owner');
    const manager = await createTenant('manager');
    const read = async (tenant: Tenant) =>
      (await tenant.agent.get('/api/a/branch-settings')).body.data.brand.theme;
    expect(await read(owner)).toBe('forest');
    expect((await patchSettings(owner, { brand: { theme: 'espresso' } })).status).toBe(200);
    expect((await patchSettings(owner, { brand: { theme: 'invalid' } })).status).toBe(400);
    expect(await read(owner)).toBe('espresso');
    expect((await owner.agent.get('/api/s/auth/me')).body.data.brand.theme).toBe('espresso');
    expect((await owner.agent.get('/api/s/menu')).body.data.theme).toBe('espresso');
    expect((await patchSettings(manager, {
      brand: { theme: 'night' }, branch: { name: 'Should not change' },
    })).status).toBe(403);
    expect(await read(manager)).toBe('forest');
    expect((await manager.agent.get('/api/a/branch-settings')).body.data.branch.name).toBe('Test Branch');
  });

  it('requires settings.other', async () => {
    expect((await request(app).get('/api/a/branch-settings')).status).toBe(401);

    for (const role of ['floor', 'bar', 'kitchen'] as const) {
      const tenant = await createTenant(role);
      expect((await tenant.agent.get('/api/a/branch-settings')).status).toBe(403);
    }
  });

  it('returns defaults for a branch with no settings row, with every tax method', async () => {
    const owner = await createTenant('owner');
    const response = await owner.agent.get('/api/a/branch-settings');

    expect(response.status).toBe(200);
    expect(response.body.data.branch).toMatchObject({
      id: owner.branchId,
      name: 'Test Branch',
      timezone: 'Asia/Karachi',
      taxRateBps: 0,
      taxInclusive: true,
    });
    expect(response.body.data.settings).toEqual({
      pendingOrderTtlMin: 10,
      maxOrderTotalMinor: 1000000,
      deviceIdleExpiryMin: 60,
      deviceHardExpiryMin: 240,
      sessionCreatesPerIpHour: 120,
      businessDayCutoffHour: 4,
      staleTableHours: 3,
      reopenWindowMin: 30,
      openingHours: null,
    });
    expect(response.body.data.taxRules).toEqual([
      { paymentMethod: 'cash', rateBps: 0 },
      { paymentMethod: 'card', rateBps: 0 },
      { paymentMethod: 'wallet', rateBps: 0 },
      { paymentMethod: 'other', rateBps: 0 },
    ]);
  });

  it('the owner saves branch, brand, settings, opening hours and tax rules', async () => {
    const owner = await createTenant('owner');

    const saved = await patchSettings(owner, {
      branch: { name: 'Pulse Gulberg', timezone: 'Asia/Karachi', taxInclusive: true },
      brand: { primaryColor: '#0f766e', logoUrl: 'https://pulse.pk/logo.png', showPoweredBy: false },
      settings: {
        pendingOrderTtlMin: 15,
        maxOrderTotalMinor: 2000000,
        deviceIdleExpiryMin: 90,
        businessDayCutoffHour: 5,
        staleTableHours: 4,
        reopenWindowMin: 45,
        openingHours: { mon: { open: '08:00', close: '01:00' } },
      },
      taxRules: [
        { paymentMethod: 'cash', rateBps: 1600 },
        { paymentMethod: 'card', rateBps: 800 },
      ],
    });

    expect(saved.status).toBe(200);
    expect(saved.body.data.branch.name).toBe('Pulse Gulberg');
    expect(saved.body.data.brand).toMatchObject({
      primaryColor: '#0f766e',
      logoUrl: 'https://pulse.pk/logo.png',
      showPoweredBy: false,
    });
    expect(saved.body.data.settings).toMatchObject({
      pendingOrderTtlMin: 15,
      maxOrderTotalMinor: 2000000,
      deviceIdleExpiryMin: 90,
      businessDayCutoffHour: 5,
      staleTableHours: 4,
      reopenWindowMin: 45,
      openingHours: { mon: { open: '08:00', close: '01:00' } },
    });
    expect(saved.body.data.taxRules).toEqual([
      { paymentMethod: 'cash', rateBps: 1600 },
      { paymentMethod: 'card', rateBps: 800 },
      { paymentMethod: 'wallet', rateBps: 0 },
      { paymentMethod: 'other', rateBps: 0 },
    ]);

    const reread = await owner.agent.get('/api/a/branch-settings');
    expect(reread.body.data).toEqual(saved.body.data);
  });

  it('a manager changes other settings but no security field', async () => {
    const manager = await createTenant('manager');

    expect((await patchSettings(manager, { branch: { name: 'Renamed' } })).status).toBe(200);
    expect(
      (await patchSettings(manager, { settings: { maxOrderTotalMinor: 500000 } })).status,
    ).toBe(403);
    expect(
      (await patchSettings(manager, { settings: { deviceIdleExpiryMin: 30 } })).status,
    ).toBe(403);
    expect((await patchSettings(manager, { brand: { showPoweredBy: false } })).status).toBe(403);
    expect(
      (await patchSettings(manager, {
        taxRules: [{ paymentMethod: 'cash', rateBps: 1700 }],
      })).status,
    ).toBe(403);
  });

  it('rejects a bad timezone, colour, empty body and duplicate tax method', async () => {
    const owner = await createTenant('owner');

    const timezone = await patchSettings(owner, { branch: { timezone: 'Mars/Olympus' } });
    expect(timezone.status).toBe(400);
    expect(timezone.body.error.fields['branch.timezone']).toBeDefined();

    expect((await patchSettings(owner, { brand: { primaryColor: 'teal' } })).status).toBe(400);
    expect((await patchSettings(owner, {})).status).toBe(400);

    const duplicated = await patchSettings(owner, {
      taxRules: [
        { paymentMethod: 'cash', rateBps: 1600 },
        { paymentMethod: 'cash', rateBps: 800 },
      ],
    });
    expect(duplicated.status).toBe(400);
    expect(duplicated.body.error.fields.taxRules).toBeDefined();
  });

  it('keeps each brand on its own branch settings', async () => {
    const first = await createTenant('owner');
    const second = await createTenant('owner');

    await patchSettings(first, {
      branch: { name: 'First Only' },
      settings: { maxOrderTotalMinor: 123400 },
    });

    const secondSettings = await second.agent.get('/api/a/branch-settings');
    expect(secondSettings.body.data.branch.id).toBe(second.branchId);
    expect(secondSettings.body.data.branch.name).toBe('Test Branch');
    expect(secondSettings.body.data.settings.maxOrderTotalMinor).toBe(1000000);

    const { rows } = await testPool.query<{ count: number }>(
      'select count(*)::int as count from branch_settings',
    );
    expect(rows[0]!.count).toBe(2);
  });
});
