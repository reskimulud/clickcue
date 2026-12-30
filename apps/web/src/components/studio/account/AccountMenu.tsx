import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { menuIndex } from '@/lib/editorCommands';

type Props = {
  title: string;
  anchor: RefObject<HTMLButtonElement | null>;
  checking: boolean;
  close: () => void;
  children: ReactNode;
};

export default function AccountMenu({ title, anchor, checking, close, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const menu = ref.current!;
    const button = anchor.current!;
    menu.showModal();
    function place() {
      const rect = button.getBoundingClientRect();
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
      button.focus({ preventScroll: true });
    };
  }, [anchor]);
  useLayoutEffect(() => {
    if (!checking) ref.current?.querySelector('button')?.focus();
  }, [checking]);
  return (
    <dialog
      className="command-menu account-menu"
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
          event.currentTarget.querySelectorAll<HTMLButtonElement>('.command-body > button'),
        );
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
