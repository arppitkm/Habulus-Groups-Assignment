import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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

/** How often the Agent workspace looks for new offers. */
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

/** `fresh` ignores the cache when the component opens, so an edit starts from the latest version. */
export function useListing(id: number, { live = false, fresh = false } = {}) {
  return useQuery({
    queryKey: ['listing', id],
    queryFn: ({ signal }) => request<ListingDetails>(`/api/listings/${id}`, { signal }),
    refetchInterval: live && LIVE,
    refetchOnMount: fresh ? 'always' : true,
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
  return useMutation({
    mutationFn: write,
    onSettled: () =>
      Promise.all(['listings', 'listing', 'summary'].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))),
  });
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
