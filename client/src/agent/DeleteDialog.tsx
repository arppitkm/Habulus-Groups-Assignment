import { useDeleteListing } from '../api/queries';
import { ApiError } from '../api/client';
import type { ListingSummary } from '../api/types';
import { Dialog } from '../components/Dialog';
import { ErrorNote } from '../components/ErrorNote';
import { useToast } from '../components/Toast';

interface Props {
  listing: ListingSummary;
  onClose: () => void;
  onShowOffers: () => void;
}

export function DeleteDialog({ listing, onClose, onShowOffers }: Props) {
  const remove = useDeleteListing();
  const toast = useToast();
  const conflict = remove.error instanceof ApiError && remove.error.status === 409;

  return (
    <Dialog title={`Delete ${listing.title}?`} size="small" onClose={onClose}>
      {remove.error ? (
        <ErrorNote error={remove.error}>
          {conflict && (
            <button type="button" className="button small" onClick={onShowOffers}>
              Show offers
            </button>
          )}
        </ErrorNote>
      ) : (
        <p>The listing and its rejected offers will be removed for good. You can't undo this.</p>
      )}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onClose}>
          {remove.error ? 'Close' : 'Cancel'}
        </button>
        {!conflict && (
          <button
            type="button"
            className="button danger"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(listing.id, {
                onSuccess: () => {
                  toast(`${listing.title} deleted`);
                  onClose();
                },
              })
            }
          >
            {remove.isPending ? 'Deleting…' : 'Delete listing'}
          </button>
        )}
      </div>
    </Dialog>
  );
}
