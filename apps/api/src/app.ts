import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import type { Request } from 'express';
import { pinoHttp } from 'pino-http';
import { config } from './config.js';
import { pool } from './db/pool.js';
import { logger } from './logger.js';
import { errorHandler, notFound } from './middleware/error.js';
import { requestId } from './middleware/request-id.js';
import { csrfProtection, securityHeaders } from './middleware/security.js';
import { authenticate } from './middleware/auth.js';
import { authRouter } from './modules/auth/routes.js';
import { customerRouter } from './modules/customer/routes.js';
import { adminMenuRouter, availabilityRouter } from './modules/menu/routes.js';
import { customerOrdersRouter } from './modules/orders/routes.js';
import { staffOrdersRouter, staffDevicesRouter } from './modules/orders/staff-routes.js';
import { ticketsRouter } from './modules/orders/tickets-routes.js';
import { adminReportsRouter } from './modules/reports/routes.js';
import { adminSettingsRouter } from './modules/settings/routes.js';
import { adminStaffRouter } from './modules/staff/routes.js';
import { adminTablesRouter } from './modules/tables/routes.js';
import { customerEventsRouter, staffEventsRouter } from './realtime/routes.js';

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', config.trustProxy);

app.use(requestId);
app.use(
  pinoHttp({
    logger,
    genReqId: (req) => (req as Request).id,
  }),
);
app.use(securityHeaders);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(csrfProtection);

app.get('/healthz', async (req, res) => {
  try {
    await pool.query('select 1');
    res.json({ data: { status: 'ok' } });
  } catch (error) {
    logger.error({ err: error, reqId: req.id }, 'health check failed');
    res.status(503).json({
      error: { code: 'internal_error', message: 'Database unavailable' },
    });
  }
});

app.use('/api/s/auth', authRouter);
// Customer routes authenticate per route: /session is the only one without the ds cookie.
app.use('/api/c', customerRouter);
app.use('/api/c', customerOrdersRouter);
app.use('/api/c', customerEventsRouter);
// Staff and admin routes get the tenant context from the session cookie, never from the body.
app.use('/api/a', authenticate);
app.use('/api/a', adminMenuRouter);
app.use('/api/a', adminTablesRouter);
app.use('/api/a', adminStaffRouter);
app.use('/api/a', adminSettingsRouter);
app.use('/api/a', adminReportsRouter);
app.use('/api/s', authenticate);
// Every staff role listens for events, so this sits before the routers that guard all of /api/s.
app.use('/api/s', staffEventsRouter);
app.use('/api/s', availabilityRouter);
app.use('/api/s', ticketsRouter);
app.use('/api/s', staffOrdersRouter);
app.use('/api/s', staffDevicesRouter);

// One container serves the built web app (12.2). Without a build (dev, tests) the API 404s as before.
// WEB_DIST is resolved from the repo root so the value works from any cwd (npm run -w changes it).
const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const webDist = process.env.WEB_DIST
  ? resolve(repoRoot, process.env.WEB_DIST)
  : join(repoRoot, 'apps/web/dist');
const webIndex = join(webDist, 'index.html');
// Only production serves the built app, so a stale local dist never hides the API 404s in dev/tests.
if ((config.nodeEnv === 'production' || process.env.WEB_DIST) && existsSync(webIndex)) {
  app.use(express.static(webDist, { index: false }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (extname(req.path) || !req.accepts('html')) return next();
    if (req.path === '/api' || req.path.startsWith('/api/') || req.path === '/healthz') return next();
    res.sendFile(webIndex);
  });
}

app.use(notFound);
app.use(errorHandler);
