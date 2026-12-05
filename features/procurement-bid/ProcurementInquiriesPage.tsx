'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge, Button, Card, Input, PageHeader, Tabs } from '@/components/ui';
type Inquiry = { id: string; code: string; title: string; status: string; closingAt: string; tender: { title: string; code: string }; submissions: { id: string; supplierId: string; tbeStatus: string; isSealed?: boolean; supplier: { id: string; name: string } }[]; submissionCount: number };
type Detail = { inquiry: Inquiry; boqItems: { id: string; itemName: string; quantity: number | string; unit: string }[]; invitedSuppliers: { id: string; name: string }[] };
const tabItems = [{ id: 'intake', label: '1. Intake & Excel' }, { id: 'tbe', label: '2. TBE Gate' }, { id: 'cbe', label: '3. CBE Playground' }, { id: 'bafo', label: '4. Adaptive BAFO' }, { id: 'award', label: '5. Award & PO' }] as const;
type Tab = (typeof tabItems)[number]['id'];
export function ProcurementInquiriesPage({ inquiryId }: { inquiryId?: string }) {
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('intake');
  const [supplierId, setSupplierId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ headers: string[]; rows: { rowIndex: number; itemCode: string; description: string; unitPrice: number | null; formulaErrorFlag: boolean }[]; suggestedMapping: Record<string, string | number | undefined>; warnings: string[] } | null>(null);
  const [profileName, setProfileName] = useState('Default quotation layout');
  const [cbe, setCbe] = useState<{ comparison: { lumpSumRanking: { submission: { id: string; supplierName: string }; total: number; isIncompleteBid: boolean; isAbnormallyLow: boolean }[]; splitAward: { boqItemId: string; winner: { supplierId: string; supplierName: string; unitPrice: number; isAbnormallyLow: boolean } | null; candidates: { supplierId: string; supplierName: string; unitPrice: number; isAbnormallyLow: boolean }[] }[]; splitAwardTotal: number; ownerEstimateTotal: number }; boqItems: { id: string; itemName: string; unit: string; quantity: number }[] } | null>(null);
  const [taxMode, setTaxMode] = useState('EXCLUDE_PPN');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState('14');
  const [tbeNotes, setTbeNotes] = useState<Record<string, string>>({});
  const [tbeStatuses, setTbeStatuses] = useState<Record<string, string>>({});
  const [mode, setMode] = useState('BLIND_COUNTER_OFFER');
  const [bafoDeadline, setBafoDeadline] = useState('');
  const [bafoMessage, setBafoMessage] = useState('');
  const [awardMode, setAwardMode] = useState('LUMP_SUM');
  const [playgroundMode, setPlaygroundMode] = useState('LUMP_SUM');
  const [ppnRate, setPpnRate] = useState('11');
  const [assignments, setAssignments] = useState<Record<string, string>>({});
  const [winnerId, setWinnerId] = useState('');
  const [justification, setJustification] = useState('');
  const [acknowledgeRisks, setAcknowledgeRisks] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const loadQueue = useCallback(async () => {
    const response = await fetch('/api/procurement/inquiries', { cache: 'no-store' });
    if (response.ok) setInquiries((await response.json()).inquiries);
  }, []);
  const loadDetail = useCallback(async () => {
    if (!inquiryId) return;
    const response = await fetch('/api/procurement/inquiries/' + inquiryId, { cache: 'no-store' });
    if (response.ok) {
      const value = (await response.json()) as Detail;
      setDetail(value);
      setSupplierId((current) => current || value.invitedSuppliers[0]?.id || '');
    }
  }, [inquiryId]);
  useEffect(() => { const timer = setTimeout(() => { void loadQueue(); void loadDetail(); setNow(Date.now()); }, 0); const clock = setInterval(() => setNow(Date.now()), 60000); return () => { clearTimeout(timer); clearInterval(clock); }; }, [loadQueue, loadDetail]);
  const action = async (url: string, init: RequestInit) => {
    setBusy(true); setStatusMessage('');
    try {
      const response = await fetch(url, init);
      const value = await response.json();
      if (!response.ok) throw new Error(value.error || 'Request failed');
      setStatusMessage('Berhasil disimpan.');
      return value;
    } catch (error) { setStatusMessage(error instanceof Error ? error.message : 'Request failed'); return null; }
    finally { setBusy(false); }
  };
  async function uploadPreview() {
    if (!inquiryId || !file || !supplierId) return;
    const form = new FormData(); form.set('file', file); form.set('supplierId', supplierId);
    const result = await action('/api/procurement/inquiries/' + inquiryId + '/preview-excel', { method: 'POST', body: form });
    if (result) setPreview(result);
  }
  async function importBid() {
    if (!inquiryId || !file || !supplierId) return;
    const form = new FormData(); form.set('file', file); form.set('supplierId', supplierId); form.set('taxMode', taxMode); form.set('paymentTerms', paymentTerms); form.set('leadTimeDays', leadTimeDays); form.set('sourceMode', 'ON_BEHALF');
    if (preview) form.set('mapping', JSON.stringify(preview.suggestedMapping));
    if (await action('/api/procurement/inquiries/' + inquiryId + '/import-bid', { method: 'POST', body: form })) await loadDetail();
  }
  async function saveProfile() {
    if (!supplierId || !preview) return;
    await action('/api/procurement/column-profiles', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ supplierId, name: profileName, mappings: preview.suggestedMapping }) });
  }
  async function refreshCbe() {
    if (!inquiryId) return;
    const result = await action('/api/procurement/inquiries/' + inquiryId + '/cbe?ppnRate=' + encodeURIComponent(ppnRate) + '&assignments=' + encodeURIComponent(JSON.stringify(assignments)), { method: 'GET' });
    if (result) { setCbe(result); setAssignments(Object.fromEntries(result.comparison.splitAward.filter((line: { boqItemId: string; winner: { supplierId: string } | null }) => line.winner).map((line: { boqItemId: string; winner: { supplierId: string } }) => [line.boqItemId, line.winner.supplierId]))); }
  }
  async function saveTbe(submissionId: string, status: string) {
    const result = await action('/api/procurement/inquiries/' + inquiryId + '/tbe', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ submissionId, tbeStatus: status, tbeNotes: tbeNotes[submissionId] || '' }) });
    if (result) await loadDetail();
  }
  if (!inquiryId) return <div className="space-y-5"><PageHeader kicker="PROCUREMENT" title="Tender Inquiries & Bid Levelling" subtitle="Inquiry yang dikirim Proposal, status vendor, dan tenggat WIB."/><div className="grid gap-3">{inquiries.map((item) => { const hours = Math.max(0, Math.ceil((new Date(item.closingAt).getTime() - now) / 3600000)); return <Link key={item.id} href={'/dashboard/procurement/inquiries/' + item.id}><Card className="p-5 hover:border-[var(--ssa-orange)]"><div className="flex items-start justify-between gap-4"><div><div className="flex items-center gap-2"><Badge variant="olive">{item.status}</Badge><span className="font-mono text-xs">{item.code}</span></div><h2 className="mt-2 font-semibold">{item.title}</h2><p className="text-sm text-slate-600">{item.tender.code} · {item.tender.title}</p></div><div className="text-right text-sm tabular-nums"><div>{item.submissionCount} bid</div><div className="text-xs text-slate-500">{hours ? hours + ' jam tersisa' : 'Tenggat lewat'}</div></div></div></Card></Link>; })}</div></div>;
  if (!detail) return <div className="p-6 animate-pulse">Memuat inquiry…</div>;
  const inquiry = detail.inquiry;
  return <div className="space-y-5"><PageHeader kicker="PROCUREMENT / TENDER" title={inquiry.title} subtitle={inquiry.code + ' · Closing ' + new Date(inquiry.closingAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB'} /><Tabs items={tabItems} activeId={activeTab} onChange={setActiveTab} ariaLabel="Procurement bid evaluation steps" />
    {statusMessage && <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm">{statusMessage}</p>}
    {activeTab === 'intake' && <Card className="space-y-4 p-5"><h2 className="font-semibold">Upload & map vendor workbook</h2><div className="grid gap-3 md:grid-cols-3"><select className="rounded-lg border p-2" value={supplierId} onChange={(event) => setSupplierId(event.target.value)}><option value="">Pilih vendor</option>{detail.invitedSuppliers.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}</select><input type="file" accept=".xlsx,.xls,.csv" onChange={(event) => setFile(event.target.files?.[0] ?? null)} className="rounded-lg border p-2 text-sm"/><select className="rounded-lg border p-2" value={taxMode} onChange={(event) => setTaxMode(event.target.value)}><option value="EXCLUDE_PPN">Exclude PPN</option><option value="INCLUDE_PPN">Include PPN</option></select><Input placeholder="Payment terms" value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)}/><Input type="number" aria-label="Lead time days" value={leadTimeDays} onChange={(event) => setLeadTimeDays(event.target.value)}/><div className="flex gap-2"><Button disabled={!file || busy} onClick={() => void uploadPreview()}>Preview</Button><Button disabled={!preview || busy} onClick={() => void importBid()}>Commit bid on behalf</Button></div></div>{preview && <><div className="rounded border bg-slate-50 p-3"><div className="mb-2 flex flex-wrap items-center gap-2"><strong className="text-sm">Column mapping</strong><Input className="max-w-56" aria-label="Profile name" value={profileName} onChange={(event) => setProfileName(event.target.value)}/><Button disabled={busy || !supplierId} onClick={() => void saveProfile()}>Save Profile for Vendor</Button></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{(['itemCode', 'description', 'qty', 'unit', 'unitPrice', 'brandSpec', 'notes'] as const).map((field) => <label key={field} className="text-xs">{field}<select className="mt-1 w-full rounded border bg-white p-2" value={String(preview.suggestedMapping[field] ?? '')} onChange={(event) => setPreview({ ...preview, suggestedMapping: { ...preview.suggestedMapping, [field]: event.target.value === '' ? undefined : Number(event.target.value) } })}><option value="">Not mapped</option>{preview.headers.map((header, index) => <option key={index} value={index}>{header}</option>)}</select></label>)}</div></div><p className="text-xs text-slate-500">{preview.rows.length} parsed rows · {preview.warnings.length} warnings · {preview.headers.join(' / ')}</p><div className="max-h-72 overflow-auto rounded border"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-slate-100"><tr><th className="p-2">Row</th><th className="p-2">Item / Description</th><th className="p-2">Unit price</th><th className="p-2">Validation</th></tr></thead><tbody>{preview.rows.slice(0, 100).map((row) => <tr key={row.rowIndex} className={row.formulaErrorFlag ? 'bg-red-50' : ''}><td className="p-2 tabular-nums">{row.rowIndex}</td><td className="p-2">{row.itemCode || row.description}</td><td className="p-2 tabular-nums">{row.unitPrice?.toLocaleString('id-ID') ?? 'N/Q'}</td><td className="p-2">{row.formulaErrorFlag ? '#REF! / formula error' : 'OK'}</td></tr>)}</tbody></table></div></>}</Card>}
    {activeTab === 'tbe' && <Card className="space-y-3 p-5"><div className="flex justify-between"><h2 className="font-semibold">Technical Bid Evaluation</h2><Badge variant={inquiry.submissions.some((bid) => bid.isSealed) ? 'warning' : 'olive'}>{inquiry.submissions.some((bid) => bid.isSealed) ? 'Commercial sealed' : 'Unsealed'}</Badge></div>{inquiry.submissions.map((bid) => <div key={bid.id} className="grid gap-2 border-b py-3 md:grid-cols-[1fr_180px_2fr_auto] md:items-center"><div className="font-medium">{bid.supplier.name}</div><select className="rounded-lg border p-2" value={tbeStatuses[bid.id] ?? bid.tbeStatus} onChange={(event) => setTbeStatuses({ ...tbeStatuses, [bid.id]: event.target.value })}><option value="PENDING">Pending</option><option value="PASSED">Passed</option><option value="FAILED">Failed</option></select><Input placeholder="Notes (required if failed)" value={tbeNotes[bid.id] ?? ''} onChange={(event) => setTbeNotes({ ...tbeNotes, [bid.id]: event.target.value })}/><Button disabled={busy} onClick={() => void saveTbe(bid.id, tbeStatuses[bid.id] ?? bid.tbeStatus)}>Save</Button></div>)}<Button disabled={busy || new Date(inquiry.closingAt) > new Date()} onClick={() => void action('/api/procurement/inquiries/' + inquiryId + '/unseal', { method: 'POST' }).then(() => loadDetail())}>Unseal after closing</Button></Card>}
    {activeTab === 'cbe' && <Card className="space-y-4 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">CBE Matrix & Working Sheet</h2><div className="flex gap-2"><Button disabled={busy} onClick={() => void refreshCbe()}>Load CBE</Button><select aria-label="Award simulation mode" className="rounded-lg border p-2" value={playgroundMode} onChange={(event) => setPlaygroundMode(event.target.value)}><option value="LUMP_SUM">Lump-Sum Ranking</option><option value="SPLIT_AWARD">Split-Award Cherry-Pick</option></select></div></div><label className="flex items-center gap-2 text-sm">PPN normalization (%) <Input className="w-24" type="number" min="0" max="100" value={ppnRate} onChange={(event) => setPpnRate(event.target.value)}/></label>{cbe && <><p className="text-sm text-slate-600">OE {cbe.comparison.ownerEstimateTotal.toLocaleString('id-ID')} · Split award {cbe.comparison.splitAwardTotal.toLocaleString('id-ID')}</p>{playgroundMode === 'LUMP_SUM' ? <div className="overflow-auto rounded border"><table className="w-full text-sm"><thead className="bg-slate-100"><tr><th className="p-2 text-left">Rank</th><th className="p-2 text-left">Supplier</th><th className="p-2 text-right">Normalized total</th><th className="p-2">Risk</th></tr></thead><tbody>{cbe.comparison.lumpSumRanking.map((bid, index) => <tr key={bid.submission.id} className="border-t"><td className="p-2">{index + 1}</td><td className="p-2">{bid.submission.supplierName}</td><td className="p-2 text-right tabular-nums">{bid.total.toLocaleString('id-ID')}</td><td className="p-2">{bid.isAbnormallyLow ? <span className="text-red-700">ABNORMALLY LOW</span> : bid.isIncompleteBid ? <span className="text-amber-700">INCOMPLETE_BID</span> : '—'}</td></tr>)}</tbody></table></div> : <div className="overflow-auto rounded border"><table className="w-full text-sm"><thead className="bg-slate-100"><tr><th className="p-2 text-left">BoQ item</th><th className="p-2 text-left">Vendor price candidates · click to assign</th></tr></thead><tbody>{cbe.comparison.splitAward.map((line) => { const item = cbe.boqItems.find((row) => row.id === line.boqItemId); return <tr key={line.boqItemId} className="border-t"><td className="p-2">{item?.itemName ?? line.boqItemId} <span className="text-xs text-slate-500">({item?.quantity} {item?.unit})</span></td><td className="p-2"><div className="flex flex-wrap gap-2">{line.candidates.map((candidate) => <button key={candidate.supplierId} type="button" onClick={() => setAssignments({ ...assignments, [line.boqItemId]: candidate.supplierId })} className={'rounded border px-2 py-1 text-xs tabular-nums ' + (assignments[line.boqItemId] === candidate.supplierId ? 'border-emerald-600 bg-emerald-50' : 'border-slate-300')}>{candidate.supplierName} · {candidate.unitPrice.toLocaleString('id-ID')}{candidate.isAbnormallyLow ? ' · -25% risk' : ''}</button>)}</div></td></tr>; })}</tbody></table></div>}<Button disabled={busy} onClick={() => void action('/api/procurement/inquiries/' + inquiryId + '/working-sheet', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: { ppnRate: Number(ppnRate), mode: playgroundMode, assignments } }) })}>Save Working Sheet</Button></>}</Card>}
    {activeTab === 'bafo' && <Card className="space-y-3 p-5"><h2 className="font-semibold">Adaptive BAFO</h2><div className="grid gap-3 md:grid-cols-3"><select className="rounded-lg border p-2" value={mode} onChange={(event) => setMode(event.target.value)}><option value="BLIND_COUNTER_OFFER">Blind Counter-Offer</option><option value="RANK_ONLY_BAFO">Rank-Only BAFO</option></select><Input type="datetime-local" value={bafoDeadline} onChange={(event) => setBafoDeadline(event.target.value)}/><Input placeholder="Vendor instruction" value={bafoMessage} onChange={(event) => setBafoMessage(event.target.value)}/></div><Button disabled={busy || !bafoDeadline || !bafoMessage} onClick={() => void action('/api/procurement/inquiries/' + inquiryId + '/bafo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode, deadlineWibIso: new Date(bafoDeadline).toISOString(), instructions: inquiry.submissions.filter((bid) => bid.tbeStatus === 'PASSED').map((bid) => ({ supplierId: bid.supplierId, message: bafoMessage })) }) })}>Launch BAFO round</Button></Card>}
    {activeTab === 'award' && <Card className="space-y-3 p-5"><h2 className="font-semibold">Award & draft PO generation</h2><div className="grid gap-3 md:grid-cols-3"><select className="rounded-lg border p-2" value={awardMode} onChange={(event) => setAwardMode(event.target.value)}><option value="LUMP_SUM">Lump-Sum</option><option value="SPLIT_AWARD">Split-Award</option></select><select className="rounded-lg border p-2" value={winnerId} onChange={(event) => setWinnerId(event.target.value)}><option value="">Choose TBE-passed supplier</option>{inquiry.submissions.filter((bid) => bid.tbeStatus === 'PASSED').map((bid) => <option key={bid.id} value={bid.id}>{bid.supplier.name}</option>)}</select><Input placeholder="Abnormally low justification" value={justification} onChange={(event) => setJustification(event.target.value)}/></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={acknowledgeRisks} onChange={(event) => setAcknowledgeRisks(event.target.checked)}/>I reviewed flagged low bids and acknowledged formula errors for the selected award.</label><Button disabled={busy || (awardMode === 'LUMP_SUM' && !winnerId)} onClick={() => void action('/api/procurement/inquiries/' + inquiryId + '/award', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ awardMode, submissionId: awardMode === 'LUMP_SUM' ? winnerId : undefined, assignments, abnormalLowJustification: justification, acknowledgedFormulaErrorSubmissionIds: acknowledgeRisks ? inquiry.submissions.filter((bid) => bid.tbeStatus === 'PASSED' && (bid.id === winnerId || Object.values(assignments).includes(bid.supplierId))).map((bid) => bid.id) : [] }) })}>Generate Draft PO(s) & Sync Price Library</Button></Card>}
  </div>;
}
