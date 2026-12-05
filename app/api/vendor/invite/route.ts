import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import { sendPortalEmail } from '@/lib/mailer';
import { formatWibTimestamp } from '@/lib/worldTime';

const schema = z.object({ supplierId: z.string().uuid(), email: z.string().email().optional() });

export async function POST(request: NextRequest) {
  const auth = await requireApiSession(['PROCUREMENT', 'LEGAL', 'DIRECTOR', 'HR_ADMIN']);
  if (auth.errorResponse) return auth.errorResponse;
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Valid supplierId is required' }, { status: 400 });
  const supplier = await prisma.supplier.findUnique({ where: { id: parsed.data.supplierId } });
  if (!supplier) return NextResponse.json({ error: 'Supplier not found' }, { status: 404 });
  const email = parsed.data.email ?? supplier.email;
  if (!email) return NextResponse.json({ error: 'Supplier email is required' }, { status: 400 });
  if (await prisma.user.findUnique({ where: { email } })) return NextResponse.json({ error: 'An account already uses this email' }, { status: 409 });

  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
  const invite = await prisma.vendorInviteToken.create({ data: { token, supplierId: supplier.id, email, expiresAt } });
  const baseUrl = process.env.APP_BASE_URL?.trim() || request.nextUrl.origin;
  const registrationUrl = new URL(`/vendor/register/${token}`, baseUrl).toString();
  const emailResult = await sendPortalEmail({ relatedType: 'BOQ_PACKAGE', relatedId: invite.id, toEmail: email, subject: 'PT SSA vendor portal invitation', htmlBody: `<p>Complete your PT SSA vendor registration within 72 hours.</p><p><a href="${registrationUrl}">Register vendor account</a></p><p>Invitation created ${formatWibTimestamp(new Date())} WIB.</p>`, textBody: `Complete your PT SSA vendor registration within 72 hours: ${registrationUrl}`, sentById: auth.session.sub });
  await prisma.auditLog.create({ data: { actorId: auth.session.sub, actorRole: auth.session.role, action: 'VENDOR_INVITE_CREATED', entityType: 'VendorInviteToken', entityId: invite.id, metadata: { supplierId: supplier.id, email, expiresAt: expiresAt.toISOString(), deliveryStatus: emailResult.status, timezone: 'Asia/Jakarta' } } });
  if (!emailResult.ok) return NextResponse.json({ error: 'Invitation email could not be dispatched', inviteId: invite.id, registrationUrl }, { status: 502 });
  return NextResponse.json({ inviteId: invite.id, expiresAt: expiresAt.toISOString(), deliveryMode: emailResult.deliveryMode }, { status: 201 });
}
