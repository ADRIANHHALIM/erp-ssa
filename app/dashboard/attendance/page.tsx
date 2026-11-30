'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  MapPin,
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';

interface EmployeeOption {
  id: string;
  nik: string;
  fullName: string;
  hseStatus: string;
}

interface AttendanceLogRow {
  id: string;
  type: 'CLOCK_IN' | 'CLOCK_OUT';
  distanceM: number;
  withinGeofence: boolean;
  livenessScore: number;
  hseWarning: boolean;
  photoUrl: string | null;
  serverTimestamp: string;
  employee: {
    id: string;
    nik: string;
    fullName: string;
    jobTitle: string;
    hseCertName: string | null;
  };
  project: {
    id: string;
    code: string;
    name: string;
  };
}

export default function AttendancePage() {
  const { user, activeProjectId, activeProject, showToast } = useERP();
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [demoEmployeeId, setDemoEmployeeId] = useState<string>('');
  const [logs, setLogs] = useState<AttendanceLogRow[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [iframeReady, setIframeReady] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const latestTokenRef = useRef<{ token: string; context: unknown } | null>(null);

  const isHrAdmin = user?.role === 'HR_ADMIN';

  const loadLogs = useCallback(async () => {
    if (!activeProjectId) return;
    setLoadingLogs(true);
    try {
      const res = await fetch(
        `/api/attendance/logs?projectId=${encodeURIComponent(activeProjectId)}`,
        { credentials: 'include' }
      );
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs ?? []);
      }
    } finally {
      setLoadingLogs(false);
    }
  }, [activeProjectId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLogs();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  useEffect(() => {
    if (!isHrAdmin) return;
    fetch('/api/hr/employees', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.employees) {
          setEmployees(data.employees);
          const agus = data.employees.find((e: EmployeeOption) => e.nik === 'SSA-2024-089');
          if (agus) setDemoEmployeeId(agus.id);
        }
      })
      .catch(() => {});
  }, [isHrAdmin]);

  const mintAndSendContext = useCallback(
    async (msgType: 'SSA_CONTEXT_INIT' | 'SSA_PROJECT_CHANGED') => {
      if (!activeProjectId) return;
      const res = await fetch('/api/attendance/embed-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          projectId: activeProjectId,
          ...(isHrAdmin && demoEmployeeId ? { employeeId: demoEmployeeId } : {}),
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      latestTokenRef.current = data;

      if (iframeRef.current?.contentWindow) {
        iframeRef.current.contentWindow.postMessage(
          { type: msgType, token: data.token, context: data.context },
          window.location.origin
        );
      }
    },
    [activeProjectId, demoEmployeeId, isHrAdmin]
  );

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'SSA_ATTENDANCE_READY') {
        setIframeReady(true);
        mintAndSendContext('SSA_CONTEXT_INIT');
      } else if (msg.type === 'SSA_ATTENDANCE_SUBMITTED') {
        showToast('Field attendance recorded');
        loadLogs();
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [mintAndSendContext, loadLogs, showToast]);

  useEffect(() => {
    if (iframeReady) {
      mintAndSendContext('SSA_PROJECT_CHANGED');
    }
  }, [activeProjectId, demoEmployeeId, iframeReady, mintAndSendContext]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-wider text-[#525B66]">
            Decoupled Micro-App (Iframe + postMessage) · {activeProject?.code ?? 'Select Project'}
          </p>
          <h2 className="text-2xl font-bold text-[#1E242B] mt-0.5 flex items-center gap-2">
            <MapPin size={22} className="text-[#C2410C]" />
            <span>Field Attendance, Geofence & HSE Gate</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isHrAdmin && employees.length > 0 && (
            <select
              value={demoEmployeeId}
              onChange={(e) => setDemoEmployeeId(e.target.value)}
              aria-label="Select Field Employee"
              className="min-h-[44px] bg-[#FFFFFF] border border-[#D6D8DC] rounded-lg px-3 text-sm text-[#1E242B]"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  Employee: {emp.fullName} ({emp.hseStatus})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={loadLogs}
            className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#D6D8DC] bg-[#FFFFFF] hover:border-[#C2410C] text-xs font-semibold text-[#1E242B] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw size={14} />
            <span>Refresh Feed</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Embedded Attendance Micro-App */}
        <div className="lg:col-span-5 bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden">
          <div className="px-4 py-3 bg-[#F7F6F2] border-b border-[#D6D8DC] flex items-center justify-between">
            <span className="text-xs font-mono font-semibold text-[#1E242B]">
              IFRAME: /attendance/ (Port 3001)
            </span>
            <a
              href="/attendance/"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono text-[#C2410C] inline-flex items-center gap-1 hover:underline"
            >
              <span>Open Tab</span>
              <ExternalLink size={12} />
            </a>
          </div>
          <iframe
            ref={iframeRef}
            src="/attendance/"
            title="PT SSA Field Attendance Micro-App"
            allow="camera; geolocation"
            className="w-full h-[760px] border-0 bg-[#F7F6F2]"
          />
        </div>

        {/* Right: Live HR Attendance Feed */}
        <div className="lg:col-span-7 bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#D6D8DC] flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#1E242B]">Live HR Attendance Feed</h3>
              <p className="text-xs text-[#525B66]">
                Server-verified Haversine geofence, liveness score & HSE certification gate.
              </p>
            </div>
            <span className="text-xs font-mono px-2.5 py-1 rounded bg-[#F7F6F2] border border-[#D6D8DC] tabular-nums">
              {logs.length} records
            </span>
          </div>

          {loadingLogs ? (
            <div className="p-8 text-center text-sm text-[#525B66]">
              Loading attendance telemetry...
            </div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#525B66]">
              No clock-in records yet for {activeProject?.code}. Submit an attendance check-in in the embedded panel.
            </div>
          ) : (
            <div className="divide-y divide-[#D6D8DC]">
              {logs.map((log) => (
                <div key={log.id} className="p-4 flex items-start gap-4 hover:bg-[#F7F6F2]/50">
                  {log.photoUrl ? (
                    <img
                      src={log.photoUrl}
                      alt={`${log.employee.fullName} check-in`}
                      className="w-24 h-18 object-cover rounded-lg border border-[#D6D8DC] shrink-0 bg-[#1E242B]"
                    />
                  ) : (
                    <div className="w-24 h-18 rounded-lg border border-[#D6D8DC] bg-[#F7F6F2] shrink-0" />
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <span className="font-semibold text-sm text-[#1E242B]">
                          {log.employee.fullName}
                        </span>
                        <span className="ml-2 text-xs font-mono text-[#525B66]">
                          {log.employee.nik}
                        </span>
                      </div>
                      <span
                        className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${
                          log.type === 'CLOCK_IN'
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                            : 'bg-[#F7F6F2] text-[#1E242B] border-[#D6D8DC]'
                        }`}
                      >
                        {log.type}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-mono text-[#525B66] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} />
                        {log.serverTimestamp.slice(0, 19).replace('T', ' ')}
                      </span>
                      <span>Dist: {Math.round(log.distanceM)}m</span>
                      <span>Liveness: {(log.livenessScore * 100).toFixed(0)}%</span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-2">
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 border border-emerald-300 inline-flex items-center gap-1">
                        <CheckCircle2 size={11} /> GEOFENCE VERIFIED
                      </span>
                      {log.hseWarning && (
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-red-50 text-red-900 border border-red-300 inline-flex items-center gap-1">
                          <ShieldAlert size={11} /> HSE_EXPIRED ({log.employee.hseCertName})
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
