import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Translate } from './types';

export default function StudioSheet({
  title,
  tt,
  close,
  className = '',
  children,
}: {
  title: string;
  tt: Translate;
  close: () => void;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const restore = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    restore.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      const target = restore.current;
      if (dialog?.open) dialog.close();
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`studio-sheet ${className}`.trim()}
      aria-labelledby={id}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="command-body studio-sheet-body">
        <header>
          <h2 id={id}>{title}</h2>
          <button
            type="button"
            className="command-close"
            aria-label={tt('commands.close')}
            title={tt('commands.close')}
            onClick={close}
          >
            ×
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
