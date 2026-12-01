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
  hseCertName: string | null;
  hseCertExpiry: string | null;
  hseStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED' | 'NONE';
  assignedProject: { id: string; code: string; name: string } | null;
}

interface LeaveRow {
  id: string;
  leaveType: 'ANNUAL' | 'SICK' | 'PERMIT_TO_WORK';
  startDate: string;
  endDate: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  aiRecommendation: string | null;
  employee: { id: string; nik: string; fullName: string; jobTitle: string };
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
    leaveType: 'PERMIT_TO_WORK' as 'ANNUAL' | 'SICK' | 'PERMIT_TO_WORK',
    startDate: new Date().toISOString().split('T')[0],
    endDate: new Date().toISOString().split('T')[0],
    reason: '',
  });

  const isHrAdmin = user?.role === 'HR_ADMIN';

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
        setLeaves(l.leaves ?? []);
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
      showToast('Leave/PTW submitted & queued for n8n Manpower AI review');
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewLeave = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/hr/leaves/${id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ decision }),
      });
      if (res.ok) {
        showToast(`Leave request ${decision.toLowerCase()}`);
        await loadData();
      }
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
                  setLeaveForm((p) => ({
                    ...p,
                    employeeId: employees[0]?.id ?? '',
                    projectId: activeProjectId,
                  }));
                  setLeaveModalOpen(true);
                }}
              >
                <Calendar size={16} aria-hidden="true" />
                <span>Submit Leave / PTW</span>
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
                <tr key={emp.id} className="hover:bg-[var(--ssa-sage-soft)]/50">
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
        <TableContainer label="Leave and Permit-to-Work Requests">
          <Table>
            <Thead>
              <tr>
                <Th>Employee</Th>
                <Th>Type &amp; Dates</Th>
                <Th>Reason &amp; AI Advisory</Th>
                <Th>Status</Th>
                {isHrAdmin && <Th numeric>Action</Th>}
              </tr>
            </Thead>
            <tbody className="divide-y divide-[var(--ssa-border)]">
              {leaves.map((lv) => (
                <tr key={lv.id} className="hover:bg-[var(--ssa-sage-soft)]/50">
                  <Td>
                    <span className="font-semibold text-[var(--ssa-ink)] block">
                      {lv.employee.fullName}
                    </span>
                    <span className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                      {lv.employee.nik} · {lv.project.code}
                    </span>
                  </Td>
                  <Td>
                    <span className="font-mono text-xs font-semibold text-[var(--ssa-ink)] block">
                      {lv.leaveType}
                    </span>
                    <span className="text-xs font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                      {lv.startDate.slice(0, 10)} to {lv.endDate.slice(0, 10)}
                    </span>
                  </Td>
                  <Td className="max-w-md">
                    <p className="text-xs text-[var(--ssa-ink)]">{lv.reason}</p>
                    {lv.aiRecommendation && (
                      <p className="mt-1 text-xs font-mono text-[var(--ssa-olive-deep)] flex items-center gap-1">
                        <Cpu size={12} aria-hidden="true" />
                        <span>n8n AI: {lv.aiRecommendation}</span>
                      </p>
                    )}
                  </Td>
                  <Td>
                    <Badge variant={LEAVE_VARIANT[lv.status]}>{lv.status}</Badge>
                  </Td>
                  {isHrAdmin && (
                    <Td numeric className="space-x-2">
                      {lv.status === 'PENDING' && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={busyId !== null}
                            onClick={() => handleReviewLeave(lv.id, 'APPROVED')}
                            className="min-h-[44px]"
                          >
                            <CheckCircle2 size={14} aria-hidden="true" /> Approve
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={busyId !== null}
                            onClick={() => handleReviewLeave(lv.id, 'REJECTED')}
                            className="min-h-[44px]"
                          >
                            <XCircle size={14} aria-hidden="true" /> Reject
                          </Button>
                        </>
                      )}
                    </Td>
                  )}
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
            <Field id="leave-emp" label="Employee">
              <Select
                id="leave-emp"
                value={leaveForm.employeeId}
                onChange={(e) => setLeaveForm({ ...leaveForm, employeeId: e.target.value })}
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
          <Field id="leave-type" label="Request Type">
            <Select
              id="leave-type"
              value={leaveForm.leaveType}
              onChange={(e) =>
                setLeaveForm({
                  ...leaveForm,
                  leaveType: e.target.value as 'ANNUAL' | 'SICK' | 'PERMIT_TO_WORK',
                })
              }
            >
              <option value="PERMIT_TO_WORK">PERMIT_TO_WORK</option>
              <option value="ANNUAL">ANNUAL</option>
              <option value="SICK">SICK</option>
            </Select>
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
    </div>
  );
}
