'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ClipboardList,
  Plus,
  CheckCircle2,
  Award,
  X,
  AlertCircle,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { formatIdr } from '@/lib/format';

interface SupplierRef {
  id: string;
  code: string;
  name: string;
  category: string;
  paymentTerms: string | null;
  rating: number;
}

interface VendorQuoteRow {
  id: string;
  prId: string;
  supplierId: string;
  quotedAmount: number;
  leadTimeDays: number;
  notes: string | null;
  isSelected: boolean;
  supplier: SupplierRef;
}

interface PurchaseRequestRow {
  id: string;
  prNumber: string;
  projectId: string;
  title: string;
  status: 'DRAFT' | 'OPEN_BIDDING' | 'PO_ISSUED' | 'COMPLETED';
  totalEstimate: number;
  createdAt: string;
  project: { id: string; code: string; name: string };
  boqHeader: { id: string; title: string; version: number; grandTotal: number } | null;
  vendorQuotes: VendorQuoteRow[];
}

const PR_STATUS_STYLE: Record<PurchaseRequestRow['status'], string> = {
  DRAFT: 'bg-[#F7F6F2] text-[#1E242B] border-[#D6D8DC]',
  OPEN_BIDDING: 'bg-amber-50 text-amber-900 border-amber-300',
  PO_ISSUED: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  COMPLETED: 'bg-[#1E242B] text-white border-[#1E242B]',
};

export default function ProcurementPage() {
  const { user, activeProjectId, activeProject, showToast } = useERP();
  const [prs, setPrs] = useState<PurchaseRequestRow[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAllProjects, setShowAllProjects] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [quoteModalPr, setQuoteModalPr] = useState<PurchaseRequestRow | null>(null);
  const [quoteForm, setQuoteForm] = useState({
    supplierId: '',
    quotedAmount: '',
    leadTimeDays: '14',
    notes: '',
  });

  const canManageQuotes = user ? ['PROCUREMENT', 'HR_ADMIN'].includes(user.role) : false;

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const query = !showAllProjects && activeProjectId ? `?projectId=${encodeURIComponent(activeProjectId)}` : '';
      const [prRes, supRes] = await Promise.all([
        fetch(`/api/procurement${query}`, { credentials: 'include' }),
        fetch('/api/suppliers', { credentials: 'include' }),
      ]);

      if (prRes.ok) {
        const data = await prRes.json();
        setPrs(data.purchaseRequests ?? []);
      }
      if (supRes.ok) {
        const sData = await supRes.json();
        const loadedSups: SupplierRef[] = sData.suppliers ?? [];
        setSuppliers(loadedSups);
        if (loadedSups.length > 0) {
          setQuoteForm((prev) => ({ ...prev, supplierId: prev.supplierId || loadedSups[0].id }));
        }
      }
    } catch {
      setErrorMsg('Failed to load procurement records.');
    } finally {
      setLoading(false);
    }
  }, [activeProjectId, showAllProjects]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteModalPr) return;
    setBusyId('quote-submit');
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/procurement/${quoteModalPr.id}/quotes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          supplierId: quoteForm.supplierId,
          quotedAmount: Number(quoteForm.quotedAmount),
          leadTimeDays: Number(quoteForm.leadTimeDays),
          notes: quoteForm.notes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to submit quote');
        return;
      }
      setQuoteModalPr(null);
      setQuoteForm((prev) => ({ ...prev, quotedAmount: '', notes: '' }));
      showToast('Vendor quotation recorded');
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  const handleAwardPo = async (prId: string, quoteId: string) => {
    setBusyId(quoteId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/procurement/${prId}/award`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ quoteId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to award PO');
        return;
      }
      showToast('PO Awarded & WebhookOutbox event queued');
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
            Supply Chain & Vendor Bidding · {showAllProjects ? 'All Projects' : activeProject?.code ?? 'Active Project'}
          </p>
          <h2 className="text-2xl font-bold text-[#1E242B] mt-0.5 flex items-center gap-2">
            <ClipboardList size={22} className="text-[#C2410C]" />
            <span>Procurement & Vendor Comparison Matrix</span>
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setShowAllProjects((prev) => !prev)}
          className="min-h-[44px] px-4 py-2 rounded-lg border border-[#D6D8DC] bg-[#FFFFFF] hover:border-[#C2410C] text-sm font-medium text-[#1E242B] cursor-pointer"
        >
          {showAllProjects ? `Filter: ${activeProject?.code ?? 'Current'}` : 'Show All Projects'}
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertCircle size={18} className="shrink-0 text-red-700" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-10 text-center text-sm text-[#525B66]">
          Loading Purchase Requests & Vendor Quotes...
        </div>
      ) : prs.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-8 text-center">
          <p className="text-sm font-semibold text-[#1E242B]">
            No Purchase Requests for {showAllProjects ? 'any project' : activeProject?.code}.
          </p>
          <p className="text-xs text-[#525B66] mt-1">
            Approve a structural BoQ and click &ldquo;Convert to Purchase Request&rdquo; to initiate vendor bidding.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {prs.map((pr) => {
            const lowestAmount =
              pr.vendorQuotes.length > 0
                ? Math.min(...pr.vendorQuotes.map((q) => q.quotedAmount))
                : null;

            return (
              <div
                key={pr.id}
                className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden"
              >
                <div className="p-5 border-b border-[#D6D8DC] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-[#1E242B] text-white tabular-nums">
                        {pr.prNumber}
                      </span>
                      <span
                        className={`text-xs font-mono font-semibold px-2.5 py-0.5 rounded border ${PR_STATUS_STYLE[pr.status]}`}
                      >
                        {pr.status}
                      </span>
                      <span className="text-xs font-mono text-[#525B66]">{pr.project.code}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#1E242B] mt-2">{pr.title}</h3>
                    {pr.boqHeader && (
                      <p className="text-xs text-[#525B66] mt-0.5">
                        Source BoQ: {pr.boqHeader.title} (v{pr.boqHeader.version})
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    <div className="bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-4 py-2 text-right">
                      <span className="block text-[11px] font-medium text-[#525B66]">
                        BoQ Budget Ceiling
                      </span>
                      <span className="text-base font-bold text-[#1E242B] font-mono tabular-nums">
                        {formatIdr(pr.totalEstimate)}
                      </span>
                    </div>

                    {canManageQuotes && pr.status === 'OPEN_BIDDING' && (
                      <button
                        type="button"
                        onClick={() => setQuoteModalPr(pr)}
                        className="min-h-[44px] px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
                      >
                        <Plus size={16} />
                        <span>Add Vendor Quote</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Vendor Comparison Matrix */}
                <div className="overflow-x-auto">
                  {pr.vendorQuotes.length === 0 ? (
                    <div className="p-6 text-sm text-[#525B66]">
                      No vendor quotations submitted yet. Add quotes from qualified EPC suppliers to compare bids.
                    </div>
                  ) : (
                    <table className="w-full text-sm text-left">
                      <thead className="bg-[#F7F6F2] border-b border-[#D6D8DC] text-xs font-mono uppercase text-[#525B66]">
                        <tr>
                          <th className="px-4 py-3">Supplier</th>
                          <th className="px-4 py-3">Payment Terms</th>
                          <th className="px-4 py-3 text-right">Quoted Amount (IDR)</th>
                          <th className="px-4 py-3 text-right">Variance vs Budget</th>
                          <th className="px-4 py-3 text-right">Lead Time</th>
                          <th className="px-4 py-3 text-right">Decision</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D6D8DC]">
                        {pr.vendorQuotes.map((q) => {
                          const variance = q.quotedAmount - pr.totalEstimate;
                          const variancePct =
                            pr.totalEstimate > 0
                              ? ((variance / pr.totalEstimate) * 100).toFixed(1)
                              : '0.0';
                          const isLowest = lowestAmount !== null && q.quotedAmount === lowestAmount;

                          return (
                            <tr
                              key={q.id}
                              className={q.isSelected ? 'bg-emerald-50/60' : 'hover:bg-[#F7F6F2]/60'}
                            >
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-semibold text-[#1E242B]">
                                    {q.supplier.name}
                                  </span>
                                  {isLowest && (
                                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                                      LOWEST COST
                                    </span>
                                  )}
                                  {q.isSelected && (
                                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#1E242B] text-white flex items-center gap-1">
                                      <CheckCircle2 size={11} /> AWARDED
                                    </span>
                                  )}
                                </div>
                                {q.notes && (
                                  <p className="text-xs text-[#525B66] mt-0.5">{q.notes}</p>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-xs font-mono text-[#525B66]">
                                {q.supplier.paymentTerms ?? 'NET 30'}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[#1E242B]">
                                {formatIdr(q.quotedAmount)}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                                <span
                                  className={
                                    variance <= 0 ? 'text-emerald-800 font-semibold' : 'text-[#C2410C] font-semibold'
                                  }
                                >
                                  {variance > 0 ? '+' : ''}
                                  {variancePct}%
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#1E242B]">
                                {q.leadTimeDays} days
                              </td>
                              <td className="px-4 py-3.5 text-right">
                                {pr.status === 'OPEN_BIDDING' && canManageQuotes ? (
                                  <button
                                    type="button"
                                    disabled={busyId !== null}
                                    onClick={() => handleAwardPo(pr.id, q.id)}
                                    className="min-h-[44px] px-3.5 py-2 bg-[#1E242B] hover:bg-[#C2410C] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Award size={14} />
                                    <span>{busyId === q.id ? 'Awarding...' : 'Award PO'}</span>
                                  </button>
                                ) : q.isSelected ? (
                                  <span className="text-xs font-mono font-semibold text-emerald-900">
                                    PO Issued
                                  </span>
                                ) : (
                                  <span className="text-xs text-[#525B66]">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Vendor Quote Modal */}
      {quoteModalPr && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#D6D8DC]">
              <div>
                <h3 className="text-base font-bold text-[#1E242B]">Submit Vendor Quote</h3>
                <p className="text-xs font-mono text-[#525B66]">{quoteModalPr.prNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setQuoteModalPr(null)}
                aria-label="Close quote modal"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#525B66] hover:text-[#1E242B] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitQuote} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#1E242B] mb-1">Supplier</label>
                <select
                  value={quoteForm.supplierId}
                  onChange={(e) => setQuoteForm({ ...quoteForm, supplierId: e.target.value })}
                  className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm text-[#1E242B]"
                  required
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.code}] {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E242B] mb-1">
                  Quoted Amount (IDR)
                </label>
                <input
                  type="number"
                  min="1"
                  step="1000"
                  value={quoteForm.quotedAmount}
                  onChange={(e) => setQuoteForm({ ...quoteForm, quotedAmount: e.target.value })}
                  placeholder={String(quoteModalPr.totalEstimate)}
                  className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono tabular-nums text-[#1E242B]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E242B] mb-1">
                  Lead Time (Days)
                </label>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={quoteForm.leadTimeDays}
                  onChange={(e) => setQuoteForm({ ...quoteForm, leadTimeDays: e.target.value })}
                  className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono tabular-nums text-[#1E242B]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1E242B] mb-1">Notes</label>
                <input
                  type="text"
                  value={quoteForm.notes}
                  onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })}
                  placeholder="Delivery terms, mill cert, warranty"
                  className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm text-[#1E242B]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuoteModalPr(null)}
                  className="min-h-[44px] px-4 rounded-lg border border-[#D6D8DC] text-sm font-medium text-[#1E242B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'quote-submit'}
                  className="min-h-[44px] px-5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  {busyId === 'quote-submit' ? 'Saving...' : 'Save Quote'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
