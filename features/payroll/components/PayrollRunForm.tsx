'use client';

import React from 'react';
import { Play } from 'lucide-react';
import { Button, Input } from '@/components/ui';

interface PayrollRunFormProps {
  period: string;
  busy: boolean;
  onPeriodChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function PayrollRunForm({
  period,
  busy,
  onPeriodChange,
  onSubmit,
}: PayrollRunFormProps) {
  return (
    <form onSubmit={onSubmit} className="flex items-center gap-2 flex-wrap">
      <label htmlFor="payroll-period" className="sr-only">
        Payroll Period
      </label>
      <Input
        id="payroll-period"
        type="month"
        value={period}
        onChange={(e) => onPeriodChange(e.target.value)}
        className="font-mono w-auto"
        required
      />
      <Button type="submit" variant="primary" disabled={busy} loading={busy}>
        <Play size={16} aria-hidden="true" />
        <span>{busy ? 'Calculating...' : 'Run Payroll Calculation'}</span>
      </Button>
    </form>
  );
}
