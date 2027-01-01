import { useState } from 'react';
import type { FormEvent } from 'react';
import { MAX_MONEY, useSubmitOffer } from '../api/queries';
import type { ListingDetails } from '../api/types';
import { ErrorNote } from '../components/ErrorNote';
import { MoneyInput } from '../components/MoneyInput';
import { useToast } from '../components/Toast';
import { groupDigits, money, moneyInWords } from '../lib/format';

const suggestions = [
  { label: 'Asking price', factor: 1 },
  { label: '3% below', factor: 0.97 },
  { label: '5% below', factor: 0.95 },
];

export function OfferForm({ listing, buyerName, onSent }: { listing: ListingDetails; buyerName: string; onSent: () => void }) {
  const [amount, setAmount] = useState('');
  const [problem, setProblem] = useState('');
  const submit = useSubmitOffer(listing.id);
  const toast = useToast();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const value = Number(amount);
    if (!amount || value < 1) return setProblem('Enter the amount you want to offer.');
    if (value > MAX_MONEY) return setProblem(`An offer can be at most ${moneyInWords(MAX_MONEY)}.`);
    submit.mutate(value, {
      onSuccess: (offer) => {
        toast(`Offer of ${money(offer.offerAmount)} sent for ${listing.title}`);
        onSent();
      },
    });
  };

  const change = (next: string) => {
    setAmount(next);
    setProblem('');
  };

  return (
    <form className="offer-form" onSubmit={onSubmit} noValidate>
      <h3>Make an offer</h3>
      <label className="field">
        <span>Your offer</span>
        <MoneyInput value={amount} onChange={change} placeholder={groupDigits(String(listing.askingPrice))} aria-invalid={Boolean(problem)} aria-describedby="offer-help" />
        <small id="offer-help" className={problem ? 'field-error' : undefined} role={problem ? 'alert' : undefined}>
          {problem || compare(Number(amount), listing.askingPrice)}
        </small>
      </label>
      <div className="suggestions">
        {suggestions.map(({ label, factor }) => (
          <button key={label} type="button" className="chip" onClick={() => change(String(Math.round(listing.askingPrice * factor)))}>
            {label}
          </button>
        ))}
      </div>
      {submit.error && <ErrorNote error={submit.error} />}
      <button type="submit" className="button wide" disabled={submit.isPending}>
        {submit.isPending ? 'Sending…' : `Send offer as ${buyerName}`}
      </button>
    </form>
  );
}

function compare(offer: number, asking: number): string {
  if (!offer) return `The asking price is ${money(asking)}.`;
  const percent = Math.abs((offer / asking - 1) * 100);
  if (offer === asking) return `${moneyInWords(offer)}, the same as the asking price.`;
  const size = percent < 0.1 ? 'less than 0.1%' : `${percent.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
  return `${moneyInWords(offer)}, ${size} ${offer < asking ? 'below' : 'above'} the asking price.`;
}
