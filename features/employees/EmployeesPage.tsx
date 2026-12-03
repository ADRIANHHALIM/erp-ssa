'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Calendar, Plus, Users } from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { Alert, Button, Card, PageHeader, Tabs } from '@/components/ui';
import type { EmployeeFormValues, EmployeeRow, LeaveFormValues, LeaveRow } from './types';
import { ManpowerHseTab } from './components/ManpowerHseTab';
import { HrDocumentsTab } from './components/HrDocumentsTab';
import { DocumentReviewModal } from './components/DocumentReviewModal';
import { EmailPreviewModal } from './components/EmailPreviewModal';
import { EmployeeFormModal } from './components/EmployeeFormModal';
import { DocumentSubmitModal } from './components/DocumentSubmitModal';

export function EmployeesPage() {
  const { user, projects, activeProjectId, activeProject, showToast } = useERP();
  const [activeTab, setActiveTab] = useState<'manpower' | 'leaves'>('manpower');
  const [filterByProject, setFilterByProject] = useState(false);
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [empForm, setEmpForm] = useState<EmployeeFormValues>({
    nik: '',
    fullName: '',
    division: 'Fabrication & Erection',
    jobTitle: '',
    assignedProjectId: '',
    baseSalary: '9500000',
    birthDate: '1994-05-15',
    hseCertName: '',
    hseCertExpiry: '',
  });

  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState<LeaveFormValues>({
    employeeId: '',
    projectId: '',
    leaveType: 'PERMIT_TO_WORK',
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
    reason: '',
    recipientEmail: '',
  });
  const [reviewTarget, setReviewTarget] = useState<{
    leave: LeaveRow;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewEmail, setReviewEmail] = useState('');
  const [previewLeave, setPreviewLeave] = useState<LeaveRow | null>(null);
  const [pdfPreviewLeave, setPdfPreviewLeave] = useState<LeaveRow | null>(null);

  const isHrAdmin = user?.role === 'HR_ADMIN';
  const canApproveLeaves = user?.role === 'HR_ADMIN' || user?.role === 'DIRECTOR';

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const q =
        filterByProject && activeProjectId
          ? `?projectId=${encodeURIComponent(activeProjectId)}`
          : '';
      const [empRes, leaveRes] = await Promise.all([
        fetch(`/api/hr/employees${q}`, { credentials: 'include' }),
        fetch(`/api/hr/leaves${q}`, { credentials: 'include' }),
      ]);

      if (empRes.ok) {
        const d = await empRes.json();
        setEmployees(d.employees ?? []);
      }
      if (leaveRes.ok) {
        const l = await leaveRes.json();
        const loadedLeaves: LeaveRow[] = l.leaves ?? [];
        setLeaves(loadedLeaves);

        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const tabParam = params.get('tab');
          const docIdParam = params.get('docId');
          if (tabParam === 'leaves' || docIdParam) {
            setActiveTab('leaves');
          }
          if (docIdParam) {
            const matched = loadedLeaves.find((item) => item.id === docIdParam);
            if (matched) {
              setPdfPreviewLeave(matched);
            }
          }
        }
      }
    } catch {
      setErrorMsg('Failed to load HR & HSE records.');
    } finally {
      setLoading(false);
    }
  }, [activeProjectId, filterByProject]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleResetFace = async (employeeId: string) => {
    setBusyId(employeeId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/hr/employees/${employeeId}/reset-face`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(body.error ?? 'Gagal mereset biometrik wajah.');
        return;
      }
      showToast('Biometrik wajah direset; karyawan dapat enroll ulang pada check-in berikutnya.');
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('emp-create');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/hr/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...empForm,
          baseSalary: Number(empForm.baseSalary),
          assignedProjectId: empForm.assignedProjectId || activeProjectId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to add employee');
        return;
      }
      setEmpModalOpen(false);
      showToast(`Registered ${empForm.fullName}`);
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('leave-create');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/hr/leaves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...leaveForm,
          employeeId: leaveForm.employeeId || undefined,
          projectId: leaveForm.projectId || activeProjectId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to submit leave/PTW request');
        return;
      }
      setLeaveModalOpen(false);
      setLeaveForm((p) => ({ ...p, reason: '' }));
      showToast('Dokumen HRD diajukan & dikirim ke antrean n8n Manpower AI');
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setBusyId(reviewTarget.leave.id);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/hr/leaves/${reviewTarget.leave.id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          decision: reviewTarget.decision,
          reviewNotes: reviewNotes.trim() || undefined,
          recipientEmail: reviewEmail.trim() || undefined,
          sendEmail: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal memproses persetujuan dokumen');
        return;
      }
      const modeLabel = data.emailResult?.deliveryMode ?? 'LOGGED';
      showToast(`Dokumen ${reviewTarget.decision.toLowerCase()} & email diproses (${modeLabel})`);
      setReviewTarget(null);
      setReviewNotes('');
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  const handleResendEmail = async (lv: LeaveRow) => {
    setBusyId(`resend-${lv.id}`);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/hr/leaves/${lv.id}/resend-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          ...(lv.recipientEmail ? { toEmail: lv.recipientEmail } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal mengirim ulang email dokumen');
        return;
      }
      showToast(
        `Email dikirim ulang ke ${data.emailResult?.actualRecipient ?? lv.recipientEmail ?? 'karyawan'}`
      );
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="HR Command Center · Manpower, HSE & Leave"
        title="Employees, HSE Certs & Leave Approvals"
        icon={<Users size={18} />}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFilterByProject((p) => !p)}
              className="min-h-[44px]"
            >
              {filterByProject ? `Project: ${activeProject?.code ?? ''}` : 'All Projects'}
            </Button>

            {activeTab === 'manpower' && isHrAdmin && (
              <Button
                variant="primary"
                onClick={() => {
                  setEmpForm((p) => ({
                    ...p,
                    nik: `SSA-2026-0${employees.length + 10}`,
                    assignedProjectId: activeProjectId,
                  }));
                  setEmpModalOpen(true);
                }}
              >
                <Plus size={16} aria-hidden="true" />
                <span>Add Employee</span>
              </Button>
            )}

            {activeTab === 'leaves' && (
              <Button
                variant="primary"
                onClick={() => {
                  const firstEmp = employees[0];
                  setLeaveForm((p) => ({
                    ...p,
                    employeeId: firstEmp?.id ?? '',
                    projectId: activeProjectId,
                    recipientEmail: firstEmp?.email ?? '',
                  }));
                  setLeaveModalOpen(true);
                }}
              >
                <Calendar size={16} aria-hidden="true" />
                <span>Ajukan Dokumen / PTW</span>
              </Button>
            )}
          </>
        }
      />

      <Tabs
        ariaLabel="HR sections"
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'manpower', label: `Manpower & HSE Registry (${employees.length})` },
          { id: 'leaves', label: `Leave & Permit-to-Work (${leaves.length})` },
        ]}
      />

      {errorMsg && <Alert variant="danger">{errorMsg}</Alert>}

      {loading ? (
        <Card className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
          Loading HR &amp; HSE records...
        </Card>
      ) : activeTab === 'manpower' ? (
        <ManpowerHseTab
          employees={employees}
          isHrAdmin={isHrAdmin}
          onResetFace={handleResetFace}
        />
      ) : (
        <HrDocumentsTab
          leaves={leaves}
          canApproveLeaves={canApproveLeaves}
          busyId={busyId}
          onOpenReview={(lv, decision) => {
            setReviewTarget({ leave: lv, decision });
            setReviewNotes('');
            setReviewEmail(lv.recipientEmail ?? lv.employee.email ?? '');
          }}
          onPreviewPdf={setPdfPreviewLeave}
          onPreviewEmail={setPreviewLeave}
          onResendEmail={handleResendEmail}
        />
      )}

      <EmployeeFormModal
        open={empModalOpen}
        form={empForm}
        projects={projects}
        busy={busyId === 'emp-create'}
        onClose={() => setEmpModalOpen(false)}
        onChange={setEmpForm}
        onSubmit={handleCreateEmployee}
      />

      <DocumentSubmitModal
        open={leaveModalOpen}
        isHrAdmin={isHrAdmin}
        employees={employees}
        projects={projects}
        form={leaveForm}
        busy={busyId === 'leave-create'}
        onClose={() => setLeaveModalOpen(false)}
        onChange={setLeaveForm}
        onSubmit={handleSubmitLeave}
      />

      <DocumentReviewModal
        reviewTarget={reviewTarget}
        reviewEmail={reviewEmail}
        reviewNotes={reviewNotes}
        busy={busyId === reviewTarget?.leave.id}
        onClose={() => setReviewTarget(null)}
        onEmailChange={setReviewEmail}
        onNotesChange={setReviewNotes}
        onSubmit={handleConfirmReview}
      />

      <EmailPreviewModal
        previewLeave={previewLeave}
        pdfPreviewLeave={pdfPreviewLeave}
        onCloseEmailPreview={() => setPreviewLeave(null)}
        onClosePdfPreview={() => setPdfPreviewLeave(null)}
      />
    </div>
  );
}
