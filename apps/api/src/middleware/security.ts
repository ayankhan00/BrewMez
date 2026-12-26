import type { RequestHandler } from 'express';
import helmet from 'helmet';
import { config } from '../config.js';
import { ApiError } from './error.js';

/** Section 11.4: helmet defaults, plus the CSP, HSTS and referrer policy named there. */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'", ...(config.webSentryOrigin ? [config.webSentryOrigin] : [])],
      frameAncestors: ["'none'"],
    },
  },
  hsts: { maxAge: 63072000, includeSubDomains: true },
  referrerPolicy: { policy: 'no-referrer' },
});

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Section 11.4: every non-GET request needs X-Requested-By: web and an Origin or Referer
 * on this site (SameSite=Lax is the first wall). Write bodies must be JSON.
 */
export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();

  try {
    if (req.header('x-requested-by') !== 'web') throw new ApiError('forbidden', 'Request rejected');

    const source = req.header('origin') ?? req.header('referer');
    if (!source) throw new ApiError('forbidden', 'Request rejected');
    if (new URL(source).origin !== new URL(config.publicBaseUrl).origin) {
      throw new ApiError('forbidden', 'Request rejected');
    }

    const contentType = req.header('content-type');
    if (contentType && !contentType.startsWith('application/json')) {
      throw new ApiError('forbidden', 'Request rejected');
    }

    next();
  } catch (error) {
    next(error instanceof ApiError ? error : new ApiError('forbidden', 'Request rejected'));
  }
};
