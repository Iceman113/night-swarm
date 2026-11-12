import { describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../api';

function stubFetch(status: number, body: string, contentType: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status, headers: { 'Content-Type': contentType } })),
  );
}

describe('API client error messages', () => {
  it('shows the API JSON error message', async () => {
    stubFetch(409, JSON.stringify({ error: 'Username is already taken' }), 'application/json');
    await expect(api.register('alice', 'password123')).rejects.toMatchObject({
      status: 409,
      message: 'Username is already taken',
    });
  });

  it('a non-JSON 500 (the dev proxy cannot reach the API) says the server is not running', async () => {
    stubFetch(500, '', 'text/plain');
    const error = await api.register('alice', 'password123').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toMatch(/Cannot reach the game server/);
  });

  it('a JSON 500 from the API keeps the API message', async () => {
    stubFetch(500, JSON.stringify({ error: 'Internal server error' }), 'application/json');
    await expect(api.register('alice', 'password123')).rejects.toMatchObject({ message: 'Internal server error' });
  });
});
