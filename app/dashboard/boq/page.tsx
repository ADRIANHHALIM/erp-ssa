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
  Bell,
  FileDown,
  RotateCcw,
  Send,
  Lock,
  BookOpen,
  X,
  XCircle,
  RefreshCw,
} from 'lucide-react';
import type { BoqDivision, DivisionSubmissionStatus } from '@prisma/client';
import { useERP } from '@/lib/erpContext';
import {
  formatIdr,
  formatSyncTimestamp,
  formatTon,
  getBpsSyncSourceMeta,
} from '@/lib/format';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { calculateRegionalUnitRates } from '@/lib/boqPricing';

interface CatalogItem {
  id: string;
  code: string;
  name: string;
  division: BoqDivision;
  category: string;
  unit: string;
  baseMaterialRate: string;
  baseLaborRate: string;
  baseEquipmentRate: string;
  weightKgPerUnit: string;
}

interface BoqItemRow {
  id: string;
  sectionId: string | null;
  lineNo: number;
  catalogId: string | null;
  itemName: string;
  unit: string;
  quantity: number;
  materialUnitRate: number;
  laborUnitRate: number;
  defaultMaterialRate: number;
  defaultLaborRate: number;
  isManuallyEdited: boolean;
  overrideReason: string | null;
  unitRateApplied: number;
  totalCost: number;
  weightTon: number;
  aiFlag: string | null;
  notes: string | null;
  catalog: CatalogItem | null;
}

interface BoqSectionRecord {
  id: string;
  boqHeaderId: string;
  division: BoqDivision;
  assignedRole: string;
  status: DivisionSubmissionStatus;
  subtotalMaterial: number;
  subtotalLabor: number;
  sectionTotal: number;
  submittedBy: { id: string; fullName: string; role: string } | null;
  submittedAt: string | null;
  approvedBy: { id: string; fullName: string; role: string } | null;
  approvedAt: string | null;
  reviewNotes: string | null;
  lastRemindedAt: string | null;
  items: BoqItemRow[];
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
  approvedSectionsCount: number;
  submittedSectionsCount: number;
  totalSectionsCount: number;
  readyForMerge: boolean;
  region: {
    id: string;
    code: string;
    name: string;
    laborIndex: number;
    materialIndex: number;
    mobilizationCostPerTon: number;
    priceSourceRef: string;
    ikkValue: number | null;
    syncSource: string;
    lastSyncedAt: string | null;
  };
  project: { id: string; code: string; name: string };
  comparison: {
    grandTotalDelta: number;
    deltaPercent: number;
  } | null;
  sections: BoqSectionRecord[];
  items: BoqItemRow[];
}

interface BpsSyncRegionDelta {
  code: string;
  name: string;
  ikkValue: number;
  previousMaterialIndex: number;
  newMaterialIndex: number;
  deltaPercent: number;
}

interface BpsSyncBannerState {
  source: 'BPS_LIVE_API' | 'BPS_SNAPSHOT_FALLBACK';
  referenceYear: string;
  fallbackReason?: string;
  syncedAt: string;
  affectedBoqCount: number;
  updatedAutoItemsCount: number;
  preservedOverrideItemsCount: number;
  updates: BpsSyncRegionDelta[];
}

const BOQ_STATUS_BADGE: Record<BoqRecord['status'], string> = {
  DRAFT: 'bg-[#F7F6F2] text-[#1E242B] border-[#D6D8DC]',
  AI_AUDITED: 'bg-amber-50 text-amber-900 border-amber-300',
  APPROVED: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  CONVERTED_TO_PR: 'bg-[#1E242B] text-white border-[#1E242B]',
};

const SECTION_STATUS_STYLE: Record<DivisionSubmissionStatus, string> = {
  NOT_STARTED: 'bg-[#F7F6F2] text-[#525B66] border-[#D6D8DC]',
  DRAFT: 'bg-amber-50 text-amber-900 border-amber-300',
  SUBMITTED: 'bg-sky-50 text-sky-900 border-sky-300',
  REVISION_REQUESTED: 'bg-red-50 text-red-900 border-red-300',
  APPROVED: 'bg-emerald-50 text-emerald-900 border-emerald-300',
};

export default function BoqPage() {
  const {
    user,
    activeProjectId,
    activeProject,
    regions,
    showToast,
    refreshNotifications,
    refreshContext,
  } = useERP();
  const [boqs, setBoqs] = useState<BoqRecord[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [selectedBoqId, setSelectedBoqId] = useState<string>('');
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bpsSyncResult, setBpsSyncResult] = useState<BpsSyncBannerState | null>(null);

  const [addMode, setAddMode] = useState<'catalog' | 'custom'>('catalog');
  const [addCatalogId, setAddCatalogId] = useState<string>('');
  const [addCustomName, setAddCustomName] = useState<string>('');
  const [addCustomUnit, setAddCustomUnit] = useState<string>('lot');
  const [addQty, setAddQty] = useState<string>('10');
  const [addMatRate, setAddMatRate] = useState<string>('0');
  const [addLabRate, setAddLabRate] = useState<string>('0');
  const [addNotes, setAddNotes] = useState<string>('');

  const [revisionModalSection, setRevisionModalSection] = useState<BoqSectionRecord | null>(null);
  const [revisionNoteInput, setRevisionNoteInput] = useState<string>('');
  const [newBoqTitle, setNewBoqTitle] = useState('');
  const [creatingBoq, setCreatingBoq] = useState(false);

  const isReviewer = user
    ? ['HR_ADMIN', 'ESTIMATOR', 'DIRECTOR'].includes(user.role)
    : false;
  const canConvertPr = user
    ? ['ESTIMATOR', 'PROCUREMENT', 'HR_ADMIN', 'DIRECTOR'].includes(user.role)
    : false;

  const applyCatalogDefaultsFor = useCallback(
    (
      section: BoqSectionRecord | null,
      boq: BoqRecord | null,
      catList: CatalogItem[],
      preferredCatalogId?: string
    ) => {
      if (!section || !boq || catList.length === 0) return;
      const divCat = catList.filter((c) => c.division === section.division);
      const pool = divCat.length > 0 ? divCat : catList;
      const picked =
        (preferredCatalogId ? pool.find((c) => c.id === preferredCatalogId) : null) ?? pool[0];
      if (!picked) return;
      const defaults = calculateRegionalUnitRates(
        {
          baseMaterialRate: Number(picked.baseMaterialRate),
          baseLaborRate: Number(picked.baseLaborRate),
        },
        {
          materialIndex: boq.region.materialIndex,
          laborIndex: boq.region.laborIndex,
        }
      );
      setAddCatalogId(picked.id);
      setAddMatRate(String(defaults.defaultMaterialRate));
      setAddLabRate(String(defaults.defaultLaborRate));
    },
    []
  );

  const loadData = useCallback(async () => {
    if (!activeProjectId) return;
    setErrorMsg(null);

    try {
      const [boqRes, catRes] = await Promise.all([
        fetch(`/api/boq?projectId=${encodeURIComponent(activeProjectId)}`, {
          credentials: 'include',
        }),
        fetch('/api/catalog', { credentials: 'include' }),
      ]);

      let loadedBoqs: BoqRecord[] = boqs;
      let loadedCat: CatalogItem[] = catalog;

      if (boqRes.ok) {
        const data = await boqRes.json();
        loadedBoqs = data.boqs ?? [];
        setBoqs(loadedBoqs);
      }

      if (catRes.ok) {
        const catData = await catRes.json();
        loadedCat = catData.catalog ?? [];
        setCatalog(loadedCat);
      }

      const nextBoq =
        loadedBoqs.find((b) => b.id === selectedBoqId) ?? loadedBoqs[0] ?? null;
      if (nextBoq && nextBoq.id !== selectedBoqId) {
        setSelectedBoqId(nextBoq.id);
      }
      const nextSec =
        nextBoq?.sections.find((s) => s.id === activeSectionId) ??
        (user ? nextBoq?.sections.find((s) => s.assignedRole === user.role) : undefined) ??
        nextBoq?.sections[0] ??
        null;
      if (nextSec && nextSec.id !== activeSectionId) {
        setActiveSectionId(nextSec.id);
      }
      applyCatalogDefaultsFor(nextSec, nextBoq, loadedCat, addCatalogId);
    } catch {
      setErrorMsg('Failed to load Multi-Division BoQ data.');
    } finally {
      setLoading(false);
    }
  }, [activeProjectId, activeSectionId, addCatalogId, applyCatalogDefaultsFor, boqs, catalog, selectedBoqId, user]);

  useEffect(() => {
    if (!activeProjectId) return;
    let cancelled = false;

    Promise.all([
      fetch(`/api/boq?projectId=${encodeURIComponent(activeProjectId)}`, {
        credentials: 'include',
      }),
      fetch('/api/catalog', { credentials: 'include' }),
    ])
      .then(async ([boqRes, catRes]) => {
        if (cancelled) return;
        let loadedBoqs: BoqRecord[] = [];
        let loadedCat: CatalogItem[] = [];

        if (boqRes.ok) {
          const data = await boqRes.json();
          loadedBoqs = data.boqs ?? [];
          setBoqs(loadedBoqs);
        }
        if (catRes.ok) {
          const catData = await catRes.json();
          loadedCat = catData.catalog ?? [];
          setCatalog(loadedCat);
        }

        const initialBoq = loadedBoqs[0] ?? null;
        if (initialBoq) {
          setSelectedBoqId((prev) =>
            loadedBoqs.some((b) => b.id === prev) ? prev : initialBoq.id
          );
          const owned = user
            ? initialBoq.sections.find((s) => s.assignedRole === user.role)
            : undefined;
          const initialSec = owned ?? initialBoq.sections[0] ?? null;
          if (initialSec) {
            setActiveSectionId((prev) =>
              initialBoq.sections.some((s) => s.id === prev) ? prev : initialSec.id
            );
            applyCatalogDefaultsFor(initialSec, initialBoq, loadedCat);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg('Failed to load Multi-Division BoQ data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeProjectId, applyCatalogDefaultsFor, user]);

  const activeBoq = boqs.find((b) => b.id === selectedBoqId) ?? boqs[0] ?? null;
  const activeSection =
    activeBoq?.sections.find((s) => s.id === activeSectionId) ??
    (user ? activeBoq?.sections.find((s) => s.assignedRole === user.role) : undefined) ??
    activeBoq?.sections[0] ??
    null;

  const handleSelectSection = (sec: BoqSectionRecord) => {
    setActiveSectionId(sec.id);
    if (addMode === 'catalog') {
      applyCatalogDefaultsFor(sec, activeBoq, catalog);
    }
  };

  const handleCatalogSelect = (catId: string) => {
    applyCatalogDefaultsFor(activeSection, activeBoq, catalog, catId);
  };

  const canSwitchRegion =
    activeBoq &&
    isReviewer &&
    ['DRAFT', 'AI_AUDITED'].includes(activeBoq.status);

  const canMutateActiveSection = Boolean(
    activeBoq &&
      activeSection &&
      user &&
      ['DRAFT', 'AI_AUDITED'].includes(activeBoq.status) &&
      ['NOT_STARTED', 'DRAFT', 'REVISION_REQUESTED'].includes(activeSection.status) &&
      (user.role === activeSection.assignedRole ||
        user.role === 'ESTIMATOR' ||
        user.role === 'HR_ADMIN')
  );

  const handleRegionSwitch = async (regionId: string) => {
    if (!activeBoq || !canSwitchRegion || regionId === activeBoq.regionId) return;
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
      showToast('Regional unit rates recalculated (manual overrides preserved)');
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncBps = async () => {
    if (!isReviewer) return;
    setBusyAction('sync-bps');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/regions/sync-bps', {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to sync BPS IKK indices');
        return;
      }
      setBpsSyncResult({
        source: data.source,
        referenceYear: data.referenceYear,
        fallbackReason: data.fallbackReason,
        syncedAt: data.syncedAt,
        affectedBoqCount: Number(data.affectedBoqCount ?? 0),
        updatedAutoItemsCount: Number(data.updatedAutoItemsCount ?? 0),
        preservedOverrideItemsCount: Number(data.preservedOverrideItemsCount ?? 0),
        updates: data.updates ?? [],
      });
      showToast(
        data.source === 'BPS_LIVE_API'
          ? `IKK BPS live data synced (${data.referenceYear})`
          : `BPS snapshot applied (${data.referenceYear}); manual overrides preserved`
      );
      await Promise.all([loadData(), refreshContext()]);
    } catch {
      setErrorMsg('Network error while syncing IKK BPS indices.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBoq || !activeSection) return;
    const qty = Number(addQty);
    const mat = Number(addMatRate);
    const lab = Number(addLabRate);
    if (!Number.isFinite(qty) || qty <= 0) {
      setErrorMsg('Volume must be greater than zero.');
      return;
    }
    if (!Number.isFinite(mat) || mat < 0 || !Number.isFinite(lab) || lab < 0) {
      setErrorMsg('Material and Upah unit rates must be valid non-negative numbers.');
      return;
    }
    if (addMode === 'custom' && (!addCustomName.trim() || !addCustomUnit.trim())) {
      setErrorMsg('Custom item name and SAT (unit) are required.');
      return;
    }

    setBusyAction('add-line');
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/boq/${activeBoq.id}/sections/${activeSection.id}/items`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(
            addMode === 'catalog'
              ? {
                  action: 'add',
                  catalogId: addCatalogId,
                  quantity: qty,
                  materialUnitRate: mat,
                  laborUnitRate: lab,
                  notes: addNotes || undefined,
                }
              : {
                  action: 'add',
                  catalogId: null,
                  itemName: addCustomName.trim(),
                  unit: addCustomUnit.trim(),
                  quantity: qty,
                  materialUnitRate: mat,
                  laborUnitRate: lab,
                  notes: addNotes || undefined,
                }
          ),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to add line item');
        return;
      }
      setAddCustomName('');
      setAddNotes('');
      showToast('BoQ line added and division subtotal recalculated');
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateLineField = async (
    item: BoqItemRow,
    patch: { quantity?: number; materialUnitRate?: number; laborUnitRate?: number }
  ) => {
    if (!activeBoq || !activeSection) return;
    setBusyAction(`upd-${item.id}`);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/boq/${activeBoq.id}/sections/${activeSection.id}/items`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            action: 'update',
            itemId: item.id,
            ...patch,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to update line');
        return;
      }
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetRate = async (itemId: string) => {
    if (!activeBoq || !activeSection) return;
    setBusyAction(`reset-${itemId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/boq/${activeBoq.id}/sections/${activeSection.id}/items`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ action: 'resetRate', itemId }),
        }
      );
      if (res.ok) {
        showToast('Rates restored to regional HSPK / IKK / UMP baseline');
        await loadData();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!activeBoq || !activeSection) return;
    setBusyAction(`del-${itemId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/boq/${activeBoq.id}/sections/${activeSection.id}/items`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ action: 'delete', itemId }),
        }
      );
      if (res.ok) {
        showToast('BoQ line removed');
        await loadData();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitSection = async (sectionId: string) => {
    if (!activeBoq) return;
    setBusyAction(`submit-${sectionId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/sections/${sectionId}/submit`, {
        method: 'POST',
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to submit division BoQ');
        return;
      }
      showToast('BoQ divisi dikirim ke HR / Central Admin');
      await Promise.all([loadData(), refreshNotifications()]);
    } finally {
      setBusyAction(null);
    }
  };

  const handleReviewSection = async (
    sectionId: string,
    decision: 'APPROVED' | 'REVISION_REQUESTED',
    reviewNotes?: string
  ) => {
    if (!activeBoq) return;
    setBusyAction(`review-${sectionId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/sections/${sectionId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ decision, reviewNotes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to record review');
        return;
      }
      setRevisionModalSection(null);
      setRevisionNoteInput('');
      showToast(
        decision === 'APPROVED'
          ? 'BoQ divisi disetujui (APPROVED)'
          : 'Permintaan revisi dikirim ke divisi terkait'
      );
      await Promise.all([loadData(), refreshNotifications()]);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendReminder = async (sectionId: string) => {
    if (!activeBoq) return;
    setBusyAction(`remind-${sectionId}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/sections/${sectionId}/remind`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to dispatch reminder');
        return;
      }
      showToast('Reminder real-time & WebhookOutbox dikirim ke divisi terkait');
      await Promise.all([loadData(), refreshNotifications()]);
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportPdf = async (allowDraft: boolean) => {
    if (!activeBoq) return;
    setBusyAction(allowDraft ? 'export-draft' : 'export-full');
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/boq/${activeBoq.id}/export-pdf${allowDraft ? '?allowDraft=true' : ''}`,
        { credentials: 'include' }
      );
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setErrorMsg(errData.error || 'Failed to export Master BoQ PDF');
        return;
      }
      const mergedBy = res.headers.get('X-SSA-PDF-Merged-By') || 'stirling-pdf';
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PT-SSA-Master-BoQ-${activeBoq.project.code}-v${activeBoq.version}${
        allowDraft ? '-DRAFT' : ''
      }.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Master BoQ PDF downloaded (${mergedBy})`);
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
        setErrorMsg(data.error || 'Failed to approve Master BoQ');
        return;
      }
      showToast('Master BoQ Approved & queued in WebhookOutbox');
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
          ? 'AI Price Audit processed & HITL task created'
          : 'AI Price Audit queued in WebhookOutbox'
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
          title: newBoqTitle || `BoQ Multi-Divisi — ${activeProject.name}`,
          items: [{ catalogId: catalog[0].id, quantity: 10000 }],
        }),
      });
      if (res.ok) {
        setNewBoqTitle('');
        showToast('Created new 4-division Master BoQ package');
        await loadData();
      }
    } finally {
      setCreatingBoq(false);
    }
  };

  const divisionCatalog = activeSection
    ? catalog.filter((c) => c.division === activeSection.division)
    : catalog;
  const catalogDropdownPool = divisionCatalog.length > 0 ? divisionCatalog : catalog;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
            Multi-Division EPC Engineering · {activeProject?.code ?? 'Select Project'}
          </p>
          <h2 className="text-2xl font-bold text-[#1E242B] mt-0.5 flex items-center gap-2">
            <Calculator size={22} className="text-[#C2410C]" />
            <span>Master BoQ Pekerjaan Struktur & Command Tracker</span>
          </h2>
        </div>

        {boqs.length > 1 && (
          <select
            aria-label="Select BoQ version"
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
          Loading multi-division BoQ sections & regional pricing indices...
        </div>
      ) : !activeBoq ? (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-8 max-w-xl">
          <h3 className="text-base font-semibold text-[#1E242B]">
            No BoQ found for {activeProject?.code}
          </h3>
          <p className="text-sm text-[#525B66] mt-1">
            Initialize a 4-division Master BoQ anchored to {activeProject?.region.name}.
          </p>
          <form onSubmit={handleCreateStarterBoq} className="mt-4 flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={newBoqTitle}
              onChange={(e) => setNewBoqTitle(e.target.value)}
              placeholder={`BoQ Pekerjaan — ${activeProject?.name ?? ''}`}
              className="flex-1 min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3.5 text-sm text-[#1E242B]"
            />
            <button
              type="submit"
              disabled={creatingBoq}
              className="min-h-[44px] px-5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg cursor-pointer"
            >
              {creatingBoq ? 'Creating...' : 'Initialize 4-Div BoQ'}
            </button>
          </form>
        </div>
      ) : (
        <>
          {/* 1. Regional Pricing & Price Source Reference Bar */}
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-[#D6D8DC]">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-base font-bold text-[#1E242B]">{activeBoq.title}</h3>
                  <span
                    className={`text-xs font-mono font-semibold px-2.5 py-0.5 rounded border ${BOQ_STATUS_BADGE[activeBoq.status]}`}
                  >
                    {activeBoq.status}
                  </span>
                </div>

                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F7F6F2] border border-[#D6D8DC] text-xs text-[#1E242B]">
                  <BookOpen size={14} className="text-[#C2410C] shrink-0" aria-hidden="true" />
                  <span>
                    <strong className="font-mono">Price Source Ref:</strong>{' '}
                    {activeBoq.region.priceSourceRef} (Material {activeBoq.region.materialIndex.toFixed(2)}x · Upah {activeBoq.region.laborIndex.toFixed(2)}x)
                  </span>
                </div>

                {(() => {
                  const syncMeta = getBpsSyncSourceMeta(activeBoq.region.syncSource);
                  return (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#D6D8DC] bg-[#FFFFFF] font-mono tabular-nums text-[#1E242B]">
                        IKK BPS:{' '}
                        <strong>
                          {activeBoq.region.ikkValue !== null &&
                          activeBoq.region.ikkValue !== undefined
                            ? Number(activeBoq.region.ikkValue).toFixed(2)
                            : 'N/A'}
                        </strong>
                      </span>
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded border font-mono font-semibold ${syncMeta.badgeClass}`}
                      >
                        {syncMeta.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#525B66] tabular-nums">
                        Last sync: {formatSyncTimestamp(activeBoq.region.lastSyncedAt)}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="flex flex-wrap items-stretch gap-2">
                {isReviewer && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleSyncBps}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] disabled:bg-[#D6D8DC] disabled:text-[#525B66] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E242B] transition-colors"
                  >
                    <RefreshCw
                      size={14}
                      aria-hidden="true"
                      className={busyAction === 'sync-bps' ? 'motion-safe:animate-spin' : ''}
                    />
                    <span>
                      {busyAction === 'sync-bps' ? 'Syncing IKK BPS...' : 'Sync IKK BPS'}
                    </span>
                  </button>
                )}

                {regions.map((reg) => {
                  const selected = reg.id === activeBoq.regionId;
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      disabled={!canSwitchRegion || busyAction !== null}
                      onClick={() => handleRegionSwitch(reg.id)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] ${
                        selected
                          ? 'bg-[#1E242B] text-white border-[#1E242B]'
                          : 'bg-[#F7F6F2] text-[#1E242B] border-[#D6D8DC] hover:border-[#C2410C]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-mono font-semibold">
                        <MapPin
                          size={13}
                          aria-hidden="true"
                          className={selected ? 'text-[#C2410C]' : 'text-[#525B66]'}
                        />
                        {reg.code}
                      </span>
                      <span
                        className={`block text-[11px] tabular-nums mt-0.5 ${
                          selected ? 'text-zinc-300' : 'text-[#525B66]'
                        }`}
                      >
                        Mat {Number(reg.materialIndex).toFixed(2)}x · Upah {Number(reg.laborIndex).toFixed(2)}x
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div role="status" aria-live="polite" aria-atomic="true">
              {bpsSyncResult && (
                <div className="rounded-lg border border-[#D6D8DC] bg-[#F7F6F2] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded border ${getBpsSyncSourceMeta(bpsSyncResult.source).badgeClass}`}
                        >
                          {bpsSyncResult.source === 'BPS_LIVE_API'
                            ? 'BPS Live API'
                            : 'BPS Snapshot Fallback'}
                        </span>
                        <span className="text-xs font-mono font-semibold text-[#1E242B] tabular-nums">
                          Reference Year: {bpsSyncResult.referenceYear}
                        </span>
                        <span className="text-[11px] font-mono text-[#525B66] tabular-nums">
                          Synced: {formatSyncTimestamp(bpsSyncResult.syncedAt)}
                        </span>
                      </div>
                      {bpsSyncResult.fallbackReason && (
                        <p className="text-xs text-[#525B66]">
                          Fallback notice: {bpsSyncResult.fallbackReason}
                        </p>
                      )}
                      <p className="text-xs font-medium text-[#1E242B] tabular-nums">
                        Updated {bpsSyncResult.updatedAutoItemsCount} regional material line item(s) across{' '}
                        {bpsSyncResult.affectedBoqCount} draft BoQ(s); preserved{' '}
                        {bpsSyncResult.preservedOverrideItemsCount} manual engineer HITL override(s).
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setBpsSyncResult(null)}
                      aria-label="Close BPS sync report"
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-[#D6D8DC] bg-[#FFFFFF] text-[#525B66] hover:text-[#1E242B] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C]"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>

                  {bpsSyncResult.updates.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {bpsSyncResult.updates.map((upd) => (
                        <div
                          key={upd.code}
                          className="rounded-lg border border-[#D6D8DC] bg-[#FFFFFF] px-3 py-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[#1E242B]">{upd.code}</span>
                            <span className="font-mono text-[11px] text-[#525B66] tabular-nums">
                              IKK {upd.ikkValue.toFixed(2)}
                            </span>
                          </div>
                          <div className="mt-1 font-mono tabular-nums text-[#1E242B] flex items-center justify-between gap-2">
                            <span>
                              {upd.previousMaterialIndex.toFixed(4)}x &rarr;{' '}
                              <strong>{upd.newMaterialIndex.toFixed(4)}x</strong>
                            </span>
                            <span
                              className={`font-semibold ${
                                upd.deltaPercent > 0
                                  ? 'text-[#C2410C]'
                                  : upd.deltaPercent < 0
                                  ? 'text-emerald-800'
                                  : 'text-[#525B66]'
                              }`}
                            >
                              {upd.deltaPercent > 0 ? `+${upd.deltaPercent}%` : `${upd.deltaPercent}%`}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 4 Financial Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg p-4">
                <span className="text-xs font-medium text-[#525B66]">
                  Subtotal Pekerjaan (4 Divisi)
                </span>
                <p className="text-lg font-bold text-[#1E242B] tabular-nums font-mono mt-1">
                  {formatIdr(activeBoq.subtotalDirect)}
                </p>
                <span className="text-[11px] font-mono text-[#525B66] tabular-nums">
                  {activeBoq.items.length} total lines across {activeBoq.totalSectionsCount} divisions
                </span>
              </div>

              <div className="bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg p-4">
                <span className="text-xs font-medium text-[#525B66] flex items-center gap-1.5">
                  <Scale size={13} /> Total Structural Tonnage
                </span>
                <p className="text-lg font-bold text-[#1E242B] tabular-nums font-mono mt-1">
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
                <p className="text-lg font-bold text-[#1E242B] tabular-nums font-mono mt-1">
                  {formatIdr(activeBoq.mobilizationTotal)}
                </p>
                <span className="text-[11px] font-mono text-[#525B66]">
                  Target: {activeBoq.region.code}
                </span>
              </div>

              <div className="bg-[#FFFFFF] border-2 border-[#C2410C] rounded-lg p-4">
                <span className="text-xs font-semibold text-[#C2410C]">Grand Total RAB Master</span>
                <p className="text-lg font-bold text-[#1E242B] tabular-nums font-mono mt-1">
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

          {/* 2. Division Submission Tracker & Stirling-PDF Merge Strip */}
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[#1E242B]">
                  Division Submission Tracker ({activeBoq.approvedSectionsCount}/{activeBoq.totalSectionsCount} Divisi Approved)
                </h3>
                <p className="text-xs text-[#525B66] mt-0.5">
                  Pilih kartu divisi untuk mengisi atau me-review tabel Material & Upah. Kirim reminder untuk divisi yang belum submit.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!activeBoq.readyForMerge && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleExportPdf(true)}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-[#D6D8DC] bg-[#F7F6F2] hover:border-[#C2410C] text-[#1E242B] text-xs font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <FileDown size={15} />
                    <span>
                      {busyAction === 'export-draft'
                        ? 'Merging Draft...'
                        : 'Preview Draft Merged PDF'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!activeBoq.readyForMerge || busyAction !== null}
                  onClick={() => handleExportPdf(false)}
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] disabled:bg-[#D6D8DC] disabled:text-[#525B66] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  <FileDown size={16} />
                  <span>
                    {busyAction === 'export-full'
                      ? 'Merging via Stirling-PDF...'
                      : 'Merge & Download Full BoQ PDF'}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {activeBoq.sections.map((sec) => {
                const meta = BOQ_DIVISION_MAP[sec.division];
                const isSelected = sec.id === activeSection?.id;
                const needsSubmission = ['NOT_STARTED', 'DRAFT', 'REVISION_REQUESTED'].includes(
                  sec.status
                );

                return (
                  <div
                    key={sec.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between transition-colors ${
                      isSelected
                        ? 'bg-[#FFFFFF] border-2 border-[#C2410C]'
                        : 'bg-[#F7F6F2] border-[#D6D8DC] hover:border-[#1E242B]'
                    }`}
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => handleSelectSection(sec)}
                        className="w-full text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[#1E242B]">
                            {meta.code} · {sec.assignedRole}
                          </span>
                          <span
                            className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${SECTION_STATUS_STYLE[sec.status]}`}
                          >
                            {sec.status}
                          </span>
                        </div>
                        <p className="font-bold text-sm text-[#1E242B] mt-2">
                          {meta.shortLabel}
                        </p>
                        <p className="text-base font-mono font-bold text-[#1E242B] tabular-nums mt-1">
                          {formatIdr(sec.sectionTotal)}
                        </p>
                        <p className="text-[11px] text-[#525B66] mt-0.5 tabular-nums">
                          {sec.items.length} item · Mat {formatIdr(sec.subtotalMaterial)}
                        </p>
                      </button>

                      {sec.lastRemindedAt && needsSubmission && (
                        <p className="text-[11px] font-mono text-[#C2410C] mt-1.5 tabular-nums">
                          Reminded: {sec.lastRemindedAt.slice(0, 16).replace('T', ' ')}
                        </p>
                      )}
                      {sec.reviewNotes && (
                        <p className="text-[11px] text-[#525B66] mt-1 line-clamp-2">
                          Note: {sec.reviewNotes}
                        </p>
                      )}
                    </div>

                    {isReviewer && (
                      <div className="mt-3 pt-2.5 border-t border-[#D6D8DC] flex flex-wrap gap-1.5">
                        {needsSubmission && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleSendReminder(sec.id)}
                            className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-[#1E242B] hover:bg-[#C2410C] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Bell size={13} />
                            <span>
                              {busyAction === `remind-${sec.id}` ? 'Sending...' : 'Kirim Reminder'}
                            </span>
                          </button>
                        )}

                        {sec.status === 'SUBMITTED' && (
                          <>
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => handleReviewSection(sec.id, 'APPROVED')}
                              className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 size={13} /> Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() => {
                                setRevisionModalSection(sec);
                                setRevisionNoteInput(sec.reviewNotes ?? '');
                              }}
                              className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-red-300 bg-white text-red-800 hover:bg-red-50 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <XCircle size={13} /> Revisi
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Active Division Worksheet Table (MATERIAL | UPAH sub-columns) */}
          {activeSection && (
            <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden">
              <div className="p-5 border-b border-[#D6D8DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#1E242B] text-white">
                      {BOQ_DIVISION_MAP[activeSection.division].code}
                    </span>
                    <h3 className="text-base font-bold text-[#1E242B]">
                      {BOQ_DIVISION_MAP[activeSection.division].label}
                    </h3>
                    <span
                      className={`text-xs font-mono font-semibold px-2.5 py-0.5 rounded border ${SECTION_STATUS_STYLE[activeSection.status]}`}
                    >
                      {activeSection.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#525B66] mt-1">
                    PIC Role: <span className="font-mono font-semibold">{activeSection.assignedRole}</span> ·{' '}
                    Rumus backend: Jumlah Harga = Volume × (Harga Satuan Material + Harga Satuan Upah)
                  </p>
                </div>

                {!canMutateActiveSection && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F7F6F2] border border-[#D6D8DC] text-xs font-medium text-[#525B66]">
                    <Lock size={14} className="text-[#C2410C]" />
                    <span>
                      {['SUBMITTED', 'APPROVED'].includes(activeSection.status)
                        ? `Section locked (${activeSection.status})`
                        : user?.role === 'DIRECTOR' || user?.role === 'PROCUREMENT'
                        ? 'Read-only view for your role'
                        : `Read-only: Owned by ${activeSection.assignedRole}`}
                    </span>
                  </div>
                )}
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-labelledby="boq-worksheet-caption"
                className="overflow-x-auto"
              >
                <table className="w-full text-sm text-left border-collapse">
                  <caption id="boq-worksheet-caption" className="sr-only">
                    BoQ Pekerjaan Struktur Division Table with Material and Upah unit rates
                  </caption>
                  <thead className="bg-[#F7F6F2] border-b border-[#D6D8DC] text-xs font-mono uppercase text-[#525B66]">
                    <tr>
                      <th rowSpan={2} scope="col" className="px-4 py-3 border-r border-[#D6D8DC] w-14">
                        NO
                      </th>
                      <th rowSpan={2} scope="col" className="px-4 py-3 border-r border-[#D6D8DC]">
                        Uraian Pekerjaan
                      </th>
                      <th rowSpan={2} scope="col" className="px-3 py-3 border-r border-[#D6D8DC] text-center w-20">
                        SAT
                      </th>
                      <th rowSpan={2} scope="col" className="px-4 py-3 border-r border-[#D6D8DC] text-right w-32">
                        Volume
                      </th>
                      <th
                        colSpan={2}
                        scope="colgroup"
                        className="px-4 py-2 border-r border-b border-[#D6D8DC] text-center text-[#1E242B] font-bold"
                      >
                        Harga Satuan (Rp)
                      </th>
                      <th rowSpan={2} scope="col" className="px-4 py-3 border-r border-[#D6D8DC] text-right w-44">
                        Jumlah Harga (Rp)
                      </th>
                      {canMutateActiveSection && (
                        <th rowSpan={2} scope="col" className="px-3 py-3 text-center w-28">
                          Aksi
                        </th>
                      )}
                    </tr>
                    <tr>
                      <th scope="col" className="px-4 py-2 border-r border-[#D6D8DC] text-right w-36">
                        MATERIAL
                      </th>
                      <th scope="col" className="px-4 py-2 border-r border-[#D6D8DC] text-right w-36">
                        UPAH
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#D6D8DC]">
                    {activeSection.items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={canMutateActiveSection ? 8 : 7}
                          className="px-6 py-8 text-center text-sm text-[#525B66]"
                        >
                          Belum ada item pekerjaan pada divisi ini. Gunakan panel di bawah untuk menambahkan pekerjaan dari katalog regional atau input manual.
                        </td>
                      </tr>
                    ) : (
                      activeSection.items.map((item) => (
                        <tr key={item.id} className="hover:bg-[#F7F6F2]/60 align-top">
                          <td className="px-4 py-3.5 font-mono text-xs text-[#525B66] tabular-nums">
                            {item.lineNo}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-[#1E242B]">
                                {item.itemName}
                              </span>
                              {item.isManuallyEdited && (
                                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                  Edited by Engineer
                                </span>
                              )}
                            </div>
                            <span className="block text-xs font-mono text-[#525B66] mt-0.5">
                              {item.catalog?.code ?? 'CUSTOM LINE'}
                              {item.notes ? ` · ${item.notes}` : ''}
                            </span>
                            {item.isManuallyEdited && (
                              <span className="block text-[11px] font-mono text-[#525B66] mt-0.5 tabular-nums">
                                Est. Regional: Mat {formatIdr(item.defaultMaterialRate)} / Upah{' '}
                                {formatIdr(item.defaultLaborRate)}
                                {item.overrideReason ? ` (${item.overrideReason})` : ''}
                              </span>
                            )}
                            {item.aiFlag && (
                              <span className="mt-1 inline-block text-[11px] font-mono text-[#C2410C]">
                                AI: {item.aiFlag}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3.5 text-center font-mono text-xs text-[#1E242B]">
                            {item.unit}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums">
                            {canMutateActiveSection ? (
                              <input
                                key={`${item.id}-q-${item.quantity}`}
                                type="number"
                                step="any"
                                min="0.01"
                                defaultValue={item.quantity}
                                onBlur={(e) => {
                                  const val = Number(e.target.value);
                                  if (Number.isFinite(val) && val > 0 && val !== item.quantity) {
                                    handleUpdateLineField(item, { quantity: val });
                                  }
                                }}
                                aria-label={`Volume for ${item.itemName}`}
                                className="w-24 min-h-[38px] text-right bg-[#F7F6F2] border border-[#D6D8DC] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[#C2410C] outline-none"
                              />
                            ) : (
                              <span className="font-mono">{item.quantity.toLocaleString('id-ID')}</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums">
                            {canMutateActiveSection ? (
                              <input
                                key={`${item.id}-m-${item.materialUnitRate}`}
                                type="number"
                                step="100"
                                min="0"
                                defaultValue={item.materialUnitRate}
                                onBlur={(e) => {
                                  const val = Number(e.target.value);
                                  if (
                                    Number.isFinite(val) &&
                                    val >= 0 &&
                                    val !== item.materialUnitRate
                                  ) {
                                    handleUpdateLineField(item, { materialUnitRate: val });
                                  }
                                }}
                                aria-label={`Harga Satuan Material for ${item.itemName}`}
                                className="w-28 min-h-[38px] text-right bg-[#F7F6F2] border border-[#D6D8DC] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[#C2410C] outline-none"
                              />
                            ) : (
                              <span className="font-mono">
                                {formatIdr(item.materialUnitRate)}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right tabular-nums">
                            {canMutateActiveSection ? (
                              <input
                                key={`${item.id}-l-${item.laborUnitRate}`}
                                type="number"
                                step="100"
                                min="0"
                                defaultValue={item.laborUnitRate}
                                onBlur={(e) => {
                                  const val = Number(e.target.value);
                                  if (
                                    Number.isFinite(val) &&
                                    val >= 0 &&
                                    val !== item.laborUnitRate
                                  ) {
                                    handleUpdateLineField(item, { laborUnitRate: val });
                                  }
                                }}
                                aria-label={`Harga Satuan Upah for ${item.itemName}`}
                                className="w-28 min-h-[38px] text-right bg-[#F7F6F2] border border-[#D6D8DC] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[#C2410C] outline-none"
                              />
                            ) : (
                              <span className="font-mono">
                                {formatIdr(item.laborUnitRate)}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[#1E242B]">
                            {formatIdr(item.totalCost)}
                          </td>
                          {canMutateActiveSection && (
                            <td className="px-3 py-3.5 text-center">
                              <div className="inline-flex items-center gap-1">
                                {item.isManuallyEdited && item.catalogId && (
                                  <button
                                    type="button"
                                    disabled={busyAction !== null}
                                    onClick={() => handleResetRate(item.id)}
                                    title="Reset ke Estimasi Regional"
                                    aria-label={`Reset rate for ${item.itemName} to regional estimate`}
                                    className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-[#525B66] hover:text-[#C2410C] hover:bg-amber-50 cursor-pointer"
                                  >
                                    <RotateCcw size={15} />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busyAction !== null}
                                  onClick={() => handleDeleteItem(item.id)}
                                  aria-label={`Remove ${item.itemName}`}
                                  className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-[#525B66] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>

                  <tfoot className="bg-[#F7F6F2] border-t-2 border-[#D6D8DC]">
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-3 text-right text-xs font-mono font-bold uppercase text-[#1E242B]"
                      >
                        Subtotal {BOQ_DIVISION_MAP[activeSection.division].shortLabel}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#525B66]">
                        {formatIdr(activeSection.subtotalMaterial)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#525B66]">
                        {formatIdr(activeSection.subtotalLabor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-bold tabular-nums text-[#1E242B]">
                        {formatIdr(activeSection.sectionTotal)}
                      </td>
                      {canMutateActiveSection && <td />}
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Inline Add Item Bar (Regional Catalog Pre-fill OR Custom Line) */}
              {canMutateActiveSection && (
                <form
                  onSubmit={handleAddLine}
                  className="p-5 bg-[#F7F6F2] border-t border-[#D6D8DC] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold uppercase text-[#1E242B]">
                      Tambah Item Pekerjaan — {BOQ_DIVISION_MAP[activeSection.division].shortLabel}
                    </span>
                    <div className="inline-flex rounded-lg border border-[#D6D8DC] bg-[#FFFFFF] p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAddMode('catalog');
                          applyCatalogDefaultsFor(activeSection, activeBoq, catalog);
                        }}
                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          addMode === 'catalog'
                            ? 'bg-[#1E242B] text-white'
                            : 'text-[#525B66] hover:text-[#1E242B]'
                        }`}
                      >
                        Katalog Regional
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAddMode('custom');
                          setAddMatRate('0');
                          setAddLabRate('0');
                        }}
                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          addMode === 'custom'
                            ? 'bg-[#1E242B] text-white'
                            : 'text-[#525B66] hover:text-[#1E242B]'
                        }`}
                      >
                        Item Kustom (Ketik Manual)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    {addMode === 'catalog' ? (
                      <div className="md:col-span-4">
                        <label
                          htmlFor="add-catalog-select"
                          className="block text-xs font-medium text-[#525B66] mb-1"
                        >
                          Material / Pekerjaan (Pre-fill Regional Rate)
                        </label>
                        <select
                          id="add-catalog-select"
                          value={addCatalogId}
                          onChange={(e) => handleCatalogSelect(e.target.value)}
                          className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3 text-sm text-[#1E242B]"
                        >
                          {catalogDropdownPool.map((c) => (
                            <option key={c.id} value={c.id}>
                              [{c.code}] {c.name} ({c.unit})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <>
                        <div className="md:col-span-3">
                          <label
                            htmlFor="add-custom-name"
                            className="block text-xs font-medium text-[#525B66] mb-1"
                          >
                            Uraian Pekerjaan
                          </label>
                          <input
                            id="add-custom-name"
                            type="text"
                            value={addCustomName}
                            onChange={(e) => setAddCustomName(e.target.value)}
                            placeholder="e.g. Pekerjaan Grouting Baseplate Sikagrout"
                            className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3 text-sm text-[#1E242B]"
                            required
                          />
                        </div>
                        <div className="md:col-span-1">
                          <label
                            htmlFor="add-custom-unit"
                            className="block text-xs font-medium text-[#525B66] mb-1"
                          >
                            SAT
                          </label>
                          <input
                            id="add-custom-unit"
                            type="text"
                            value={addCustomUnit}
                            onChange={(e) => setAddCustomUnit(e.target.value)}
                            placeholder="m3"
                            className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-2.5 text-sm font-mono text-[#1E242B]"
                            required
                          />
                        </div>
                      </>
                    )}

                    <div className="md:col-span-2">
                      <label htmlFor="add-qty" className="block text-xs font-medium text-[#525B66] mb-1">
                        Volume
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

                    <div className="md:col-span-2">
                      <label
                        htmlFor="add-mat-rate"
                        className="block text-xs font-medium text-[#525B66] mb-1"
                      >
                        Material (Rp)
                      </label>
                      <input
                        id="add-mat-rate"
                        type="number"
                        min="0"
                        step="100"
                        value={addMatRate}
                        onChange={(e) => setAddMatRate(e.target.value)}
                        className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono tabular-nums text-[#1E242B]"
                        required
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label
                        htmlFor="add-lab-rate"
                        className="block text-xs font-medium text-[#525B66] mb-1"
                      >
                        Upah (Rp)
                      </label>
                      <input
                        id="add-lab-rate"
                        type="number"
                        min="0"
                        step="100"
                        value={addLabRate}
                        onChange={(e) => setAddLabRate(e.target.value)}
                        className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono tabular-nums text-[#1E242B]"
                        required
                      />
                    </div>

                    <div className="md:col-span-2">
                      <button
                        type="submit"
                        disabled={busyAction !== null}
                        className="w-full min-h-[44px] px-4 bg-[#1E242B] hover:bg-black text-white font-semibold text-sm rounded-lg flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Plus size={16} />
                        <span>{busyAction === 'add-line' ? 'Adding...' : 'Tambah'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* 4. Division Submission & Master BoQ Action Bar */}
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {activeSection &&
                canMutateActiveSection &&
                activeSection.items.length > 0 && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleSubmitSection(activeSection.id)}
                    className="min-h-[44px] px-5 py-2.5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
                  >
                    <Send size={15} />
                    <span>
                      {busyAction === `submit-${activeSection.id}`
                        ? 'Submitting...'
                        : `Submit BoQ ${BOQ_DIVISION_MAP[activeSection.division].shortLabel} ke HR`}
                    </span>
                  </button>
                )}

              {(isReviewer || canMutateActiveSection) && (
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
              {isReviewer &&
                ['DRAFT', 'AI_AUDITED'].includes(activeBoq.status) && (
                  <button
                    type="button"
                    disabled={!activeBoq.readyForMerge || busyAction !== null}
                    onClick={handleApproveBoq}
                    title={
                      activeBoq.readyForMerge
                        ? 'Finalize Master BoQ approval'
                        : 'All 4 divisions must be APPROVED first'
                    }
                    className="min-h-[44px] px-5 py-2.5 bg-[#1E242B] hover:bg-[#C2410C] disabled:bg-[#D6D8DC] disabled:text-[#525B66] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
                  >
                    <CheckCircle2 size={16} />
                    <span>
                      {busyAction === 'approve'
                        ? 'Approving...'
                        : 'Finalize & Approve Master BoQ'}
                    </span>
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

      {/* Revision Request Modal */}
      {revisionModalSection && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="revision-modal-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#D6D8DC]">
              <div>
                <h3 id="revision-modal-title" className="text-base font-bold text-[#1E242B]">
                  Minta Revisi BoQ Divisi
                </h3>
                <p className="text-xs font-mono text-[#525B66]">
                  {BOQ_DIVISION_MAP[revisionModalSection.division].label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRevisionModalSection(null)}
                aria-label="Close revision modal"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#525B66] hover:text-[#1E242B] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="revision-note-textarea"
                  className="block text-xs font-medium text-[#1E242B] mb-1.5"
                >
                  Catatan Revisi untuk Divisi ({revisionModalSection.assignedRole})
                </label>
                <textarea
                  id="revision-note-textarea"
                  rows={3}
                  value={revisionNoteInput}
                  onChange={(e) => setRevisionNoteInput(e.target.value)}
                  placeholder="Contoh: Volume bekisting K-350 perlu diverifikasi ulang dengan gambar pondasi REV-03."
                  className="w-full bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg p-3 text-sm text-[#1E242B]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRevisionModalSection(null)}
                  className="min-h-[44px] px-4 rounded-lg border border-[#D6D8DC] text-sm font-medium text-[#1E242B] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    handleReviewSection(
                      revisionModalSection.id,
                      'REVISION_REQUESTED',
                      revisionNoteInput
                    )
                  }
                  className="min-h-[44px] px-5 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  Kirim Permintaan Revisi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
