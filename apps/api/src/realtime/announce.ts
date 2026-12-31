import type { RequestHandler } from 'express';
import { logger } from '../logger.js';
import { notifyBrandMenuChanged } from './notify.js';

/**
 * Every successful menu or settings write tells staff screens and customer phones to refetch.
 * It runs after the response, so a failed publish never turns a saved edit into an error.
 */
export const announceMenuChange: RequestHandler = (req, res, next) => {
  if (req.method === 'GET' || !req.staff) return next();
  const { brandId } = req.staff;
  res.once('finish', () => {
    if (res.statusCode >= 400) return;
    notifyBrandMenuChanged(brandId).catch((error: unknown) => {
      logger.error({ err: error, brandId }, 'menu.changed publish failed');
    });
  });
  next();
};
