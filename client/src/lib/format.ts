const whole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const short = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
const dateOnly = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' });
const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

/** ₹1,25,00,000 or ₹1,25,00,000.50. Paise appear only when there are any. */
export const money = (amount: number) => (Number.isInteger(amount) ? whole : exact).format(amount);

/** ₹1.25 crore or ₹45 lakh: a quick check that a long number has the right count of zeros. */
export function moneyInWords(amount: number): string {
  if (amount >= 1_00_00_000) return `₹${short.format(amount / 1_00_00_000)} crore`;
  if (amount >= 1_00_000) return `₹${short.format(amount / 1_00_000)} lakh`;
  return money(amount);
}

/** "5% below the asking price". */
export function comparedToAsking(offer: number, asking: number): string {
  if (offer === asking) return 'the same as the asking price';
  const percent = Math.abs((offer / asking - 1) * 100);
  const size = percent < 0.1 ? 'less than 0.1%' : `${percent.toLocaleString('en-IN', { maximumFractionDigits: 1 })}%`;
  return `${size} ${offer < asking ? 'below' : 'above'} the asking price`;
}

/** The API sends UTC. These show the reader's own time zone. */
export const day = (iso: string) => dateOnly.format(new Date(iso));
export const moment = (iso: string) => dateTime.format(new Date(iso));

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Keeps digits and one decimal point with at most two decimals: "₹1,2a50.999" becomes "1250.99". */
export function cleanMoney(text: string): string {
  const [units = '', ...rest] = text.replace(/[^\d.]/g, '').split('.');
  const trimmed = units.replace(/^0+(?=\d)/, '').slice(0, 11);
  return rest.length ? `${trimmed || '0'}.${rest.join('').slice(0, 2)}` : trimmed;
}

/** Groups digits the Indian way (1,25,00,000) without changing what was typed after the point. */
export function groupDigits(raw: string): string {
  const [units = '', decimals] = raw.split('.');
  const grouped = units.replace(/(\d)(?=(\d\d)+\d$)/g, '$1,');
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}
