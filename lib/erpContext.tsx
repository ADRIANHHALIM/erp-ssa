'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { SsaRole } from './auth';
import { getModulesForRole, SsaNavModule } from './businessModules';
import { CLOCK_DRIFT_THRESHOLD_MS, getWibParts } from './worldTime';

export interface SsaUser {
  id: string;
  email: string;
  fullName: string;
  role: SsaRole;
  organizationId: string;
  supplierId?: string | null;
  organization?: { code: string; name: string };
}

export interface SsaRegion {
  id: string;
  code: string;
  name: string;
  laborIndex: number | string;
  materialIndex: number | string;
  mobilizationCostPerTon: number | string;
  priceSourceRef?: string;
  bpsProvinceKeyword?: string | null;
  ikkValue?: number | null;
  syncSource?: 'SEED_BASELINE' | 'BPS_LIVE_API' | 'BPS_SNAPSHOT_FALLBACK' | string;
  lastSyncedAt?: string | null;
}

export interface SsaProject {
  id: string;
  code: string;
  name: string;
  clientName: string;
  siteAddress: string;
  siteLat: string;
  siteLng: string;
  geofenceRadiusM: number;
  status: string;
  region: SsaRegion;
}

export interface SsaNotification {
  id: string;
  projectId: string | null;
  targetRole: SsaRole;
  type: string;
  title: string;
  message: string;
  actionUrl: string;
  isRead: boolean;
  createdAt: string;
  project?: { code: string; name: string } | null;
  sender?: { fullName: string; role: SsaRole } | null;
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface ERPContextType {
  user: SsaUser | null;
  authStatus: AuthStatus;
  projects: SsaProject[];
  regions: SsaRegion[];
  activeProjectId: string;
  activeProject: SsaProject | null;
  setActiveProjectId: (projectId: string) => void;
  visibleModules: SsaNavModule[];
  notifications: SsaNotification[];
  unreadNotificationsCount: number;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  loading: boolean;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  dismissToast: () => void;
  logout: () => Promise<void>;
  refreshContext: () => Promise<void>;
  serverOffsetMs: number;
  clockDriftMs: number;
  hasClockDrift: boolean;
  getSyncedNow: () => Date;
  wibDate: string;
  wibPeriod: string;
  wibYear: number;
}

const STORAGE_KEY_PROJECT = 'ssa_active_project_id';

const ERPContext = createContext<ERPContextType | undefined>(undefined);

export function ERPProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<SsaUser | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [projects, setProjects] = useState<SsaProject[]>([]);
  const [regions, setRegions] = useState<SsaRegion[]>([]);
  const [activeProjectId, setActiveProjectIdState] = useState<string>('');
  const [notifications, setNotifications] = useState<SsaNotification[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [clockDriftMs, setClockDriftMs] = useState(0);
  const [wibPartsState, setWibPartsState] = useState(() => getWibParts());

  const syncServerTime = useCallback(async () => {
    try {
      const t0 = Date.now();
      const res = await fetch('/api/system/time', { cache: 'no-store' });
      if (!res.ok) return;
      const t1 = Date.now();
      const data = await res.json();
      const serverEpoch = Number(data.serverEpochMs);
      if (!Number.isFinite(serverEpoch)) return;
      const midpoint = Math.round((t0 + t1) / 2);
      const offset = serverEpoch - midpoint;
      setServerOffsetMs(offset);
      setClockDriftMs(offset);
      setWibPartsState(getWibParts(new Date(serverEpoch)));
    } catch {
      // Keep last known offset if offline
    }
  }, []);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      void syncServerTime();
    }, 0);
    const interval = setInterval(() => {
      void syncServerTime();
    }, 5 * 60 * 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [syncServerTime]);

  const getSyncedNow = useCallback(
    () => new Date(Date.now() + serverOffsetMs),
    [serverOffsetMs]
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const dismissToast = () => setToastMessage(null);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications ?? []);
        setUnreadNotificationsCount(Number(data.unreadCount ?? 0));
      }
    } catch {
      // Avoid interrupting workspace if notifications endpoint transiently fails
    }
  }, []);

  const markNotificationRead = useCallback(async (notificationId: string) => {
    try {
      const res = await fetch(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: 'PATCH',
        credentials: 'include',
      });
      if (res.ok) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
        );
        setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
      }
    } catch {
      // Ignore silent failure
    }
  }, []);

  const redirectToLogin = useCallback(async () => {
    setAuthStatus('unauthenticated');
    setUser(null);
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    if (typeof window !== 'undefined') {
      window.location.replace('/login');
    } else {
      router.replace('/login');
    }
  }, [router]);

  const refreshContext = useCallback(async () => {
    try {
      const meRes = await fetch('/api/auth/me', {
        credentials: 'include',
        cache: 'no-store',
      });

      if (meRes.status === 401 || !meRes.ok) {
        await redirectToLogin();
        return;
      }

      const meData = await meRes.json();
      if (!meData?.user) {
        await redirectToLogin();
        return;
      }

      setUser(meData.user);
      setAuthStatus('authenticated');

      const [projRes, notifRes] = await Promise.all([
        fetch('/api/projects', { credentials: 'include', cache: 'no-store' }),
        fetch('/api/notifications', { credentials: 'include', cache: 'no-store' }),
      ]);

      if (projRes.status === 401 || notifRes.status === 401) {
        await redirectToLogin();
        return;
      }

      if (projRes.ok) {
        const projData = await projRes.json();
        const loadedProjects: SsaProject[] = projData.projects ?? [];
        setProjects(loadedProjects);
        setRegions(projData.regions ?? []);

        const savedId =
          typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY_PROJECT) : null;
        const matched = loadedProjects.find((p) => p.id === savedId) ?? loadedProjects[0];
        if (matched) {
          setActiveProjectIdState(matched.id);
        }
      }

      if (notifRes.ok) {
        const notifData = await notifRes.json();
        setNotifications(notifData.notifications ?? []);
        setUnreadNotificationsCount(Number(notifData.unreadCount ?? 0));
      }
    } catch (err) {
      console.error('Failed to load SSA portal context:', err);
    } finally {
      setLoading(false);
    }
  }, [redirectToLogin]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshContext();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshContext]);

  const setActiveProjectId = (projectId: string) => {
    setActiveProjectIdState(projectId);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_PROJECT, projectId);
    }
    const proj = projects.find((p) => p.id === projectId);
    if (proj) {
      showToast(`Active project switched to ${proj.code}`);
    }
  };

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    router.replace('/login');
  };

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  const visibleModules = user ? getModulesForRole(user.role) : [];
  const hasClockDrift = Math.abs(clockDriftMs) > CLOCK_DRIFT_THRESHOLD_MS;

  return (
    <ERPContext.Provider
      value={{
        user,
        authStatus,
        projects,
        regions,
        activeProjectId,
        activeProject,
        setActiveProjectId,
        visibleModules,
        notifications,
        unreadNotificationsCount,
        refreshNotifications,
        markNotificationRead,
        loading,
        toastMessage,
        showToast,
        dismissToast,
        logout,
        refreshContext,
        serverOffsetMs,
        clockDriftMs,
        hasClockDrift,
        getSyncedNow,
        wibDate: wibPartsState.isoDate,
        wibPeriod: wibPartsState.period,
        wibYear: wibPartsState.year,
      }}
    >
      {children}
    </ERPContext.Provider>
  );
}

export function useERP() {
  const context = useContext(ERPContext);
  if (!context) {
    throw new Error('useERP must be used within an ERPProvider');
  }
  return context;
}

export const useErpContext = useERP;
