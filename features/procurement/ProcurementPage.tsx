'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { ClipboardList, ShieldCheck } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { Alert, Badge, Button, Card, PageHeader } from '@/components/ui';
import type { PurchaseRequestRow, SupplierRef } from './types';
import { PrSummaryCard } from './components/PrSummaryCard';
import { VendorMatrixTable } from './components/VendorMatrixTable';
import { AddQuoteModal, QuoteFormValues } from './components/AddQuoteModal';
import { DoaApprovalModal } from './components/DoaApprovalModal';

export function ProcurementPage() {
  const { user, activeProjectId, activeProject, showToast, refreshNotifications } = useERP();
  const [prs, setPrs] = useState<PurchaseRequestRow[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRef[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAllProjects, setShowAllProjects] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [quoteModalPr, setQuoteModalPr] = useState<PurchaseRequestRow | null>(null);
  const [quoteForm, setQuoteForm] = useState<QuoteFormValues>({
    supplierId: '',
    quotedAmount: '',
    leadTimeDays: '14',
    notes: '',
  });

  const [decisionModal, setDecisionModal] = useState<{
    pr: PurchaseRequestRow;
    decision: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');

  const canManageQuotes = user ? ['PROCUREMENT', 'HR_ADMIN'].includes(user.role) : false;
  const canSubmitWinner = user?.role === 'PROCUREMENT';
  const isApproverRole = user ? ['DIRECTOR', 'HR_ADMIN'].includes(user.role) : false;

  const loadData = useCallback(async () => {
    setErrorMsg(null);
    try {
      const query =
        !showAllProjects && activeProjectId
          ? `?projectId=${encodeURIComponent(activeProjectId)}`
          : '';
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
          setQuoteForm((prev) => ({
            ...prev,
            supplierId: prev.supplierId || loadedSups[0].id,
          }));
        }
      }
    } catch {
      setErrorMsg('Failed to load procurement records.');
    } finally {
      setLoading(false);
    }
  }, [activeProjectId, showAllProjects]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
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

  const handleSubmitWinnerForApproval = async (prId: string, quoteId: string) => {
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
        setErrorMsg(data.error || 'Failed to submit PO winner for approval');
        return;
      }
      showToast('Pemenang diajukan ke antrean DOA Approval (PENDING_APPROVAL)');
      await Promise.all([loadData(), refreshNotifications()]);
    } finally {
      setBusyId(null);
    }
  };

  const handleDoaDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionModal) return;
    setBusyId(`doa-${decisionModal.pr.id}`);
    setErrorMsg(null);

    try {
      const res = await fetch(`/api/procurement/${decisionModal.pr.id}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          decision: decisionModal.decision,
          notes: decisionNotes || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to process DOA decision');
        return;
      }
      setDecisionModal(null);
      setDecisionNotes('');
      showToast(
        decisionModal.decision === 'APPROVE'
          ? 'PO disetujui (PO_ISSUED) & event WebhookOutbox tercatat'
          : 'Pengajuan PO ditolak (REJECTED)'
      );
      await Promise.all([loadData(), refreshNotifications()]);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker={`Supply Chain & 2-Stage DOA Governance · ${
          showAllProjects ? 'All Projects' : activeProject?.code ?? 'Active Project'
        }`}
        title="Procurement, Bidding Matrix & DOA PO Approval"
        icon={<ClipboardList size={18} />}
        actions={
          <Button variant="outline" onClick={() => setShowAllProjects((prev) => !prev)}>
            {showAllProjects ? `Filter: ${activeProject?.code ?? 'Current'}` : 'Show All Projects'}
          </Button>
        }
      />

      <Card className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 text-[var(--ssa-ink)]">
          <ShieldCheck
            size={18}
            className="text-[var(--ssa-orange-text)] shrink-0"
            aria-hidden="true"
          />
          <span>
            <strong>Segregation of Duties (DOA):</strong> Procurement hanya memilih kandidat pemenang (
            <span className="font-mono">PENDING_APPROVAL</span>). Persetujuan PO ditentukan otomatis
            berdasarkan nilai penawaran.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono shrink-0">
          <Badge variant="sage">&lt; Rp 500 Jt: HR_ADMIN / DIRECTOR</Badge>
          <Badge variant="olive">&gt;= Rp 500 Jt: DIRECTOR ONLY</Badge>
        </div>
      </Card>

      {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

      {loading ? (
        <Card className="p-10 text-center text-sm text-[var(--ssa-ink-muted)]">
          Loading Purchase Requests &amp; Vendor Quotes...
        </Card>
      ) : prs.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-semibold text-[var(--ssa-ink)]">
            No Purchase Requests for {showAllProjects ? 'any project' : activeProject?.code}.
          </p>
          <p className="text-xs text-[var(--ssa-ink-muted)] mt-1">
            Approve a multi-division BoQ and click &ldquo;Convert to Purchase Request&rdquo; to initiate vendor bidding.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {prs.map((pr) => {
            const selectedQuote = pr.vendorQuotes.find((q) => q.isSelected) ?? null;
            return (
              <Card key={pr.id} className="overflow-hidden">
                <PrSummaryCard
                  pr={pr}
                  selectedQuote={selectedQuote}
                  userRole={user?.role}
                  canManageQuotes={canManageQuotes}
                  isApproverRole={isApproverRole}
                  busyId={busyId}
                  onAddQuote={setQuoteModalPr}
                  onOpenDecision={(targetPr, decision) => {
                    setDecisionModal({ pr: targetPr, decision });
                    setDecisionNotes('');
                  }}
                />
                <VendorMatrixTable
                  pr={pr}
                  canSubmitWinner={canSubmitWinner}
                  busyId={busyId}
                  onSubmitWinner={handleSubmitWinnerForApproval}
                />
              </Card>
            );
          })}
        </div>
      )}

      <AddQuoteModal
        pr={quoteModalPr}
        suppliers={suppliers}
        form={quoteForm}
        busy={busyId === 'quote-submit'}
        onClose={() => setQuoteModalPr(null)}
        onChange={setQuoteForm}
        onSubmit={handleSubmitQuote}
      />

      <DoaApprovalModal
        decisionModal={decisionModal}
        notes={decisionNotes}
        busy={busyId !== null}
        onClose={() => setDecisionModal(null)}
        onNotesChange={setDecisionNotes}
        onSubmit={handleDoaDecision}
      />
    </div>
  );
}
