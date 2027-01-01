import { useCitySummary } from '../api/queries';
import type { CitySummary as Summary } from '../api/types';
import { ErrorNote } from '../components/ErrorNote';
import { money } from '../lib/format';

interface Props {
  selected: string;
  onSelect: (city: string) => void;
}

/** One card per city. Choosing a card filters the listings below, choosing it again clears the filter. */
export function CitySummary({ selected, onSelect }: Props) {
  const { data, error, refetch } = useCitySummary();

  return (
    <section className="summary" aria-labelledby="summary-title">
      <div className="page-width">
        <h1 id="summary-title">Your cities</h1>
        {error && !data && <ErrorNote error={error} onRetry={() => void refetch()} />}
        <ul className="city-cards">
          {data?.map((summary) => {
            const active = selected.trim().toLowerCase() === summary.city.toLowerCase();
            return (
              <li key={summary.city}>
                <button type="button" className="city-card" aria-pressed={active} onClick={() => onSelect(active ? '' : summary.city)}>
                  <span className="city-name">{summary.city}</span>
                  <Windows summary={summary} />
                  <span className="city-facts">
                    <span>
                      <strong>{summary.activeListings}</strong> active
                    </span>
                    <span>
                      <strong>{summary.soldListings}</strong> sold
                    </span>
                  </span>
                  <span className="city-average">
                    <span>Average offer</span>
                    <strong>{summary.averageOfferAmount === null ? 'No offers yet' : money(Math.round(summary.averageOfferAmount))}</strong>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

const MAX_WINDOWS = 24;

/** One window per listing: lit when active, dark when sold. Large cities show the same proportion. */
function Windows({ summary: { activeListings, soldListings } }: { summary: Summary }) {
  const total = activeListings + soldListings;
  const shown = Math.min(total, MAX_WINDOWS);
  const lit = Math.round((activeListings / total) * shown);
  return (
    <span className="windows" aria-hidden>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} data-lit={i < lit} />
      ))}
    </span>
  );
}
