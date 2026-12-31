import { rateLimit } from 'express-rate-limit';
import { errorBody } from '../shared/errors.js';

export function loginThrottle() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    // Single-process demo; never derive the key from an untrusted forwarded header.
    handler: (_request, response) => response.status(429).json(errorBody(429)),
  });
}
