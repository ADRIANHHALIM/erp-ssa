import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';
import {
  buildHrDocumentPdf,
  formatHrDocumentNumber,
  HrDocumentType,
} from '@/lib/hrDocumentPdf';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession();
  if (auth.errorResponse) return auth.errorResponse;

  const inline = new URL(request.url).searchParams.get('inline') === '1';
  const { id } = await context.params;
  const leave = await prisma.leaveRequest.findUnique({
    where: { id },
    include: {
      employee: true,
      project: true,
      reviewedBy: { select: { fullName: true, role: true } },
    },
  });

  if (!leave) {
    return NextResponse.json({ error: 'HR document not found' }, { status: 404 });
  }

  const isPrivileged = auth.session.role === 'HR_ADMIN' || auth.session.role === 'DIRECTOR';
  if (!isPrivileged && leave.employee.userId !== auth.session.sub) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const documentNumber =
    leave.documentNumber ??
    formatHrDocumentNumber(
      leave.leaveType as HrDocumentType,
      leave.id,
      leave.reviewedAt ?? leave.createdAt
    );

  const pdfBuffer = buildHrDocumentPdf({
    id: leave.id,
    documentNumber,
    leaveType: leave.leaveType as HrDocumentType,
    status: leave.status,
    employeeName: leave.employee.fullName,
    employeeNik: leave.employee.nik,
    division: leave.employee.division,
    jobTitle: leave.employee.jobTitle,
    projectCode: leave.project.code,
    projectName: leave.project.name,
    siteAddress: leave.project.siteAddress,
    startDate: leave.startDate.toISOString(),
    endDate: leave.endDate.toISOString(),
    reason: leave.reason,
    aiRecommendation: leave.aiRecommendation,
    reviewNotes: leave.reviewNotes,
    approverName: leave.reviewedBy?.fullName ?? null,
    approverRole: leave.reviewedBy?.role ?? null,
    reviewedAt: leave.reviewedAt ? leave.reviewedAt.toISOString() : null,
    verificationCode: leave.verificationCode,
  });

  const safeFilename = `${documentNumber.replace(/[^a-zA-Z0-9_-]/g, '-')}.pdf`;

  const disposition = inline ? 'inline' : 'attachment';

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${disposition}; filename="${safeFilename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
