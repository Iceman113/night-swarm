import type {
  AuthResponse,
  LeaderboardEntry,
  MeResponse,
  RunSnapshot,
  SavedRunResponse,
  ScoreCreatedResponse,
  ScoreSubmission,
} from '@night-swarm/shared';

/** Error returned by the API, with the HTTP status and validation details. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details: string[] = [],
  ) {
    super(message);
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string | null;
  /** Lets a request finish while the page is closing (save on reload). */
  keepalive?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      keepalive: options.keepalive,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server');
  }

  if (res.status === 204) return undefined as T;
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : {};
  if (!res.ok && !isJson && res.status >= 500) {
    // Not our API's JSON error: in development this is the Vite proxy failing to reach the API.
    throw new ApiError(res.status, 'Cannot reach the game server. Is the API running? Check the [server] lines in the terminal.');
  }
  if (!res.ok) {
    throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`, data.details ?? []);
  }
  return data as T;
}

export const api = {
  register: (username: string, password: string) =>
    request<AuthResponse>('/auth/register', { method: 'POST', body: { username, password } }),
  login: (username: string, password: string) =>
    request<AuthResponse>('/auth/login', { method: 'POST', body: { username, password } }),
  me: (token: string) => request<MeResponse>('/me', { token }),

  leaderboard: () => request<LeaderboardEntry[]>('/leaderboard'),
  submitScore: (token: string, body: ScoreSubmission) =>
    request<ScoreCreatedResponse>('/scores', { method: 'POST', body, token }),
  deleteScore: (token: string, id: number) => request<void>(`/scores/${id}`, { method: 'DELETE', token }),

  /** Returns null when the player has no saved run (404). */
  getSavedRun: async (token: string): Promise<SavedRunResponse | null> => {
    try {
      return await request<SavedRunResponse>('/runs/current', { token });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
  saveRun: (token: string, snapshot: RunSnapshot, keepalive = false) =>
    request<SavedRunResponse>('/runs/current', { method: 'PUT', body: snapshot, token, keepalive }),
  deleteSavedRun: (token: string) => request<void>('/runs/current', { method: 'DELETE', token }),
};
