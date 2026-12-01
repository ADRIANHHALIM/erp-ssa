'use client';

import React, { useEffect, useId } from 'react';
import { X } from 'lucide-react';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  children,
  footer,
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#161F12]/55 flex items-center justify-center p-3 sm:p-4"
    >
      <div
        className={`bg-[var(--ssa-surface)] border border-[var(--ssa-border)] rounded-xl w-[calc(100vw-24px)] sm:w-full ${maxWidthClass} max-h-[90dvh] flex flex-col overflow-hidden`}
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[var(--ssa-border)] bg-[var(--ssa-sage-soft)] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 id={titleId} className="text-base font-bold text-[var(--ssa-ink)] truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs font-mono text-[var(--ssa-ink-muted)] truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-pure)] text-[var(--ssa-ink)] hover:border-[var(--ssa-olive)] cursor-pointer shrink-0"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex-1">{children}</div>

        {footer && (
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-[var(--ssa-border)] bg-[var(--ssa-surface-pure)] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
