import { ChevronDown, Pencil, Trash2 } from 'lucide-react';
import type { ListingSummary } from '../api/types';
import { ResidenceArt } from '../components/ResidenceArt';
import { StatusTag } from '../components/StatusTag';
import { money, plural } from '../lib/format';
import { OfferList } from './OfferList';

interface Props {
  listing: ListingSummary;
  expanded: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function ListingRow({ listing, expanded, onToggle, onEdit, onDelete }: Props) {
  const sold = listing.status === 'Sold';
  const offersId = `offers-${listing.id}`;

  return (
    <li className="row">
      <div className="row-main">
        <div className="row-art">
          <ResidenceArt listing={listing} />
        </div>
        <div className="row-title">
          <h3>{listing.title}</h3>
          <p className="muted">
            {listing.city}
            {listing.amenities.length > 0 && ` · ${listing.amenities.map((amenity) => amenity.name).join(', ')}`}
          </p>
        </div>
        <p className="price">{money(listing.askingPrice)}</p>
        <StatusTag status={listing.status} />
        <div className="row-actions">
          <button type="button" className="button quiet small" aria-expanded={expanded} aria-controls={offersId} onClick={onToggle}>
            {listing.pendingOfferCount > 0 ? plural(listing.pendingOfferCount, 'pending offer') : 'Offers'}
            <ChevronDown size={16} aria-hidden className="chevron" />
          </button>
          <button
            type="button"
            className="icon-button"
            disabled={sold}
            title={sold ? "Sold listings can't be edited" : 'Edit'}
            aria-label={`Edit ${listing.title}`}
            onClick={onEdit}
          >
            <Pencil size={18} aria-hidden />
          </button>
          <button
            type="button"
            className="icon-button"
            disabled={sold}
            title={sold ? "Sold listings can't be deleted" : 'Delete'}
            aria-label={`Delete ${listing.title}`}
            onClick={onDelete}
          >
            <Trash2 size={18} aria-hidden />
          </button>
        </div>
      </div>
      <div id={offersId} hidden={!expanded}>
        {expanded && <OfferList listingId={listing.id} />}
      </div>
    </li>
  );
}
