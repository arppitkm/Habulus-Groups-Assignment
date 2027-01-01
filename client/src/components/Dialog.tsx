import { X } from 'lucide-react';
import { useLayoutEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  size?: 'small' | 'medium' | 'large';
  /** Shown above the title, edge to edge. */
  cover?: ReactNode;
  /** Set to false for forms, so a stray click outside does not throw away what was typed. */
  closeOnBackdrop?: boolean;
}

/** Uses the native dialog element, which brings focus trapping, Escape and an inert page behind it. */
export function Dialog({ title, onClose, children, size = 'medium', cover, closeOnBackdrop = true }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // A layout effect, because its cleanup runs while the dialog is still in the page. Only then can close()
  // give the focus back to the button that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    // The mouse handler only adds "click outside to close". Keyboard users have Escape and the Close button.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      className={`dialog ${size}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // Browsers close the dialog on a second Escape even when the first was handled. Keep React in step.
      onClose={() => {
        if (ref.current && !ref.current.open) onClose();
      }}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === ref.current) onClose();
      }}
    >
      <div className="dialog-body">
        {cover}
        <button type="button" className="icon-button dialog-close" onClick={onClose} aria-label="Close">
          <X size={20} aria-hidden />
        </button>
        <div className="dialog-content">
          <h2 id={titleId}>{title}</h2>
          {children}
        </div>
      </div>
    </dialog>
  );
}
