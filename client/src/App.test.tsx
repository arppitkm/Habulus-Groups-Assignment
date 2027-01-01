import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { sessionStore } from './api/client';
import { App } from './App';
import { amenities, details, fakeApi, page, renderApp, session } from './test/fakeApi';

function setup(reply: Parameters<typeof fakeApi>[0]) {
  const calls = fakeApi((call) => {
    if (call.method !== 'GET') return reply(call);
    if (call.path === '/api/amenities') return { body: amenities };
    if (call.path === '/api/listings') return { body: page([{}]) };
    return { body: call.path === '/api/analytics/summary' ? [] : details() };
  });
  renderApp(<App />);
  return { calls, user: userEvent.setup() };
}

it('keeps the name dialog open and explains why a name could not be saved', async () => {
  sessionStore.set(session());
  let up = false;
  const { user } = setup(() => (up ? { body: session({ userName: 'Diya' }) } : { status: 503 }));

  await user.click(await screen.findByRole('button', { name: /Change name/ }));
  const dialog = screen.getByRole('dialog', { name: 'Change your name' });
  await user.clear(within(dialog).getByLabelText(/Name/));
  await user.type(within(dialog).getByLabelText(/Name/), 'Diya');
  await user.click(within(dialog).getByRole('button', { name: 'Save name' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('The server could not finish this');

  up = true;
  await user.click(within(dialog).getByRole('button', { name: 'Save name' }));

  expect(await screen.findByRole('button', { name: /Signed in as Diya/ })).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('creates one listing when the button is double-clicked', async () => {
  sessionStore.set(session({ role: 'Agent', userName: 'Priya' }));
  const { calls, user } = setup(() => ({ status: 201, body: details() }));

  await user.click(await screen.findByRole('button', { name: 'New listing' }));
  const dialog = screen.getByRole('dialog', { name: 'New listing' });
  await user.type(within(dialog).getByLabelText(/Title/), 'Lake House');
  await user.type(within(dialog).getByLabelText(/City/), 'Chennai');
  await user.type(within(dialog).getByLabelText(/Asking price/), '10000000');
  const create = within(dialog).getByRole('button', { name: 'Create listing' });
  // Both clicks land before React has drawn the disabled button, like a fast double click in a browser.
  fireEvent.click(create);
  fireEvent.click(create);

  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1);
});

it('confirms an offer and closes the dialog, even when the refreshed listing arrives first', async () => {
  sessionStore.set(session());
  let sent = false;
  const offer = { id: 9, listingId: 1, buyerName: 'Aarav', offerAmount: 1_00_00_000, status: 'Pending' as const, createdAt: '2026-12-02T10:00:00Z' };
  const calls = fakeApi((call) => {
    if (call.method === 'POST') {
      sent = true;
      return { status: 201, body: offer };
    }
    if (call.path === '/api/amenities') return { body: amenities };
    if (call.path === '/api/listings') return { body: page([{}]), delay: sent ? 100 : 0 };
    return { body: details({ offers: sent ? [offer] : [] }) };
  });
  renderApp(<App />);
  const user = userEvent.setup();

  const results = await screen.findByRole('list', { name: 'Search results' });
  await user.click(within(results).getByRole('button', { name: /Lake House/ }));
  await user.click(await screen.findByRole('button', { name: 'Asking price' }));
  await user.click(screen.getByRole('button', { name: 'Send offer as Aarav' }));

  expect(await screen.findByText('Offer of ₹1,00,00,000 sent for Lake House')).toBeVisible();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(calls.filter((call) => call.method === 'POST')).toHaveLength(1);
});
