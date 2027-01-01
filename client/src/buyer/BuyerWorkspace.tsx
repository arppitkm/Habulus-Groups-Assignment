import { useEffect, useRef, useState } from 'react';
import { useListings } from '../api/queries';
import { ErrorNote } from '../components/ErrorNote';
import { Pagination } from '../components/Pagination';
import { plural } from '../lib/format';
import { noFilters, useUrlFilters } from '../lib/useUrlFilters';
import { Filters } from './Filters';
import { Hero } from './Hero';
import { ListingCard } from './ListingCard';
import { ListingDialog } from './ListingDialog';

const PAGE_SIZE = 9;

export function BuyerWorkspace({ buyerName }: { buyerName: string }) {
  const [filters, changeFilters] = useUrlFilters();
  const [openId, setOpenId] = useState<number | null>(null);
  const results = useRef<HTMLElement>(null);
  const { data, error, isPending, isPlaceholderData, refetch } = useListings(filters, PAGE_SIZE);

  // A page can disappear, for example after a sale or through an old link. Go to the last one that exists.
  const lastPage = data && !isPlaceholderData ? Math.max(1, data.totalPages) : null;
  useEffect(() => {
    if (lastPage !== null && filters.page > lastPage) changeFilters({ page: lastPage }, 'replace');
  }, [lastPage, filters.page, changeFilters]);

  const filtered = Boolean(filters.city || filters.maxPrice || filters.status || filters.amenityIds.length);
  const first = data ? (data.pageNumber - 1) * data.pageSize + 1 : 0;

  return (
    <>
      <Hero onOpen={setOpenId} />
      <section className="page-width browse" ref={results} aria-label="Homes">
        <Filters filters={filters} onChange={changeFilters} />

        <div className="results-head">
          <h2 aria-live="polite">{data ? plural(data.totalCount, 'home') : 'Homes'}</h2>
          {filtered && (
            <button type="button" className="text-button" onClick={() => changeFilters({ ...noFilters, sort: filters.sort })}>
              Clear filters
            </button>
          )}
          <label className="sort">
            <span>Sort by</span>
            <select value={filters.sort} onChange={(event) => changeFilters({ sort: event.target.value as typeof filters.sort })}>
              <option value="Newest">Newest first</option>
              <option value="PriceAsc">Price, low to high</option>
              <option value="PriceDesc">Price, high to low</option>
            </select>
          </label>
        </div>

        {error && !data && <ErrorNote error={error} onRetry={() => void refetch()} />}
        {(isPending || (isPlaceholderData && data.items.length === 0)) && <CardSkeletons />}
        {data?.totalCount === 0 && !isPlaceholderData && (
          <div className="empty">
            <h3>No homes match this search</h3>
            <p>A home must have every amenity you select. Try removing one, or raise the maximum price.</p>
            {filtered && (
              <button type="button" className="button" onClick={() => changeFilters(noFilters)}>
                Show all homes
              </button>
            )}
          </div>
        )}
        {data && data.items.length > 0 && (
          <>
            <ul className="cards" aria-label="Search results" data-loading={isPlaceholderData}>
              {data.items.map((listing) => (
                <ListingCard key={listing.id} listing={listing} onOpen={() => setOpenId(listing.id)} />
              ))}
            </ul>
            <div className="results-foot">
              <p className="muted">
                Showing {first} to {first + data.items.length - 1} of {data.totalCount}
              </p>
              <Pagination
                page={data.pageNumber}
                totalPages={data.totalPages}
                onChange={(page) => {
                  changeFilters({ page });
                  results.current?.scrollIntoView();
                }}
              />
            </div>
          </>
        )}
      </section>
      {openId !== null && <ListingDialog key={openId} id={openId} buyerName={buyerName} onClose={() => setOpenId(null)} />}
    </>
  );
}

function CardSkeletons() {
  return (
    <ul className="cards" aria-label="Loading homes">
      {[1, 2, 3, 4, 5, 6].map((key) => (
        <li key={key} className="card skeleton" aria-hidden>
          <div className="card-art" />
          <div className="bar wide" />
          <div className="bar" />
        </li>
      ))}
    </ul>
  );
}
