import type { ListingSummary } from '../api/types';
import { AmenityList } from '../components/Amenities';
import { ResidenceArt } from '../components/ResidenceArt';
import { money } from '../lib/format';

export function ListingCard({ listing, onOpen }: { listing: ListingSummary; onOpen: () => void }) {
  const sold = listing.status === 'Sold';
  return (
    <li className="card" data-sold={sold}>
      <div className="card-art">
        <ResidenceArt listing={listing} />
        {sold && <span className="sold-ribbon">Sold</span>}
      </div>
      <p className="card-city">{listing.city}</p>
      <h3>
        {/* The button covers the whole card, so the card is one large target with one name. */}
        <button type="button" onClick={onOpen}>
          {listing.title}
        </button>
      </h3>
      <p className="price">{money(listing.askingPrice)}</p>
      <AmenityList amenities={listing.amenities} />
      <span className="card-action" aria-hidden>
        {sold ? 'View details' : 'View and make an offer'}
      </span>
    </li>
  );
}
