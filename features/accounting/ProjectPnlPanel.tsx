'use client';

import { useEffect, useState } from 'react';
import { ExecutiveComboChart } from '@/components/ui';
import type { ProjectPnlRow } from '@/lib/project-pnl';

type Data = { projects: ProjectPnlRow[]; chart: { categories: Array<{label:string;fullLabel:string;key:string}>; bars: Array<{name:string;values:number[]}>; lines: Array<{name:string;values:number[]}> } };
const money = (amount: number) => `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
export function ProjectPnlPanel() {
  const [data,setData]=useState<Data|null>(null);
  useEffect(()=>{void fetch('/api/accounting/project-pnl').then((r)=>r.ok?r.json():null).then((value)=>{if(value)setData(value);});},[]);
  if(!data)return <p className="rounded-xl border bg-white p-5 text-sm text-slate-500">Memuat Project P&amp;L…</p>;
  return <div className="space-y-4"><ExecutiveComboChart title="RAB vs Actual vs Cash-In" subtitle="Per proyek · IDR" leftAxisUnit="Rp" rightAxisUnit="Rp" categories={data.chart.categories} bars={data.chart.bars} lines={data.chart.lines} formatLeftValue={money} formatRightValue={money}/><div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full min-w-[980px] text-left text-sm"><thead className="bg-slate-100"><tr>{['Project','RAB Budget','Committed PO','Paid PO','HR Manpower','Approved Expense','Actual Cost','Billed','Cash-In','Margin'].map((h)=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{data.projects.map((p)=><tr key={p.projectId} className="border-t"><td className="p-3 font-semibold">{p.projectCode} · {p.projectName}</td><td className="p-3">{money(p.rabBudget)}</td><td className="p-3">{money(p.committedPoCosts)}</td><td className="p-3">{money(p.paidPoCosts)}</td><td className="p-3">{money(p.manpowerCost)}</td><td className="p-3">{money(p.approvedExpenses)}</td><td className="p-3">{money(p.actualCost)}</td><td className="p-3">{money(p.billedAmount)}</td><td className="p-3">{money(p.cashIn)}</td><td className="p-3">{money(p.grossMargin)} ({p.grossMarginPct.toFixed(1)}%)</td></tr>)}</tbody></table></div></div>;
}
