'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  History,
  Send,
  ShoppingCart,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import { calculateRegionalUnitRates } from '@/lib/boqPricing';
import { Alert, Button, Card, Input, PageHeader, Select } from '@/components/ui';
import { RegionalBpsBar } from './components/RegionalBpsBar';
import { DivisionTrackerCards } from './components/DivisionTrackerCards';
import { RabRecapitulationCard } from './components/RabRecapitulationCard';
import { BoqWorksheetTable } from './components/BoqWorksheetTable';
import { BoqItemForm } from './components/BoqItemForm';
import { BoqRevisionModal } from './components/BoqRevisionModal';
import { BoqExcelModal } from './components/BoqExcelModal';
import { BoqRevisionDiffModal } from './components/BoqRevisionDiffModal';
import { BoqConvertPrModal } from './components/BoqConvertPrModal';
import type {
  BoqItemRow,
  BoqRecord,
  BoqSectionRecord,
  BpsSyncBannerState,
  CatalogItem,
} from './types';

export function BoqPage() {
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
  const [addEqRate, setAddEqRate] = useState<string>('0');
  const [addNotes, setAddNotes] = useState<string>('');

  const [revisionModalSection, setRevisionModalSection] = useState<BoqSectionRecord | null>(null);
  const [revisionNoteInput, setRevisionNoteInput] = useState<string>('');
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [revDiffModalOpen, setRevDiffModalOpen] = useState(false);
  const [convertPrModalOpen, setConvertPrModalOpen] = useState(false);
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
      setAddEqRate(String(Math.round(Number(picked.baseEquipmentRate) || 0)));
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

  const canSwitchRegion = Boolean(
    activeBoq && isReviewer && ['DRAFT', 'AI_AUDITED'].includes(activeBoq.status)
  );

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
    const eq = Number(addEqRate);
    if (!Number.isFinite(qty) || qty <= 0) {
      setErrorMsg('Volume must be greater than zero.');
      return;
    }
    if (
      !Number.isFinite(mat) ||
      mat < 0 ||
      !Number.isFinite(lab) ||
      lab < 0 ||
      !Number.isFinite(eq) ||
      eq < 0
    ) {
      setErrorMsg('Material, Upah, and Equipment unit rates must be valid non-negative numbers.');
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
                  equipmentUnitRate: eq,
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
                  equipmentUnitRate: eq,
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
    patch: {
      quantity?: number;
      materialUnitRate?: number;
      laborUnitRate?: number;
      equipmentUnitRate?: number;
    }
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

  const handleSaveRabRates = async (rates: {
    ohpPercent: number;
    contingencyPercent: number;
    ppnPercent: number;
  }) => {
    if (!activeBoq) return;
    setBusyAction('save-rab-rates');
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/boq/${activeBoq.id}/rab-rates`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(rates),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to update RAB rates');
        return;
      }
      showToast('RAB OHP, Contingency & PPN rates updated');
      await loadData();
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
          <RegionalBpsBar
            activeBoq={activeBoq}
            regions={regions}
            isReviewer={isReviewer}
            canSwitchRegion={canSwitchRegion}
            busyAction={busyAction}
            bpsSyncResult={bpsSyncResult}
            onDismissSyncResult={() => setBpsSyncResult(null)}
            onSyncBps={handleSyncBps}
            onSwitchRegion={handleRegionSwitch}
          />

          <DivisionTrackerCards
            activeBoq={activeBoq}
            activeSectionId={activeSection?.id}
            isReviewer={isReviewer}
            busyAction={busyAction}
            onSelectSection={handleSelectSection}
            onSendReminder={handleSendReminder}
            onApproveSection={(sectionId) => handleReviewSection(sectionId, 'APPROVED')}
            onRequestRevision={(sec) => {
              setRevisionModalSection(sec);
              setRevisionNoteInput(sec.reviewNotes ?? '');
            }}
            onExportPdf={handleExportPdf}
          />

          <RabRecapitulationCard
            boq={activeBoq}
            canEditRabRates={Boolean(user && ['ESTIMATOR', 'HR_ADMIN'].includes(user.role))}
            busyAction={busyAction}
            activeDivision={activeSection?.division ?? null}
            onSelectDivision={(div) => {
              if (!div) return;
              const sec = activeBoq.sections.find((s) => s.division === div);
              if (sec) handleSelectSection(sec);
            }}
            onSaveRabRates={handleSaveRabRates}
          />

          {activeSection && (
            <BoqWorksheetTable
              activeSection={activeSection}
              userRole={user?.role}
              canMutateActiveSection={canMutateActiveSection}
              busyAction={busyAction}
              onUpdateLineField={handleUpdateLineField}
              onResetRate={handleResetRate}
              onDeleteItem={handleDeleteItem}
            >
              {canMutateActiveSection && (
                <BoqItemForm
                  division={activeSection.division}
                  addMode={addMode}
                  addCatalogId={addCatalogId}
                  addCustomName={addCustomName}
                  addCustomUnit={addCustomUnit}
                  addQty={addQty}
                  addMatRate={addMatRate}
                  addLabRate={addLabRate}
                  addEqRate={addEqRate}
                  catalogDropdownPool={catalogDropdownPool}
                  busyAction={busyAction}
                  onSwitchToCatalog={() => {
                    setAddMode('catalog');
                    applyCatalogDefaultsFor(activeSection, activeBoq, catalog);
                  }}
                  onSwitchToCustom={() => {
                    setAddMode('custom');
                    setAddMatRate('0');
                    setAddLabRate('0');
                    setAddEqRate('0');
                  }}
                  onCatalogChange={handleCatalogSelect}
                  onCustomNameChange={setAddCustomName}
                  onCustomUnitChange={setAddCustomUnit}
                  onQtyChange={setAddQty}
                  onMatRateChange={setAddMatRate}
                  onLabRateChange={setAddLabRate}
                  onEqRateChange={setAddEqRate}
                  onSubmit={handleAddLine}
                />
              )}
            </BoqWorksheetTable>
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

              {activeSection && canMutateActiveSection && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busyAction !== null}
                  onClick={() => setExcelModalOpen(true)}
                >
                  <FileSpreadsheet size={15} aria-hidden="true" />
                  <span>Import Excel (.xlsx)</span>
                </Button>
              )}

              {activeSection && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busyAction !== null}
                  onClick={() => setRevDiffModalOpen(true)}
                >
                  <History size={15} aria-hidden="true" />
                  <span>Revision Diff</span>
                </Button>
              )}

              <a
                href={`/api/boq/${activeBoq.id}/excel/export`}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] hover:bg-[var(--ssa-amber-soft)] text-sm font-semibold text-[var(--ssa-ink)] inline-flex items-center gap-2"
              >
                <Download size={15} aria-hidden="true" />
                <span>Export RAB (.xlsx)</span>
              </a>

              {(isReviewer || canMutateActiveSection) && (
                <Button variant="outline" disabled={busyAction !== null} onClick={handleRunAiAudit}>
                  <Cpu size={16} className="text-[var(--ssa-orange-text)]" aria-hidden="true" />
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

              {canConvertPr &&
                (activeBoq.status === 'APPROVED' || activeBoq.status === 'CONVERTED_TO_PR') && (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busyAction !== null}
                    onClick={() => setConvertPrModalOpen(true)}
                  >
                    <ShoppingCart size={15} aria-hidden="true" />
                    <span>Partial MTO PR</span>
                  </Button>
                )}

              {canConvertPr && activeBoq.status === 'APPROVED' && (
                <Button variant="accent" disabled={busyAction !== null} onClick={handleConvertPr}>
                  <span>
                    {busyAction === 'convert-pr' ? 'Converting...' : 'Convert Full BoQ to PR'}
                  </span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
              )}

              {activeBoq.status === 'CONVERTED_TO_PR' && (
                <Link
                  href="/dashboard/procurement"
                  className="min-h-[44px] px-5 py-2.5 bg-[var(--ssa-orange)] hover:bg-[var(--ssa-orange-hover)] text-[var(--ssa-ink)] font-semibold text-sm rounded-lg inline-flex items-center gap-2"
                >
                  <span>View in Procurement</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
            </div>
          </Card>
        </>
      )}

      <BoqRevisionModal
        section={revisionModalSection}
        note={revisionNoteInput}
        busyAction={busyAction}
        onNoteChange={setRevisionNoteInput}
        onClose={() => setRevisionModalSection(null)}
        onSubmitRevision={(sectionId, note) =>
          handleReviewSection(sectionId, 'REVISION_REQUESTED', note)
        }
      />

      {activeBoq && activeSection && (
        <BoqExcelModal
          boqId={activeBoq.id}
          section={activeSection}
          isOpen={excelModalOpen}
          onClose={() => setExcelModalOpen(false)}
          onImported={async () => {
            showToast('Excel BoQ items imported & RAB recalculated');
            await loadData();
          }}
        />
      )}

      {activeBoq && activeSection && (
        <BoqRevisionDiffModal
          boqId={activeBoq.id}
          section={activeSection}
          isOpen={revDiffModalOpen}
          onClose={() => setRevDiffModalOpen(false)}
        />
      )}

      {activeBoq && (
        <BoqConvertPrModal
          boq={activeBoq}
          isOpen={convertPrModalOpen}
          onClose={() => setConvertPrModalOpen(false)}
          onConverted={async (prNumber) => {
            showToast(`Created Partial MTO PR ${prNumber}`);
            await loadData();
          }}
        />
      )}
    </div>
  );
}
