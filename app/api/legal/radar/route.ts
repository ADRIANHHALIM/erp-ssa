import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

function bucket(date: Date, now: Date) { const days = Math.ceil((date.getTime() - now.getTime()) / 86400000); if (days < 0) return 'EXPIRED'; if (days <= 7) return 'H-7'; if (days <= 14) return 'H-14'; if (days <= 30) return 'H-30'; return 'ACTIVE'; }
export async function GET() {
  const auth = await requireApiSession(['LEGAL', 'DIRECTOR', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;
  const now = new Date();
  const [guarantees, suppliers, employees] = await Promise.all([prisma.bankGuarantee.findMany({ orderBy: { expiryDate: 'asc' } }), prisma.supplier.findMany({ select: { id: true, code: true, name: true, legalDocsJson: true } }), prisma.employee.findMany({ where: { contractExpiry: { not: null } }, select: { id: true, fullName: true, contractType: true, contractExpiry: true, assignedProject: { select: { code: true, name: true } } } })]);
  const vendorDocs = suppliers.flatMap((supplier) => { const docs = supplier.legalDocsJson && typeof supplier.legalDocsJson === 'object' && !Array.isArray(supplier.legalDocsJson) ? supplier.legalDocsJson as Record<string, unknown> : {}; return Object.entries(docs).flatMap(([type, value]) => { if (!value || typeof value !== 'object' || Array.isArray(value)) return []; const expiresAt = (value as Record<string, unknown>).expiresAt; if (typeof expiresAt !== 'string' || Number.isNaN(Date.parse(expiresAt))) return []; const expiry = new Date(expiresAt); return [{ supplierId: supplier.id, supplierCode: supplier.code, supplierName: supplier.name, documentType: type, expiryDate: expiry.toISOString(), bucket: bucket(expiry, now) }]; }); });
  return NextResponse.json({ asOfWib: now.toISOString(), guarantees: guarantees.map((item) => ({ ...item, bucket: bucket(item.expiryDate, now) })), vendorDocuments: vendorDocs, pkwt: employees.map((employee) => ({ ...employee, bucket: bucket(employee.contractExpiry!, now) })) });
}
