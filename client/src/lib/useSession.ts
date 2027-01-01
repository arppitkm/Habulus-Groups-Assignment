import { useMutation } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { login, sessionStore } from '../api/client';
import type { Role } from '../api/types';

const NAMES_KEY = 'habulus.names';
const defaultNames: Record<Role, string> = { Buyer: 'Aarav', Agent: 'Priya' };

/** The last name used for each role in this tab, so switching back and forth keeps both. */
export function savedName(role: Role): string {
  try {
    const names = JSON.parse(sessionStorage.getItem(NAMES_KEY) ?? '{}') as Partial<Record<Role, string>>;
    return names[role] ?? defaultNames[role];
  } catch {
    return defaultNames[role];
  }
}

function saveName(role: Role, name: string) {
  const names = { Buyer: savedName('Buyer'), Agent: savedName('Agent'), [role]: name };
  sessionStorage.setItem(NAMES_KEY, JSON.stringify(names));
}

export function useSession() {
  const session = useSyncExternalStore(sessionStore.subscribe, sessionStore.get);
  const { mutate, mutateAsync, variables, isPending, error } = useMutation({
    mutationFn: ({ role, name = savedName(role) }: { role: Role; name?: string }) => login(name, role),
    onSuccess: (next) => saveName(next.role, next.userName),
  });

  // First visit: start as a buyer, so the app is useful right away.
  useEffect(() => {
    if (!sessionStore.get()) mutate({ role: 'Buyer' });
  }, [mutate]);

  return {
    session,
    error,
    /** The role being logged in to right now, or null. */
    switching: isPending ? variables.role : null,
    /** Resolves when the login has finished. A failure is reported through `error`. */
    switchTo: (role: Role, name?: string) => mutateAsync({ role, name }).then(noop, noop),
    retry: () => mutate({ role: variables?.role ?? 'Buyer' }),
  };
}

const noop = () => {};
