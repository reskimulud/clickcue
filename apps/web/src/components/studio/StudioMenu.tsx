import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { menuIndex } from '@/lib/editorCommands';
import type { Translate } from './types';

type Props = {
  dropdown?: boolean;
  title: string;
  anchor: HTMLButtonElement;
  checking: boolean;
  close: () => void;
  children: ReactNode;
};

export default function StudioMenu({ title, anchor, checking, close, children, dropdown }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const menu = ref.current!;

    menu.showModal();
    function place() {
      const rect = anchor.getBoundingClientRect();
      const x = Math.max(
        8,
        Math.min(rect.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8),
      );
      const y = Math.max(8, Math.min(rect.bottom + 6, innerHeight - menu.offsetHeight - 8));
      menu.style.setProperty('--menu-x', x + 'px');
      menu.style.setProperty('--menu-y', y + 'px');
    }
    const observer = new ResizeObserver(place);
    observer.observe(menu);
    window.addEventListener('resize', place);
    place();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      menu.close();
      anchor.focus({ preventScroll: true });
    };
  }, [anchor]);
  useLayoutEffect(() => {
    if (!checking)
      ref.current?.querySelector<HTMLElement>('.command-body > :is(button:enabled,a)')?.focus();
  }, [checking]);
  return (
    <dialog
      className={'command-menu account-menu' + (dropdown ? ' dropdown' : '')}
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onKeyDown={(event) => {
        if (
          event.target instanceof Element &&
          event.target.closest('dialog') !== event.currentTarget
        )
          return;
        const items = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            '.command-body > :is(button:enabled,a)',
          ),
        );
        if (event.key === 'Tab' && dropdown) {
          event.currentTarget.close();
          close();
          return;
        }
        const next = menuIndex(
          event.key,
          items.findIndex((item) => item === event.target),
          items.length,
        );
        if (next !== null) {
          event.preventDefault();
          items[next]?.focus();
        }
      }}
    >
      {children}
    </dialog>
  );
}

export function Dropdown({
  title,
  tt,
  label,
  className,
  children,
  checking = false,
  onOpen,
  onClose,
  describedBy,
}: {
  title: string;
  tt: Translate;
  label: ReactNode;
  className: string;
  children: (close: () => void, button: HTMLButtonElement) => ReactNode;
  checking?: boolean;
  onOpen?: () => void;
  onClose?: () => void;
  describedBy?: string;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement>();

  function close() {
    setAnchor(undefined);
    onClose?.();
  }
  return (
    <>
      <button
        className={className}
        type="button"
        aria-haspopup="dialog"
        aria-label={title}
        aria-describedby={describedBy}
        title={title}
        aria-expanded={!!anchor}
        onClick={(e) => {
          setAnchor(e.currentTarget);
          onOpen?.();
        }}
      >
        {label}
      </button>
      {anchor && (
        <StudioMenu dropdown title={title} anchor={anchor} checking={checking} close={close}>
          <div className="command-body">
            <header>
              <strong>{title}</strong>
              <button
                type="button"
                className="command-close"
                aria-label={tt('commands.close')}
                onClick={close}
              >
                ×
              </button>
            </header>
            {children(close, anchor)}
          </div>
        </StudioMenu>
      )}
    </>
  );
}
