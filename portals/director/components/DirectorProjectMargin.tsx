'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui';

type Summary = { projects: Array<{ projectId: string; projectCode: string; projectName: string; rabBudget: number; actualCost: number; cashIn: number; grossMargin: number; grossMarginPct: number }> };
const money = (amount: number) => `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
export function DirectorProjectMargin() {
  const [data, setData] = useState<Summary | null>(null);
  useEffect(() => { void fetch('/api/accounting/project-pnl').then((response) => response.ok ? response.json() : null).then((value) => { if (value) setData(value); }); }, []);
  if (!data) return null;
  return <Card className="p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--ssa-orange-text)]">Live Project Margin & Cash-In</p><h2 className="mt-1 text-lg font-bold">RAB vs Aktual lintas proyek</h2></div><Link href="/dashboard/accounting" className="text-sm font-semibold text-orange-800 underline">Buka Accounting</Link></div><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{data.projects.map((project) => <div key={project.projectId} className="rounded-xl bg-slate-50 p-3"><p className="text-xs font-semibold">{project.projectCode}</p><p className="mt-2 text-xs text-slate-500">Margin</p><p className="font-bold">{money(project.grossMargin)} · {project.grossMarginPct.toFixed(1)}%</p><p className="mt-1 text-xs text-slate-500">Cash-In {money(project.cashIn)}</p></div>)}</div></Card>;
}
