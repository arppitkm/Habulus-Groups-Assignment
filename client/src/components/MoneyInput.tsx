import { useLayoutEffect, useRef } from 'react';
import type { ComponentProps } from 'react';
import { cleanMoney, groupDigits } from '../lib/format';

interface Props extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'> {
  /** Plain digits such as "12500000" or "12500000.5". */
  value: string;
  onChange: (value: string) => void;
}

/** Shows 1,25,00,000 while typing and keeps the cursor where the user left it. */
export function MoneyInput({ value, onChange, ...input }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const digitsBeforeCursor = useRef<number | null>(null);
  const shown = groupDigits(value);

  useLayoutEffect(() => {
    const wanted = digitsBeforeCursor.current;
    if (wanted === null || !ref.current) return;
    digitsBeforeCursor.current = null;

    // Separators may have been added or removed, so find the cursor by counting digits instead of characters.
    let position = 0;
    for (let seen = 0; position < shown.length && seen < wanted; position++) {
      if (shown[position] !== ',') seen++;
    }
    ref.current.setSelectionRange(position, position);
  });

  return (
    <span className="money-input">
      <span aria-hidden>₹</span>
      <input
        {...input}
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={shown}
        onChange={(event) => {
          const { value: text, selectionStart } = event.target;
          digitsBeforeCursor.current = text.slice(0, selectionStart ?? text.length).replace(/[^\d.]/g, '').length;
          onChange(cleanMoney(text));
        }}
      />
    </span>
  );
}
