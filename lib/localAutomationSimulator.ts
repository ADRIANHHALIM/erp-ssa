import type { WebhookOutbox } from '@prisma/client';
import type { N8nCallbackPayload } from './n8nCallbackProcessor';

export function simulateN8nWorkflow(outbox: WebhookOutbox): N8nCallbackPayload | null {
  const payload = (outbox.payload ?? {}) as Record<string, unknown>;
  const idempotencyKey = `sim-cb-${outbox.id}-${outbox.attempts + 1}`;

  switch (outbox.eventType) {
    case 'boq.audit_requested':
    case 'boq.approved': {
      const subtotalDirect = Number(payload.subtotalDirect ?? 0);
      const mobilizationTotal = Number(payload.mobilizationTotal ?? 0);
      const grandTotal = Number(payload.grandTotal ?? 0);
      const regionCode = String(payload.regionCode ?? 'BANTEN-CIKANDE');
      const title = String(payload.title ?? 'Structural BoQ');
      const mobRatioPct =
        subtotalDirect > 0
          ? Number(((mobilizationTotal / subtotalDirect) * 100).toFixed(2))
          : 0;

      const highMob = mobRatioPct > 12;
      const outsideBase = regionCode !== 'BANTEN-CIKANDE';
      const riskLevel = highMob ? 'HIGH' : outsideBase ? 'MEDIUM' : 'LOW';
      const finding = highMob
        ? `Mobilization ratio (${mobRatioPct}%) exceeds 12% EPC threshold for ${regionCode}. Review trailer/barge freight quote.`
        : outsideBase
        ? `Regional index applied for ${regionCode} (mobilization ${mobRatioPct}% of direct cost). Ready for Estimator review.`
        : `Workshop base pricing (${regionCode}) within standard 1.00x baseline (mobilization ${mobRatioPct}%).`;

      const items = Array.isArray(payload.items) ? payload.items : [];
      const firstItemId =
        items[0] && typeof (items[0] as Record<string, unknown>).id === 'string'
          ? String((items[0] as Record<string, unknown>).id)
          : null;

      return {
        idempotencyKey,
        outboxId: outbox.id,
        projectId: outbox.projectId,
        agentName: 'SSA BoQ Price Auditor',
        actionType: 'BOQ_PRICE_AUDIT',
        summary: `${title} (${regionCode}): ${finding}`,
        recommendation: {
          boqId: payload.boqId ?? outbox.aggregateId,
          regionCode,
          riskLevel,
          mobilizationRatioPercent: mobRatioPct,
          grandTotal,
          finding,
        },
        requiresHumanApproval: true,
        ...(outbox.eventType === 'boq.audit_requested' && firstItemId
          ? {
              domainUpdate: {
                type: 'BOQ_FLAG' as const,
                entityId: firstItemId,
                value: finding,
              },
            }
          : {}),
      };
    }

    case 'boq.division_submitted': {
      const division = String(payload.division ?? 'DIVISION');
      const divisionLabel = String(payload.divisionLabel ?? division);
      const projectCode = String(payload.projectCode ?? 'PROJECT');
      const sectionTotal = Number(payload.sectionTotal ?? 0);
      const editedCount = Number(payload.manuallyEditedCount ?? 0);

      return {
        idempotencyKey,
        outboxId: outbox.id,
        projectId: outbox.projectId,
        agentName: 'SSA BoQ Coordinator Agent',
        actionType: 'BOQ_DIVISION_SUBMITTED',
        summary: `${divisionLabel} (${projectCode}) submitted for review (${editedCount} HITL rate override line(s), Total Rp ${Math.round(sectionTotal).toLocaleString('id-ID')}).`,
        recommendation: {
          division,
          divisionLabel,
          sectionTotal,
          manuallyEditedCount: editedCount,
          submittedBy: payload.submittedBy ?? 'Division Engineer',
        },
        requiresHumanApproval: false,
      };
    }

    case 'boq.division_reminder': {
      const division = String(payload.division ?? 'DIVISION');
      const divisionLabel = String(payload.divisionLabel ?? division);
      const targetRole = String(payload.targetRole ?? 'ENG_CIVIL');
      const projectCode = String(payload.projectCode ?? 'PROJECT');

      return {
        idempotencyKey,
        outboxId: outbox.id,
        projectId: outbox.projectId,
        agentName: 'SSA Notification Dispatcher',
        actionType: 'BOQ_REMINDER_DISPATCH',
        summary: `Dispatched BoQ submission reminder to ${targetRole} (${divisionLabel}) for ${projectCode} via Portal Bell + WhatsApp/Email webhook contract.`,
        recommendation: {
          division,
          targetRole,
          projectCode,
          sentBy: payload.sentBy ?? 'HR_ADMIN',
          channel: 'in_app_and_webhook_contract',
        },
        requiresHumanApproval: false,
      };
    }

    case 'hr.leave_submitted': {
      const leaveId = String(payload.leaveRequestId ?? outbox.aggregateId);
      const employeeName = String(payload.employeeName ?? 'Site Personnel');
      const jobTitle = String(payload.jobTitle ?? 'Technician');
      const leaveType = String(payload.leaveType ?? 'ANNUAL');
      const projectCode = String(payload.projectCode ?? 'PROJECT');
      const headcount = Number(payload.activeSiteHeadcount ?? 1);

      const caution = leaveType === 'PERMIT_TO_WORK' || headcount < 2;
      const recommendationCode = caution ? 'CAUTION_REVIEW' : 'APPROVE';
      const advisory = caution
        ? `${recommendationCode}: ${leaveType} for ${employeeName} (${jobTitle}) on ${projectCode} (active headcount: ${headcount}). Verify backup coverage.`
        : `${recommendationCode}: Site ${projectCode} headcount (${headcount}) can safely cover ${leaveType} for ${employeeName}.`;

      return {
        idempotencyKey,
        outboxId: outbox.id,
        projectId: outbox.projectId,
        agentName: 'SSA HR Manpower Agent',
        actionType: 'LEAVE_COVERAGE_CHECK',
        summary: advisory,
        recommendation: {
          leaveRequestId: leaveId,
          recommendationCode,
          activeSiteHeadcount: headcount,
          leaveType,
          advisory,
        },
        requiresHumanApproval: true,
        domainUpdate: {
          type: 'LEAVE_RECOMMENDATION',
          entityId: leaveId,
          value: advisory,
        },
      };
    }

    case 'hr.payroll_dispatched': {
      const payslipId = String(payload.payslipId ?? outbox.aggregateId);
      const employeeName = String(payload.employeeName ?? 'Employee');
      const employeeNik = String(payload.employeeNik ?? '');
      const period = String(payload.period ?? '');

      return {
        idempotencyKey,
        outboxId: outbox.id,
        projectId: outbox.projectId,
        agentName: 'SSA Payroll Dispatcher',
        actionType: 'PAYSLIP_DISPATCH',
        summary: `Dispatched encrypted payslip (${period}) for ${employeeName} (${employeeNik}).`,
        recommendation: {
          payslipId,
          period,
          passwordFormat: 'DDMMYYYY',
          channel: 'local_simulator',
        },
        requiresHumanApproval: false,
        domainUpdate: {
          type: 'PAYSLIP_DISPATCHED',
          entityId: payslipId,
          value: 'SENT',
        },
      };
    }

    case 'procurement.po_issued': {
      const prNumber = String(payload.prNumber ?? outbox.aggregateId);
      const supplierName = String(payload.supplierName ?? 'Selected Vendor');
      const awardedAmount = Number(payload.awardedAmount ?? 0);
      const budgetEstimate = Number(payload.budgetEstimate ?? 0);
      const withinBudget = budgetEstimate <= 0 || awardedAmount <= budgetEstimate;

      return {
        idempotencyKey,
        outboxId: outbox.id,
        projectId: outbox.projectId,
        agentName: 'SSA Procurement Compliance Agent',
        actionType: 'PO_COMPLIANCE_CHECK',
        summary: `${prNumber} PO approved & issued to ${supplierName} (${
          withinBudget ? 'within BoQ budget ceiling' : 'above BoQ budget ceiling'
        }).`,
        recommendation: {
          prId: payload.prId ?? outbox.aggregateId,
          prNumber,
          supplierName,
          awardedAmount,
          budgetEstimate,
          approvalTier: payload.approvalTier ?? 'STANDARD_UNDER_500M',
          withinBudget,
        },
        requiresHumanApproval: true,
      };
    }

    case 'hr.attendance_hse_warning': {
      const employeeName = String(payload.employeeName ?? 'Field Worker');
      const employeeNik = String(payload.employeeNik ?? '');
      const projectCode = String(payload.projectCode ?? 'SITE');
      const certName = String(payload.hseCertName ?? 'HSE Certification');
      const certExpiry = String(payload.hseCertExpiry ?? 'Expired');

      return {
        idempotencyKey,
        outboxId: outbox.id,
        projectId: outbox.projectId,
        agentName: 'SSA HSE Compliance Agent',
        actionType: 'HSE_CERT_EXPIRED_ALERT',
        summary: `HSE Gate Alert: ${employeeName} (${employeeNik}) clocked in on ${projectCode} with expired ${certName} (${certExpiry}).`,
        recommendation: {
          attendanceLogId: payload.attendanceLogId ?? outbox.aggregateId,
          employeeId: payload.employeeId,
          employeeNik,
          certName,
          certExpiry,
          actionRequired: 'Suspend hot-work/high-risk permit until HSE recertification is uploaded.',
        },
        requiresHumanApproval: true,
      };
    }

    case 'hr.document_approved_email': {
      const docNumber = String(payload.documentNumber ?? 'HRD-DOC');
      const employeeName = String(payload.employeeName ?? 'Karyawan');
      const recipientEmail = String(payload.recipientEmail ?? '');
      const deliveryMode = String(payload.deliveryMode ?? 'SIMULATED_LOCAL');

      return {
        idempotencyKey,
        outboxId: outbox.id,
        projectId: outbox.projectId,
        agentName: 'SSA HRD Document Mailer',
        actionType: 'HR_DOCUMENT_EMAIL_DISPATCHED',
        summary: `Dokumen resmi ${docNumber} untuk ${employeeName} telah disetujui dan dikirim ke ${recipientEmail} (${deliveryMode}).`,
        recommendation: {
          leaveRequestId: payload.leaveRequestId ?? outbox.aggregateId,
          documentNumber: docNumber,
          recipientEmail,
          deliveryMode,
        },
        requiresHumanApproval: false,
      };
    }

    default:
      return null;
  }
}
