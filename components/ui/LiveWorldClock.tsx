'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { formatWibDate, formatWibTime } from '@/lib/worldTime';

export function LiveWorldClock() {
  const { getSyncedNow, hasClockDrift, clockDriftMs } = useERP();
  const [tickNow, setTickNow] = useState<Date | null>(null);

  useEffect(() => {
    const update = () => setTickNow(getSyncedNow());
    const initTimer = setTimeout(update, 0);
    const interval = setInterval(update, 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [getSyncedNow]);

  const timeText = tickNow ? formatWibTime(tickNow, true) : '--:--:-- WIB';
  const dateText = tickNow ? formatWibDate(tickNow) : '...';
  const driftMinutes = Math.round(Math.abs(clockDriftMs) / 60_000);

  return (
    <div
      className="hidden md:inline-flex min-h-[44px] px-3 py-1.5 rounded-2xl bg-[#FFFFFF] border border-[#D4DDD7] shadow-[0_3px_12px_rgba(20,23,26,0.05)] items-center gap-2 shrink-0"
      title="Authoritative Server World Time (Asia/Jakarta · WIB)"
    >
      <span
        className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse shrink-0"
        aria-hidden="true"
      />
      <Clock size={14} className="text-[#4B555E] shrink-0" aria-hidden="true" />
      <span className="text-xs font-mono font-semibold text-[#14171A] tabular-nums whitespace-nowrap">
        LIVE · {timeText} · {dateText}
      </span>
      {hasClockDrift && (
        <span
          className="px-1.5 py-0.5 rounded-md bg-[#FEF3C7] border border-[#F59E0B] text-[#92400E] text-[10px] font-mono font-bold inline-flex items-center gap-1"
          title={`Device clock differs from server by ~${driftMinutes}m`}
        >
          <AlertTriangle size={10} aria-hidden="true" />
          DRIFT {driftMinutes}m
        </span>
      )}
    </div>
  );
}
