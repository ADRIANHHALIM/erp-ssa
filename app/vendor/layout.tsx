'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';

const links = [{ href: '/vendor', label: 'Undangan RFQ' }, { href: '/vendor/bafo', label: 'Negosiasi BAFO' }, { href: '/vendor/orders', label: 'PO & Surat Jalan' }, { href: '/vendor/invoices', label: 'Invoice & Status Bayar' }];

export default function VendorLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname(); const router = useRouter();
  const [company, setCompany] = useState('Akun Vendor'); const [kyc, setKyc] = useState('PENDING_KYC'); const [time, setTime] = useState('');
  useEffect(() => { const update = () => setTime(new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'medium' }).format(new Date())); update(); const timer = setInterval(update, 1000); fetch('/api/vendor/profile').then((response) => response.ok ? response.json() : null).then((data) => { if (data) { setCompany(data.companyName); setKyc(data.kycStatus); } }); return () => clearInterval(timer); }, []);
  async function logout() { await fetch('/api/auth/logout', { method: 'POST' }); router.push('/login'); }
  return <div className="min-h-screen bg-slate-950 text-slate-100"><header className="border-b border-slate-800 bg-slate-900"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4"><div><p className="text-xs font-bold uppercase tracking-[0.22em] text-orange-400">PT SSA · Vendor Portal</p><p className="mt-1 font-semibold">{company}</p></div><div className="flex items-center gap-3 text-xs"><span className="rounded-full border border-orange-500/40 bg-orange-500/10 px-3 py-1 text-orange-200">KYC {kyc.replaceAll('_', ' ')}</span><time className="tabular-nums text-slate-300">{time} WIB</time><button onClick={logout} className="rounded border border-slate-600 px-3 py-1 hover:bg-slate-800">Keluar</button></div></div><nav className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-3">{links.map((link) => <Link key={link.href} href={link.href} className={`whitespace-nowrap rounded px-3 py-2 text-sm ${pathname === link.href || pathname.startsWith(link.href + '/') ? 'bg-orange-500 font-semibold text-slate-950' : 'text-slate-300 hover:bg-slate-800'}`}>{link.label}</Link>)}</nav></header><main className="mx-auto max-w-7xl px-4 py-8">{children}</main></div>;
}
