import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';

/** Mount only one copy of the menu so permission queries, rail observers and
 * keyboard handlers aren't duplicated. Desktop collapse state stays untouched. */
export function ResponsiveNavigation({ children, route, label, closeLabel }: {
  children: (mobile: boolean, close: () => void) => ReactNode;
  route: string;
  label: string;
  closeLabel: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mobile, setMobile] = useState(() => window.matchMedia?.('(max-width: 1023px)').matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.('(max-width: 1023px)');
    const sync = () => setMobile(media.matches);
    media?.addEventListener('change', sync);
    return () => media?.removeEventListener('change', sync);
  }, []);
  const close = () => dialog.current?.close?.();
  useEffect(close, [route]);

  if (!mobile) return <>{children(false, close)}</>;
  return (
    <>
      <button
        type="button"
        className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 z-30 flex size-12 items-center justify-center rounded-full border bg-background shadow-lg"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Menu className="size-5" />
      </button>
      <dialog
        ref={dialog}
        aria-label={label}
        className="gs-drawer m-0 h-dvh max-h-none w-[min(85vw,22rem)] max-w-none overflow-hidden bg-sidebar p-0 text-foreground backdrop:bg-black/35"
        onClick={event => { if (event.target === event.currentTarget) close(); }}
      >
        <div className="flex h-16 items-center justify-between border-b px-4">
          <span className="font-semibold">{label}</span>
          <button type="button" className="btn btn-ghost btn-icon" onClick={close} aria-label={closeLabel}>
            <X className="size-5" />
          </button>
        </div>
        {children(true, close)}
      </dialog>
    </>
  );
}
