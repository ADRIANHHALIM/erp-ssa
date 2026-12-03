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

export function TableSearchToolbar({
  search,
  onSearchChange,
  placeholder = 'Cari nama, NIK, atau divisi...',
  totalCount,
  filteredCount,
}: {
  search: string;
  onSearchChange: (val: string) => void;
  placeholder?: string;
  totalCount: number;
  filteredCount: number;
}) {
  return (
    <div className="px-4 py-3 border-b border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <input
        type="search"
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full sm:w-72 min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] text-xs text-[var(--ssa-ink)] placeholder:text-[var(--ssa-ink-muted)] focus:border-[var(--ssa-orange)] outline-none"
      />
      <span className="text-xs font-mono text-[var(--ssa-ink-muted)] tabular-nums">
        Menampilkan {filteredCount} dari {totalCount} data
      </span>
    </div>
  );
}

export function TablePaginationBar({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  return (
    <div className="px-4 py-3 border-t border-[var(--ssa-border)] bg-[var(--ssa-surface-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2">
        <span className="text-[var(--ssa-ink-muted)]">Baris per halaman:</span>
        <select
          aria-label="Baris per halaman"
          value={pageSize}
          onChange={(e) => {
            onPageSizeChange(Number(e.target.value));
            onPageChange(1);
          }}
          className="min-h-[36px] px-2 py-1 rounded border border-[var(--ssa-border)] bg-[var(--ssa-surface)] text-xs font-mono text-[var(--ssa-ink)]"
        >
          <option value={10}>10</option>
          <option value={20}>20</option>
          <option value={50}>50</option>
        </select>
      </div>

      <div className="flex items-center gap-2 font-mono tabular-nums">
        <span className="text-[var(--ssa-ink-muted)]">
          Hal {safePage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="min-h-[36px] px-3 py-1 rounded border border-[var(--ssa-border)] bg-[var(--ssa-surface)] text-[var(--ssa-ink)] font-semibold disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          Prev
        </button>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="min-h-[36px] px-3 py-1 rounded border border-[var(--ssa-border)] bg-[var(--ssa-surface)] text-[var(--ssa-ink)] font-semibold disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    </div>
  );
}
