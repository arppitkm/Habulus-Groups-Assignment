import { Pencil } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Role, Session } from '../api/types';
import { Dialog } from './Dialog';

interface Props {
  session: Session | null;
  switching: Role | null;
  onSwitch: (role: Role, name?: string) => Promise<void>;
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
              <input type="radio" name="role" checked={active === role} onChange={() => void onSwitch(role)} />
              {role}
            </label>
          ))}
        </fieldset>
      </div>

      {renaming && session && (
        <RenameDialog
          session={session}
          onClose={() => setRenaming(false)}
          onSave={async (name) => {
            await onSwitch(session.role, name);
            setRenaming(false);
          }}
        />
      )}
    </header>
  );
}

function RenameDialog({ session, onClose, onSave }: { session: Session; onClose: () => void; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState(session.userName);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    await onSave(name.trim());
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
        <div className="actions">
          <button type="button" className="button quiet" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button" disabled={saving || !name.trim()}>
            {saving ? 'Saving…' : 'Save name'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
