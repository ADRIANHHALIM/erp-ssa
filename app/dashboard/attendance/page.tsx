'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Image from 'next/image';
import {
  ShieldAlert,
  CheckCircle2,
  RefreshCw,
  Clock,
  ExternalLink,
} from 'lucide-react';
import { useERP } from '@/lib/erpContext';
import { Badge, Button, Card, EpcSiteGateIcon, PageHeader, Select } from '@/components/ui';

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
        void loadLogs();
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
      <PageHeader
        kicker={`Decoupled Micro-App (Iframe + postMessage) · ${activeProject?.code ?? 'Select Project'}`}
        title="Field Attendance, Geofence & HSE Gate"
        icon={<EpcSiteGateIcon size={18} />}
        actions={
          <>
            {isHrAdmin && employees.length > 0 && (
              <Select
                value={demoEmployeeId}
                onChange={(e) => setDemoEmployeeId(e.target.value)}
                aria-label="Select Field Employee"
                className="w-auto"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    Employee: {emp.fullName} ({emp.hseStatus})
                  </option>
                ))}
              </Select>
            )}

            <Button variant="outline" onClick={loadLogs}>
              <RefreshCw size={14} aria-hidden="true" />
              <span>Refresh Feed</span>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-5 overflow-hidden">
          <div className="px-4 py-3 bg-[var(--ssa-sage-soft)] border-b border-[var(--ssa-border)] flex items-center justify-between">
            <span className="text-xs font-mono font-semibold text-[var(--ssa-ink)]">
              IFRAME: /attendance/ (Port 3001)
            </span>
            <a
              href="/attendance/"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-mono font-semibold text-[var(--ssa-olive-deep)] inline-flex items-center gap-1 hover:underline"
            >
              <span>Open Tab</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </div>
          <iframe
            ref={iframeRef}
            src="/attendance/"
            title="PT SSA Field Attendance Micro-App"
            allow="camera; geolocation"
            className="w-full h-[760px] border-0 bg-[var(--ssa-cream)]"
          />
        </Card>

        <Card className="lg:col-span-7 overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--ssa-border)] flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[var(--ssa-ink)]">
                Live HR Attendance Feed
              </h3>
              <p className="text-xs text-[var(--ssa-ink-muted)]">
                Server-verified Haversine geofence, liveness score &amp; HSE certification gate.
              </p>
            </div>
            <Badge variant="sage">{logs.length} records</Badge>
          </div>

          {loadingLogs ? (
            <div className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
              Loading attendance telemetry...
            </div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--ssa-ink-muted)]">
              No clock-in records yet for {activeProject?.code}. Submit an attendance check-in in the embedded panel.
            </div>
          ) : (
            <div className="divide-y divide-[var(--ssa-border)]">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="p-4 flex items-start gap-4 hover:bg-[var(--ssa-sage-soft)]/40"
                >
                  {log.photoUrl ? (
                    <Image
                      src={log.photoUrl}
                      alt={`${log.employee.fullName} check-in`}
                      width={96}
                      height={72}
                      unoptimized
                      className="w-24 h-18 object-cover rounded-lg border border-[var(--ssa-border)] shrink-0 bg-[var(--ssa-olive-deep)]"
                    />
                  ) : (
                    <div className="w-24 h-18 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-sage-soft)] shrink-0" />
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <span className="font-semibold text-sm text-[var(--ssa-ink)]">
                          {log.employee.fullName}
                        </span>
                        <span className="ml-2 text-xs font-mono text-[var(--ssa-ink-muted)]">
                          {log.employee.nik}
                        </span>
                      </div>
                      <Badge variant={log.type === 'CLOCK_IN' ? 'success' : 'neutral'}>
                        {log.type}
                      </Badge>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} aria-hidden="true" />
                        {log.serverTimestamp.slice(0, 19).replace('T', ' ')}
                      </span>
                      <span>Dist: {Math.round(log.distanceM)}m</span>
                      <span>Liveness: {(log.livenessScore * 100).toFixed(0)}%</span>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-2">
                      <Badge variant="success">
                        <CheckCircle2 size={11} aria-hidden="true" /> GEOFENCE VERIFIED
                      </Badge>
                      {log.hseWarning && (
                        <Badge variant="danger">
                          <ShieldAlert size={11} aria-hidden="true" /> HSE_EXPIRED (
                          {log.employee.hseCertName})
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
