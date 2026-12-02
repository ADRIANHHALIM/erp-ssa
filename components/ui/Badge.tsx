'use client';

import React from 'react';

export interface BadgeProps {
  variant?: 'olive' | 'sage' | 'lemon' | 'neutral' | 'success' | 'warning' | 'danger';
  children: React.ReactNode;
  className?: string;
}

const BADGE_CLASSES: Record<NonNullable<BadgeProps['variant']>, string> = {
  olive: 'bg-[var(--ssa-orange-soft)] text-[var(--ssa-orange-text)] border-[var(--ssa-orange)]/40',
  sage: 'bg-[var(--ssa-amber-soft)] text-[var(--ssa-amber-text)] border-[var(--ssa-amber-border)]',
  lemon: 'bg-[var(--ssa-amber)] text-[var(--ssa-ink)] border-[var(--ssa-amber)] font-semibold',
  neutral: 'bg-[var(--ssa-surface-subtle)] text-[var(--ssa-ink)] border-[var(--ssa-border)]',
  success: 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]',
  warning: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  danger: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]',
};

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border text-xs font-mono font-medium tracking-wide tabular-nums ${BADGE_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
