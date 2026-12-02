'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Truck, Plus, Star } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Table,
  TableContainer,
  Td,
  Th,
  Thead,
} from '@/components/ui';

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
    const timer = setTimeout(() => {
      void loadSuppliers();
    }, 0);
    return () => clearTimeout(timer);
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
      <PageHeader
        kicker="Vendor Qualification & Master Registry"
        title="EPC Suppliers & Subcontractors"
        icon={<Truck size={18} />}
        actions={
          canCreate && (
            <Button
              variant="primary"
              onClick={() => {
                setErrorMsg(null);
                setForm((prev) => ({
                  ...prev,
                  code: `SUP-SSA-00${suppliers.length + 1}`,
                }));
                setModalOpen(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Register Supplier</span>
            </Button>
          )
        }
      />

      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
          <Button
            key={cat}
            variant={categoryFilter === cat ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setCategoryFilter(cat)}
            className="min-h-[44px]"
          >
            {cat}
          </Button>
        ))}
      </div>

      {loading ? (
        <Card className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
          Loading suppliers...
        </Card>
      ) : (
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
              {filtered.map((sup) => (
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
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register EPC Supplier"
        maxWidthClass="max-w-md"
      >
        {errorMsg && (
          <Alert variant="danger" className="mb-4">
            {errorMsg}
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="sup-code" label="Code">
              <Input
                id="sup-code"
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="font-mono"
                required
              />
            </Field>
            <Field id="sup-category" label="Category">
              <Input
                id="sup-category"
                type="text"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                required
              />
            </Field>
          </div>

          <Field id="sup-name" label="Company Name">
            <Input
              id="sup-name"
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="sup-npwp" label="NPWP">
              <Input
                id="sup-npwp"
                type="text"
                value={form.npwp}
                onChange={(e) => setForm({ ...form, npwp: e.target.value })}
                className="font-mono"
              />
            </Field>
            <Field id="sup-terms" label="Payment Terms">
              <Input
                id="sup-terms"
                type="text"
                value={form.paymentTerms}
                onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="sup-email" label="Email">
              <Input
                id="sup-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
            <Field id="sup-phone" label="Phone">
              <Input
                id="sup-phone"
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </Field>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busy}>
              {busy ? 'Saving...' : 'Save Supplier'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
