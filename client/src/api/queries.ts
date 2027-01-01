import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { request } from './client';
import type {
  Amenity,
  CitySummary,
  ListingDetails,
  ListingFilters,
  ListingInput,
  ListingSummary,
  Offer,
  Page,
} from './types';

/** The API's upper limit for prices and offers: 1,000 crore rupees. */
export const MAX_MONEY = 10_000_000_000;

export function toSearchParams(filters: ListingFilters, pageSize: number): string {
  const params = new URLSearchParams();
  if (filters.city.trim()) params.set('city', filters.city.trim());
  if (filters.maxPrice) params.set('maxPrice', String(Math.min(Number(filters.maxPrice), MAX_MONEY)));
  if (filters.status) params.set('status', filters.status);
  for (const id of filters.amenityIds) params.append('amenityIds', String(id));
  params.set('sort', filters.sort);
  params.set('pageNumber', String(filters.page));
  params.set('pageSize', String(pageSize));
  return params.toString();
}

export function useAmenities() {
  return useQuery({
    queryKey: ['amenities'],
    queryFn: ({ signal }) => request<Amenity[]>('/api/amenities', { signal }),
    staleTime: Infinity,
  });
}

/** How often open offers and the Agent workspace are refreshed. */
const LIVE = 15_000;

export function useListings(filters: ListingFilters, pageSize: number, { live = false } = {}) {
  const search = toSearchParams(filters, pageSize);
  return useQuery({
    queryKey: ['listings', search],
    queryFn: ({ signal }) => request<Page<ListingSummary>>(`/api/listings?${search}`, { signal }),
    placeholderData: keepPreviousData, // Keep the old results on screen while the next ones load.
    refetchInterval: live && LIVE,
  });
}

/**
 * One listing with its offers. Always loaded again when opened and refreshed while open: a buyer should see
 * the agent's answer, and an edit has to start from the latest version.
 */
export function useListing(id: number) {
  return useQuery({
    queryKey: ['listing', id],
    queryFn: ({ signal }) => request<ListingDetails>(`/api/listings/${id}`, { signal }),
    refetchInterval: LIVE,
    refetchOnMount: 'always',
  });
}

export function useCitySummary() {
  return useQuery({
    queryKey: ['summary'],
    queryFn: ({ signal }) => request<CitySummary[]>('/api/analytics/summary', { signal }),
    refetchInterval: LIVE,
  });
}

/** After any write, including a failed one, refresh what is on screen. A 409 means our copy was out of date. */
function useWrite<TInput, TResult>(write: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  const sending = useRef(false);
  const mutation = useMutation({
    mutationFn: write,
    onSettled: () => {
      sending.current = false;
      // Not awaited: the refreshed listing can replace the form that is still waiting to confirm its own success.
      for (const key of ['listings', 'listing', 'summary']) void queryClient.invalidateQueries({ queryKey: [key] });
    },
  });

  // Buttons are disabled while `isPending`, but that takes one render. A fast double click lands before it and would send twice.
  const mutate = (...args: Parameters<typeof mutation.mutate>) => {
    if (sending.current) return;
    sending.current = true;
    mutation.mutate(...args);
  };
  return { ...mutation, mutate };
}

export const useSubmitOffer = (listingId: number) =>
  useWrite((offerAmount: number) =>
    request<Offer>(`/api/listings/${listingId}/offers`, { method: 'POST', body: { offerAmount } }),
  );

export const useCreateListing = () =>
  useWrite((input: ListingInput) => request<ListingDetails>('/api/listings', { method: 'POST', body: input }));

export const useUpdateListing = (id: number) =>
  useWrite((input: ListingInput & { version: number }) =>
    request<ListingDetails>(`/api/listings/${id}`, { method: 'PUT', body: input }),
  );

export const useDeleteListing = () =>
  useWrite((id: number) => request<void>(`/api/listings/${id}`, { method: 'DELETE' }));

export const useAcceptOffer = () =>
  useWrite((offerId: number) => request<ListingDetails>(`/api/offers/${offerId}/accept`, { method: 'POST' }));

export const useRejectOffer = () =>
  useWrite((offerId: number) => request<Offer>(`/api/offers/${offerId}/reject`, { method: 'PATCH' }));
