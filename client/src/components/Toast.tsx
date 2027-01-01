import { CircleCheck } from 'lucide-react';
import { createContext, use, useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

const ToastContext = createContext<(message: string) => void>(() => {});

/** Returns a function that confirms a finished action, such as "Offer sent". Errors stay next to their cause instead. */
export const useToast = () => use(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const show = useCallback((message: string) => setToast({ id: Date.now(), message }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={show}>
      {children}
      <output className="toast-area">
        {toast && (
          <div className="toast" key={toast.id}>
            <CircleCheck size={18} aria-hidden />
            {toast.message}
          </div>
        )}
      </output>
    </ToastContext>
  );
}
