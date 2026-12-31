import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from './app.js';

describe('API scaffold', () => {
  it('returns a JSON health response', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
  it('returns a consistent JSON 404', async () => {
    const response = await request(app).get('/api/missing');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
  it('handles malformed JSON without exposing internals', async () => {
    const response = await request(app)
      .post('/api/missing')
      .set('Content-Type', 'application/json')
      .send('{');
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'INVALID_REQUEST', message: 'Invalid request body.' },
    });
  });
});
