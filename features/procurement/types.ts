export interface SupplierRef {
  id: string;
  code: string;
  name: string;
  category: string;
  paymentTerms: string | null;
  rating: number;
}

export interface VendorQuoteRow {
  id: string;
  prId: string;
  supplierId: string;
  quotedAmount: number;
  leadTimeDays: number;
  notes: string | null;
  isSelected: boolean;
  supplier: SupplierRef;
}

export interface PurchaseRequestRow {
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
  boqHeader: {
    id: string;
    title: string;
    version: number;
    grandTotal: number;
    grandTotalWithTax?: number;
  } | null;
  vendorQuotes: VendorQuoteRow[];
}

export const PR_STATUS_VARIANT: Record<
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
