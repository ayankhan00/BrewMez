import { loadRootEnv } from './env.js';

loadRootEnv();

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

function integer(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`Environment variable ${name} must be a valid port number`);
  }
  return value;
}

function trustProxy(raw: string | undefined): boolean | number | string {
  if (!raw || raw === 'false') return false;
  if (raw === 'true') return true;
  const hops = Number(raw);
  if (Number.isInteger(hops) && hops >= 0) return hops;
  return raw;
}

function originOf(name: string): string | null {
  const raw = process.env[name];
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    throw new Error(`Environment variable ${name} must be a valid URL`);
  }
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
if (!['development', 'production', 'test'].includes(nodeEnv)) {
  throw new Error(`NODE_ENV must be development, production or test, got ${nodeEnv}`);
}

const publicBaseUrl = required('PUBLIC_BASE_URL');
try {
  new URL(publicBaseUrl);
} catch {
  throw new Error('PUBLIC_BASE_URL must be a valid URL');
}

const ipHashSecret = required('IP_HASH_SECRET');
if (ipHashSecret.length < 16) {
  throw new Error('IP_HASH_SECRET must be at least 16 characters');
}

export const config = {
  nodeEnv,
  port: integer('PORT', 3000),
  databaseUrl: required('DATABASE_URL'),
  publicBaseUrl,
  logLevel: process.env.LOG_LEVEL ?? 'info',
  ipHashSecret,
  trustProxy: trustProxy(process.env.TRUST_PROXY),
  sentryDsn: process.env.SENTRY_DSN,
  // Baked into the web build; the API needs it too, to allow the browser to reach that host.
  webSentryOrigin: originOf('VITE_SENTRY_DSN'),
} as const;
