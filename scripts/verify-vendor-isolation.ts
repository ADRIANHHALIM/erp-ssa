import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import prisma from '../lib/prisma';
import { SESSION_COOKIE_NAME, signSessionToken } from '../lib/auth';

const origin = process.env.VENDOR_VERIFY_ORIGIN?.replace(/\/$/, '') ?? 'http://localhost:3000';
const internalPaths = ['/api/tenders', '/api/procurement/inquiries', '/api/boq', '/api/payroll', '/api/finance/my-summary'];

async function verifyInternalApiGuards(token: string) {
  for (const path of internalPaths) {
    const response = await fetch(`${origin}${path}`, { headers: { Cookie: `${SESSION_COOKIE_NAME}=${token}` }, cache: 'no-store' });
    assert.equal(response.status, 403, `${path} should reject VENDOR sessions (got ${response.status})`);
  }
}

async function verifyDatabaseBoundaries() {
  const suppliers = await prisma.supplier.findMany({ take: 2, orderBy: { code: 'asc' }, select: { id: true } });
  if (suppliers.length < 2) throw new Error('Verification needs at least two suppliers in the local database.');
  const [organization, inquiries] = await Promise.all([
    prisma.organization.findFirst({ select: { id: true } }),
    prisma.tenderInquiry.findMany({ take: 5, include: { invites: true, submissions: true } }),
  ]);
  if (!organization) throw new Error('Verification needs a seeded organization.');
  const supplierId = suppliers[0].id;
  const otherSupplierId = suppliers[1].id;
  const user = await prisma.user.findFirst({ where: { role: 'VENDOR', supplierId }, select: { id: true, email: true, fullName: true, organizationId: true } });
  const vendorUser = user ?? await prisma.user.create({ data: { organizationId: organization.id, email: `vendor-isolation-${randomUUID()}@example.invalid`, passwordHash: 'verification-only-not-for-login', fullName: 'Vendor Isolation Verification', role: 'VENDOR', supplierId } });
  const token = await signSessionToken({ sub: vendorUser.id, email: vendorUser.email, fullName: vendorUser.fullName, role: 'VENDOR', organizationId: vendorUser.organizationId, supplierId });
  await verifyInternalApiGuards(token);

  const crossRfq = inquiries.find((inquiry) => inquiry.invites.some((invite) => invite.supplierId === otherSupplierId) && !inquiry.invites.some((invite) => invite.supplierId === supplierId));
  if (crossRfq) {
    const response = await fetch(`${origin}/api/vendor/rfqs/${crossRfq.id}`, { headers: { Cookie: `${SESSION_COOKIE_NAME}=${token}` }, cache: 'no-store' });
    assert.equal(response.status, 404, 'A different supplier RFQ must be hidden');
  }
  const rfqListResponse = await fetch(`${origin}/api/vendor/rfqs`, { headers: { Cookie: `${SESSION_COOKIE_NAME}=${token}` }, cache: 'no-store' });
  const rfqs = await rfqListResponse.json() as { rfqs: Array<{ id: string }> };
  if (crossRfq) assert.ok(!rfqs.rfqs.some((rfq) => rfq.id === crossRfq.id), 'Cross-tenant RFQ must not appear in the list');

  const sealed = inquiries.find((inquiry) => inquiry.submissions.some((submission) => submission.isSealed));
  if (sealed) {
    const cbe = await fetch(`${origin}/api/procurement/inquiries/${sealed.id}/cbe`, { headers: { Cookie: `${SESSION_COOKIE_NAME}=${token}` }, cache: 'no-store' });
    assert.equal(cbe.status, 403, 'Vendor must not access internal CBE');
  }

  const eligibleInquiries = await prisma.vendorBidSubmission.groupBy({ by: ['inquiryId'], where: { tbeStatus: 'PASSED' }, _count: { supplierId: true } });
  const underMinimum = eligibleInquiries.find((group) => group._count.supplierId < 3);
  if (underMinimum) {
    const round = await prisma.negotiationRound.findFirst({ where: { inquiryId: underMinimum.inquiryId, mode: 'RANK_ONLY_BAFO' } });
    if (round) {
      const response = await fetch(`${origin}/api/vendor/bafo`, { headers: { Cookie: `${SESSION_COOKIE_NAME}=${token}` }, cache: 'no-store' });
      const payload = await response.json() as { rounds: Array<{ id: string; anonymousRank?: string }> };
      assert.ok(!payload.rounds.some((item) => item.id === round.id), 'Rank-only BAFO below three eligible vendors must be hidden');
    }
  }
  const rankResponse = await fetch(`${origin}/api/vendor/bafo`, { headers: { Cookie: `${SESSION_COOKIE_NAME}=${token}` }, cache: 'no-store' });
  const rankPayload = await rankResponse.json() as { rounds: Array<Record<string, unknown>> };
  for (const round of rankPayload.rounds.filter((item) => item.mode === 'RANK_ONLY_BAFO')) {
    assert.deepEqual(Object.keys(round).sort(), ['anonymousRank', 'deadline', 'id', 'inquiryId', 'messages', 'mode', 'response', 'roundNumber', 'status'].sort(), 'Rank-only response must contain no competitor or amount fields');
    assert.match(String(round.anonymousRank), /^Peringkat #\d+ dari \d+ peserta$/);
  }
  console.log('Vendor isolation checks passed for internal API guards, supplier-scoped RFQs, sealed CBE access, and rank-only response shape.');
}

async function main() {
  try {
    await verifyDatabaseBoundaries();
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
