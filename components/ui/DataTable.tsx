'use client';

import React from 'react';

export interface TableContainerProps {
  label: string;
  children: React.ReactNode;
  className?: string;
}

export function TableContainer({ label, children, className = '' }: TableContainerProps) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={label}
      className={`w-full max-w-full overflow-x-auto overscroll-x-contain bg-[var(--ssa-surface)] border border-[var(--ssa-border)] rounded-xl ${className}`}
    >
      {children}
    </div>
  );
}

export function Table({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <table className={`w-full text-sm text-left border-collapse ${className}`}>{children}</table>;
}

export function Thead({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <thead
      className={`bg-[var(--ssa-amber-soft)] border-b border-[var(--ssa-border)] text-xs font-mono uppercase text-[var(--ssa-ink)] ${className}`}
    >
      {children}
    </thead>
  );
}

export interface ThProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
}

export function Th({ numeric = false, className = '', children, ...props }: ThProps) {
  return (
    <th
      scope="col"
      className={`px-3 py-2.5 sm:px-4 sm:py-3.5 font-semibold ${numeric ? 'text-right' : 'text-left'} ${className}`}
      {...props}
    >
      {children}
    </th>
  );
}

export interface TdProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  numeric?: boolean;
}

export function Td({ numeric = false, className = '', children, ...props }: TdProps) {
  return (
    <td
      className={`px-3 py-2.5 sm:px-4 sm:py-3.5 ${
        numeric ? 'text-right font-mono tabular-nums' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </td>
  );
}
