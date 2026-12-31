import type { RequestHandler } from 'express';
import { z } from 'zod';

export const idSchema = z.uuid();
export const quantitySchema = z.number().int().min(1).max(99);
const queryInteger = z
  .string()
  .regex(/^\d{1,9}$/)
  .transform(Number)
  .pipe(z.number().int());
export const paginationSchema = z.strictObject({
  page: queryInteger.pipe(z.number().min(1).max(10000)).default(1),
  pageSize: queryInteger.pipe(z.number().min(1).max(100)).default(20),
});
// Parsed values live in response.locals to avoid mutating Express 5's query getter.
export function validate(schemas: {
  body?: z.ZodType;
  params?: z.ZodType;
  query?: z.ZodType;
}): RequestHandler {
  return (request, response, next) => {
    try {
      response.locals.validated = Object.fromEntries(
        Object.entries(schemas).map(([part, schema]) => [
          part,
          schema.parse(request[part as 'body' | 'params' | 'query']),
        ]),
      );
      next();
    } catch (error) {
      next(error);
    }
  };
}
