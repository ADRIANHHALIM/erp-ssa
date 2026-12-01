'use client';

import React from 'react';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  highlighted?: boolean;
}

export function Card({ children, className = '', highlighted = false }: CardProps) {
  return (
    <div
      className={`bg-[var(--ssa-surface)] rounded-xl border ${
        highlighted
          ? 'border-2 border-[var(--ssa-olive-deep)]'
          : 'border-[var(--ssa-border)]'
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`px-5 py-4 border-b border-[var(--ssa-border)] ${className}`}>
      {children}
    </div>
  );
}

export function CardBody({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}

export interface StatCardProps {
  title: string;
  value: React.ReactNode;
  caption?: React.ReactNode;
  icon?: React.ReactNode;
  highlighted?: boolean;
  className?: string;
}

export function StatCard({
  title,
  value,
  caption,
  icon,
  highlighted = false,
  className = '',
}: StatCardProps) {
  return (
    <Card highlighted={highlighted} className={`p-5 ${className}`}>
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--ssa-ink-muted)]">
        <span>{title}</span>
        {icon && <span className="text-[var(--ssa-olive-deep)] shrink-0">{icon}</span>}
      </div>
      <div className="text-xl font-bold text-[var(--ssa-ink)] font-mono tabular-nums mt-2">
        {value}
      </div>
      {caption && (
        <div className="text-xs text-[var(--ssa-ink-muted)] mt-1 tabular-nums">{caption}</div>
      )}
    </Card>
  );
}
