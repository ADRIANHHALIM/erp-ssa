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
  laborIndex: string;
  materialIndex: string;
  mobilizationCostPerTon: string;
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

interface ERPContextType {
  user: SsaUser | null;
  projects: SsaProject[];
  regions: SsaRegion[];
  activeProjectId: string;
  activeProject: SsaProject | null;
  setActiveProjectId: (projectId: string) => void;
  visibleModules: SsaNavModule[];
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
  const [loading, setLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const dismissToast = () => setToastMessage(null);

  const refreshContext = useCallback(async () => {
    try {
      setLoading(true);
      const [meRes, projRes] = await Promise.all([
        fetch('/api/auth/me', { credentials: 'include' }),
        fetch('/api/projects', { credentials: 'include' }),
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
    } catch (err) {
      console.error('Failed to load SSA portal context:', err);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    refreshContext();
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
