import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { sessionStore } from '../api/client';
import type { ListingDetails } from '../api/types';
import { amenities, details, fakeApi, page, renderApp, session } from '../test/fakeApi';
import type { Call } from '../test/fakeApi';
import { BuyerWorkspace } from './BuyerWorkspace';

const isSearch = (call: Call) => call.path === '/api/listings' && call.query.get('pageSize') === '9';

function setup(listing: ListingDetails = details(), onOffer = () => ({ status: 201, body: { offerAmount: 95_00_000 } as unknown })) {
  sessionStore.set(session());
  const calls = fakeApi((call) => {
    if (call.path === '/api/amenities') return { body: amenities };
    if (call.path === '/api/listings') return { body: page([{ id: 1, title: listing.title, status: listing.status }]) };
    if (call.method === 'POST') return onOffer();
    if (call.path === '/api/listings/1') return { body: listing };
    return undefined;
  });
  renderApp(<BuyerWorkspace buyerName="Aarav" />);
  return { calls, user: userEvent.setup() };
}

const openListing = async (user: ReturnType<typeof userEvent.setup>) => {
  const cards = await screen.findByRole('list', { name: 'Search results' });
  await user.click(within(cards).getByRole('button', { name: 'Lake House' }));
  return screen.findByRole('dialog', { name: 'Lake House' });
};

describe('BuyerWorkspace', () => {
  it('searches once after typing stops, not once per letter', async () => {
    const { calls, user } = setup();
    await screen.findByRole('heading', { name: '1 home' });

    await user.type(screen.getByLabelText('City'), 'mumbai');
    await waitFor(() => expect(calls.filter(isSearch).at(-1)?.query.get('city')).toBe('mumbai'));

    expect(calls.filter(isSearch)).toHaveLength(2); // The first load and one search.
    expect(window.location.search).toBe('?city=mumbai');
  });

  it('sends every selected amenity', async () => {
    const { calls, user } = setup();

    await user.click(await screen.findByRole('checkbox', { name: 'Pool' }));
    await user.click(screen.getByRole('checkbox', { name: 'Parking' }));

    await waitFor(() => expect(calls.filter(isSearch).at(-1)?.query.getAll('amenityIds')).toEqual(['1', '3']));
  });

  it('sends an offer and confirms it', async () => {
    const { calls, user } = setup();
    const dialog = await openListing(user);

    await user.type(within(dialog).getByLabelText(/Your offer/), '9500000');
    expect(within(dialog).getByText('₹95 lakh, 5% below the asking price.')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Send offer as Aarav' }));

    expect(await screen.findByText('Offer of ₹95,00,000 sent for Lake House')).toBeVisible();
    expect(calls.find((call) => call.method === 'POST')).toMatchObject({ path: '/api/listings/1/offers', body: { offerAmount: 95_00_000 } });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the reason when the API refuses an offer and keeps the dialog open', async () => {
    const { user } = setup(details(), () => ({ status: 409, body: { title: 'Listing is sold', detail: 'This home has been sold.' } }));
    const dialog = await openListing(user);

    await user.click(within(dialog).getByRole('button', { name: 'Asking price' }));
    await user.click(within(dialog).getByRole('button', { name: 'Send offer as Aarav' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This home has been sold.');
  });

  it('does not send an empty offer', async () => {
    const { calls, user } = setup();
    const dialog = await openListing(user);

    await user.click(within(dialog).getByRole('button', { name: 'Send offer as Aarav' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Enter the amount you want to offer.');
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  it('shows the pending offer instead of the form', async () => {
    const mine = { id: 9, listingId: 1, buyerName: 'AARAV', offerAmount: 90_00_000, status: 'Pending', createdAt: '2026-12-02T10:00:00Z' } as const;
    const { user } = setup(details({ offers: [mine] }));

    const dialog = await openListing(user);

    expect(within(dialog).getByText('Your offer is with the agent')).toBeVisible();
    expect(within(dialog).queryByRole('button', { name: /Send offer/ })).not.toBeInTheDocument();
  });
});
