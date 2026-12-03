import type { BoqDivision, DivisionSubmissionStatus } from '@prisma/client';

export interface CatalogItem {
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

export interface BoqItemRow {
  id: string;
  sectionId: string | null;
  lineNo: number;
  catalogId: string | null;
  itemName: string;
  unit: string;
  quantity: number;
  materialUnitRate: number;
  laborUnitRate: number;
  equipmentUnitRate: number;
  equipmentTotal: number;
  defaultMaterialRate: number;
  defaultLaborRate: number;
  isManuallyEdited: boolean;
  overrideReason: string | null;
  unitRateApplied: number;
  totalCost: number;
  procuredQuantity: number;
  weightTon: number;
  aiFlag: string | null;
  notes: string | null;
  catalog: CatalogItem | null;
}

export interface BoqSectionRecord {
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

export interface BoqRecord {
  id: string;
  projectId: string;
  version: number;
  title: string;
  status: 'DRAFT' | 'AI_AUDITED' | 'APPROVED' | 'CONVERTED_TO_PR';
  regionId: string;
  subtotalDirect: number;
  mobilizationTotal: number;
  grandTotal: number;
  ohpPercent: number;
  contingencyPercent: number;
  ppnPercent: number;
  directCostTotal: number;
  indirectCostTotal: number;
  equipmentTotal: number;
  grandTotalWithTax: number;
  rabSummary: BoqRabSummary;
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

export interface BoqRabSummary {
  directCostTotal: number;
  indirectCostTotal: number;
  equipmentTotal: number;
  subtotalMaterial: number;
  subtotalLabor: number;
  mobilizationTotal: number;
  subtotalBeforeOverhead: number;
  ohpPercent: number;
  ohpAmount: number;
  contingencyPercent: number;
  contingencyAmount: number;
  dppTotal: number;
  ppnPercent: number;
  ppnAmount: number;
  grandTotalWithTax: number;
}

export interface BoqRevisionSnapshotItem {
  id: string;
  lineNo: number;
  itemName: string;
  unit: string;
  quantity: number;
  materialUnitRate: number;
  laborUnitRate: number;
  equipmentUnitRate: number;
  unitRateApplied: number;
  totalCost: number;
}

export interface BoqRevisionSnapshotRecord {
  id: string;
  boqId: string;
  sectionId: string | null;
  division: BoqDivision | null;
  revisionNumber: number;
  label: string;
  totalBefore: number;
  totalAfter: number;
  reviewNotes: string | null;
  createdAt: string;
  createdBy: { id: string; fullName: string; role: string } | null;
  snapshotItems: BoqRevisionSnapshotItem[];
}

export interface BpsSyncRegionDelta {
  code: string;
  name: string;
  ikkValue: number;
  previousMaterialIndex: number;
  newMaterialIndex: number;
  deltaPercent: number;
}

export interface BpsSyncBannerState {
  source: 'BPS_LIVE_API' | 'BPS_SNAPSHOT_FALLBACK';
  referenceYear: string;
  fallbackReason?: string;
  syncedAt: string;
  affectedBoqCount: number;
  updatedAutoItemsCount: number;
  preservedOverrideItemsCount: number;
  updates: BpsSyncRegionDelta[];
}

export const BOQ_STATUS_VARIANT: Record<
  BoqRecord['status'],
  'neutral' | 'warning' | 'success' | 'olive'
> = {
  DRAFT: 'neutral',
  AI_AUDITED: 'warning',
  APPROVED: 'success',
  CONVERTED_TO_PR: 'olive',
};

export const SECTION_STATUS_VARIANT: Record<
  DivisionSubmissionStatus,
  'neutral' | 'warning' | 'lemon' | 'danger' | 'success'
> = {
  NOT_STARTED: 'neutral',
  DRAFT: 'warning',
  SUBMITTED: 'lemon',
  REVISION_REQUESTED: 'danger',
  APPROVED: 'success',
};
