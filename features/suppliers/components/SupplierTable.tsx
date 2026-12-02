'use client';

import React from 'react';
import { Star } from 'lucide-react';
import { Table, TableContainer, Td, Th, Thead } from '@/components/ui';

export interface SupplierRow {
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

interface SupplierTableProps {
  suppliers: SupplierRow[];
}

export function SupplierTable({ suppliers }: SupplierTableProps) {
  return (
    <TableContainer label="EPC Suppliers Registry">
      <Table>
        <Thead>
          <tr>
            <Th>Code</Th>
            <Th>Supplier Name</Th>
            <Th>Category</Th>
            <Th>NPWP</Th>
            <Th>Payment Terms</Th>
            <Th numeric>Rating</Th>
          </tr>
        </Thead>
        <tbody className="divide-y divide-[var(--ssa-border)]">
          {suppliers.map((sup) => (
            <tr key={sup.id} className="hover:bg-[var(--ssa-amber-soft)]/50">
              <Td className="font-mono text-xs font-semibold text-[var(--ssa-ink)]">
                {sup.code}
              </Td>
              <Td>
                <span className="font-semibold text-[var(--ssa-ink)] block">{sup.name}</span>
                <span className="text-xs text-[var(--ssa-ink-muted)]">
                  {sup.email ?? '-'} {sup.phone ? `· ${sup.phone}` : ''}
                </span>
              </Td>
              <Td className="text-xs text-[var(--ssa-ink)]">{sup.category}</Td>
              <Td className="font-mono text-xs text-[var(--ssa-ink-muted)] tabular-nums">
                {sup.npwp ?? '-'}
              </Td>
              <Td className="font-mono text-xs text-[var(--ssa-ink)]">
                {sup.paymentTerms ?? 'NET 30'}
              </Td>
              <Td numeric>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--ssa-ink)]">
                  <Star
                    size={13}
                    className="text-[var(--ssa-orange-text)] fill-[var(--ssa-amber)]"
                    aria-hidden="true"
                  />
                  {sup.rating.toFixed(1)}
                </span>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableContainer>
  );
}
