import { useEffect, useEffectEvent, useState } from 'react';

/**
 * State for a text input that shows every keystroke at once but reports the value only after a pause
 * in typing, so a search runs once per word and not once per letter.
 */
export function useDebouncedField(value: string, commit: (next: string) => void, delay = 350) {
  const [draft, setDraft] = useState(value);
  const [lastValue, setLastValue] = useState(value);

  // The value changed from outside, for example through "Clear filters" or the Back button.
  if (value !== lastValue) {
    setLastValue(value);
    setDraft(value);
  }

  const onPause = useEffectEvent(() => commit(draft));

  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => onPause(), delay);
    return () => clearTimeout(timer);
  }, [draft, value, delay]);

  return [draft, setDraft] as const;
}
