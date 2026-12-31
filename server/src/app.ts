import express, { type ErrorRequestHandler } from 'express';

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));
app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});
app.use((_request, response) => {
  response
    .status(404)
    .json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } });
});
const handleError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  _next,
) => {
  const status =
    error && typeof error === 'object' && 'status' in error
      ? error.status
      : 500;
  const isBadRequest = status === 400 || status === 413;
  response.status(isBadRequest ? status : 500).json({
    error: {
      code: isBadRequest ? 'INVALID_REQUEST' : 'INTERNAL_ERROR',
      message: isBadRequest
        ? 'Invalid request body.'
        : 'An unexpected error occurred.',
    },
  });
};
app.use(handleError);
