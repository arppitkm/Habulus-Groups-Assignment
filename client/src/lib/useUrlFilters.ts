import { useCallback, useEffect, useState } from 'react';
import type { ListingFilters, ListingSort } from '../api/types';
import { cleanMoney } from './format';

export const noFilters: ListingFilters = { city: '', maxPrice: '', status: '', amenityIds: [], sort: 'Newest', page: 1 };

const sorts: ListingSort[] = ['Newest', 'PriceAsc', 'PriceDesc'];

/** Reads filters from a query string. Anything invalid is ignored, because people edit and share links. */
export function parseFilters(search: string): ListingFilters {
  const params = new URLSearchParams(search);
  const status = params.get('status');
  const ids = params.getAll('amenity').map(Number).filter((id) => Number.isInteger(id) && id > 0);
  const page = Number(params.get('page'));
  return {
    city: (params.get('city') ?? '').slice(0, 80),
    maxPrice: cleanMoney(params.get('maxPrice') ?? ''),
    status: status === 'Active' || status === 'Sold' ? status : '',
    amenityIds: [...new Set(ids)].slice(0, 20),
    sort: sorts.find((sort) => sort === params.get('sort')) ?? 'Newest',
    page: Number.isInteger(page) && page >= 1 && page <= 100_000 ? page : 1,
  };
}

export function formatFilters(filters: ListingFilters): string {
  const params = new URLSearchParams();
  if (filters.city) params.set('city', filters.city);
  if (filters.maxPrice) params.set('maxPrice', filters.maxPrice);
  if (filters.status) params.set('status', filters.status);
  for (const id of filters.amenityIds) params.append('amenity', String(id));
  if (filters.sort !== 'Newest') params.set('sort', filters.sort);
  if (filters.page > 1) params.set('page', String(filters.page));
  const text = params.toString();
  return text ? `?${text}` : '';
}

/** Filters that live in the address bar, so a search survives a reload and can be shared. */
export function useUrlFilters() {
  const [filters, setFilters] = useState(() => parseFilters(window.location.search));

  useEffect(() => {
    const onBack = () => setFilters(parseFilters(window.location.search));
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  /** Any change except a page change goes back to page 1. Typing replaces the history entry. */
  const change = useCallback((patch: Partial<ListingFilters>, history: 'push' | 'replace' = 'push') => {
    const next = { ...parseFilters(window.location.search), page: 1, ...patch };
    const url = window.location.pathname + formatFilters(next);
    if (history === 'push') window.history.pushState(null, '', url);
    else window.history.replaceState(null, '', url);
    setFilters(next);
  }, []);

  return [filters, change] as const;
}
