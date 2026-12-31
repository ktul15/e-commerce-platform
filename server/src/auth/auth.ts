import { Router, type RequestHandler } from 'express';
import type { PrismaClient, Role } from '@prisma/client';
import { compare, hash } from 'bcryptjs';
import { z } from 'zod';
import { ApiError } from '../shared/errors.js';
import {
  destroySession,
  establishSession,
  sessionCookieName,
} from '../security/session.js';
import type { Config } from '../config.js';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z
  .string()
  .min(8)
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72);
const credentials = z.object({ email, password });
const registration = credentials.extend({
  name: z.string().trim().min(1).max(100),
});
const publicUser = { id: true, email: true, name: true, role: true } as const;
// Valid bcrypt hash used to keep unknown-email verification on the password-hashing path.
const dummyHash = await hash('synthetic-unused-password', 12);

export function requireUser(db: PrismaClient): RequestHandler {
  return async (request, response, next) => {
    const user = request.session.userId
      ? await db.user.findUnique({
          where: { id: request.session.userId },
          select: publicUser,
        })
      : null;
    if (!user) throw new ApiError(401);
    response.locals.user = user;
    next();
  };
}

// Mount after requireUser; roles always come from the database, never the session/body.
export function requireRole(...roles: Role[]): RequestHandler {
  return (_request, response, next) => {
    if (!response.locals.user) throw new ApiError(401);
    if (!roles.includes(response.locals.user.role)) throw new ApiError(403);
    next();
  };
}

// Resource handlers supply the owner loaded from storage, never a client-provided owner.
export function requireOwner(
  ownerId: (response: Parameters<RequestHandler>[1]) => string,
): RequestHandler {
  return (_request, response, next) => {
    if (!response.locals.user) throw new ApiError(401);
    if (response.locals.user.id !== ownerId(response)) throw new ApiError(403);
    next();
  };
}

export function authRouter(db: PrismaClient, config: Config) {
  const router = Router();
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.post('/register', async (request, response) => {
    // Zod strips extra keys, including client-supplied role and ID.
    const input = registration.parse(request.body);
    const user = await db.user.create({
      data: {
        email: input.email,
        name: input.name,
        passwordHash: await hash(input.password, 12),
        role: 'CUSTOMER',
      },
      select: publicUser,
    });
    await establishSession(request, user.id);
    response.status(201).json({ user });
  });
  router.post('/login', async (request, response) => {
    const input = credentials.parse(request.body);
    const user = await db.user.findUnique({ where: { email: input.email } });
    const valid = await compare(
      input.password,
      user?.passwordHash ?? dummyHash,
    );
    if (!user || !valid) throw new ApiError(401);
    await establishSession(request, user.id);
    response.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  });
  router.get('/me', requireUser(db), (_request, response) => {
    response.json({ user: response.locals.user });
  });
  router.post('/logout', async (request, response) => {
    await destroySession(request);
    response
      .clearCookie(sessionCookieName, {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: config.NODE_ENV === 'production',
      })
      .status(204)
      .end();
  });
  return router;
}
