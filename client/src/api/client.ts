import type { Role, Session } from './types';

/** An error the user can act on. The text comes from the API's ProblemDetails. */
export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  /** Messages per request field, in camelCase: { askingPrice: "Enter an asking price." } */
  readonly fields: Record<string, string>;

  constructor(status: number, title: string, detail: string, fields: Record<string, string> = {}) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
    this.fields = fields;
  }
}

interface ProblemDetails {
  title?: string;
  detail?: string;
  errors?: Record<string, string[]>;
}

// --- Session -----------------------------------------------------------------------------------

// sessionStorage belongs to one tab. You can be an agent in one tab and a buyer in another.
const SESSION_KEY = 'habulus.session';
const listeners = new Set<() => void>();
let session = readSession();

function readSession(): Session | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null') as Session | null;
    return stored?.token && stored.userName && stored.role ? stored : null;
  } catch {
    return null;
  }
}

export const sessionStore = {
  get: () => session,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  set(next: Session | null) {
    session = next;
    if (next) sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else sessionStorage.removeItem(SESSION_KEY);
    listeners.forEach((listener) => listener());
  },
};

export async function login(userName: string, role: Role): Promise<Session> {
  const response = await send('/api/auth/login', { method: 'POST', body: { userName, role } }, null);
  const next = await read<Session>(response);
  sessionStore.set(next);
  return next;
}

// --- Requests ----------------------------------------------------------------------------------

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

let renewal: Promise<Session> | null = null;

/** Every API call goes through here: it adds the JWT and turns failures into ApiError. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const used = session;
  let response = await send(path, options, used?.token ?? null);

  // The token expired. Logging in needs no password here, so renew it once and repeat the call.
  if (response.status === 401 && used) {
    response = await send(path, options, (await renew(used)).token);
  }

  return read<T>(response);
}

/** Parallel calls share one renewal. If someone logged in again in the meantime, that session is used. */
function renew(expired: Session): Promise<Session> {
  if (session && session !== expired) return Promise.resolve(session);
  renewal ??= login(expired.userName, expired.role).finally(() => (renewal = null));
  return renewal;
}

async function send(path: string, { method = 'GET', body, signal }: RequestOptions, token: string | null) {
  const headers = new Headers({ Accept: 'application/json' });
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  try {
    return await fetch(path, { method, headers, signal, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(0, "Can't reach the server", 'Check that the API is running and your connection works, then try again.');
  }
}

async function read<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  if (response.ok) return (await response.json()) as T;

  const problem = (await response.json().catch(() => ({}))) as ProblemDetails;
  const fields = Object.fromEntries(
    Object.entries(problem.errors ?? {}).map(([name, messages]) => [name.charAt(0).toLowerCase() + name.slice(1), messages[0] ?? '']),
  );
  const messages = Object.values(fields).join(' ');
  if (messages) throw new ApiError(response.status, 'Check your input', messages, fields);

  // No readable body: for example a proxy error page while the API restarts.
  throw new ApiError(
    response.status,
    problem.detail && problem.title ? problem.title : 'The server could not finish this',
    problem.detail ?? 'Nothing is wrong on your side. Try again in a moment.',
  );
}
