import { ArrowRight } from 'lucide-react';
import { useListings } from '../api/queries';
import { ResidenceArt } from '../components/ResidenceArt';
import { money } from '../lib/format';
import { noFilters } from '../lib/useUrlFilters';

export function Hero({ onOpen }: { onOpen: (id: number) => void }) {
  const newest = useListings({ ...noFilters, status: 'Active' }, 1).data?.items[0];

  return (
    <section className="hero">
      <div className="hero-text">
        <h1>The lights are on.</h1>
        <p>Every home with lit windows is still available. Search by city, price and amenities, then send your offer to the agent.</p>
        {newest && (
          <button type="button" className="just-listed" onClick={() => onOpen(newest.id)}>
            <span>
              <small>Just listed in {newest.city}</small>
              <strong>{newest.title}</strong>
            </span>
            <span className="price">{money(newest.askingPrice)}</span>
            <ArrowRight size={20} aria-hidden />
          </button>
        )}
      </div>
      <div className="hero-art">{newest && <ResidenceArt listing={newest} wide />}</div>
    </section>
  );
}
