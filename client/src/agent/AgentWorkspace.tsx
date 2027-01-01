import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useListings } from '../api/queries';
import type { ListingFilters, ListingSummary } from '../api/types';
import { ErrorNote } from '../components/ErrorNote';
import { Pagination } from '../components/Pagination';
import { plural } from '../lib/format';
import { useDebouncedField } from '../lib/useDebouncedField';
import { noFilters } from '../lib/useUrlFilters';
import { CitySummary } from './CitySummary';
import { DeleteDialog } from './DeleteDialog';
import { CreateListing, EditListing } from './ListingEditor';
import { ListingRow } from './ListingRow';

const PAGE_SIZE = 8;

type Open = { kind: 'create' } | { kind: 'edit'; id: number } | { kind: 'delete'; listing: ListingSummary } | null;

export function AgentWorkspace() {
  const [filters, setFilters] = useState(noFilters);
  const [open, setOpen] = useState<Open>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const { data, error, isPending, isPlaceholderData, refetch } = useListings(filters, PAGE_SIZE, { live: true });

  const change = (patch: Partial<ListingFilters>) => setFilters((current) => ({ ...current, page: 1, ...patch }));
  const [city, setCity] = useDebouncedField(filters.city, (next) => change({ city: next }));

  // Deleting the last listing on a page removes that page. Go to the last one that exists.
  const lastPage = data && !isPlaceholderData ? Math.max(1, data.totalPages) : filters.page;
  if (filters.page > lastPage) setFilters({ ...filters, page: lastPage });

  const close = () => setOpen(null);
  const filtered = Boolean(filters.city || filters.status);

  return (
    <>
      <CitySummary selected={filters.city} onSelect={(next) => change({ city: next })} />

      <section className="page-width manager" aria-labelledby="manager-title">
        <div className="manager-head">
          <h2 id="manager-title">Listings</h2>
          <p className="muted" aria-live="polite">
            {data && plural(data.totalCount, 'listing')}
          </p>
          <button type="button" className="button" onClick={() => setOpen({ kind: 'create' })}>
            <Plus size={18} aria-hidden />
            New listing
          </button>
        </div>

        <search className="manager-filters">
          <label className="field">
            <span>City</span>
            <input type="text" value={city} onChange={(event) => setCity(event.target.value)} placeholder="Any city" maxLength={80} autoComplete="off" />
          </label>
          <label className="field">
            <span>Status</span>
            <select value={filters.status} onChange={(event) => change({ status: event.target.value as ListingFilters['status'] })}>
              <option value="">Active and sold</option>
              <option value="Active">Active</option>
              <option value="Sold">Sold</option>
            </select>
          </label>
          <label className="field">
            <span>Sort by</span>
            <select value={filters.sort} onChange={(event) => change({ sort: event.target.value as ListingFilters['sort'] })}>
              <option value="Newest">Newest first</option>
              <option value="PriceDesc">Price, high to low</option>
              <option value="PriceAsc">Price, low to high</option>
            </select>
          </label>
        </search>

        {error && !data && <ErrorNote error={error} onRetry={() => void refetch()} />}
        {(isPending || (isPlaceholderData && data.items.length === 0)) && <div className="loading-block" />}
        {data?.totalCount === 0 && !isPlaceholderData && (
          <div className="empty">
            <h3>{filtered ? 'No listings match these filters' : 'No listings yet'}</h3>
            <p>{filtered ? 'Try another city or status.' : 'Create your first listing and buyers can send offers right away.'}</p>
            {filtered && (
              <button type="button" className="button" onClick={() => change({ city: '', status: '' })}>
                Show all listings
              </button>
            )}
          </div>
        )}
        {data && data.items.length > 0 && (
          <>
            <ul className="rows" aria-label="Listings" data-loading={isPlaceholderData}>
              {data.items.map((listing) => (
                <ListingRow
                  key={listing.id}
                  listing={listing}
                  expanded={expandedId === listing.id}
                  onToggle={() => setExpandedId(expandedId === listing.id ? null : listing.id)}
                  onEdit={() => setOpen({ kind: 'edit', id: listing.id })}
                  onDelete={() => setOpen({ kind: 'delete', listing })}
                />
              ))}
            </ul>
            <div className="results-foot">
              <p className="muted">
                Page {data.pageNumber} of {data.totalPages}
              </p>
              <Pagination page={data.pageNumber} totalPages={data.totalPages} onChange={(page) => change({ page })} />
            </div>
          </>
        )}
      </section>

      {open?.kind === 'create' && <CreateListing onClose={close} />}
      {open?.kind === 'edit' && <EditListing id={open.id} onClose={close} />}
      {open?.kind === 'delete' && (
        <DeleteDialog
          listing={open.listing}
          onClose={close}
          onShowOffers={() => {
            setExpandedId(open.listing.id);
            close();
          }}
        />
      )}
    </>
  );
}
