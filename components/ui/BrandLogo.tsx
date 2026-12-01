'use client';

import React from 'react';
import Image from 'next/image';

export interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  tone?: 'light' | 'olive';
  subtitle?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'h-8 w-8 p-0.5',
  md: 'h-10 w-10 p-1',
  lg: 'h-14 w-14 p-1.5',
};

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  tone = 'light',
  subtitle = 'EPC Operations Portal',
  className = '',
}: BrandLogoProps) {
  const titleColor = 'text-[var(--ssa-ink)]';
  const subtitleColor =
    tone === 'olive' ? 'text-[var(--ssa-ink)]' : 'text-[var(--ssa-ink-muted)]';

  return (
    <div className={`inline-flex items-center gap-3 min-w-0 ${className}`}>
      <div
        className={`rounded-lg bg-white border border-[var(--ssa-sage)] flex items-center justify-center shrink-0 overflow-hidden ${SIZE_CLASSES[size]}`}
      >
        <Image
          src="/ssa-logo.jpeg"
          alt="PT Sepuluh Sumber Anugerah"
          width={56}
          height={56}
          unoptimized
          className="h-full w-full object-contain"
        />
      </div>

      {showWordmark && (
        <div className="min-w-0">
          <span className={`block font-bold text-sm tracking-tight truncate ${titleColor}`}>
            PT SSA
          </span>
          <span
            className={`block text-[11px] font-mono uppercase tracking-wider truncate ${subtitleColor}`}
          >
            {subtitle}
          </span>
        </div>
      )}
    </div>
  );
}
