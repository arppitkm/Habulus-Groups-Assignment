import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type { ListingDetails, ListingSummary, Page, Session } from '../api/types';
import { ToastProvider } from '../components/Toast';

export interface Call {
  method: string;
  path: string;
  query: URLSearchParams;
  body: unknown;
  token: string | null;
}

/** `delay` in milliseconds, for tests that depend on which answer arrives first. */
type Reply = { status?: number; body?: unknown; delay?: number };

/** Replaces fetch. Returns the list of calls, so tests can check what was really sent. */
export function fakeApi(reply: (call: Call) => Reply | undefined): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', (input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'http://localhost');
    const call: Call = {
      method: init.method ?? 'GET',
      path: url.pathname,
      query: url.searchParams,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      token: new Headers(init.headers).get('Authorization')?.replace('Bearer ', '') ?? null,
    };
    calls.push(call);
    const { status = 200, body = {}, delay = 0 }: Reply = reply(call) ?? { status: 404, body: { title: 'Not found', detail: call.path } };
    const response = new Response(status === 204 ? null : JSON.stringify(body), { status });
    return delay ? new Promise((resolve) => setTimeout(() => resolve(response), delay)) : Promise.resolve(response);
  });
  return calls;
}

export function renderApp(ui: ReactNode) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>,
  );
}

export const amenities = ['Pool', 'Gym', 'Parking', 'EV Charger', 'Balcony'].map((name, i) => ({ id: i + 1, name }));

export const session = (patch: Partial<Session> = {}): Session => ({
  token: 'token-1',
  userName: 'Aarav',
  role: 'Buyer',
  expiresAt: '2030-01-01T00:00:00Z',
  ...patch,
});

export const details = (patch: Partial<ListingDetails> = {}): ListingDetails => ({
  id: 1,
  title: 'Lake House',
  city: 'Chennai',
  askingPrice: 1_00_00_000,
  status: 'Active',
  createdAt: '2026-12-01T10:00:00Z',
  version: 3,
  amenities: amenities.slice(0, 2),
  offers: [],
  ...patch,
});

export function page(items: Partial<ListingSummary>[], totalCount = items.length): Page<ListingSummary> {
  return {
    items: items.map((item) => {
      const { offers: _, ...summary } = details();
      return { ...summary, pendingOfferCount: 0, ...item };
    }),
    pageNumber: 1,
    pageSize: 9,
    totalCount,
    totalPages: Math.ceil(totalCount / 9),
  };
}
