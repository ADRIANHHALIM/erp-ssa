'use client';
import { useCallback, useEffect, useState } from 'react';
import { useERP } from '@/lib/erpContext';
import { Badge, Button, Card, Input, PageHeader } from '@/components/ui';
type Tender = { id: string; code: string; title: string; clientName: string; status: string; submissionDeadline: string; project?: { code: string; name: string }; inquiries: { id: string; code: string; status: string; closingAt: string }[] };
const stages = ['TENDER_OPEN', 'INQUIRY_SENT', 'SEALED_BIDDING', 'TBE_CBE_BAFO', 'BID_SUBMITTED', 'AWARDED_ACTIVE', 'LOST'];
export function TendersPage() {
  const { showToast } = useERP();
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState('');
  const [closingAt, setClosingAt] = useState('');
  const [mode, setMode] = useState('BLIND_COUNTER_OFFER');
  const [diffInput, setDiffInput] = useState({ boqId: '', fromRevision: '0', toRevision: '1' });
  const [diff, setDiff] = useState<unknown>(null);
  const load = useCallback(async () => { const response = await fetch('/api/tenders', { cache: 'no-store' }); if (response.ok) setTenders((await response.json()).tenders); }, []);
  useEffect(() => { const timer = setTimeout(() => { void load(); }, 0); return () => clearTimeout(timer); }, [load]);
  async function transition(id: string, status: string) {
    setBusy(true); const response = await fetch('/api/tenders/' + id + '/status', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status }) }); setBusy(false);
    if (!response.ok) { showToast('Perubahan status tender gagal.'); return; } await load();
  }
  async function sendInquiry() {
    const tender = tenders.find((item) => item.id === selected); if (!tender || !closingAt) return;
    setBusy(true); const response = await fetch('/api/tenders/' + selected + '/inquiries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ boqVersionId: '1', code: tender.code + '-RFQ-' + Date.now(), title: 'Inquiry ' + tender.title, category: 'EPC', closingAt: new Date(closingAt).toISOString(), negotiationMode: mode, itemIds: ['all'] }) }); setBusy(false);
    if (!response.ok) { showToast('Inquiry gagal dikirim.'); return; } setSelected(''); await load();
  }
  async function compare() {
    const tender = tenders.find((item) => item.id === selected) || tenders[0]; if (!tender || !diffInput.boqId) return;
    const response = await fetch('/api/tenders/' + tender.id + '/addendum-diff', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ boqId: diffInput.boqId, fromRevision: Number(diffInput.fromRevision), toRevision: Number(diffInput.toRevision) }) });
    const result = await response.json(); setDiff(response.ok ? result : { error: result.error });
  }
  return <div className="space-y-5"><PageHeader kicker="PROPOSAL" title="Tender Lifecycle" subtitle="Pipeline tender, inquiry procurement, dan perubahan addendum BoQ." />
    <Card className="p-5 space-y-3"><h2 className="font-semibold">Send Inquiry to Procurement</h2><div className="grid gap-3 md:grid-cols-4"><select className="rounded-lg border p-2" value={selected} onChange={(e) => setSelected(e.target.value)}><option value="">Pilih tender</option>{tenders.map((t) => <option key={t.id} value={t.id}>{t.code} · {t.title}</option>)}</select><Input type="datetime-local" value={closingAt} onChange={(e) => setClosingAt(e.target.value)} aria-label="Tanggal penutupan inquiry"/><select className="rounded-lg border p-2" value={mode} onChange={(e) => setMode(e.target.value)}><option value="BLIND_COUNTER_OFFER">Blind Counter-Offer</option><option value="RANK_ONLY_BAFO">Rank-Only BAFO</option></select><Button disabled={busy || !selected || !closingAt} onClick={() => void sendInquiry()}>Send Inquiry</Button></div></Card>
    <Card className="p-5 space-y-3"><h2 className="font-semibold">Addendum Delta Diff</h2><div className="grid gap-3 md:grid-cols-4"><Input placeholder="BoQ ID" value={diffInput.boqId} onChange={(e) => setDiffInput({ ...diffInput, boqId: e.target.value })}/><Input type="number" aria-label="Revision awal" value={diffInput.fromRevision} onChange={(e) => setDiffInput({ ...diffInput, fromRevision: e.target.value })}/><Input type="number" aria-label="Revision baru" value={diffInput.toRevision} onChange={(e) => setDiffInput({ ...diffInput, toRevision: e.target.value })}/><Button disabled={busy} onClick={() => void compare()}>Compare revisions</Button></div>{diff !== null && <pre className="overflow-auto rounded bg-slate-50 p-3 text-xs">{JSON.stringify(diff, null, 2)}</pre>}</Card>
    <div className="grid gap-3">{tenders.map((tender) => { const next = stages[stages.indexOf(tender.status) + 1]; return <Card key={tender.id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex gap-2 items-center"><Badge variant="olive">{tender.status}</Badge><span className="font-mono text-sm">{tender.code}</span></div><h2 className="mt-2 font-semibold">{tender.title}</h2><p className="text-sm text-slate-600">{tender.project?.name || tender.clientName} · Deadline {new Date(tender.submissionDeadline).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB</p><p className="mt-1 text-xs text-slate-500">Inquiry: {tender.inquiries.length ? tender.inquiries.map((i) => i.code + ' (' + i.status + ')').join(', ') : 'Belum ada'}</p></div>{next && <Button disabled={busy} onClick={() => void transition(tender.id, next)}>Pindah ke {next}</Button>}</div></Card>; })}</div>
  </div>;
}
