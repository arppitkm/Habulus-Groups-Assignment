import { Pencil } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Role, Session } from '../api/types';
import { useLogin } from '../lib/useSession';
import { Dialog } from './Dialog';
import { ErrorNote } from './ErrorNote';

interface Props {
  session: Session | null;
  switching: Role | null;
  onSwitch: (role: Role) => void;
}

const roles: Role[] = ['Buyer', 'Agent'];

export function Header({ session, switching, onSwitch }: Props) {
  const [renaming, setRenaming] = useState(false);
  const active = switching ?? session?.role ?? 'Buyer';

  return (
    <header className="header">
      <div className="page-width header-row">
        <a className="wordmark" href="/">
          Habulus <em>Estates</em>
        </a>

        {session && (
          <button type="button" className="profile" onClick={() => setRenaming(true)} aria-label={`Signed in as ${session.userName}. Change name`}>
            <span className="profile-name">{session.userName}</span>
            <Pencil size={14} aria-hidden />
          </button>
        )}

        <fieldset className="role-switch" disabled={switching !== null}>
          <legend className="visually-hidden">View the app as</legend>
          {roles.map((role) => (
            <label key={role} data-active={active === role}>
              <input type="radio" name="role" checked={active === role} onChange={() => onSwitch(role)} />
              {role}
            </label>
          ))}
        </fieldset>
      </div>

      {renaming && session && <RenameDialog session={session} onClose={() => setRenaming(false)} />}
    </header>
  );
}

function RenameDialog({ session, onClose }: { session: Session; onClose: () => void }) {
  const [name, setName] = useState(session.userName);
  const { mutate, isPending, error } = useLogin();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutate({ role: session.role, name: name.trim() }, { onSuccess: onClose });
  };

  return (
    <Dialog title="Change your name" size="small" onClose={onClose}>
      <form onSubmit={submit} className="stack">
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required autoComplete="off" />
          <small>
            {session.role === 'Buyer'
              ? 'Your offers are sent under this name. Use another name to bid as a second buyer.'
              : 'Shown while you work as an agent.'}
          </small>
        </label>
        {error && <ErrorNote error={error} />}
        <div className="actions">
          <button type="button" className="button quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={isPending || !name.trim()}>
            {isPending ? 'Saving…' : 'Save name'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
