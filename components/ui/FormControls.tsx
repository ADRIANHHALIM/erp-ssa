'use client';

import React from 'react';

const CONTROL_BASE =
  'w-full min-h-[44px] bg-[var(--ssa-surface-pure)] border border-[var(--ssa-border)] rounded-lg px-3.5 py-2 text-sm text-[var(--ssa-ink)] placeholder:text-[var(--ssa-ink-muted)]/70 focus:border-[var(--ssa-olive-deep)] outline-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed';

export interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}

export function Field({ id, label, hint, error, children, className = '' }: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs font-semibold text-[var(--ssa-ink)] mb-1.5">
        {label}
      </label>
      {children}
      {hint && !error && (
        <p className="text-[11px] text-[var(--ssa-ink-muted)] mt-1">{hint}</p>
      )}
      {error && (
        <p role="alert" className="text-xs font-medium text-[var(--ssa-danger)] mt-1">
          {error}
        </p>
      )}
    </div>
  );
}

export function Input({
  className = '',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${CONTROL_BASE} ${className}`} {...props} />;
}

export function Select({
  className = '',
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`${CONTROL_BASE} cursor-pointer ${className}`} {...props}>
      {children}
    </select>
  );
}

export function Textarea({
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full bg-[var(--ssa-surface-pure)] border border-[var(--ssa-border)] rounded-lg p-3 text-sm text-[var(--ssa-ink)] placeholder:text-[var(--ssa-ink-muted)]/70 focus:border-[var(--ssa-olive-deep)] outline-none transition-colors disabled:opacity-60 ${className}`}
      {...props}
    />
  );
}
