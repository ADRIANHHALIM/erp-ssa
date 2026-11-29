'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Truck, Plus, Star, X, AlertCircle } from 'lucide-react';
import { useERP } from '@/lib/erpContext';

interface SupplierRow {
  id: string;
  code: string;
  name: string;
  category: string;
  npwp: string | null;
  email: string | null;
  phone: string | null;
  paymentTerms: string | null;
  rating: number;
}

export default function SuppliersPage() {
  const { user, showToast } = useERP();
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    code: '',
    name: '',
    category: 'Structural Steel Mill',
    npwp: '',
    email: '',
    phone: '',
    paymentTerms: 'NET 30',
  });

  const canCreate = user ? ['PROCUREMENT', 'HR_ADMIN'].includes(user.role) : false;

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/suppliers', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setSuppliers(data.suppliers ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const categories = ['ALL', ...Array.from(new Set(suppliers.map((s) => s.category)))];
  const filtered =
    categoryFilter === 'ALL' ? suppliers : suppliers.filter((s) => s.category === categoryFilter);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to create supplier');
        return;
      }
      setModalOpen(false);
      setForm({
        code: '',
        name: '',
        category: 'Structural Steel Mill',
        npwp: '',
        email: '',
        phone: '',
        paymentTerms: 'NET 30',
      });
      showToast('Qualified EPC supplier registered');
      await loadSuppliers();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
            Vendor Qualification & Master Registry
          </p>
          <h2 className="text-2xl font-bold text-[#1E242B] mt-0.5 flex items-center gap-2">
            <Truck size={22} className="text-[#C2410C]" />
            <span>EPC Suppliers & Subcontractors</span>
          </h2>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setForm((prev) => ({
                ...prev,
                code: `SUP-SSA-00${suppliers.length + 1}`,
              }));
              setModalOpen(true);
            }}
            className="min-h-[44px] px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <Plus size={16} />
            <span>Register Supplier</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
              categoryFilter === cat
                ? 'bg-[#1E242B] text-white border-[#1E242B]'
                : 'bg-[#FFFFFF] text-[#1E242B] border-[#D6D8DC] hover:border-[#C2410C]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#525B66]">Loading suppliers...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F7F6F2] border-b border-[#D6D8DC] text-xs font-mono uppercase text-[#525B66]">
                <tr>
                  <th className="px-4 py-3.5">Code</th>
                  <th className="px-4 py-3.5">Supplier Name</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">NPWP</th>
                  <th className="px-4 py-3.5">Payment Terms</th>
                  <th className="px-4 py-3.5 text-right">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D6D8DC]">
                {filtered.map((sup) => (
                  <tr key={sup.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#1E242B]">
                      {sup.code}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-semibold text-[#1E242B] block">{sup.name}</span>
                      <span className="text-xs text-[#525B66]">
                        {sup.email ?? '—'} {sup.phone ? `· ${sup.phone}` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#1E242B]">{sup.category}</td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#525B66] tabular-nums">
                      {sup.npwp ?? '—'}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#1E242B]">
                      {sup.paymentTerms ?? 'NET 30'}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1E242B]">
                        <Star size={13} className="text-[#C2410C] fill-[#C2410C]" />
                        {sup.rating.toFixed(1)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#D6D8DC]">
              <h3 className="text-base font-bold text-[#1E242B]">Register EPC Supplier</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#525B66] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900">
                <AlertCircle size={15} />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">Code</label>
                  <input
                    type="text"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">Category</label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E242B] mb-1">Company Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">NPWP</label>
                  <input
                    type="text"
                    value={form.npwp}
                    onChange={(e) => setForm({ ...form, npwp: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">
                    Payment Terms
                  </label>
                  <input
                    type="text"
                    value={form.paymentTerms}
                    onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E242B] mb-1">Phone</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-lg border border-[#D6D8DC] text-sm font-medium text-[#1E242B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] px-5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  {busy ? 'Saving...' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
