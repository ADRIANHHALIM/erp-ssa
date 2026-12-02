'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] border border-transparent',
  secondary:
    'bg-[var(--ssa-amber)] hover:bg-[#E88C00] text-[var(--ssa-ink)] border border-transparent',
  accent:
    'bg-[var(--ssa-amber)] hover:bg-[#E88C00] text-[var(--ssa-ink)] border border-transparent',
  outline:
    'bg-[var(--ssa-surface)] hover:bg-[var(--ssa-amber-soft)] text-[var(--ssa-ink)] border border-[var(--ssa-border)] hover:border-[var(--ssa-amber)]',
  ghost:
    'bg-transparent hover:bg-[var(--ssa-surface-subtle)] text-[var(--ssa-ink)] border border-transparent',
  danger:
    'bg-[var(--ssa-danger-bg)] hover:bg-[#FECACA] text-[var(--ssa-danger)] border border-[#FECACA]',
};

const SIZE_CLASSES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'min-h-[38px] px-3 py-1.5 text-xs',
  md: 'min-h-[44px] px-4 py-2 text-sm',
  lg: 'min-h-[48px] px-5 py-2.5 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading && <Loader2 size={15} className="motion-safe:animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
