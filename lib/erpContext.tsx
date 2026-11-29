'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { SsaRole } from './auth';
import { getModulesForRole, SsaNavModule, SSA_MODULES } from './businessModules';

export interface SsaUser {
  id: string;
  email: string;
  fullName: string;
  role: SsaRole;
  organizationId: string;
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

interface ERPContextType {
  user: SsaUser | null;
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
}

const STORAGE_KEY_PROJECT = 'ssa_active_project_id';

const ERPContext = createContext<ERPContextType | undefined>(undefined);

export function ERPProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<SsaUser | null>(null);
  const [projects, setProjects] = useState<SsaProject[]>([]);
  const [regions, setRegions] = useState<SsaRegion[]>([]);
  const [activeProjectId, setActiveProjectIdState] = useState<string>('');
  const [notifications, setNotifications] = useState<SsaNotification[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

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

  const refreshContext = useCallback(async () => {
    try {
      const [meRes, projRes, notifRes] = await Promise.all([
        fetch('/api/auth/me', { credentials: 'include' }),
        fetch('/api/projects', { credentials: 'include' }),
        fetch('/api/notifications', { credentials: 'include' }),
      ]);

      if (meRes.status === 401) {
        router.replace('/login');
        return;
      }

      if (meRes.ok) {
        const meData = await meRes.json();
        setUser(meData.user);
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
  }, [router]);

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
  const visibleModules = user ? getModulesForRole(user.role) : [SSA_MODULES[0]];

  return (
    <ERPContext.Provider
      value={{
        user,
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
