import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getHealth } from './health';

beforeEach(() => vi.stubEnv('VITE_API_BASE_URL', ''));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe('getHealth', () => {
  it('reads the API health response', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ status: 'ok' })));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getHealth()).resolves.toEqual({ status: 'ok' });
    expect(fetchMock).toHaveBeenCalledWith('/api/health');
  });
  it('uses a configured API base URL and removes its trailing slash', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '/custom/');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ status: 'ok' })));
    vi.stubGlobal('fetch', fetchMock);
    await expect(getHealth()).resolves.toEqual({ status: 'ok' });
    expect(fetchMock).toHaveBeenCalledWith('/custom/health');
  });
  it('rejects HTTP failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
    );
    await expect(getHealth()).rejects.toThrow('unavailable');
  });
  it('rejects unexpected response bodies', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
    await expect(getHealth()).rejects.toThrow('unexpected response');
  });
});
