'use client';

import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export interface AlertProps {
  variant?: 'info' | 'success' | 'warning' | 'danger';
  children: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const ALERT_STYLES: Record<
  NonNullable<AlertProps['variant']>,
  { box: string; role: 'status' | 'alert'; Icon: React.ElementType }
> = {
  info: {
    box: 'bg-[var(--ssa-amber-soft)] border-[var(--ssa-amber-border)] text-[var(--ssa-ink)]',
    role: 'status',
    Icon: Info,
  },
  success: {
    box: 'bg-[#DCFCE7] border-[#BBF7D0] text-[#166534]',
    role: 'status',
    Icon: CheckCircle2,
  },
  warning: {
    box: 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]',
    role: 'status',
    Icon: AlertTriangle,
  },
  danger: {
    box: 'bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]',
    role: 'alert',
    Icon: AlertCircle,
  },
};

export function Alert({ variant = 'info', children, onDismiss, className = '' }: AlertProps) {
  const { box, role, Icon } = ALERT_STYLES[variant];
  return (
    <div
      role={role}
      aria-live={role === 'status' ? 'polite' : undefined}
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${box} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer shrink-0"
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
