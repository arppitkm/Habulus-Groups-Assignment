import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiError } from '../api/client';

interface Props {
  error: Error;
  onRetry?: () => void;
  /** Buttons that help to solve this particular error. */
  children?: ReactNode;
}

export function ErrorNote({ error, onRetry, children }: Props) {
  const title = error instanceof ApiError ? error.title : 'Something went wrong';
  const detail = error instanceof ApiError ? error.message : 'Reload the page and try again.';

  return (
    <div className="error-note" role="alert">
      <TriangleAlert size={20} aria-hidden />
      <div>
        <strong>{title}</strong>
        <p>{detail}</p>
        {(onRetry || children) && (
          <div className="error-actions">
            {onRetry && (
              <button type="button" className="button small" onClick={onRetry}>
                Try again
              </button>
            )}
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
