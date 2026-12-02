'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ClipboardList,
  Plus,
  CheckCircle2,
  XCircle,
  Award,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { formatIdr } from '@/lib/format';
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
  Table,
  TableContainer,
  Td,
  Textarea,
  Th,
  Thead,
} from '@/components/ui';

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
  status: 'DRAFT' | 'OPEN_BIDDING' | 'PENDING_APPROVAL' | 'PO_ISSUED' | 'REJECTED' | 'COMPLETED';
  totalEstimate: number;
  approvalTier: 'STANDARD_UNDER_500M' | 'EXECUTIVE_OVER_500M' | string | null;
  approvalNotes: string | null;
  approvedAt: string | null;
  requestedBy: { id: string; fullName: string; role: string } | null;
  approvedBy: { id: string; fullName: string; role: string } | null;
  createdAt: string;
  project: { id: string; code: string; name: string };
  boqHeader: { id: string; title: string; version: number; grandTotal: number } | null;
  vendorQuotes: VendorQuoteRow[];
}

const PR_STATUS_VARIANT: Record<
  PurchaseRequestRow['status'],
  'neutral' | 'warning' | 'lemon' | 'success' | 'danger' | 'olive'
> = {
  DRAFT: 'neutral',
  OPEN_BIDDING: 'warning',
  PENDING_APPROVAL: 'lemon',
  PO_ISSUED: 'success',
  REJECTED: 'danger',
  COMPLETED: 'olive',
};

export default function ProcurementPage() {
  const { user, activeProjectId, activeProject, showToast, refreshNotifications } = useERP();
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
            const lowestAmount =
              pr.vendorQuotes.length > 0
                ? Math.min(...pr.vendorQuotes.map((q) => q.quotedAmount))
                : null;
            const selectedQuote = pr.vendorQuotes.find((q) => q.isSelected) ?? null;
            const isExecTier = pr.approvalTier === 'EXECUTIVE_OVER_500M';
            const canApproveThisPr =
              user?.role === 'DIRECTOR' || (user?.role === 'HR_ADMIN' && !isExecTier);
            const canBidOrRebid = pr.status === 'OPEN_BIDDING' || pr.status === 'REJECTED';

            return (
              <Card key={pr.id} className="overflow-hidden">
                <div className="p-5 border-b border-[var(--ssa-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <Badge variant="olive">{pr.prNumber}</Badge>
                      <Badge variant={PR_STATUS_VARIANT[pr.status]}>{pr.status}</Badge>
                      {pr.approvalTier && (
                        <Badge variant={isExecTier ? 'olive' : 'sage'}>
                          {isExecTier ? 'DOA: EXECUTIVE (>= Rp 500 Jt)' : 'DOA: STANDARD (< Rp 500 Jt)'}
                        </Badge>
                      )}
                      <span className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                        {pr.project.code}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[var(--ssa-ink)] mt-2">{pr.title}</h3>
                    {pr.boqHeader && (
                      <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                        Source BoQ: {pr.boqHeader.title} (v{pr.boqHeader.version})
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="bg-[var(--ssa-amber-soft)] border border-[var(--ssa-amber-border)] rounded-lg px-4 py-2 text-right">
                      <span className="block text-[11px] font-medium text-[var(--ssa-ink-muted)]">
                        BoQ Budget Ceiling
                      </span>
                      <span className="text-base font-bold text-[var(--ssa-ink)] font-mono tabular-nums">
                        {formatIdr(pr.totalEstimate)}
                      </span>
                    </div>

                    {canManageQuotes && canBidOrRebid && (
                      <Button variant="primary" onClick={() => setQuoteModalPr(pr)}>
                        <Plus size={16} aria-hidden="true" />
                        <span>Add Vendor Quote</span>
                      </Button>
                    )}
                  </div>
                </div>

                {pr.status === 'PENDING_APPROVAL' && selectedQuote && (
                  <div className="px-5 py-4 bg-[var(--ssa-amber)]/35 border-b border-[var(--ssa-amber)] flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-mono font-bold uppercase text-[var(--ssa-orange-text)]">
                        Menunggu Persetujuan DOA · Diajukan oleh{' '}
                        {pr.requestedBy?.fullName ?? 'Procurement'}
                      </p>
                      <p className="text-sm font-semibold text-[var(--ssa-ink)] mt-0.5">
                        Kandidat Pemenang: {selectedQuote.supplier.name} (
                        <span className="font-mono tabular-nums">
                          {formatIdr(selectedQuote.quotedAmount)}
                        </span>
                        )
                      </p>
                      {isExecTier && user?.role === 'HR_ADMIN' && (
                        <p className="text-xs text-[var(--ssa-danger)] font-semibold mt-1 flex items-center gap-1.5">
                          <Lock size={13} aria-hidden="true" />
                          <span>
                            DOA Guard: PO &gt;= Rp 500 Juta wajib disetujui Project Director (DIRECTOR).
                          </span>
                        </p>
                      )}
                    </div>

                    {isApproverRole && (
                      <div className="flex flex-wrap items-center gap-2">
                        {canApproveThisPr ? (
                          <>
                            <Button
                              variant="primary"
                              disabled={busyId !== null}
                              onClick={() => {
                                setDecisionModal({ pr, decision: 'APPROVE' });
                                setDecisionNotes('');
                              }}
                            >
                              <CheckCircle2 size={15} aria-hidden="true" />
                              <span>Approve PO</span>
                            </Button>
                            <Button
                              variant="danger"
                              disabled={busyId !== null}
                              onClick={() => {
                                setDecisionModal({ pr, decision: 'REJECT' });
                                setDecisionNotes('');
                              }}
                            >
                              <XCircle size={15} aria-hidden="true" />
                              <span>Reject PO</span>
                            </Button>
                          </>
                        ) : (
                          <Badge variant="neutral" className="py-2">
                            <Lock size={13} aria-hidden="true" /> Director Approval Only
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {(pr.status === 'PO_ISSUED' || pr.status === 'REJECTED') && pr.approvedBy && (
                  <div className="px-5 py-3 bg-[var(--ssa-amber-soft)] border-b border-[var(--ssa-border)] text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[var(--ssa-ink)]">
                      {pr.status === 'PO_ISSUED' ? 'PO Approved by' : 'PO Rejected by'}{' '}
                      <strong>{pr.approvedBy.fullName}</strong> ({pr.approvedBy.role})
                      {pr.approvedAt ? ` · ${pr.approvedAt.slice(0, 16).replace('T', ' ')}` : ''}
                    </span>
                    {pr.approvalNotes && (
                      <span className="text-[var(--ssa-ink-muted)]">Note: {pr.approvalNotes}</span>
                    )}
                  </div>
                )}

                {pr.vendorQuotes.length === 0 ? (
                  <div className="p-6 text-sm text-[var(--ssa-ink-muted)]">
                    No vendor quotations submitted yet. Add quotes from qualified EPC suppliers to compare bids.
                  </div>
                ) : (
                  <TableContainer
                    label={`Vendor Quotes for ${pr.prNumber}`}
                    className="border-0 rounded-none"
                  >
                    <Table>
                      <Thead>
                        <tr>
                          <Th>Supplier</Th>
                          <Th>Payment Terms</Th>
                          <Th numeric>Quoted Amount (IDR)</Th>
                          <Th numeric>Variance vs Budget</Th>
                          <Th numeric>Lead Time</Th>
                          <Th numeric>Decision</Th>
                        </tr>
                      </Thead>
                      <tbody className="divide-y divide-[var(--ssa-border)]">
                        {pr.vendorQuotes.map((q) => {
                          const variance = q.quotedAmount - pr.totalEstimate;
                          const variancePct =
                            pr.totalEstimate > 0
                              ? ((variance / pr.totalEstimate) * 100).toFixed(1)
                              : '0.0';
                          const isLowest = lowestAmount !== null && q.quotedAmount === lowestAmount;
                          const rowDoaLabel =
                            q.quotedAmount >= 500_000_000 ? '>= Rp 500 Jt' : '< Rp 500 Jt';

                          return (
                            <tr
                              key={q.id}
                              className={
                                q.isSelected
                                  ? 'bg-[var(--ssa-amber)]/25'
                                  : 'hover:bg-[var(--ssa-amber-soft)]/40'
                              }
                            >
                              <Td>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-semibold text-[var(--ssa-ink)]">
                                    {q.supplier.name}
                                  </span>
                                  {isLowest && <Badge variant="success">LOWEST COST</Badge>}
                                  {q.isSelected && (
                                    <Badge variant="olive">
                                      <CheckCircle2 size={11} aria-hidden="true" />
                                      {pr.status === 'PENDING_APPROVAL'
                                        ? 'NOMINATED'
                                        : pr.status === 'PO_ISSUED'
                                        ? 'AWARDED'
                                        : 'SELECTED'}
                                    </Badge>
                                  )}
                                </div>
                                {q.notes && (
                                  <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">
                                    {q.notes}
                                  </p>
                                )}
                              </Td>
                              <Td className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                                {q.supplier.paymentTerms ?? 'NET 30'}
                              </Td>
                              <Td numeric className="font-semibold text-[var(--ssa-ink)]">
                                {formatIdr(q.quotedAmount)}
                              </Td>
                              <Td numeric className="text-xs">
                                <span
                                  className={
                                    variance <= 0
                                      ? 'text-[#166534] font-semibold'
                                      : 'text-[var(--ssa-danger)] font-semibold'
                                  }
                                >
                                  {variance > 0 ? '+' : ''}
                                  {variancePct}%
                                </span>
                              </Td>
                              <Td numeric className="text-[var(--ssa-ink)]">
                                {q.leadTimeDays} days
                              </Td>
                              <Td numeric>
                                {canBidOrRebid && canSubmitWinner ? (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    disabled={busyId !== null}
                                    loading={busyId === q.id}
                                    onClick={() => handleSubmitWinnerForApproval(pr.id, q.id)}
                                    className="min-h-[44px]"
                                  >
                                    <Award size={14} aria-hidden="true" />
                                    <span>
                                      {busyId === q.id
                                        ? 'Submitting...'
                                        : `Submit Winner (${rowDoaLabel})`}
                                    </span>
                                  </Button>
                                ) : q.isSelected ? (
                                  <span className="text-xs font-mono font-semibold text-[var(--ssa-ink)]">
                                    {pr.status}
                                  </span>
                                ) : (
                                  <span className="text-xs text-[var(--ssa-ink-muted)]">-</span>
                                )}
                              </Td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </Table>
                  </TableContainer>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(quoteModalPr)}
        onClose={() => setQuoteModalPr(null)}
        title="Submit Vendor Quote"
        subtitle={quoteModalPr?.prNumber}
        maxWidthClass="max-w-md"
      >
        {quoteModalPr && (
          <form onSubmit={handleSubmitQuote} className="space-y-4">
            <Field id="quote-supplier" label="Supplier">
              <Select
                id="quote-supplier"
                value={quoteForm.supplierId}
                onChange={(e) => setQuoteForm({ ...quoteForm, supplierId: e.target.value })}
                required
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.code}] {s.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field id="quote-amount" label="Quoted Amount (IDR)">
              <Input
                id="quote-amount"
                type="number"
                min="1"
                step="1000"
                value={quoteForm.quotedAmount}
                onChange={(e) => setQuoteForm({ ...quoteForm, quotedAmount: e.target.value })}
                placeholder={String(quoteModalPr.totalEstimate)}
                className="font-mono tabular-nums"
                required
              />
            </Field>

            <Field id="quote-leadtime" label="Lead Time (Days)">
              <Input
                id="quote-leadtime"
                type="number"
                min="1"
                max="365"
                value={quoteForm.leadTimeDays}
                onChange={(e) => setQuoteForm({ ...quoteForm, leadTimeDays: e.target.value })}
                className="font-mono tabular-nums"
                required
              />
            </Field>

            <Field id="quote-notes" label="Notes">
              <Input
                id="quote-notes"
                type="text"
                value={quoteForm.notes}
                onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })}
                placeholder="Delivery terms, mill cert, warranty"
              />
            </Field>

            <div className="pt-2 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setQuoteModalPr(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={busyId === 'quote-submit'}>
                {busyId === 'quote-submit' ? 'Saving...' : 'Save Quote'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={Boolean(decisionModal)}
        onClose={() => setDecisionModal(null)}
        title={
          decisionModal?.decision === 'APPROVE' ? 'Confirm PO DOA Approval' : 'Reject Nominated PO'
        }
        subtitle={
          decisionModal ? `${decisionModal.pr.prNumber} · ${decisionModal.pr.approvalTier}` : undefined
        }
        maxWidthClass="max-w-md"
      >
        {decisionModal && (
          <form onSubmit={handleDoaDecision} className="space-y-4">
            <Field id="doa-notes" label="Approval / Rejection Notes">
              <Textarea
                id="doa-notes"
                rows={3}
                value={decisionNotes}
                onChange={(e) => setDecisionNotes(e.target.value)}
                placeholder={
                  decisionModal.decision === 'APPROVE'
                    ? 'Harga dalam pagu BoQ, terbitkan PO ke vendor.'
                    : 'Alasan penolakan / minta negosiasi harga ulang.'
                }
                required={decisionModal.decision === 'REJECT'}
              />
            </Field>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDecisionModal(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={decisionModal.decision === 'APPROVE' ? 'primary' : 'danger'}
                disabled={busyId !== null}
              >
                {decisionModal.decision === 'APPROVE' ? 'Approve & Issue PO' : 'Confirm Reject PO'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
