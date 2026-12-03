'use client';

import React from 'react';
import { Plus } from 'lucide-react';
import type { BoqDivision } from '@prisma/client';
import { Button, Field, Input, Select } from '@/components/ui';
import { BOQ_DIVISION_MAP } from '@/lib/businessModules';
import type { CatalogItem } from '../types';

interface BoqItemFormProps {
  division: BoqDivision;
  addMode: 'catalog' | 'custom';
  addCatalogId: string;
  addCustomName: string;
  addCustomUnit: string;
  addQty: string;
  addMatRate: string;
  addLabRate: string;
  addEqRate?: string;
  catalogDropdownPool: CatalogItem[];
  busyAction: string | null;
  onSwitchToCatalog: () => void;
  onSwitchToCustom: () => void;
  onCatalogChange: (catalogId: string) => void;
  onCustomNameChange: (val: string) => void;
  onCustomUnitChange: (val: string) => void;
  onQtyChange: (val: string) => void;
  onMatRateChange: (val: string) => void;
  onLabRateChange: (val: string) => void;
  onEqRateChange?: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function BoqItemForm({
  division,
  addMode,
  addCatalogId,
  addCustomName,
  addCustomUnit,
  addQty,
  addMatRate,
  addLabRate,
  addEqRate = '0',
  catalogDropdownPool,
  busyAction,
  onSwitchToCatalog,
  onSwitchToCustom,
  onCatalogChange,
  onCustomNameChange,
  onCustomUnitChange,
  onQtyChange,
  onMatRateChange,
  onLabRateChange,
  onEqRateChange,
  onSubmit,
}: BoqItemFormProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="p-5 bg-[var(--ssa-amber-soft)] border-t border-[var(--ssa-border)] space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-mono font-bold uppercase text-[var(--ssa-ink)]">
          Tambah Item Pekerjaan : {BOQ_DIVISION_MAP[division].shortLabel}
        </span>
        <div className="inline-flex rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] p-0.5">
          <button
            type="button"
            onClick={onSwitchToCatalog}
            className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
              addMode === 'catalog'
                ? 'bg-[var(--ssa-amber)] text-[var(--ssa-ink)]'
                : 'text-[var(--ssa-ink-muted)] hover:text-[var(--ssa-ink)]'
            }`}
          >
            Katalog Regional
          </button>
          <button
            type="button"
            onClick={onSwitchToCustom}
            className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
              addMode === 'custom'
                ? 'bg-[var(--ssa-amber)] text-[var(--ssa-ink)]'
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
            <Field id="add-catalog-select" label="Material / Pekerjaan (Pre-fill Regional Rate)">
              <Select
                id="add-catalog-select"
                value={addCatalogId}
                onChange={(e) => onCatalogChange(e.target.value)}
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
                  onChange={(e) => onCustomNameChange(e.target.value)}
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
                  onChange={(e) => onCustomUnitChange(e.target.value)}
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
              onChange={(e) => onQtyChange(e.target.value)}
              className="font-mono tabular-nums"
              required
            />
          </Field>
        </div>

        <div className="md:col-span-3">
          <Field id="add-mat-rate" label="Material (Rp)">
            <Input
              id="add-mat-rate"
              type="number"
              min="0"
              step="100"
              value={addMatRate}
              onChange={(e) => onMatRateChange(e.target.value)}
              className="font-mono tabular-nums"
              required
            />
          </Field>
        </div>

        <div className="md:col-span-3">
          <Field id="add-lab-rate" label="Upah (Rp)">
            <Input
              id="add-lab-rate"
              type="number"
              min="0"
              step="100"
              value={addLabRate}
              onChange={(e) => onLabRateChange(e.target.value)}
              className="font-mono tabular-nums"
              required
            />
          </Field>
        </div>

        <div className="md:col-span-3">
          <Field id="add-eq-rate" label="Equipment (Rp)">
            <Input
              id="add-eq-rate"
              type="number"
              min="0"
              step="100"
              value={addEqRate}
              onChange={(e) => onEqRateChange?.(e.target.value)}
              className="font-mono tabular-nums"
              required
            />
          </Field>
        </div>

        <div className="md:col-span-3">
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
  );
}
