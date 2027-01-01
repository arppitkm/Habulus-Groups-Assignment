import { useListing } from '../api/queries';
import type { ListingDetails } from '../api/types';
import { AmenityList } from '../components/Amenities';
import { Dialog } from '../components/Dialog';
import { ErrorNote } from '../components/ErrorNote';
import { ResidenceArt } from '../components/ResidenceArt';
import { day, money, moment, plural } from '../lib/format';
import { OfferForm } from './OfferForm';

interface Props {
  id: number;
  buyerName: string;
  onClose: () => void;
}

export function ListingDialog({ id, buyerName, onClose }: Props) {
  const { data: listing, error, refetch } = useListing(id);

  if (!listing) {
    return (
      <Dialog title={error ? 'This home could not be loaded' : 'Loading…'} size="large" onClose={onClose}>
        {error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : <div className="loading-block" />}
      </Dialog>
    );
  }

  return (
    <Dialog
      title={listing.title}
      size="large"
      onClose={onClose}
      cover={
        <div className="dialog-cover">
          <ResidenceArt listing={listing} />
        </div>
      }
    >
      <p className="dialog-lead">
        {listing.city} · Listed {day(listing.createdAt)}
      </p>
      <p className="price large">{money(listing.askingPrice)}</p>
      <AmenityList amenities={listing.amenities} />
      <OfferPanel listing={listing} buyerName={buyerName} onClose={onClose} />
    </Dialog>
  );
}

function OfferPanel({ listing, buyerName, onClose }: { listing: ListingDetails; buyerName: string; onClose: () => void }) {
  // The API treats "Aarav" and "aarav" as the same buyer, so this does too.
  const mine = listing.offers.filter((offer) => offer.buyerName.toLowerCase() === buyerName.toLowerCase());
  const latest = mine.at(-1);

  if (latest?.status === 'Accepted') {
    return (
      <div className="notice good">
        <strong>Your offer was accepted</strong>
        <p>The agent accepted your offer of {money(latest.offerAmount)}. Congratulations on your new home.</p>
      </div>
    );
  }

  if (listing.status === 'Sold') {
    return (
      <div className="notice">
        <strong>This home has been sold</strong>
        <p>{latest ? `Your offer of ${money(latest.offerAmount)} was not accepted.` : 'It no longer takes offers.'}</p>
      </div>
    );
  }

  if (latest?.status === 'Pending') {
    return (
      <div className="notice">
        <strong>Your offer is with the agent</strong>
        <p>
          You offered {money(latest.offerAmount)} on {moment(latest.createdAt)}. You can send a new offer if the agent declines this one.
        </p>
      </div>
    );
  }

  const others = listing.offers.filter((offer) => offer.status === 'Pending').length;
  return (
    <>
      {latest?.status === 'Rejected' && (
        <div className="notice">
          <strong>Your last offer was declined</strong>
          <p>The agent declined {money(latest.offerAmount)}. You can send a new offer.</p>
        </div>
      )}
      <OfferForm listing={listing} buyerName={buyerName} onSent={onClose} />
      {others > 0 && <p className="muted">{plural(others, 'other offer is', 'other offers are')} waiting for an answer on this home.</p>}
    </>
  );
}
