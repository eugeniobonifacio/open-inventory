import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import clsx from 'clsx';

type Tone = 'success' | 'error';
export interface ToastAction {
  label: string;
  onClick: () => void;
}
interface Toast {
  id: number;
  text: string;
  tone: Tone;
  action?: ToastAction;
}

type Show = (text: string, tone?: Tone, action?: ToastAction) => void;
const Ctx = createContext<Show>(() => {});
export const useToast = () => useContext(Ctx);

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const show = useCallback<Show>(
    (text, tone = 'success', action) => {
      const id = nextId++;
      setToasts((t) => [...t, { id, text, tone, action }]);
      // Con un'azione (es. Annulla) resta più a lungo, per dare il tempo di toccarla.
      setTimeout(() => dismiss(id), action ? 6000 : 3500);
    },
    [dismiss],
  );
  return (
    <Ctx.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={clsx(
              'pointer-events-auto flex items-center gap-3 rounded-lg py-2 pr-2 pl-4 text-sm font-medium text-white shadow-lg',
              t.tone === 'success' ? 'bg-slate-800' : 'bg-red-600',
              !t.action && 'pr-4',
            )}
          >
            <span>{t.text}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  dismiss(t.id);
                  t.action!.onClick();
                }}
                className="rounded-md px-2 py-1 font-semibold text-amber-300 uppercase hover:bg-white/10"
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
