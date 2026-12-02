'use client';

import React from 'react';
import { ExternalLink } from 'lucide-react';
import { Card } from '@/components/ui';

interface AttendanceIframeHostProps {
  iframeRef: React.RefObject<HTMLIFrameElement | null>;
  iframeHeight: number;
}

export function AttendanceIframeHost({
  iframeRef,
  iframeHeight,
}: AttendanceIframeHostProps) {
  return (
    <Card className="xl:col-span-6 overflow-hidden">
      <div className="px-4 py-3 bg-[var(--ssa-amber-soft)] border-b border-[var(--ssa-border)] flex items-center justify-between gap-2">
        <span className="text-xs font-mono font-semibold text-[var(--ssa-ink)] truncate">
          GPS &amp; Liveness Terminal (/attendance/)
        </span>
        <a
          href="/attendance/"
          target="_blank"
          rel="noreferrer"
          className="text-xs font-mono font-semibold text-[var(--ssa-orange-text)] inline-flex items-center gap-1 hover:underline shrink-0 min-h-[32px]"
        >
          <span>Open Tab</span>
          <ExternalLink size={12} aria-hidden="true" />
        </a>
      </div>
      <iframe
        ref={iframeRef}
        src="/attendance/"
        title="PT SSA Personal Absence Check-In"
        allow="camera; geolocation"
        style={{ height: `${iframeHeight}px` }}
        className="w-full border-0 bg-[var(--ssa-canvas)] transition-[height] duration-150"
      />
    </Card>
  );
}
