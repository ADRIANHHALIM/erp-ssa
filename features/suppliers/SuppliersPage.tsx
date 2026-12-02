'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Truck, Plus } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { Button, Card, PageHeader } from '@/components/ui';
import { SupplierRow, SupplierTable } from './components/SupplierTable';
import { SupplierFormModal, SupplierFormValues } from './components/SupplierFormModal';

export function SuppliersPage() {
  const { user, showToast } = useERP();
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [form, setForm] = useState<SupplierFormValues>({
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
        <SupplierTable suppliers={filtered} />
      )}

      <SupplierFormModal
        open={modalOpen}
        form={form}
        busy={busy}
        errorMsg={errorMsg}
        onClose={() => setModalOpen(false)}
        onChange={setForm}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
