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
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatCard,
  Table,
  TableContainer,
  Textarea,
} from '@/components/ui';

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

const BOQ_STATUS_VARIANT: Record<
  BoqRecord['status'],
  'neutral' | 'warning' | 'success' | 'olive'
> = {
  DRAFT: 'neutral',
  AI_AUDITED: 'warning',
  APPROVED: 'success',
  CONVERTED_TO_PR: 'olive',
};

const SECTION_STATUS_VARIANT: Record<
  DivisionSubmissionStatus,
  'neutral' | 'warning' | 'lemon' | 'danger' | 'success'
> = {
  NOT_STARTED: 'neutral',
  DRAFT: 'warning',
  SUBMITTED: 'lemon',
  REVISION_REQUESTED: 'danger',
  APPROVED: 'success',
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

  const isReviewer = user ? ['HR_ADMIN', 'ESTIMATOR', 'DIRECTOR'].includes(user.role) : false;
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

      const nextBoq = loadedBoqs.find((b) => b.id === selectedBoqId) ?? loadedBoqs[0] ?? null;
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
  }, [
    activeProjectId,
    activeSectionId,
    addCatalogId,
    applyCatalogDefaultsFor,
    boqs,
    catalog,
    selectedBoqId,
    user,
  ]);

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
    activeBoq && isReviewer && ['DRAFT', 'AI_AUDITED'].includes(activeBoq.status);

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
          title: newBoqTitle || `BoQ Multi-Divisi : ${activeProject.name}`,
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
      <PageHeader
        kicker={`Multi-Division EPC Engineering · ${activeProject?.code ?? 'Select Project'}`}
        title="Master BoQ Pekerjaan Struktur & Command Tracker"
        icon={<Calculator size={18} />}
        actions={
          boqs.length > 1 ? (
            <Select
              aria-label="Select BoQ version"
              value={activeBoq?.id ?? ''}
              onChange={(e) => setSelectedBoqId(e.target.value)}
              className="w-auto font-medium"
            >
              {boqs.map((b) => (
                <option key={b.id} value={b.id}>
                  v{b.version} : {b.title}
                </option>
              ))}
            </Select>
          ) : undefined
        }
      />

      {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

      {loading ? (
        <Card className="p-10 text-center text-sm text-[var(--ssa-ink-muted)]">
          Loading multi-division BoQ sections &amp; regional pricing indices...
        </Card>
      ) : !activeBoq ? (
        <Card className="p-8 max-w-xl">
          <h3 className="text-base font-semibold text-[var(--ssa-ink)]">
            No BoQ found for {activeProject?.code}
          </h3>
          <p className="text-sm text-[var(--ssa-ink-muted)] mt-1">
            Initialize a 4-division Master BoQ anchored to {activeProject?.region.name}.
          </p>
          <form onSubmit={handleCreateStarterBoq} className="mt-4 flex flex-col sm:flex-row gap-3">
            <Input
              type="text"
              value={newBoqTitle}
              onChange={(e) => setNewBoqTitle(e.target.value)}
              placeholder={`BoQ Pekerjaan : ${activeProject?.name ?? ''}`}
              className="flex-1"
            />
            <Button type="submit" variant="primary" loading={creatingBoq}>
              {creatingBoq ? 'Creating...' : 'Initialize 4-Div BoQ'}
            </Button>
          </form>
        </Card>
      ) : (
        <>
          <Card className="p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-[var(--ssa-border)]">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-base font-bold text-[var(--ssa-ink)]">{activeBoq.title}</h3>
                  <Badge variant={BOQ_STATUS_VARIANT[activeBoq.status]}>{activeBoq.status}</Badge>
                </div>

                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--ssa-sage-soft)] border border-[var(--ssa-sage)] text-xs text-[var(--ssa-ink)]">
                  <BookOpen
                    size={14}
                    className="text-[var(--ssa-olive-deep)] shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="font-mono">Price Source Ref:</strong>{' '}
                    {activeBoq.region.priceSourceRef} (Material{' '}
                    {activeBoq.region.materialIndex.toFixed(2)}x · Upah{' '}
                    {activeBoq.region.laborIndex.toFixed(2)}x)
                  </span>
                </div>

                {(() => {
                  const syncMeta = getBpsSyncSourceMeta(activeBoq.region.syncSource);
                  return (
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[var(--ssa-border)] bg-[var(--ssa-surface-pure)] font-mono tabular-nums text-[var(--ssa-ink)]">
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
                      <span className="font-mono text-[11px] text-[var(--ssa-ink-muted)] tabular-nums">
                        Last sync: {formatSyncTimestamp(activeBoq.region.lastSyncedAt)}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className="flex flex-wrap items-stretch gap-2">
                {isReviewer && (
                  <Button
                    variant="primary"
                    disabled={busyAction !== null}
                    onClick={handleSyncBps}
                    className="text-xs"
                  >
                    <RefreshCw
                      size={14}
                      aria-hidden="true"
                      className={busyAction === 'sync-bps' ? 'motion-safe:animate-spin' : ''}
                    />
                    <span>{busyAction === 'sync-bps' ? 'Syncing IKK BPS...' : 'Sync IKK BPS'}</span>
                  </Button>
                )}

                {regions.map((reg) => {
                  const selected = reg.id === activeBoq.regionId;
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      disabled={!canSwitchRegion || busyAction !== null}
                      onClick={() => handleRegionSwitch(reg.id)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-lg border text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-80 ${
                        selected
                          ? 'bg-[var(--ssa-olive-deep)] text-[var(--ssa-cream)] border-[var(--ssa-olive-deep)] shadow-[inset_0_-3px_0_0_var(--ssa-lemon)]'
                          : 'bg-[var(--ssa-surface-pure)] text-[var(--ssa-ink)] border-[var(--ssa-border)] hover:border-[var(--ssa-olive)] hover:bg-[var(--ssa-sage-soft)]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-xs font-mono font-semibold">
                        <MapPin
                          size={13}
                          aria-hidden="true"
                          className={
                            selected ? 'text-[var(--ssa-lemon)]' : 'text-[var(--ssa-olive-deep)]'
                          }
                        />
                        {reg.code}
                      </span>
                      <span
                        className={`block text-[11px] tabular-nums mt-0.5 ${
                          selected ? 'text-[var(--ssa-cream)]/90' : 'text-[var(--ssa-ink-muted)]'
                        }`}
                      >
                        Mat {Number(reg.materialIndex).toFixed(2)}x · Upah{' '}
                        {Number(reg.laborIndex).toFixed(2)}x
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div role="status" aria-live="polite" aria-atomic="true">
              {bpsSyncResult && (
                <div className="rounded-lg border border-[var(--ssa-sage)] bg-[var(--ssa-sage-soft)] p-4 space-y-3">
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
                        <span className="text-xs font-mono font-semibold text-[var(--ssa-ink)] tabular-nums">
                          Reference Year: {bpsSyncResult.referenceYear}
                        </span>
                        <span className="text-[11px] font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                          Synced: {formatSyncTimestamp(bpsSyncResult.syncedAt)}
                        </span>
                      </div>
                      {bpsSyncResult.fallbackReason && (
                        <p className="text-xs text-[var(--ssa-ink-muted)]">
                          Fallback notice: {bpsSyncResult.fallbackReason}
                        </p>
                      )}
                      <p className="text-xs font-medium text-[var(--ssa-ink)] tabular-nums">
                        Updated {bpsSyncResult.updatedAutoItemsCount} regional material line item(s) across{' '}
                        {bpsSyncResult.affectedBoqCount} draft BoQ(s); preserved{' '}
                        {bpsSyncResult.preservedOverrideItemsCount} manual engineer HITL override(s).
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setBpsSyncResult(null)}
                      aria-label="Close BPS sync report"
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-pure)] text-[var(--ssa-ink)] hover:border-[var(--ssa-olive)] cursor-pointer"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>

                  {bpsSyncResult.updates.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {bpsSyncResult.updates.map((upd) => (
                        <div
                          key={upd.code}
                          className="rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-pure)] px-3 py-2.5 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[var(--ssa-ink)]">
                              {upd.code}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--ssa-ink-muted)] tabular-nums">
                              IKK {upd.ikkValue.toFixed(2)}
                            </span>
                          </div>
                          <div className="mt-1 font-mono tabular-nums text-[var(--ssa-ink)] flex items-center justify-between gap-2">
                            <span>
                              {upd.previousMaterialIndex.toFixed(4)}x &rarr;{' '}
                              <strong>{upd.newMaterialIndex.toFixed(4)}x</strong>
                            </span>
                            <span
                              className={`font-semibold ${
                                upd.deltaPercent > 0
                                  ? 'text-[var(--ssa-warning)]'
                                  : upd.deltaPercent < 0
                                  ? 'text-[#166534]'
                                  : 'text-[var(--ssa-ink-muted)]'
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

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                title="Subtotal Pekerjaan (4 Divisi)"
                value={formatIdr(activeBoq.subtotalDirect)}
                caption={`${activeBoq.items.length} total lines across ${activeBoq.totalSectionsCount} divisions`}
              />

              <StatCard
                title="Total Structural Tonnage"
                icon={<Scale size={14} aria-hidden="true" />}
                value={formatTon(activeBoq.totalWeightTon)}
                caption={`Rate: ${formatIdr(activeBoq.region.mobilizationCostPerTon)}/Ton`}
              />

              <StatCard
                title="Biaya Mobilisasi (Cikande)"
                icon={<Truck size={14} aria-hidden="true" />}
                value={formatIdr(activeBoq.mobilizationTotal)}
                caption={`Target: ${activeBoq.region.code}`}
              />

              <StatCard
                highlighted
                title="Grand Total RAB Master"
                value={formatIdr(activeBoq.grandTotal)}
                caption={
                  activeBoq.comparison && (
                    <span
                      className={`font-mono font-semibold ${
                        activeBoq.comparison.grandTotalDelta > 0
                          ? 'text-[var(--ssa-warning)]'
                          : 'text-[#166534]'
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
                  )
                }
              />
            </div>
          </Card>

          <Card className="p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-[var(--ssa-ink)]">
                  Division Submission Tracker ({activeBoq.approvedSectionsCount}/
                  {activeBoq.totalSectionsCount} Divisi Approved)
                </h3>
                <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                  Pilih kartu divisi untuk mengisi atau me-review tabel Material &amp; Upah. Kirim reminder untuk divisi yang belum submit.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!activeBoq.readyForMerge && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyAction !== null}
                    onClick={() => handleExportPdf(true)}
                    className="min-h-[44px]"
                  >
                    <FileDown size={15} aria-hidden="true" />
                    <span>
                      {busyAction === 'export-draft'
                        ? 'Merging Draft...'
                        : 'Preview Draft Merged PDF'}
                    </span>
                  </Button>
                )}

                <Button
                  variant="primary"
                  disabled={!activeBoq.readyForMerge || busyAction !== null}
                  onClick={() => handleExportPdf(false)}
                >
                  <FileDown size={16} aria-hidden="true" />
                  <span>
                    {busyAction === 'export-full'
                      ? 'Merging via Stirling-PDF...'
                      : 'Merge & Download Full BoQ PDF'}
                  </span>
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3">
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
                        ? 'bg-[var(--ssa-surface-pure)] border-2 border-[var(--ssa-olive-deep)] shadow-[inset_0_4px_0_0_var(--ssa-lemon)]'
                        : 'bg-[var(--ssa-sage-soft)]/50 border-[var(--ssa-border)] hover:border-[var(--ssa-olive)]'
                    }`}
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => handleSelectSection(sec)}
                        className="w-full text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-[var(--ssa-ink)]">
                            {meta.code} · {sec.assignedRole}
                          </span>
                          <Badge variant={SECTION_STATUS_VARIANT[sec.status]}>{sec.status}</Badge>
                        </div>
                        <p className="font-bold text-sm text-[var(--ssa-ink)] mt-2">
                          {meta.shortLabel}
                        </p>
                        <p className="text-base font-mono font-bold text-[var(--ssa-ink)] tabular-nums mt-1">
                          {formatIdr(sec.sectionTotal)}
                        </p>
                        <p className="text-[11px] text-[var(--ssa-ink-muted)] mt-0.5 tabular-nums">
                          {sec.items.length} item · Mat {formatIdr(sec.subtotalMaterial)}
                        </p>
                      </button>

                      {sec.lastRemindedAt && needsSubmission && (
                        <p className="text-[11px] font-mono text-[var(--ssa-warning)] mt-1.5 tabular-nums">
                          Reminded: {sec.lastRemindedAt.slice(0, 16).replace('T', ' ')}
                        </p>
                      )}
                      {sec.reviewNotes && (
                        <p className="text-[11px] text-[var(--ssa-ink-muted)] mt-1 line-clamp-2">
                          Note: {sec.reviewNotes}
                        </p>
                      )}
                    </div>

                    {isReviewer && (
                      <div className="mt-3 pt-2.5 border-t border-[var(--ssa-border)] flex flex-wrap gap-1.5">
                        {needsSubmission && (
                          <Button
                            variant="secondary"
                            size="sm"
                            fullWidth
                            disabled={busyAction !== null}
                            onClick={() => handleSendReminder(sec.id)}
                          >
                            <Bell size={13} aria-hidden="true" />
                            <span>
                              {busyAction === `remind-${sec.id}` ? 'Sending...' : 'Kirim Reminder'}
                            </span>
                          </Button>
                        )}

                        {sec.status === 'SUBMITTED' && (
                          <>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={busyAction !== null}
                              onClick={() => handleReviewSection(sec.id, 'APPROVED')}
                              className="flex-1"
                            >
                              <CheckCircle2 size={13} aria-hidden="true" /> Approve
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={busyAction !== null}
                              onClick={() => {
                                setRevisionModalSection(sec);
                                setRevisionNoteInput(sec.reviewNotes ?? '');
                              }}
                              className="flex-1"
                            >
                              <XCircle size={13} aria-hidden="true" /> Revisi
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {activeSection && (
            <Card className="overflow-hidden">
              <div className="p-5 border-b border-[var(--ssa-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="olive">
                      {BOQ_DIVISION_MAP[activeSection.division].code}
                    </Badge>
                    <h3 className="text-base font-bold text-[var(--ssa-ink)]">
                      {BOQ_DIVISION_MAP[activeSection.division].label}
                    </h3>
                    <Badge variant={SECTION_STATUS_VARIANT[activeSection.status]}>
                      {activeSection.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--ssa-ink-muted)] mt-1">
                    PIC Role:{' '}
                    <span className="font-mono font-semibold">{activeSection.assignedRole}</span> ·{' '}
                    Rumus backend: Jumlah Harga = Volume x (Harga Satuan Material + Harga Satuan Upah)
                  </p>
                </div>

                {!canMutateActiveSection && (
                  <Badge variant="neutral" className="py-1.5">
                    <Lock size={14} className="text-[var(--ssa-olive-deep)]" aria-hidden="true" />
                    <span>
                      {['SUBMITTED', 'APPROVED'].includes(activeSection.status)
                        ? `Section locked (${activeSection.status})`
                        : user?.role === 'DIRECTOR' || user?.role === 'PROCUREMENT'
                        ? 'Read-only view for your role'
                        : `Read-only: Owned by ${activeSection.assignedRole}`}
                    </span>
                  </Badge>
                )}
              </div>

              <TableContainer
                label="BoQ Pekerjaan Struktur Division Table with Material and Upah unit rates"
                className="border-0 rounded-none"
              >
                <Table>
                  <thead className="bg-[var(--ssa-sage-soft)] border-b border-[var(--ssa-border)] text-xs font-mono uppercase text-[var(--ssa-ink)]">
                    <tr>
                      <th
                        rowSpan={2}
                        scope="col"
                        className="px-4 py-3 border-r border-[var(--ssa-border)] w-14"
                      >
                        NO
                      </th>
                      <th
                        rowSpan={2}
                        scope="col"
                        className="px-4 py-3 border-r border-[var(--ssa-border)]"
                      >
                        Uraian Pekerjaan
                      </th>
                      <th
                        rowSpan={2}
                        scope="col"
                        className="px-3 py-3 border-r border-[var(--ssa-border)] text-center w-20"
                      >
                        SAT
                      </th>
                      <th
                        rowSpan={2}
                        scope="col"
                        className="px-4 py-3 border-r border-[var(--ssa-border)] text-right w-32"
                      >
                        Volume
                      </th>
                      <th
                        colSpan={2}
                        scope="colgroup"
                        className="px-4 py-2 border-r border-b border-[var(--ssa-border)] text-center text-[var(--ssa-ink)] font-bold"
                      >
                        Harga Satuan (Rp)
                      </th>
                      <th
                        rowSpan={2}
                        scope="col"
                        className="px-4 py-3 border-r border-[var(--ssa-border)] text-right w-44"
                      >
                        Jumlah Harga (Rp)
                      </th>
                      {canMutateActiveSection && (
                        <th rowSpan={2} scope="col" className="px-3 py-3 text-center w-28">
                          Aksi
                        </th>
                      )}
                    </tr>
                    <tr>
                      <th
                        scope="col"
                        className="px-4 py-2 border-r border-[var(--ssa-border)] text-right w-36"
                      >
                        MATERIAL
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-2 border-r border-[var(--ssa-border)] text-right w-36"
                      >
                        UPAH
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[var(--ssa-border)]">
                    {activeSection.items.length === 0 ? (
                      <tr>
                        <td
                          colSpan={canMutateActiveSection ? 8 : 7}
                          className="px-6 py-8 text-center text-sm text-[var(--ssa-ink-muted)]"
                        >
                          Belum ada item pekerjaan pada divisi ini. Gunakan panel di bawah untuk menambahkan pekerjaan dari katalog regional atau input manual.
                        </td>
                      </tr>
                    ) : (
                      activeSection.items.map((item) => (
                        <tr key={item.id} className="hover:bg-[var(--ssa-sage-soft)]/40 align-top">
                          <td className="px-4 py-3.5 font-mono text-xs text-[var(--ssa-ink-muted)] tabular-nums">
                            {item.lineNo}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-[var(--ssa-ink)]">
                                {item.itemName}
                              </span>
                              {item.isManuallyEdited && (
                                <Badge variant="lemon">Edited by Engineer</Badge>
                              )}
                            </div>
                            <span className="block text-xs font-mono text-[var(--ssa-ink-muted)] mt-0.5">
                              {item.catalog?.code ?? 'CUSTOM LINE'}
                              {item.notes ? ` · ${item.notes}` : ''}
                            </span>
                            {item.isManuallyEdited && (
                              <span className="block text-[11px] font-mono text-[var(--ssa-ink-muted)] mt-0.5 tabular-nums">
                                Est. Regional: Mat {formatIdr(item.defaultMaterialRate)} / Upah{' '}
                                {formatIdr(item.defaultLaborRate)}
                                {item.overrideReason ? ` (${item.overrideReason})` : ''}
                              </span>
                            )}
                            {item.aiFlag && (
                              <span className="mt-1 inline-block text-[11px] font-mono text-[var(--ssa-warning)]">
                                AI: {item.aiFlag}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3.5 text-center font-mono text-xs text-[var(--ssa-ink)]">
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
                                className="w-24 min-h-[38px] text-right bg-[var(--ssa-surface-pure)] border border-[var(--ssa-border)] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[var(--ssa-olive-deep)] outline-none"
                              />
                            ) : (
                              <span className="font-mono">
                                {item.quantity.toLocaleString('id-ID')}
                              </span>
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
                                className="w-28 min-h-[38px] text-right bg-[var(--ssa-surface-pure)] border border-[var(--ssa-border)] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[var(--ssa-olive-deep)] outline-none"
                              />
                            ) : (
                              <span className="font-mono">{formatIdr(item.materialUnitRate)}</span>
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
                                className="w-28 min-h-[38px] text-right bg-[var(--ssa-surface-pure)] border border-[var(--ssa-border)] rounded px-2 py-1 text-sm font-mono tabular-nums focus:border-[var(--ssa-olive-deep)] outline-none"
                              />
                            ) : (
                              <span className="font-mono">{formatIdr(item.laborUnitRate)}</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[var(--ssa-ink)]">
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
                                    className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[var(--ssa-ink-muted)] hover:text-[var(--ssa-olive-deep)] hover:bg-[var(--ssa-sage-soft)] cursor-pointer"
                                  >
                                    <RotateCcw size={15} aria-hidden="true" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busyAction !== null}
                                  onClick={() => handleDeleteItem(item.id)}
                                  aria-label={`Remove ${item.itemName}`}
                                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[var(--ssa-ink-muted)] hover:text-[var(--ssa-danger)] hover:bg-[#FEF2F2] cursor-pointer"
                                >
                                  <Trash2 size={15} aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>

                  <tfoot className="bg-[var(--ssa-sage-soft)] border-t-2 border-[var(--ssa-border)]">
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-3 text-right text-xs font-mono font-bold uppercase text-[var(--ssa-ink)]"
                      >
                        Subtotal {BOQ_DIVISION_MAP[activeSection.division].shortLabel}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--ssa-ink-muted)]">
                        {formatIdr(activeSection.subtotalMaterial)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[var(--ssa-ink-muted)]">
                        {formatIdr(activeSection.subtotalLabor)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm font-bold tabular-nums text-[var(--ssa-ink)]">
                        {formatIdr(activeSection.sectionTotal)}
                      </td>
                      {canMutateActiveSection && <td />}
                    </tr>
                  </tfoot>
                </Table>
              </TableContainer>

              {canMutateActiveSection && (
                <form
                  onSubmit={handleAddLine}
                  className="p-5 bg-[var(--ssa-sage-soft)] border-t border-[var(--ssa-border)] space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-mono font-bold uppercase text-[var(--ssa-ink)]">
                      Tambah Item Pekerjaan : {BOQ_DIVISION_MAP[activeSection.division].shortLabel}
                    </span>
                    <div className="inline-flex rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-pure)] p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAddMode('catalog');
                          applyCatalogDefaultsFor(activeSection, activeBoq, catalog);
                        }}
                        className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                          addMode === 'catalog'
                            ? 'bg-[var(--ssa-olive-deep)] text-[var(--ssa-cream)]'
                            : 'text-[var(--ssa-ink-muted)] hover:text-[var(--ssa-ink)]'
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
                            ? 'bg-[var(--ssa-olive-deep)] text-[var(--ssa-cream)]'
                            : 'text-[var(--ssa-ink-muted)] hover:text-[var(--ssa-ink)]'
                        }`}
                      >
                        Item Kustom (Ketik Manual)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    {addMode === 'catalog' ? (
                      <div className="md:col-span-4">
                        <Field
                          id="add-catalog-select"
                          label="Material / Pekerjaan (Pre-fill Regional Rate)"
                        >
                          <Select
                            id="add-catalog-select"
                            value={addCatalogId}
                            onChange={(e) => handleCatalogSelect(e.target.value)}
                          >
                            {catalogDropdownPool.map((c) => (
                              <option key={c.id} value={c.id}>
                                [{c.code}] {c.name} ({c.unit})
                              </option>
                            ))}
                          </Select>
                        </Field>
                      </div>
                    ) : (
                      <>
                        <div className="md:col-span-3">
                          <Field id="add-custom-name" label="Uraian Pekerjaan">
                            <Input
                              id="add-custom-name"
                              type="text"
                              value={addCustomName}
                              onChange={(e) => setAddCustomName(e.target.value)}
                              placeholder="e.g. Pekerjaan Grouting Baseplate"
                              required
                            />
                          </Field>
                        </div>
                        <div className="md:col-span-1">
                          <Field id="add-custom-unit" label="SAT">
                            <Input
                              id="add-custom-unit"
                              type="text"
                              value={addCustomUnit}
                              onChange={(e) => setAddCustomUnit(e.target.value)}
                              placeholder="m3"
                              className="font-mono px-2.5"
                              required
                            />
                          </Field>
                        </div>
                      </>
                    )}

                    <div className="md:col-span-2">
                      <Field id="add-qty" label="Volume">
                        <Input
                          id="add-qty"
                          type="number"
                          step="any"
                          min="0.01"
                          value={addQty}
                          onChange={(e) => setAddQty(e.target.value)}
                          className="font-mono tabular-nums"
                          required
                        />
                      </Field>
                    </div>

                    <div className="md:col-span-2">
                      <Field id="add-mat-rate" label="Material (Rp)">
                        <Input
                          id="add-mat-rate"
                          type="number"
                          min="0"
                          step="100"
                          value={addMatRate}
                          onChange={(e) => setAddMatRate(e.target.value)}
                          className="font-mono tabular-nums"
                          required
                        />
                      </Field>
                    </div>

                    <div className="md:col-span-2">
                      <Field id="add-lab-rate" label="Upah (Rp)">
                        <Input
                          id="add-lab-rate"
                          type="number"
                          min="0"
                          step="100"
                          value={addLabRate}
                          onChange={(e) => setAddLabRate(e.target.value)}
                          className="font-mono tabular-nums"
                          required
                        />
                      </Field>
                    </div>

                    <div className="md:col-span-2">
                      <Button
                        type="submit"
                        variant="primary"
                        fullWidth
                        disabled={busyAction !== null}
                        loading={busyAction === 'add-line'}
                      >
                        <Plus size={16} aria-hidden="true" />
                        <span>{busyAction === 'add-line' ? 'Adding...' : 'Tambah'}</span>
                      </Button>
                    </div>
                  </div>
                </form>
              )}
            </Card>
          )}

          <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              {activeSection && canMutateActiveSection && activeSection.items.length > 0 && (
                <Button
                  variant="primary"
                  disabled={busyAction !== null}
                  onClick={() => handleSubmitSection(activeSection.id)}
                >
                  <Send size={15} aria-hidden="true" />
                  <span>
                    {busyAction === `submit-${activeSection.id}`
                      ? 'Submitting...'
                      : `Submit BoQ ${BOQ_DIVISION_MAP[activeSection.division].shortLabel} ke HR`}
                  </span>
                </Button>
              )}

              {(isReviewer || canMutateActiveSection) && (
                <Button variant="outline" disabled={busyAction !== null} onClick={handleRunAiAudit}>
                  <Cpu size={16} className="text-[var(--ssa-olive-deep)]" aria-hidden="true" />
                  <span>
                    {busyAction === 'ai-audit' ? 'Dispatching...' : 'Run AI Price Audit (n8n)'}
                  </span>
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {isReviewer && ['DRAFT', 'AI_AUDITED'].includes(activeBoq.status) && (
                <Button
                  variant="primary"
                  disabled={!activeBoq.readyForMerge || busyAction !== null}
                  onClick={handleApproveBoq}
                  title={
                    activeBoq.readyForMerge
                      ? 'Finalize Master BoQ approval'
                      : 'All 4 divisions must be APPROVED first'
                  }
                >
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>
                    {busyAction === 'approve' ? 'Approving...' : 'Finalize & Approve Master BoQ'}
                  </span>
                </Button>
              )}

              {canConvertPr && activeBoq.status === 'APPROVED' && (
                <Button variant="accent" disabled={busyAction !== null} onClick={handleConvertPr}>
                  <span>
                    {busyAction === 'convert-pr' ? 'Converting...' : 'Convert to Purchase Request'}
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
              )}

              {activeBoq.status === 'CONVERTED_TO_PR' && (
                <Link
                  href="/dashboard/procurement"
                  className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-olive-deep)] hover:bg-[#3A4A2E] text-[var(--ssa-cream)] font-semibold text-sm rounded-lg inline-flex items-center gap-2"
                >
                  <span>View in Procurement</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
            </div>
          </Card>
        </>
      )}

      <Modal
        open={Boolean(revisionModalSection)}
        onClose={() => setRevisionModalSection(null)}
        title="Minta Revisi BoQ Divisi"
        subtitle={
          revisionModalSection ? BOQ_DIVISION_MAP[revisionModalSection.division].label : undefined
        }
        maxWidthClass="max-w-md"
      >
        {revisionModalSection && (
          <div className="space-y-4">
            <Field
              id="revision-note-textarea"
              label={`Catatan Revisi untuk Divisi (${revisionModalSection.assignedRole})`}
            >
              <Textarea
                id="revision-note-textarea"
                rows={3}
                value={revisionNoteInput}
                onChange={(e) => setRevisionNoteInput(e.target.value)}
                placeholder="Contoh: Volume bekisting K-350 perlu diverifikasi ulang dengan gambar pondasi REV-03."
              />
            </Field>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRevisionModalSection(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={busyAction !== null}
                onClick={() =>
                  handleReviewSection(
                    revisionModalSection.id,
                    'REVISION_REQUESTED',
                    revisionNoteInput
                  )
                }
              >
                Kirim Permintaan Revisi
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
