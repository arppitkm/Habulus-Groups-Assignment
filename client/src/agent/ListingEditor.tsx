import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { ApiError } from '../api/client';
import { MAX_MONEY, useAmenities, useCitySummary, useCreateListing, useListing, useUpdateListing } from '../api/queries';
import type { ListingDetails, ListingInput } from '../api/types';
import { AmenityPicker } from '../components/Amenities';
import { Dialog } from '../components/Dialog';
import { ErrorNote } from '../components/ErrorNote';
import { MoneyInput } from '../components/MoneyInput';
import { useToast } from '../components/Toast';
import { moneyInWords } from '../lib/format';

export function CreateListing({ onClose }: { onClose: () => void }) {
  const create = useCreateListing();
  const toast = useToast();

  return (
    <Dialog title="New listing" onClose={onClose} closeOnBackdrop={false}>
      <ListingForm
        submitLabel="Create listing"
        busy={create.isPending}
        error={create.error}
        onCancel={onClose}
        onSubmit={(input) =>
          create.mutate(input, {
            onSuccess: (listing) => {
              toast(`${listing.title} is now listed`);
              onClose();
            },
          })
        }
      />
    </Dialog>
  );
}

export function EditListing({ id, onClose }: { id: number; onClose: () => void }) {
  const latest = useListing(id, { fresh: true });
  const update = useUpdateListing(id);
  const toast = useToast();

  // The form keeps the copy it opened with, including its version. Background refreshes must not
  // replace it: that would wipe what the agent typed, or hide that somebody else changed the listing.
  const [opened, setOpened] = useState<ListingDetails | null>(null);
  if (!opened && latest.data && latest.isFetchedAfterMount) setOpened(latest.data);

  const loadLatest = async () => {
    const { data } = await latest.refetch();
    if (!data) return;
    update.reset();
    setOpened(data);
  };

  const conflict = update.error instanceof ApiError && update.error.status === 409;

  return (
    <Dialog title="Edit listing" onClose={onClose} closeOnBackdrop={false}>
      {latest.error && <ErrorNote error={latest.error} onRetry={opened ? undefined : () => void latest.refetch()} />}
      {!opened && !latest.error && <div className="loading-block" />}
      {opened?.status === 'Sold' && (
        <div className="notice">
          <strong>This listing has been sold</strong>
          <p>Sold listings can no longer be edited.</p>
        </div>
      )}
      {opened?.status === 'Active' && (
        <ListingForm
          key={opened.version}
          listing={opened}
          submitLabel="Save changes"
          busy={update.isPending}
          error={update.error}
          errorAction={
            conflict && (
              <button type="button" className="button small" onClick={() => void loadLatest()}>
                Load latest version
              </button>
            )
          }
          onCancel={onClose}
          onSubmit={(input) =>
            update.mutate(
              { ...input, version: opened.version },
              {
                onSuccess: (listing) => {
                  toast(`${listing.title} saved`);
                  onClose();
                },
              },
            )
          }
        />
      )}
    </Dialog>
  );
}

interface FormProps {
  listing?: ListingDetails;
  submitLabel: string;
  busy: boolean;
  error: Error | null;
  errorAction?: ReactNode;
  onSubmit: (input: ListingInput) => void;
  onCancel: () => void;
}

function ListingForm({ listing, submitLabel, busy, error, errorAction, onSubmit, onCancel }: FormProps) {
  const amenities = useAmenities();
  const cities = useCitySummary();
  const [title, setTitle] = useState(listing?.title ?? '');
  const [city, setCity] = useState(listing?.city ?? '');
  const [price, setPrice] = useState(listing ? String(listing.askingPrice) : '');
  const [amenityIds, setAmenityIds] = useState(() => listing?.amenities.map((amenity) => amenity.id) ?? []);
  const [problems, setProblems] = useState<Record<string, string>>({});

  const serverFields = error instanceof ApiError ? error.fields : {};
  const problem = (field: string) => problems[field] ?? serverFields[field];

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const askingPrice = Number(price);
    const found: Record<string, string> = {};
    if (!title.trim()) found.title = 'Enter a title.';
    if (!city.trim()) found.city = 'Enter a city.';
    if (!price || askingPrice < 1) found.askingPrice = 'Enter an asking price.';
    else if (askingPrice > MAX_MONEY) found.askingPrice = `The asking price can be at most ${moneyInWords(MAX_MONEY)}.`;
    setProblems(found);
    if (Object.keys(found).length === 0) onSubmit({ title: title.trim(), city: city.trim(), askingPrice, amenityIds });
  };

  return (
    <form className="stack" onSubmit={submit} noValidate>
      <label className="field">
        <span>Title</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={150} autoComplete="off" aria-invalid={Boolean(problem('title'))} />
        <FieldProblem text={problem('title')} />
      </label>
      <div className="form-pair">
        <label className="field">
          <span>City</span>
          <input
            value={city}
            onChange={(event) => setCity(event.target.value)}
            maxLength={80}
            list="known-cities"
            autoComplete="off"
            aria-invalid={Boolean(problem('city'))}
          />
          <FieldProblem text={problem('city')} />
        </label>
        <datalist id="known-cities">
          {cities.data?.map((summary) => (
            <option key={summary.city}>{summary.city}</option>
          ))}
        </datalist>
        <label className="field">
          <span>Asking price</span>
          <MoneyInput value={price} onChange={setPrice} aria-invalid={Boolean(problem('askingPrice'))} />
          {problem('askingPrice') ? <FieldProblem text={problem('askingPrice')} /> : Number(price) >= 1_00_000 && <small>{moneyInWords(Number(price))}</small>}
        </label>
      </div>
      {amenities.data && <AmenityPicker legend="Amenities" amenities={amenities.data} selected={amenityIds} onChange={setAmenityIds} />}
      {error && <ErrorNote error={error}>{errorAction}</ErrorNote>}
      <div className="actions">
        <button type="button" className="button quiet" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="button" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  );
}

function FieldProblem({ text }: { text: string | undefined }) {
  return text ? (
    <small className="field-error" role="alert">
      {text}
    </small>
  ) : null;
}
