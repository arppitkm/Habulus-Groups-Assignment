import type { ListingStatus, OfferStatus } from '../api/types';

export function StatusTag({ status }: { status: ListingStatus | OfferStatus }) {
  return <span className={`status ${status.toLowerCase()}`}>{status}</span>;
}
