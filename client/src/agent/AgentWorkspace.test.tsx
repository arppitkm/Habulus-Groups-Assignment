import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { sessionStore } from '../api/client';
import type { ListingDetails, Offer } from '../api/types';
import { amenities, details, fakeApi, page, renderApp, session } from '../test/fakeApi';
import type { Call } from '../test/fakeApi';
import { AgentWorkspace } from './AgentWorkspace';

const offer = (id: number, buyerName: string, patch: Partial<Offer> = {}): Offer => ({
  id,
  listingId: 1,
  buyerName,
  offerAmount: 95_00_000,
  status: 'Pending',
  createdAt: `2026-12-0${id}T10:00:00Z`,
  ...patch,
});

/** `listing` is a function, so a test can change what the server returns later. */
function setup(listing: () => ListingDetails, onWrite: (call: Call) => { status?: number; body?: unknown } = () => ({ body: details() })) {
  sessionStore.set(session({ role: 'Agent', userName: 'Priya' }));
  const calls = fakeApi((call) => {
    if (call.method !== 'GET') return onWrite(call);
    if (call.path === '/api/amenities') return { body: amenities };
    if (call.path === '/api/analytics/summary') return { body: [{ city: 'Chennai', activeListings: 2, soldListings: 1, averageOfferAmount: null }] };
    if (call.path === '/api/listings') {
      const { offers, ...summary } = listing();
      return { body: page([{ ...summary, pendingOfferCount: offers.filter((o) => o.status === 'Pending').length }]) };
    }
    return { body: listing() };
  });
  renderApp(<AgentWorkspace />);
  return { calls, user: userEvent.setup() };
}

const writes = (calls: Call[]) => calls.filter((call) => call.method !== 'GET');

describe('AgentWorkspace', () => {
  it('filters the listings when a city card is chosen', async () => {
    const { calls, user } = setup(() => details());

    await user.click(await screen.findByRole('button', { name: /Chennai.*No offers yet/ }));

    await waitFor(() => expect(calls.some((call) => call.query.get('city') === 'Chennai')).toBe(true));
  });

  it('disables edit and delete for sold listings', async () => {
    setup(() => details({ status: 'Sold' }));

    expect(await screen.findByRole('button', { name: 'Edit Lake House' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete Lake House' })).toBeDisabled();
  });

  it('opens the editor with the current values and sends the version it loaded', async () => {
    const { calls, user } = setup(() => details());

    await user.click(await screen.findByRole('button', { name: 'Edit Lake House' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit listing' });
    expect(await within(dialog).findByLabelText(/Title/)).toHaveValue('Lake House');
    expect(await within(dialog).findByRole('checkbox', { name: 'Pool' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Parking' })).not.toBeChecked();

    await user.click(within(dialog).getByRole('checkbox', { name: 'Parking' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Gym' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Lake House saved')).toBeVisible();
    expect(writes(calls)[0]).toMatchObject({
      method: 'PUT',
      path: '/api/listings/1',
      body: { title: 'Lake House', city: 'Chennai', askingPrice: 1_00_00_000, amenityIds: [1, 3], version: 3 },
    });
  });

  it('explains a 409 and can load the latest version', async () => {
    let current = details();
    const { calls, user } = setup(
      () => current,
      (call) =>
        (call.body as { version: number }).version === current.version
          ? { body: current }
          : { status: 409, body: { title: 'Changed by someone else', detail: 'Load the latest version and try again.' } },
    );
    await user.click(await screen.findByRole('button', { name: 'Edit Lake House' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit listing' });
    await within(dialog).findByLabelText(/Title/);
    current = details({ title: 'Lake House with Jetty', version: 4 }); // Another agent saves first.

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Changed by someone else');
    expect(within(dialog).getByLabelText(/Title/)).toHaveValue('Lake House'); // Nothing typed is lost yet.

    await user.click(within(dialog).getByRole('button', { name: 'Load latest version' }));
    await waitFor(() => expect(within(dialog).getByLabelText(/Title/)).toHaveValue('Lake House with Jetty'));
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(writes(calls).map((call) => (call.body as { version: number }).version)).toEqual([3, 4]);
  });

  it('asks before accepting an offer and says what will happen', async () => {
    const { calls, user } = setup(() => details({ offers: [offer(1, 'Aarav'), offer(2, 'Meera'), offer(3, 'Kabir', { status: 'Rejected' })] }));

    await user.click(await screen.findByRole('button', { name: '2 pending offers' }));
    const names = within(await screen.findByRole('list', { name: 'Offers on Lake House' })).getAllByRole('listitem');
    expect(names.map((item) => item.querySelector('strong')?.textContent)).toEqual(['Aarav', 'Meera', 'Kabir']);

    await user.click(screen.getByRole('button', { name: 'Accept offer from Meera' }));
    const dialog = screen.getByRole('dialog', { name: 'Accept the offer from Meera?' });
    expect(dialog).toHaveTextContent('1 other pending offer will be rejected.');
    expect(writes(calls)).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Accept offer' }));

    expect(await screen.findByText('Lake House sold to Meera')).toBeVisible();
    expect(writes(calls)[0]).toMatchObject({ method: 'POST', path: '/api/offers/2/accept' });
  });

  it('shows a 409 when another agent was faster', async () => {
    const { user } = setup(
      () => details({ offers: [offer(1, 'Aarav')] }),
      () => ({ status: 409, body: { title: 'Changed by someone else', detail: 'Someone else changed this.' } }),
    );

    await user.click(await screen.findByRole('button', { name: '1 pending offer' }));
    await user.click(await screen.findByRole('button', { name: 'Accept offer from Aarav' }));
    await user.click(screen.getByRole('button', { name: 'Accept offer' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Changed by someone else');
  });

  it('shows why a listing cannot be deleted and leads to its offers', async () => {
    const { user } = setup(
      () => details({ offers: [offer(1, 'Aarav')] }),
      () => ({ status: 409, body: { title: 'Listing has pending offers', detail: 'Accept or reject the pending offer first.' } }),
    );

    await user.click(await screen.findByRole('button', { name: 'Delete Lake House' }));
    await user.click(screen.getByRole('button', { name: 'Delete listing' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Listing has pending offers');
    await user.click(screen.getByRole('button', { name: 'Show offers' }));

    expect(await screen.findByRole('list', { name: 'Offers on Lake House' })).toBeVisible();
  });

  it('checks a new listing before sending it', async () => {
    const { calls, user } = setup(() => details());

    await user.click(await screen.findByRole('button', { name: 'New listing' }));
    await user.click(screen.getByRole('button', { name: 'Create listing' }));

    expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual(['Enter a title.', 'Enter a city.', 'Enter an asking price.']);
    expect(writes(calls)).toHaveLength(0);
  });
});
