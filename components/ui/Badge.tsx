'use client';

import React from 'react';

export interface BadgeProps {
  variant?: 'olive' | 'sage' | 'lemon' | 'neutral' | 'success' | 'warning' | 'danger';
  children: React.ReactNode;
  className?: string;
}

const BADGE_CLASSES: Record<NonNullable<BadgeProps['variant']>, string> = {
  olive: 'bg-[var(--ssa-olive-deep)] text-[var(--ssa-cream)] border-[var(--ssa-olive-deep)]',
  sage: 'bg-[var(--ssa-sage-soft)] text-[var(--ssa-ink)] border-[var(--ssa-sage)]',
  lemon: 'bg-[var(--ssa-lemon)] text-[var(--ssa-ink)] border-[var(--ssa-olive)]',
  neutral: 'bg-[var(--ssa-surface)] text-[var(--ssa-ink)] border-[var(--ssa-border)]',
  success: 'bg-[#F0FDF4] text-[#166534] border-[#86EFAC]',
  warning: 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]',
  danger: 'bg-[#FEF2F2] text-[#991B1B] border-[#FCA5A5]',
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
