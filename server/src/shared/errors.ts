import type { ErrorRequestHandler, RequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';

const messages = {
  400: ['INVALID_REQUEST', 'Invalid request body.'],
  401: ['UNAUTHENTICATED', 'Sign in to continue.'],
  403: ['FORBIDDEN', 'This action is not allowed.'],
  404: ['NOT_FOUND', 'Resource not found.'],
  409: ['CONFLICT', 'The request conflicts with the current state.'],
  413: ['PAYLOAD_TOO_LARGE', 'Request body is too large.'],
  415: ['UNSUPPORTED_MEDIA_TYPE', 'Use application/json for request bodies.'],
  429: ['RATE_LIMITED', 'Too many attempts. Try again later.'],
  500: ['INTERNAL_ERROR', 'An unexpected error occurred.'],
} as const;
export class ApiError extends Error {
  constructor(public readonly status: keyof typeof messages) {
    super(messages[status][1]);
  }
}
export function errorBody(status: keyof typeof messages) {
  const [code, message] = messages[status];
  return { error: { code, message } };
}
export const notFound: RequestHandler = (_request, _response, next) =>
  next(new ApiError(404));
export const handleError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) return next(error);
  let status: keyof typeof messages = 500;
  if (error instanceof ApiError) status = error.status;
  else if (error instanceof ZodError) status = 400;
  else if (
    error instanceof URIError &&
    'status' in error &&
    error.status === 400
  )
    status = 400;
  else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (['P2002', 'P2003', 'P2034'].includes(error.code)) status = 409;
    else if (error.code === 'P2025') status = 404;
  } else if (error && typeof error === 'object' && 'type' in error) {
    // Only recognize body-parser failures; never reflect arbitrary error messages.
    if (
      [
        'entity.parse.failed',
        'request.aborted',
        'request.size.invalid',
      ].includes(String(error.type))
    )
      status = 400;
    else if (error.type === 'entity.too.large') status = 413;
    else if (
      ['charset.unsupported', 'encoding.unsupported'].includes(
        String(error.type),
      )
    )
      status = 415;
  }
  response.status(status).json(errorBody(status));
};
