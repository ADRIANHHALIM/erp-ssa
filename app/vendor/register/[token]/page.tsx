'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';

type Preview = { supplier: { companyName: string; email: string | null; kycStatus: string } };
const documents = [['npwp', 'NPWP'], ['nib', 'NIB'], ['sbuIujk', 'SBU / IUJK'], ['akta', 'Akta Pendirian']] as const;

export default function VendorRegistrationPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch(`/api/vendor/invite/${token}`).then(async (response) => { if (!response.ok) throw new Error('Undangan tidak valid atau sudah kedaluwarsa.'); setPreview(await response.json()); }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Undangan tidak dapat dibuka.')); }, [token]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const response = await fetch(`/api/vendor/invite/${token}`, { method: 'POST', body: new FormData(event.currentTarget) });
    const payload = await response.json();
    if (!response.ok) { setError(payload.error || 'Registrasi gagal.'); setBusy(false); return; }
    router.push('/login');
  }
  return <main className="min-h-screen bg-slate-950 px-4 py-10 text-slate-100"><section className="mx-auto max-w-2xl rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"><p className="text-xs font-bold uppercase tracking-[0.25em] text-orange-400">PT SSA · Vendor Portal</p><h1 className="mt-3 text-2xl font-bold">Registrasi & dokumen Legal</h1>{preview ? <p className="mt-2 text-sm text-slate-300">{preview.supplier.companyName} · {preview.supplier.email}</p> : <p className="mt-2 text-sm text-slate-300">Memvalidasi undangan...</p>}{error && <p role="alert" className="mt-4 rounded-lg bg-red-950 p-3 text-sm text-red-200">{error}</p>}<form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2"><label className="text-sm">Nama PIC<input required name="picName" className="mt-1 w-full rounded bg-slate-800 p-2" /></label><label className="text-sm">Nomor telepon<input required name="phone" className="mt-1 w-full rounded bg-slate-800 p-2" /></label><label className="text-sm">Nama bank<input required name="bankName" className="mt-1 w-full rounded bg-slate-800 p-2" /></label><label className="text-sm">Nama pemilik rekening<input required name="bankAccountName" className="mt-1 w-full rounded bg-slate-800 p-2" /></label><label className="text-sm">Nomor rekening<input required name="bankAccountNumber" className="mt-1 w-full rounded bg-slate-800 p-2" /></label><label className="text-sm">Password (minimal 12 karakter)<input required minLength={12} type="password" name="password" className="mt-1 w-full rounded bg-slate-800 p-2" /></label>{documents.map(([field, title]) => <label key={field} className="rounded-lg border border-dashed border-slate-600 p-3 text-sm">{title}<input required type="file" name={field} accept=".pdf,image/png,image/jpeg" className="mt-2 block w-full text-xs" /><span className="text-xs text-slate-400">PDF, JPG, PNG · max 25 MB</span></label>)}<button disabled={!preview || busy} className="rounded-lg bg-orange-500 p-3 font-bold text-slate-950 disabled:opacity-50 sm:col-span-2">{busy ? 'Mengirim...' : 'Kirim registrasi untuk verifikasi'}</button></form></section></main>;
}
