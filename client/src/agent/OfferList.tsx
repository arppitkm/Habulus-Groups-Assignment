import { useState } from 'react';
import { useAcceptOffer, useListing, useRejectOffer } from '../api/queries';
import type { ListingDetails, Offer } from '../api/types';
import { Dialog } from '../components/Dialog';
import { ErrorNote } from '../components/ErrorNote';
import { StatusTag } from '../components/StatusTag';
import { useToast } from '../components/Toast';
import { money, moment, moneyInWords, plural } from '../lib/format';

/** Offers on one listing, oldest first. The API sorts them by CreatedAt. */
export function OfferList({ listingId }: { listingId: number }) {
  const { data: listing, error, refetch } = useListing(listingId, { live: true });
  const reject = useRejectOffer();
  const toast = useToast();
  const [accepting, setAccepting] = useState<Offer | null>(null);

  if (error && !listing) {
    return (
      <div className="offers">
        <ErrorNote error={error} onRetry={() => void refetch()} />
      </div>
    );
  }
  if (!listing) return <p className="offers muted">Loading offers…</p>;
  if (listing.offers.length === 0) return <p className="offers muted">No offers yet. New ones appear here on their own.</p>;

  const highest = Math.max(...listing.offers.filter((offer) => offer.status === 'Pending').map((offer) => offer.offerAmount));

  return (
    <div className="offers">
      {reject.error && <ErrorNote error={reject.error} />}
      <ol aria-label={`Offers on ${listing.title}`}>
        {listing.offers.map((offer) => (
          <li key={offer.id} className="offer">
            <div>
              <strong>{offer.buyerName}</strong>
              <p className="muted">{moment(offer.createdAt)}</p>
            </div>
            <div>
              <strong className="amount">{money(offer.offerAmount)}</strong>
              <p className="muted">
                {difference(offer.offerAmount, listing.askingPrice)}
                {offer.status === 'Pending' && offer.offerAmount === highest && ', highest pending'}
              </p>
            </div>
            <StatusTag status={offer.status} />
            {offer.status === 'Pending' && (
              <div className="offer-actions">
                <button type="button" className="button small" onClick={() => setAccepting(offer)} aria-label={`Accept offer from ${offer.buyerName}`}>
                  Accept
                </button>
                <button
                  type="button"
                  className="button quiet small"
                  disabled={reject.isPending}
                  aria-label={`Reject offer from ${offer.buyerName}`}
                  onClick={() => reject.mutate(offer.id, { onSuccess: () => toast(`Offer from ${offer.buyerName} rejected`) })}
                >
                  Reject
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>
      {accepting && <AcceptDialog offer={accepting} listing={listing} onClose={() => setAccepting(null)} />}
    </div>
  );
}

function AcceptDialog({ offer, listing, onClose }: { offer: Offer; listing: ListingDetails; onClose: () => void }) {
  const accept = useAcceptOffer();
  const toast = useToast();
  const others = listing.offers.filter((other) => other.status === 'Pending' && other.id !== offer.id).length;

  return (
    <Dialog title={`Accept the offer from ${offer.buyerName}?`} size="small" onClose={onClose}>
      <p>
        {listing.title} will be sold for <strong>{money(offer.offerAmount)}</strong> ({moneyInWords(offer.offerAmount)}).
        {others > 0 && ` ${plural(others, 'other pending offer')} will be rejected.`} You can't undo this.
      </p>
      {accept.error && <ErrorNote error={accept.error} />}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onClose}>
          {accept.error ? 'Close' : 'Cancel'}
        </button>
        {!accept.error && (
          <button
            type="button"
            className="button"
            disabled={accept.isPending}
            onClick={() =>
              accept.mutate(offer.id, {
                onSuccess: () => {
                  toast(`${listing.title} sold to ${offer.buyerName}`);
                  onClose();
                },
              })
            }
          >
            {accept.isPending ? 'Accepting…' : 'Accept offer'}
          </button>
        )}
      </div>
    </Dialog>
  );
}

function difference(offer: number, asking: number): string {
  if (offer === asking) return 'At asking price';
  const percent = Math.max(0.1, Math.abs((offer / asking - 1) * 100));
  return `${percent.toLocaleString('en-IN', { maximumFractionDigits: 1 })}% ${offer < asking ? 'below' : 'above'} asking price`;
}
