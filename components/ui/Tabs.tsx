'use client';

import React from 'react';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

export interface TabsProps<T extends string> {
  items: ReadonlyArray<TabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel = 'Section tabs',
  className = '',
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex flex-nowrap overflow-x-auto max-w-full overscroll-x-contain gap-2 bg-[var(--ssa-surface-subtle)] p-1.5 rounded-xl border border-[var(--ssa-border)] ${className}`}
    >
      {items.map((item) => {
        const selected = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(item.id)}
            className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2 shrink-0 whitespace-nowrap transition-colors cursor-pointer border ${
              selected
                ? 'bg-[var(--ssa-surface)] text-[var(--ssa-ink)] border-[var(--ssa-amber-border)] shadow-[inset_0_-3px_0_0_var(--ssa-orange)]'
                : 'bg-transparent text-[var(--ssa-ink-muted)] border-transparent hover:bg-[var(--ssa-surface)]/70 hover:text-[var(--ssa-ink)]'
            }`}
          >
            {item.icon && <span aria-hidden="true">{item.icon}</span>}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
