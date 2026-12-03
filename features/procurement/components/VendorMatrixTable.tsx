'use client';

import React from 'react';
import { Award, CheckCircle2 } from 'lucide-react';
import { formatIdr } from '@/lib/format';
import { Badge, Button, Table, TableContainer, Td, Th, Thead } from '@/components/ui';
import type { PurchaseRequestRow } from '../types';

interface VendorMatrixTableProps {
  pr: PurchaseRequestRow;
  canSubmitWinner: boolean;
  busyId: string | null;
  onSubmitWinner: (prId: string, quoteId: string) => void;
}

export function VendorMatrixTable({
  pr,
  canSubmitWinner,
  busyId,
  onSubmitWinner,
}: VendorMatrixTableProps) {
  if (pr.vendorQuotes.length === 0) {
    return (
      <div className="p-6 text-sm text-[var(--ssa-ink-muted)]">
        No vendor quotations submitted yet. Add quotes from qualified EPC suppliers to compare bids.
      </div>
    );
  }

  const lowestAmount = Math.min(...pr.vendorQuotes.map((q) => q.quotedAmount));
  const canBidOrRebid = pr.status === 'OPEN_BIDDING' || pr.status === 'REJECTED';

  return (
    <div className="space-y-2">
      {pr.boqHeader && (
        <div className="px-4 py-2 bg-[var(--ssa-canvas)] border-b border-[var(--ssa-border)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <span className="text-[var(--ssa-ink-muted)]">
            Pagu BoQ ({pr.boqHeader.title} v{pr.boqHeader.version}):{' '}
            <strong className="text-[var(--ssa-ink)] tabular-nums">
              {formatIdr(pr.boqHeader.grandTotal)}
            </strong>
          </span>
          <span className="text-[var(--ssa-ink-muted)]">
            Alokasi PR Ini:{' '}
            <strong className="text-[var(--ssa-ink)] tabular-nums">
              {formatIdr(pr.totalEstimate)}
            </strong>
          </span>
        </div>
      )}
      <TableContainer label={`Vendor Quotes for ${pr.prNumber}`} className="border-0 rounded-none">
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
              pr.totalEstimate > 0 ? ((variance / pr.totalEstimate) * 100).toFixed(1) : '0.0';
            const isLowest = q.quotedAmount === lowestAmount;
            const rowDoaLabel = q.quotedAmount >= 500_000_000 ? '>= Rp 500 Jt' : '< Rp 500 Jt';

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
                    <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5">{q.notes}</p>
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
                      onClick={() => onSubmitWinner(pr.id, q.id)}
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
    </div>
  );
}
