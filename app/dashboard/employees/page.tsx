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
  X,
  AlertCircle,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { formatIdr } from '@/lib/format';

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

const HSE_BADGE: Record<EmployeeRow['hseStatus'], string> = {
  VALID: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  EXPIRING_SOON: 'bg-amber-50 text-amber-900 border-amber-300',
  EXPIRED: 'bg-red-50 text-red-900 border-red-300',
  NONE: 'bg-[#F7F6F2] text-[#525B66] border-[#D6D8DC]',
};

const LEAVE_BADGE: Record<LeaveRow['status'], string> = {
  PENDING: 'bg-amber-50 text-amber-900 border-amber-300',
  APPROVED: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  REJECTED: 'bg-red-50 text-red-900 border-red-300',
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
      const q = filterByProject && activeProjectId ? `?projectId=${encodeURIComponent(activeProjectId)}` : '';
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
    loadData();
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
      showToast(`Registered ${data.employee.nik} — ${data.employee.fullName}`);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
            HR Command Center · Manpower, HSE & Leave
          </p>
          <h2 className="text-2xl font-bold text-[#1E242B] mt-0.5 flex items-center gap-2">
            <Users size={22} className="text-[#C2410C]" />
            <span>Employees, HSE Certs & Leave Approvals</span>
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setFilterByProject((p) => !p)}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#D6D8DC] bg-[#FFFFFF] hover:border-[#C2410C] text-xs font-semibold text-[#1E242B] cursor-pointer"
          >
            {filterByProject ? `Project: ${activeProject?.code ?? ''}` : 'All Projects'}
          </button>

          {activeTab === 'manpower' && isHrAdmin && (
            <button
              type="button"
              onClick={() => {
                setEmpForm((p) => ({
                  ...p,
                  nik: `SSA-2026-0${employees.length + 10}`,
                  assignedProjectId: activeProjectId,
                }));
                setEmpModalOpen(true);
              }}
              className="min-h-[44px] px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <Plus size={16} />
              <span>Add Employee</span>
            </button>
          )}

          {activeTab === 'leaves' && (
            <button
              type="button"
              onClick={() => {
                setLeaveForm((p) => ({
                  ...p,
                  employeeId: employees[0]?.id ?? '',
                  projectId: activeProjectId,
                }));
                setLeaveModalOpen(true);
              }}
              className="min-h-[44px] px-4 py-2 bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold text-sm rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <Calendar size={16} />
              <span>Submit Leave / PTW</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#D6D8DC] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('manpower')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
            activeTab === 'manpower'
              ? 'bg-[#1E242B] text-white'
              : 'bg-[#FFFFFF] border border-[#D6D8DC] text-[#1E242B]'
          }`}
        >
          Manpower & HSE Registry ({employees.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('leaves')}
          className={`min-h-[44px] px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
            activeTab === 'leaves'
              ? 'bg-[#1E242B] text-white'
              : 'bg-[#FFFFFF] border border-[#D6D8DC] text-[#1E242B]'
          }`}
        >
          Leave & Permit-to-Work ({leaves.length})
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <AlertCircle size={18} className="shrink-0 text-red-700" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl p-8 text-center text-sm text-[#525B66]">
          Loading HR & HSE records...
        </div>
      ) : activeTab === 'manpower' ? (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F7F6F2] border-b border-[#D6D8DC] text-xs font-mono uppercase text-[#525B66]">
                <tr>
                  <th className="px-4 py-3.5">NIK & Name</th>
                  <th className="px-4 py-3.5">Division / Role</th>
                  <th className="px-4 py-3.5">Assigned Site</th>
                  <th className="px-4 py-3.5">HSE Certification</th>
                  <th className="px-4 py-3.5 text-right">Base Salary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D6D8DC]">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-[#F7F6F2]/60">
                    <td className="px-4 py-3.5">
                      <span className="font-semibold text-[#1E242B] block">{emp.fullName}</span>
                      <span className="font-mono text-xs text-[#525B66] tabular-nums">{emp.nik}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-[#1E242B] block">{emp.jobTitle}</span>
                      <span className="text-xs text-[#525B66]">{emp.division}</span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#1E242B]">
                      {emp.assignedProject?.code ?? 'UNASSIGNED'}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border inline-flex items-center gap-1 ${HSE_BADGE[emp.hseStatus]}`}
                        >
                          {emp.hseStatus === 'EXPIRED' && <ShieldAlert size={12} />}
                          {emp.hseStatus}
                        </span>
                        <span className="text-xs text-[#1E242B]">
                          {emp.hseCertName ?? 'No cert'}
                        </span>
                      </div>
                      {emp.hseCertExpiry && (
                        <span className="block text-[11px] font-mono text-[#525B66] mt-0.5 tabular-nums">
                          Exp: {emp.hseCertExpiry.slice(0, 10)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-[#1E242B]">
                      {formatIdr(emp.baseSalary)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden">
          {leaves.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#525B66]">
              No leave or Permit-to-Work requests submitted yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#F7F6F2] border-b border-[#D6D8DC] text-xs font-mono uppercase text-[#525B66]">
                  <tr>
                    <th className="px-4 py-3.5">Employee</th>
                    <th className="px-4 py-3.5">Type & Dates</th>
                    <th className="px-4 py-3.5">Reason & AI Advisory</th>
                    <th className="px-4 py-3.5">Status</th>
                    {isHrAdmin && <th className="px-4 py-3.5 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6D8DC]">
                  {leaves.map((lv) => (
                    <tr key={lv.id} className="hover:bg-[#F7F6F2]/60">
                      <td className="px-4 py-3.5">
                        <span className="font-semibold text-[#1E242B] block">
                          {lv.employee.fullName}
                        </span>
                        <span className="text-xs font-mono text-[#525B66]">
                          {lv.employee.nik} · {lv.project.code}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-mono text-xs font-semibold text-[#1E242B] block">
                          {lv.leaveType}
                        </span>
                        <span className="text-xs font-mono text-[#525B66] tabular-nums">
                          {lv.startDate.slice(0, 10)} → {lv.endDate.slice(0, 10)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 max-w-md">
                        <p className="text-xs text-[#1E242B]">{lv.reason}</p>
                        {lv.aiRecommendation && (
                          <p className="mt-1 text-xs font-mono text-[#C2410C] flex items-center gap-1">
                            <Cpu size={12} />
                            <span>n8n AI: {lv.aiRecommendation}</span>
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`text-xs font-mono font-semibold px-2.5 py-0.5 rounded border ${LEAVE_BADGE[lv.status]}`}
                        >
                          {lv.status}
                        </span>
                      </td>
                      {isHrAdmin && (
                        <td className="px-4 py-3.5 text-right space-x-2">
                          {lv.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => handleReviewLeave(lv.id, 'APPROVED')}
                                className="min-h-[44px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 size={14} /> Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId !== null}
                                onClick={() => handleReviewLeave(lv.id, 'REJECTED')}
                                className="min-h-[44px] px-3 py-1.5 rounded-lg border border-red-300 text-red-800 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle size={14} /> Reject
                              </button>
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add Employee Modal */}
      {empModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#D6D8DC]">
              <h3 className="text-base font-bold text-[#1E242B]">Register Employee</h3>
              <button
                type="button"
                onClick={() => setEmpModalOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#525B66] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreateEmployee} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">NIK</label>
                  <input
                    type="text"
                    value={empForm.nik}
                    onChange={(e) => setEmpForm({ ...empForm, nik: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Birth Date (PDF Pass)</label>
                  <input
                    type="date"
                    value={empForm.birthDate}
                    onChange={(e) => setEmpForm({ ...empForm, birthDate: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Full Name</label>
                <input
                  type="text"
                  value={empForm.fullName}
                  onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })}
                  className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Job Title</label>
                  <input
                    type="text"
                    value={empForm.jobTitle}
                    onChange={(e) => setEmpForm({ ...empForm, jobTitle: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Base Salary (IDR)</label>
                  <input
                    type="number"
                    min="1000000"
                    value={empForm.baseSalary}
                    onChange={(e) => setEmpForm({ ...empForm, baseSalary: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono tabular-nums"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">HSE Certificate</label>
                  <input
                    type="text"
                    value={empForm.hseCertName}
                    onChange={(e) => setEmpForm({ ...empForm, hseCertName: e.target.value })}
                    placeholder="e.g. Welder 6G BNSP"
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">HSE Expiry</label>
                  <input
                    type="date"
                    value={empForm.hseCertExpiry}
                    onChange={(e) => setEmpForm({ ...empForm, hseCertExpiry: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEmpModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-lg border border-[#D6D8DC] text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'emp-create'}
                  className="min-h-[44px] px-5 bg-[#C2410C] text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  {busyId === 'emp-create' ? 'Saving...' : 'Save Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Leave / PTW Modal */}
      {leaveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#D6D8DC]">
              <h3 className="text-base font-bold text-[#1E242B]">Submit Leave / Permit-to-Work</h3>
              <button
                type="button"
                onClick={() => setLeaveModalOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#525B66] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmitLeave} className="mt-4 space-y-3">
              {isHrAdmin && (
                <div>
                  <label className="block text-xs font-medium mb-1">Employee</label>
                  <select
                    value={leaveForm.employeeId}
                    onChange={(e) => setLeaveForm({ ...leaveForm, employeeId: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                  >
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.nik} — {emp.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1">Project Site</label>
                <select
                  value={leaveForm.projectId}
                  onChange={(e) => setLeaveForm({ ...leaveForm, projectId: e.target.value })}
                  className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Request Type</label>
                <select
                  value={leaveForm.leaveType}
                  onChange={(e) =>
                    setLeaveForm({
                      ...leaveForm,
                      leaveType: e.target.value as 'ANNUAL' | 'SICK' | 'PERMIT_TO_WORK',
                    })
                  }
                  className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm"
                >
                  <option value="PERMIT_TO_WORK">PERMIT_TO_WORK</option>
                  <option value="ANNUAL">ANNUAL</option>
                  <option value="SICK">SICK</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Start Date</label>
                  <input
                    type="date"
                    value={leaveForm.startDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">End Date</label>
                  <input
                    type="date"
                    value={leaveForm.endDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                    className="w-full min-h-[44px] bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 text-sm font-mono"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Reason</label>
                <textarea
                  rows={3}
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  placeholder="Describe leave reason or hot-work permit scope"
                  className="w-full bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg p-3 text-sm"
                  required
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLeaveModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-lg border border-[#D6D8DC] text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === 'leave-create'}
                  className="min-h-[44px] px-5 bg-[#C2410C] text-white font-semibold text-sm rounded-lg cursor-pointer"
                >
                  {busyId === 'leave-create' ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
