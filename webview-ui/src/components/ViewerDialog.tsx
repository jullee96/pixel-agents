import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';

/**
 * A modal <dialog>, open while mounted (fork feature: the chat's file viewer and enlarged
 * diagrams). The browser's top layer puts it over the office and the chat; Escape (the
 * browser's own) or a click outside closes it. Its keys stop here, so the office's own
 * Escape handling never sees them; the chat window skips its Escape while one is open.
 */
export function ViewerDialog({
  className,
  label,
  onClose,
  children,
}: {
  className: string;
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      aria-label={label}
      // Focusable, so a click on its plain text keeps the keys inside it.
      tabIndex={-1}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.stopPropagation();
      }}
    >
      {children}
    </dialog>
  );
}
