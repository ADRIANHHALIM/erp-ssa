'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Plus,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Calendar,
  Cpu,
  Mail,
  FileDown,
  Eye,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { formatIdr } from '@/lib/format';
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Table,
  TableContainer,
  Tabs,
  Td,
  Textarea,
  Th,
  Thead,
} from '@/components/ui';

interface EmployeeRow {
  id: string;
  nik: string;
  fullName: string;
  division: string;
  jobTitle: string;
  assignedProjectId: string | null;
  baseSalary: number;
  email: string | null;
  hseCertName: string | null;
  hseCertExpiry: string | null;
  hseStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NONE';
  assignedProject: { id: string; code: string; name: string } | null;
}

type LeaveTypeOption =
  | 'ANNUAL'
  | 'SICK'
  | 'PERMIT_TO_WORK'
  | 'SITE_ASSIGNMENT'
  | 'HSE_CLEARANCE';

interface LeaveRow {
  id: string;
  leaveType: LeaveTypeOption;
  startDate: string;
  endDate: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  aiRecommendation: string | null;
  documentNumber: string | null;
  recipientEmail: string | null;
  verificationCode: string | null;
  reviewNotes: string | null;
  emailStatus: string;
  emailSentAt: string | null;
  employee: { id: string; nik: string; fullName: string; jobTitle: string; email: string | null };
  project: { id: string; code: string; name: string };
}

const HSE_VARIANT: Record<EmployeeRow['hseStatus'], 'success' | 'warning' | 'danger' | 'neutral'> = {
  VALID: 'success',
  EXPIRING_SOON: 'warning',
  EXPIRED: 'danger',
  NONE: 'neutral',
};

const LEAVE_VARIANT: Record<LeaveRow['status'], 'warning' | 'success' | 'danger'> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
};

export default function EmployeesPage() {
  const { user, projects, activeProjectId, activeProject, showToast } = useERP();
  const [activeTab, setActiveTab] = useState<'manpower' | 'leaves'>('manpower');
  const [filterByProject, setFilterByProject] = useState(false);
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [empForm, setEmpForm] = useState({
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
  const [leaveForm, setLeaveForm] = useState({
    employeeId: '',
    projectId: '',
    leaveType: 'PERMIT_TO_WORK' as LeaveTypeOption,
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
          assignedProjectId: empForm.assignedProjectId || null,
          baseSalary: Number(empForm.baseSalary),
          hseCertExpiry: empForm.hseCertExpiry || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to register employee');
        return;
      }
      setEmpModalOpen(false);
      showToast(`Registered ${data.employee.nik} : ${data.employee.fullName}`);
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
      showToast(
        `Dokumen ${reviewTarget.decision.toLowerCase()} & email diproses (${modeLabel})`
      );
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
            <Button variant="outline" size="sm" onClick={() => setFilterByProject((p) => !p)} className="min-h-[44px]">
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
        <TableContainer label="Manpower & HSE Registry">
          <Table>
            <Thead>
              <tr>
                <Th>NIK &amp; Name</Th>
                <Th>Division / Role</Th>
                <Th>Assigned Site</Th>
                <Th>HSE Certification</Th>
                <Th numeric>Base Salary</Th>
              </tr>
            </Thead>
            <tbody className="divide-y divide-[var(--ssa-border)]">
              {employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-[var(--ssa-amber-soft)]/50">
                  <Td>
                    <span className="font-semibold text-[var(--ssa-ink)] block">{emp.fullName}</span>
                    <span className="font-mono text-xs text-[var(--ssa-ink-muted)] tabular-nums">
                      {emp.nik}
                    </span>
                  </Td>
                  <Td>
                    <span className="text-[var(--ssa-ink)] block">{emp.jobTitle}</span>
                    <span className="text-xs text-[var(--ssa-ink-muted)]">{emp.division}</span>
                  </Td>
                  <Td className="font-mono text-xs text-[var(--ssa-ink)]">
                    {emp.assignedProject?.code ?? 'UNASSIGNED'}
                  </Td>
                  <Td>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={HSE_VARIANT[emp.hseStatus]}>
                        {emp.hseStatus === 'EXPIRED' && (
                          <ShieldAlert size={12} aria-hidden="true" />
                        )}
                        {emp.hseStatus}
                      </Badge>
                      <span className="text-xs text-[var(--ssa-ink)]">
                        {emp.hseCertName ?? 'No cert'}
                      </span>
                    </div>
                    {emp.hseCertExpiry && (
                      <span className="block text-[11px] font-mono text-[var(--ssa-ink-muted)] mt-0.5 tabular-nums">
                        Exp: {emp.hseCertExpiry.slice(0, 10)}
                      </span>
                    )}
                  </Td>
                  <Td numeric className="font-semibold text-[var(--ssa-ink)]">
                    {formatIdr(emp.baseSalary)}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableContainer>
      ) : leaves.length === 0 ? (
        <Card className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
          No leave or Permit-to-Work requests submitted yet.
        </Card>
      ) : (
        <TableContainer label="Leave, PTW & Dokumen HRD">
          <Table>
            <Thead>
              <tr>
                <Th>Employee &amp; Doc No</Th>
                <Th>Type &amp; Dates</Th>
                <Th>Reason &amp; AI Advisory</Th>
                <Th>Status &amp; Email</Th>
                <Th numeric>Actions</Th>
              </tr>
            </Thead>
            <tbody className="divide-y divide-[var(--ssa-border)]">
              {leaves.map((lv) => (
                <tr key={lv.id} className="hover:bg-[var(--ssa-amber-soft)]/50 align-top">
                  <Td>
                    <span className="font-semibold text-[var(--ssa-ink)] block">
                      {lv.employee.fullName}
                    </span>
                    <span className="text-xs font-mono text-[var(--ssa-ink-muted)] block">
                      {lv.employee.nik} · {lv.project.code}
                    </span>
                    {lv.documentNumber && (
                      <span className="mt-1 inline-block text-[11px] font-mono font-semibold text-[var(--ssa-orange-text)]">
                        {lv.documentNumber}
                      </span>
                    )}
                  </Td>
                  <Td>
                    <span className="font-mono text-xs font-semibold text-[var(--ssa-ink)] block">
                      {lv.leaveType}
                    </span>
                    <span className="text-xs font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                      {lv.startDate.slice(0, 10)} s/d {lv.endDate.slice(0, 10)}
                    </span>
                  </Td>
                  <Td className="max-w-md">
                    <p className="text-xs text-[var(--ssa-ink)]">{lv.reason}</p>
                    {lv.aiRecommendation && (
                      <p className="mt-1 text-xs font-mono text-[var(--ssa-orange-text)] flex items-center gap-1">
                        <Cpu size={12} aria-hidden="true" />
                        <span>n8n AI: {lv.aiRecommendation}</span>
                      </p>
                    )}
                    {lv.reviewNotes && (
                      <p className="mt-1 text-xs text-[var(--ssa-ink-muted)]">
                        Catatan: {lv.reviewNotes}
                      </p>
                    )}
                  </Td>
                  <Td>
                    <div className="flex flex-col gap-1.5 items-start">
                      <Badge variant={LEAVE_VARIANT[lv.status]}>{lv.status}</Badge>
                      {lv.emailStatus && lv.emailStatus !== 'NOT_SENT' && (
                        <Badge
                          variant={
                            lv.emailStatus === 'FAILED'
                              ? 'danger'
                              : lv.emailStatus === 'SIMULATED_LOCAL'
                              ? 'sage'
                              : 'success'
                          }
                        >
                          {lv.emailStatus === 'SENT_SMTP'
                            ? 'Email Terkirim (SMTP)'
                            : lv.emailStatus === 'SENT_MAILPIT'
                            ? 'Email Terkirim (Mailpit)'
                            : lv.emailStatus === 'SIMULATED_LOCAL'
                            ? 'Email Logged (Local)'
                            : 'Email Gagal'}
                        </Badge>
                      )}
                    </div>
                  </Td>
                  <Td numeric>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {canApproveLeaves && lv.status === 'PENDING' && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={busyId !== null}
                            onClick={() => {
                              setReviewTarget({ leave: lv, decision: 'APPROVED' });
                              setReviewNotes('');
                              setReviewEmail(lv.recipientEmail ?? lv.employee.email ?? '');
                            }}
                            className="min-h-[44px]"
                          >
                            <CheckCircle2 size={14} aria-hidden="true" /> Approve &amp; Email
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={busyId !== null}
                            onClick={() => {
                              setReviewTarget({ leave: lv, decision: 'REJECTED' });
                              setReviewNotes('');
                              setReviewEmail(lv.recipientEmail ?? lv.employee.email ?? '');
                            }}
                            className="min-h-[44px]"
                          >
                            <XCircle size={14} aria-hidden="true" /> Reject
                          </Button>
                        </>
                      )}

                      {lv.status === 'APPROVED' && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => setPdfPreviewLeave(lv)}
                            className="min-h-[44px]"
                          >
                            <Eye size={14} aria-hidden="true" />
                            <span>Lihat PDF</span>
                          </Button>
                          <a
                            href={`/api/hr/leaves/${lv.id}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface)] text-xs font-semibold text-[var(--ssa-orange-text)] hover:border-[var(--ssa-amber)]"
                          >
                            <FileDown size={14} aria-hidden="true" />
                            <span>Unduh</span>
                          </a>
                        </>
                      )}

                      {lv.status !== 'PENDING' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPreviewLeave(lv)}
                          className="min-h-[44px]"
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>Lihat Email</span>
                        </Button>
                      )}

                      {canApproveLeaves && lv.status !== 'PENDING' && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId !== null}
                          onClick={() => handleResendEmail(lv)}
                          className="min-h-[44px]"
                        >
                          <Mail size={14} aria-hidden="true" />
                          <span>{busyId === `resend-${lv.id}` ? 'Mengirim...' : 'Kirim Ulang'}</span>
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableContainer>
      )}

      <Modal
        open={empModalOpen}
        onClose={() => setEmpModalOpen(false)}
        title="Register Employee"
      >
        <form onSubmit={handleCreateEmployee} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="emp-nik" label="NIK">
              <Input
                id="emp-nik"
                type="text"
                value={empForm.nik}
                onChange={(e) => setEmpForm({ ...empForm, nik: e.target.value })}
                className="font-mono"
                required
              />
            </Field>
            <Field id="emp-birth" label="Birth Date (PDF Pass)">
              <Input
                id="emp-birth"
                type="date"
                value={empForm.birthDate}
                onChange={(e) => setEmpForm({ ...empForm, birthDate: e.target.value })}
                className="font-mono"
                required
              />
            </Field>
          </div>
          <Field id="emp-name" label="Full Name">
            <Input
              id="emp-name"
              type="text"
              value={empForm.fullName}
              onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })}
              required
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="emp-title" label="Job Title">
              <Input
                id="emp-title"
                type="text"
                value={empForm.jobTitle}
                onChange={(e) => setEmpForm({ ...empForm, jobTitle: e.target.value })}
                required
              />
            </Field>
            <Field id="emp-salary" label="Base Salary (IDR)">
              <Input
                id="emp-salary"
                type="number"
                min="1000000"
                value={empForm.baseSalary}
                onChange={(e) => setEmpForm({ ...empForm, baseSalary: e.target.value })}
                className="font-mono tabular-nums"
                required
              />
            </Field>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="emp-hse" label="HSE Certificate">
              <Input
                id="emp-hse"
                type="text"
                value={empForm.hseCertName}
                onChange={(e) => setEmpForm({ ...empForm, hseCertName: e.target.value })}
                placeholder="e.g. Welder 6G BNSP"
              />
            </Field>
            <Field id="emp-hse-exp" label="HSE Expiry">
              <Input
                id="emp-hse-exp"
                type="date"
                value={empForm.hseCertExpiry}
                onChange={(e) => setEmpForm({ ...empForm, hseCertExpiry: e.target.value })}
                className="font-mono"
              />
            </Field>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEmpModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busyId === 'emp-create'}>
              {busyId === 'emp-create' ? 'Saving...' : 'Save Employee'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={leaveModalOpen}
        onClose={() => setLeaveModalOpen(false)}
        title="Submit Leave / Permit-to-Work"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSubmitLeave} className="space-y-3">
          {isHrAdmin && (
            <Field id="leave-emp" label="Ajukan Untuk Karyawan / Diri Sendiri">
              <Select
                id="leave-emp"
                value={leaveForm.employeeId}
                onChange={(e) => {
                  const chosen = employees.find((emp) => emp.id === e.target.value);
                  setLeaveForm({
                    ...leaveForm,
                    employeeId: e.target.value,
                    recipientEmail: chosen?.email ?? leaveForm.recipientEmail,
                  });
                }}
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.nik} : {emp.fullName}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field id="leave-proj" label="Project Site">
            <Select
              id="leave-proj"
              value={leaveForm.projectId}
              onChange={(e) => setLeaveForm({ ...leaveForm, projectId: e.target.value })}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} : {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="leave-type" label="Jenis Dokumen / Pengajuan">
            <Select
              id="leave-type"
              value={leaveForm.leaveType}
              onChange={(e) =>
                setLeaveForm({
                  ...leaveForm,
                  leaveType: e.target.value as LeaveTypeOption,
                })
              }
            >
              <option value="PERMIT_TO_WORK">PERMIT_TO_WORK (Izin Kerja K3 / Hot-Work)</option>
              <option value="SITE_ASSIGNMENT">SITE_ASSIGNMENT (Surat Tugas Lapangan)</option>
              <option value="HSE_CLEARANCE">HSE_CLEARANCE (Surat Keterangan K3)</option>
              <option value="ANNUAL">ANNUAL (Cuti Tahunan)</option>
              <option value="SICK">SICK (Izin Sakit)</option>
            </Select>
          </Field>
          <Field id="leave-email" label="Email Tujuan Pengiriman PDF (Opsional)">
            <Input
              id="leave-email"
              type="email"
              value={leaveForm.recipientEmail}
              onChange={(e) => setLeaveForm({ ...leaveForm, recipientEmail: e.target.value })}
              placeholder="nama@ptssa.co.id atau email pribadi untuk demo"
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field id="leave-start" label="Start Date">
              <Input
                id="leave-start"
                type="date"
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                className="font-mono"
                required
              />
            </Field>
            <Field id="leave-end" label="End Date">
              <Input
                id="leave-end"
                type="date"
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                className="font-mono"
                required
              />
            </Field>
          </div>
          <Field id="leave-reason" label="Reason">
            <Textarea
              id="leave-reason"
              rows={3}
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
              placeholder="Describe leave reason or hot-work permit scope"
              required
            />
          </Field>
          <div className="pt-2 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setLeaveModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={busyId === 'leave-create'}>
              {busyId === 'leave-create' ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={reviewTarget !== null}
        onClose={() => setReviewTarget(null)}
        title={
          reviewTarget?.decision === 'APPROVED'
            ? 'Approve Dokumen & Kirim Email PDF'
            : 'Tolak Pengajuan Dokumen'
        }
        subtitle={
          reviewTarget
            ? `${reviewTarget.leave.employee.fullName} · ${reviewTarget.leave.leaveType}`
            : undefined
        }
      >
        <form onSubmit={handleConfirmReview} className="space-y-4">
          <Field id="rev-email" label="Email Tujuan Pengiriman">
            <Input
              id="rev-email"
              type="email"
              value={reviewEmail}
              onChange={(e) => setReviewEmail(e.target.value)}
              placeholder="nama@ptssa.co.id"
              required
            />
          </Field>
          <Field id="rev-notes" label="Catatan Approver (Opsional)">
            <Textarea
              id="rev-notes"
              rows={3}
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Tambahkan catatan persetujuan atau alasan penolakan..."
            />
          </Field>
          <div className="pt-2 flex flex-col-reverse sm:flex-row justify-end gap-2">
            <Button variant="outline" onClick={() => setReviewTarget(null)}>
              Batal
            </Button>
            <Button
              type="submit"
              variant={reviewTarget?.decision === 'REJECTED' ? 'danger' : 'primary'}
              loading={busyId === reviewTarget?.leave.id}
            >
              {reviewTarget?.decision === 'APPROVED'
                ? 'Approve & Kirim Email'
                : 'Konfirmasi Tolak'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={previewLeave !== null}
        onClose={() => setPreviewLeave(null)}
        title={`Status Email · ${previewLeave?.documentNumber ?? previewLeave?.leaveType ?? ''}`}
      >
        {previewLeave && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[var(--ssa-surface-subtle)] p-3 rounded-lg border border-[var(--ssa-border)] font-mono">
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Penerima:</span>{' '}
                <strong className="text-[var(--ssa-ink)] break-all">
                  {previewLeave.recipientEmail ?? previewLeave.employee.email ?? '-'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Status Email:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">{previewLeave.emailStatus}</strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">No. Dokumen:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {previewLeave.documentNumber ?? '-'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Verifikasi:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {previewLeave.verificationCode ?? '-'}
                </strong>
              </div>
            </div>
            <p className="text-[var(--ssa-ink-muted)]">
              Detail lengkap isi HTML email dan riwayat pengiriman tersedia di menu{' '}
              <strong className="text-[var(--ssa-ink)]">Webhook &amp; AI Audit → Email Dispatch Log</strong>.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={pdfPreviewLeave !== null}
        onClose={() => setPdfPreviewLeave(null)}
        title={`Dokumen Resmi HRD · ${pdfPreviewLeave?.documentNumber ?? pdfPreviewLeave?.leaveType ?? ''}`}
        subtitle={
          pdfPreviewLeave
            ? `${pdfPreviewLeave.employee.fullName} (${pdfPreviewLeave.employee.nik}) · ${pdfPreviewLeave.project.code}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        footer={
          pdfPreviewLeave ? (
            <>
              <Button variant="outline" onClick={() => setPdfPreviewLeave(null)}>
                Tutup
              </Button>
              <a
                href={`/api/hr/leaves/${pdfPreviewLeave.id}/pdf`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[44px] rounded-lg bg-[var(--ssa-amber)] text-[var(--ssa-ink)] text-sm font-semibold hover:opacity-95"
              >
                <FileDown size={15} aria-hidden="true" />
                <span>Download PDF</span>
              </a>
            </>
          ) : undefined
        }
      >
        {pdfPreviewLeave && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono bg-[var(--ssa-surface-subtle)] p-3 rounded-lg border border-[var(--ssa-border)]">
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Status:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">{pdfPreviewLeave.status}</strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Verifikasi:</span>{' '}
                <strong className="text-[var(--ssa-ink)]">
                  {pdfPreviewLeave.verificationCode ?? '-'}
                </strong>
              </div>
              <div>
                <span className="text-[var(--ssa-ink-muted)]">Email:</span>{' '}
                <strong className="text-[var(--ssa-ink)] break-all">
                  {pdfPreviewLeave.recipientEmail ?? pdfPreviewLeave.employee.email ?? '-'}
                </strong>
              </div>
            </div>
            <iframe
              src={`/api/hr/leaves/${pdfPreviewLeave.id}/pdf?inline=1`}
              title={`Approval PDF ${pdfPreviewLeave.documentNumber ?? pdfPreviewLeave.id}`}
              className="w-full h-[62dvh] min-h-[420px] rounded-lg border border-[var(--ssa-border)] bg-white"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
