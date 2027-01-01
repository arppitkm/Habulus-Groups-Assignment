import { describe, expect, it, vi } from 'vitest';
import { fakeApi, session } from '../test/fakeApi';
import { ApiError, login, request, sessionStore } from './client';

describe('request', () => {
  it('logs in, stores the session and sends the token with every call', async () => {
    const calls = fakeApi(({ path }) => ({ body: path.endsWith('login') ? session({ token: 'abc' }) : [] }));

    await login('Aarav', 'Buyer');
    await request('/api/amenities');

    expect(calls[0]?.body).toEqual({ userName: 'Aarav', role: 'Buyer' });
    expect(calls[1]?.token).toBe('abc');
    expect(JSON.parse(sessionStorage.getItem('habulus.session')!).token).toBe('abc');
  });

  it('renews an expired token once for parallel calls and repeats them', async () => {
    sessionStore.set(session({ token: 'expired' }));
    const calls = fakeApi(({ path, token }) => {
      if (path.endsWith('login')) return { body: session({ token: 'fresh' }) };
      return token === 'fresh' ? { body: { ok: true } } : { status: 401 };
    });

    const results = await Promise.all([request('/api/a'), request('/api/b'), request('/api/c')]);

    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(calls.filter((call) => call.path.endsWith('login'))).toHaveLength(1);
  });

  it('turns ProblemDetails into an ApiError', async () => {
    fakeApi(() => ({ status: 409, body: { title: 'Listing is sold', detail: 'It no longer takes offers.' } }));

    await expect(request('/api/x')).rejects.toMatchObject({ status: 409, title: 'Listing is sold', message: 'It no longer takes offers.' });
  });

  it('maps validation messages to field names', async () => {
    fakeApi(() => ({ status: 400, body: { title: 'One or more validation errors', errors: { AskingPrice: ['Enter an asking price.'] } } }));

    const error = await request('/api/x').catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).fields).toEqual({ askingPrice: 'Enter an asking price.' });
    expect((error as ApiError).message).toBe('Enter an asking price.');
  });

  it('does not blame the user for a server failure without details', async () => {
    fakeApi(() => ({ status: 500 }));

    await expect(request('/api/x')).rejects.toMatchObject({ status: 500, title: 'The server could not finish this' });
  });

  it('explains what to do when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));

    await expect(request('/api/x')).rejects.toMatchObject({ status: 0, title: "Can't reach the server" });
  });
});
