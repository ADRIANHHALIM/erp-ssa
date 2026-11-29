'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Calculator,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  MapPin,
  Cpu,
  AlertCircle,
  Scale,
  Truck,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { formatIdr, formatTon } from '@/lib/format';

interface CatalogItem {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  baseMaterialRate: string;
  baseLaborRate: string;
  baseEquipmentRate: string;
  weightKgPerUnit: string;
}

interface BoqItemRow {
  id: string;
  catalogId: string | null;
  itemName: string;
  unit: string;
  quantity: number;
  unitRateApplied: number;
  totalCost: number;
  weightTon: number;
  notes: string | null;
  catalog: CatalogItem | null;
}

interface BoqRecord {
  id: string;
  projectId: string;
  version: number;
  title: string;
  status: 'DRAFT' | 'AI_AUDITED' | 'APPROVED' | 'CONVERTED_TO_PR';
  regionId: string;
  subtotalDirect: number;
  mobilizationTotal: number;
  grandTotal: number;
  totalWeightTon: number;
  region: {
    id: string;
    code: string;
    name: string;
    laborIndex: string;
    materialIndex: string;
    mobilizationCostPerTon: string;
  };
  project: { id: string; code: string; name: string };
  comparison: {
    grandTotalDelta: number;
    deltaPercent: number;
  } | null;
  items: BoqItemRow[];
}

const STATUS_BADGE: Record<BoqRecord['status'], string> = {
  DRAFT: 'bg-[#F7F6F2] text-[#1E242B] border-[#D6D8DC]',
  AI_AUDITED: 'bg-amber-50 text-amber-900 border-amber-300',
  APPROVED: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  CONVERTED_TO_PR: 'bg-[#1E242B] text-white border-[#1E242B]',
};

export default function BoqPage() {
  const { user, activeProjectId, activeProject, regions, showToast } = useERP();
  const [boqs, setBoqs] = useState<BoqRecord[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [selectedBoqId, setSelectedBoqId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [addCatalogId, setAddCatalogId] = useState<string>('');
  const [addQty, setAddQty] = useState<string>('100');
  const [addNotes, setAddNotes] = useState<string>('');

  const [newBoqTitle, setNewBoqTitle] = useState('');
  const [creatingBoq, setCreatingBoq] = useState(false);

  const canEditBoq = user ? ['ESTIMATOR', 'ENGINEER', 'HR_ADMIN'].includes(user.role) : false;
  const canConvertPr = user ? ['ESTIMATOR', 'PROCUREMENT', 'HR_ADMIN'].includes(user.role) : false;

  const loadData = useCallback(async () => {
    if (!activeProjectId) return;
    setLoading(true);
    setErrorMsg(null);

    try {
      const [boqRes, catRes] = await Promise.all([
        fetch(`/api/boq?projectId=${encodeURIComponent(activeProjectId)}`, { credentials: 'include' }),
        fetch('/api/catalog', { credentials: 'include' }),
      ]);

      if (boqRes.ok) {
        const data = await boqRes.json();
        const loaded: BoqRecord[] = data.boqs ?? [];
        setBoqs(loaded);
        setSelectedBoqId((prev) =>
          loaded.some((b) => b.id === prev) ? prev : loaded[0]?.id ?? ''
        );
      }

      if (catRes.ok) {
        const catData = await catRes.json();
        const items: CatalogItem[] = catData.catalog ?? [];
        setCatalog(items);
        if (items.length > 0) {
          setAddCatalogId((prev) => prev || items[0].id);
        }
      }
    } catch {
      setErrorMsg('Failed to load BoQ data.');
    } finally {
      setLoading(false);
    }
  }, [activeProjectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeBoq = boqs.find((b) => b.id === selectedBoqId) ?? boqs[0] ?? null;
  const isEditable = activeBoq ? ['DRAFT', 'AI_AUDITED'].includes(activeBoq.status) && canEditBoq : false;

  const handleRegionSwitch = async (regionId: string) => {
    if (!activeBoq || !isEditable || regionId === activeBoq.regionId) return;
    setBusyAction(`region-${regionId}`);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/region`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ regionId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to switch region');
        return;
      }
      showToast('Regional unit rates & mobilization recalculated');
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBoq || !addCatalogId) return;
    const qty = Number(addQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setErrorMsg('Quantity must be greater than zero.');
      return;
    }

    setBusyAction('add-item');
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/items`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action: 'add',
          catalogId: addCatalogId,
          quantity: qty,
          notes: addNotes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to add BoQ item');
        return;
      }
      setAddNotes('');
      showToast('BoQ line item added and totals recalculated');
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleQtyUpdate = async (itemId: string, newQty: number) => {
    if (!activeBoq || !Number.isFinite(newQty) || newQty <= 0) return;
    setBusyAction(`qty-${itemId}`);
    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/items`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'update', itemId, quantity: newQty }),
      });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!activeBoq) return;
    setBusyAction(`del-${itemId}`);
    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/items`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action: 'delete', itemId }),
      });
      if (res.ok) {
        showToast('Line item removed');
        await loadData();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleApproveBoq = async () => {
    if (!activeBoq) return;
    setBusyAction('approve');
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/approve`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to approve BoQ');
        return;
      }
      showToast('BoQ Approved & WebhookOutbox event queued');
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunAiAudit = async () => {
    if (!activeBoq) return;
    setBusyAction('ai-audit');
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/ai-audit`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to trigger AI Price Audit');
        return;
      }
      showToast(
        data.dispatchStatus === 'DISPATCHED'
          ? 'AI Price Audit dispatched to n8n'
          : 'AI Price Audit queued in WebhookOutbox (n8n offline/pending)'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleConvertPr = async () => {
    if (!activeBoq) return;
    setBusyAction('convert-pr');
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/convert-pr`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to convert BoQ to PR');
        return;
      }
      showToast(`Created Purchase Request ${data.purchaseRequest.prNumber}`);
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateStarterBoq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || catalog.length === 0) return;
    setCreatingBoq(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/boq', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          projectId: activeProject.id,
          regionId: activeProject.region.id,
          title: newBoqTitle || `BoQ Pekerjaan Struktur — ${activeProject.name}`,
          items: [{ catalogId: catalog[0].id, quantity: 10000 }],
        }),
      });
      if (res.ok) {
        setNewBoqTitle('');
        showToast('Created new BoQ draft');
        await loadData();
      }
    } finally {
      setCreatingBoq(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
            Engineering & Cost Estimation · {activeProject?.code ?? 'Select Project'}
          </p>
          <h2 className="text-2xl font-bold text-[#1E242B] mt-0.5 flex items-center gap-2">
            <Calculator size={22} className="text-[#C2410C]" />
            <span>BoQ Pekerjaan Struktur & Regional Pricing Engine</span>
          </h2>
        </div>

        {boqs.length > 1 && (
          <select
            value={activeBoq?.id ?? ''}
            onChange={(e) => setSelectedBoqId(e.target.value)}
            className="min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3 py-2 text-sm font-medium text-[#1E242B]"
          >
            {boqs.map((b) => (
              <option key={b.id} value={b.id}>
                v{b.version} — {b.title}
              </option>
            ))}
          </select>
        )}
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
          Loading structural BoQ & regional indices...
        </div>
      ) : !activeBoq ? (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-8 max-w-xl">
          <h3 className="text-base font-semibold text-[#1E242B]">
            No BoQ found for {activeProject?.code}
          </h3>
          <p className="text-sm text-[#525B66] mt-1">
            Initialize a structural BoQ estimate anchored to {activeProject?.region.name}.
          </p>
          {canEditBoq && (
            <form onSubmit={handleCreateStarterBoq} className="mt-4 flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={newBoqTitle}
                onChange={(e) => setNewBoqTitle(e.target.value)}
                placeholder={`BoQ Struktur — ${activeProject?.name ?? ''}`}
                className="flex-1 min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3.5 text-sm text-[#1E242B]"
              />
              <button
                type="submit"
                disabled={creatingBoq}
                className="min-h-[44px] px-5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg cursor-pointer"
              >
                {creatingBoq ? 'Creating...' : 'Create BoQ Draft'}
              </button>
            </form>
          )}
        </div>
      ) : (
        <>
          {/* Regional Pricing Switcher Bar */}
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#D6D8DC]">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-base font-bold text-[#1E242B]">{activeBoq.title}</h3>
                  <span
                    className={`text-xs font-mono font-semibold px-2.5 py-0.5 rounded border ${STATUS_BADGE[activeBoq.status]}`}
                  >
                    {activeBoq.status}
                  </span>
                </div>
                <p className="text-xs text-[#525B66] mt-1">
                  Switch target site region to recompute material/labor indices & Cikande workshop mobilization.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {regions.map((reg) => {
                  const selected = reg.id === activeBoq.regionId;
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      disabled={!isEditable || busyAction !== null}
                      onClick={() => handleRegionSwitch(reg.id)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:cursor-not-allowed ${
                        selected
                          ? 'bg-[#1E242B] text-white border-[#1E242B]'
                          : 'bg-[#F7F6F2] text-[#1E242B] border-[#D6D8DC] hover:border-[#C2410C]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-mono font-semibold">
                        <MapPin size={13} className={selected ? 'text-[#C2410C]' : 'text-[#525B66]'} />
                        {reg.code}
                      </span>
                      <span
                        className={`block text-[11px] tabular-nums mt-0.5 ${
                          selected ? 'text-zinc-300' : 'text-[#525B66]'
                        }`}
                      >
                        Mat {Number(reg.materialIndex).toFixed(2)}x · Lab {Number(reg.laborIndex).toFixed(2)}x
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Financial Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg p-4">
                <span className="text-xs font-medium text-[#525B66]">Subtotal Pekerjaan (Direct)</span>
                <p className="text-lg font-bold text-[#1E242B] tabular-nums mt-1">
                  {formatIdr(activeBoq.subtotalDirect)}
                </p>
                <span className="text-[11px] font-mono text-[#525B66] tabular-nums">
                  {activeBoq.items.length} line items
                </span>
              </div>

              <div className="bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg p-4">
                <span className="text-xs font-medium text-[#525B66] flex items-center gap-1.5">
                  <Scale size={13} /> Total Structural Tonnage
                </span>
                <p className="text-lg font-bold text-[#1E242B] tabular-nums mt-1">
                  {formatTon(activeBoq.totalWeightTon)}
                </p>
                <span className="text-[11px] font-mono text-[#525B66] tabular-nums">
                  Rate: {formatIdr(activeBoq.region.mobilizationCostPerTon)}/Ton
                </span>
              </div>

              <div className="bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg p-4">
                <span className="text-xs font-medium text-[#525B66] flex items-center gap-1.5">
                  <Truck size={13} /> Biaya Mobilisasi (Cikande)
                </span>
                <p className="text-lg font-bold text-[#1E242B] tabular-nums mt-1">
                  {formatIdr(activeBoq.mobilizationTotal)}
                </p>
                <span className="text-[11px] font-mono text-[#525B66]">
                  Target: {activeBoq.region.code}
                </span>
              </div>

              <div className="bg-[#FFFFFF] border-2 border-[#C2410C] rounded-lg p-4">
                <span className="text-xs font-semibold text-[#C2410C]">Grand Total RAB</span>
                <p className="text-lg font-bold text-[#1E242B] tabular-nums mt-1">
                  {formatIdr(activeBoq.grandTotal)}
                </p>
                {activeBoq.comparison && (
                  <span
                    className={`inline-block text-[11px] font-mono font-semibold tabular-nums mt-0.5 ${
                      activeBoq.comparison.grandTotalDelta > 0
                        ? 'text-[#C2410C]'
                        : 'text-emerald-800'
                    }`}
                  >
                    {activeBoq.comparison.grandTotalDelta === 0
                      ? 'Workshop Base (0.0%)'
                      : `${activeBoq.comparison.grandTotalDelta > 0 ? '+' : ''}${formatIdr(
                          activeBoq.comparison.grandTotalDelta
                        )} (${activeBoq.comparison.deltaPercent > 0 ? '+' : ''}${
                          activeBoq.comparison.deltaPercent
                        }%) vs Cikande`}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Technical BoQ Table */}
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F7F6F2] border-b border-[#D6D8DC] text-xs font-mono uppercase text-[#525B66]">
                  <tr>
                    <th className="px-4 py-3.5">Item / Material</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Unit</th>
                    <th className="px-4 py-3.5 text-right">Qty</th>
                    <th className="px-4 py-3.5 text-right">Unit Rate Applied</th>
                    <th className="px-4 py-3.5 text-right">Weight (Ton)</th>
                    <th className="px-4 py-3.5 text-right">Total Cost (IDR)</th>
                    {isEditable && <th className="px-4 py-3.5 text-center">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6D8DC]">
                  {activeBoq.items.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F7F6F2]/60">
                      <td className="px-4 py-3.5">
                        <span className="font-semibold text-[#1E242B] block">{item.itemName}</span>
                        <span className="text-xs font-mono text-[#525B66]">
                          {item.catalog?.code ?? 'CUSTOM'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#525B66]">
                        {item.catalog?.category ?? '—'}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#1E242B]">{item.unit}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        {isEditable ? (
                          <input
                            type="number"
                            step="any"
                            min="0.01"
                            defaultValue={item.quantity}
                            onBlur={(e) => {
                              const val = Number(e.target.value);
                              if (val !== item.quantity) handleQtyUpdate(item.id, val);
                            }}
                            aria-label={`Quantity for ${item.itemName}`}
                            className="w-24 min-h-[38px] text-right bg-[#F7F6F2] border border-[#D6D8DC] rounded px-2 py-1 text-sm font-mono tabular-nums"
                          />
                        ) : (
                          <span className="font-mono">{item.quantity.toLocaleString('id-ID')}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <span className="font-mono font-medium text-[#1E242B] block">
                          {formatIdr(item.unitRateApplied)}
                        </span>
                        <span className="text-[11px] font-mono text-[#525B66]">
                          Mat {Number(activeBoq.region.materialIndex).toFixed(2)} / Lab{' '}
                          {Number(activeBoq.region.laborIndex).toFixed(2)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#525B66]">
                        {item.weightTon.toFixed(3)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[#1E242B]">
                        {formatIdr(item.totalCost)}
                      </td>
                      {isEditable && (
                        <td className="px-4 py-3.5 text-center">
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleDeleteItem(item.id)}
                            aria-label={`Remove ${item.itemName}`}
                            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[#525B66] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Inline Add Item Bar */}
            {isEditable && (
              <form
                onSubmit={handleAddItem}
                className="p-4 bg-[#F7F6F2] border-t border-[#D6D8DC] flex flex-col md:flex-row items-stretch md:items-end gap-3"
              >
                <div className="flex-1">
                  <label htmlFor="add-catalog" className="block text-xs font-medium text-[#525B66] mb-1">
                    Add Structural Catalog Item
                  </label>
                  <select
                    id="add-catalog"
                    value={addCatalogId}
                    onChange={(e) => setAddCatalogId(e.target.value)}
                    className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3 text-sm text-[#1E242B]"
                  >
                    {catalog.map((c) => (
                      <option key={c.id} value={c.id}>
                        [{c.code}] {c.name} ({c.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="w-full md:w-32">
                  <label htmlFor="add-qty" className="block text-xs font-medium text-[#525B66] mb-1">
                    Qty
                  </label>
                  <input
                    id="add-qty"
                    type="number"
                    step="any"
                    min="0.01"
                    value={addQty}
                    onChange={(e) => setAddQty(e.target.value)}
                    className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono tabular-nums text-[#1E242B]"
                    required
                  />
                </div>

                <div className="flex-1">
                  <label htmlFor="add-notes" className="block text-xs font-medium text-[#525B66] mb-1">
                    Engineering Note (Optional)
                  </label>
                  <input
                    id="add-notes"
                    type="text"
                    value={addNotes}
                    onChange={(e) => setAddNotes(e.target.value)}
                    placeholder="e.g. Turbine bay column grid A-D"
                    className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3 text-sm text-[#1E242B]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="min-h-[44px] px-4 bg-[#1E242B] hover:bg-black text-white font-semibold text-sm rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus size={16} />
                  <span>{busyAction === 'add-item' ? 'Adding...' : 'Add Line'}</span>
                </button>
              </form>
            )}
          </div>

          {/* Workflow Action Bar */}
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {canEditBoq && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleRunAiAudit}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-[#D6D8DC] bg-[#F7F6F2] hover:border-[#C2410C] text-[#1E242B] text-sm font-medium flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Cpu size={16} className="text-[#C2410C]" />
                  <span>
                    {busyAction === 'ai-audit' ? 'Dispatching...' : 'Run AI Price Audit (n8n)'}
                  </span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {canEditBoq && (activeBoq.status === 'DRAFT' || activeBoq.status === 'AI_AUDITED') && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleApproveBoq}
                  className="min-h-[44px] px-5 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 size={16} />
                  <span>{busyAction === 'approve' ? 'Approving...' : 'Approve BoQ'}</span>
                </button>
              )}

              {canConvertPr && activeBoq.status === 'APPROVED' && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleConvertPr}
                  className="min-h-[44px] px-5 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
                >
                  <span>
                    {busyAction === 'convert-pr'
                      ? 'Converting...'
                      : 'Convert to Purchase Request'}
                  </span>
                  <ArrowRight size={16} />
                </button>
              )}

              {activeBoq.status === 'CONVERTED_TO_PR' && (
                <Link
                  href="/dashboard/procurement"
                  className="min-h-[44px] px-5 py-2.5 bg-[#1E242B] hover:bg-black text-white font-semibold text-sm rounded-lg flex items-center gap-2"
                >
                  <span>View in Procurement</span>
                  <ArrowRight size={16} />
                </Link>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
