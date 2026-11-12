import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import type { PublicUser } from '@night-swarm/shared';
import { StaticAuthProvider, type AuthState } from '../auth/AuthContext';

export function authState(user: PublicUser | null): AuthState {
  return {
    user,
    token: user ? 'test-token' : null,
    personalBest: null,
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(async () => undefined),
  };
}

export const PLAYER: PublicUser = { id: 1, username: 'player1', role: 'player' };
export const ADMIN: PublicUser = { id: 2, username: 'boss', role: 'admin' };

export function renderWithAuth(ui: ReactElement, user: PublicUser | null = null) {
  return render(<StaticAuthProvider value={authState(user)}>{ui}</StaticAuthProvider>);
}

/** Replaces global fetch; the handler returns [status, body] for each call. */
export function mockFetch(handler: (url: string, init?: RequestInit) => [number, unknown]) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const [status, body] = handler(url, init);
    return new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}
