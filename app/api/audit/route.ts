import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireApiSession } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const auth = await requireApiSession(['HR_ADMIN', 'DIRECTOR', 'ESTIMATOR']);
  if (auth.errorResponse) return auth.errorResponse;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get('projectId');
  const whereProject = projectId ? { projectId } : undefined;
  const isPrivileged = auth.session.role === 'HR_ADMIN' || auth.session.role === 'DIRECTOR';

  const [aiTasks, outboxEvents, auditLogs, emailLogs] = await Promise.all([
    prisma.aiApprovalTask.findMany({
      where: whereProject,
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        project: { select: { code: true, name: true } },
        reviewedBy: { select: { fullName: true, role: true } },
      },
    }),
    prisma.webhookOutbox.findMany({
      where: whereProject,
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        project: { select: { code: true } },
      },
    }),
    prisma.auditLog.findMany({
      where: whereProject,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        project: { select: { code: true } },
        actor: { select: { fullName: true } },
      },
    }),
    prisma.emailDispatchLog.findMany({
      where: {
        ...(whereProject ?? {}),
        ...(!isPrivileged
          ? {
              OR: [
                { toEmail: auth.session.email },
                { sentById: auth.session.sub },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: {
        sentBy: { select: { fullName: true, role: true } },
      },
    }),
  ]);

  const automationMode = process.env.AUTOMATION_MODE === 'n8n' ? 'n8n' : 'local_simulator';

  return NextResponse.json({
    automationMode,
    aiTasks,
    outboxEvents,
    auditLogs,
    emailLogs,
  });
}
