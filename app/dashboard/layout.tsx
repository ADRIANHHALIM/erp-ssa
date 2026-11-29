'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  FolderKanban,
  Calculator,
  ClipboardList,
  Truck,
  MapPin,
  Users,
  Wallet,
  ShieldCheck,
  LogOut,
  Menu,
  HardHat,
  X,
  Building2,
  Bell,
  Check,
  ExternalLink,
} from 'lucide-react';
import { ERPProvider, useERP } from '@/lib/erpContext';
import { SSA_PORTAL_META, SSA_ROLE_LABELS } from '@/lib/businessModules';

const iconMap: Record<string, React.ElementType> = {
  LayoutDashboard,
  FolderKanban,
  Calculator,
  ClipboardList,
  Truck,
  MapPin,
  Users,
  Wallet,
  ShieldCheck,
};

function DashboardContent({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const {
    user,
    projects,
    activeProjectId,
    setActiveProjectId,
    visibleModules,
    notifications,
    unreadNotificationsCount,
    refreshNotifications,
    markNotificationRead,
    loading,
    toastMessage,
    dismissToast,
    logout,
  } = useERP();

  useEffect(() => {
    const interval = setInterval(() => {
      refreshNotifications();
    }, 30000);
    return () => clearInterval(interval);
  }, [refreshNotifications]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [notifOpen]);

  const portalMeta = user ? SSA_PORTAL_META[user.role] : null;

  return (
    <div className="flex h-screen bg-[#F7F6F2] text-[#1E242B] font-sans">
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 bg-[#1E242B] border border-[#C2410C] text-white rounded-lg shadow-lg"
        >
          <span className="w-2 h-2 rounded-full bg-[#C2410C]" />
          <p className="text-sm font-medium">{toastMessage}</p>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="min-w-[32px] min-h-[32px] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* 30% Structural Secondary Sidebar (#1E242B) */}
      <aside
        className={`${
          sidebarOpen ? 'w-68' : 'w-20'
        } bg-[#1E242B] text-white border-r border-[#1E242B] transition-all duration-200 flex flex-col shrink-0`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#C2410C] flex items-center justify-center shrink-0">
              <HardHat size={20} className="text-white" />
            </div>
            {sidebarOpen && (
              <div className="min-w-0">
                <h1 className="font-bold text-sm tracking-tight text-white truncate">
                  PT SSA Portal
                </h1>
                <p className="text-[11px] font-mono text-zinc-300 uppercase tracking-wider truncate">
                  {portalMeta ? portalMeta.badge : 'EPC Operations'}
                </p>
              </div>
            )}
          </div>
        </div>

        <nav aria-label="Primary" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {visibleModules.map((item) => {
            const isActive =
              item.href === '/dashboard'
                ? pathname === '/dashboard'
                : pathname.startsWith(item.href);
            const IconComponent = iconMap[item.iconName] || LayoutDashboard;

            return (
              <Link
                key={item.id}
                href={item.href}
                title={!sidebarOpen ? item.label : undefined}
                className={`min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors relative ${
                  isActive
                    ? 'bg-white/10 text-white font-semibold'
                    : 'text-zinc-300 hover:text-white hover:bg-white/5'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-1 bg-[#C2410C] rounded-r"
                  />
                )}
                <IconComponent
                  size={18}
                  className={`shrink-0 ${isActive ? 'text-[#C2410C]' : 'text-zinc-400'}`}
                />
                {sidebarOpen && (
                  <div className="flex items-center justify-between w-full min-w-0">
                    <span className="text-sm truncate">{item.label}</span>
                    {item.badge && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-zinc-200 tabular-nums shrink-0 ml-2">
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={logout}
            className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <LogOut size={18} className="shrink-0 text-zinc-400" />
            {sidebarOpen && <span className="text-sm font-medium">Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-16 bg-[#FFFFFF] border-b border-[#D6D8DC] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-expanded={sidebarOpen}
              aria-label="Toggle navigation sidebar"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[#D6D8DC] bg-[#F7F6F2] text-[#1E242B] hover:border-[#C2410C] transition-colors cursor-pointer shrink-0"
            >
              <Menu size={18} />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <Building2 size={16} className="text-[#525B66] shrink-0 hidden sm:block" />
              <label htmlFor="global-project-select" className="sr-only">
                Active Project
              </label>
              <select
                id="global-project-select"
                value={activeProjectId}
                onChange={(e) => setActiveProjectId(e.target.value)}
                disabled={loading || projects.length === 0}
                className="min-h-[44px] max-w-[200px] sm:max-w-xs lg:max-w-sm bg-[#F7F6F2] border border-[#D6D8DC] rounded-lg px-3 py-2 text-sm font-medium text-[#1E242B] tabular-nums focus:border-[#C2410C] outline-none cursor-pointer"
              >
                {projects.length === 0 ? (
                  <option value="">Loading projects...</option>
                ) : (
                  projects.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.code} — {proj.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Notification Bell Panel Trigger */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  if (next) refreshNotifications();
                }}
                aria-expanded={notifOpen}
                aria-label={`Notifications (${unreadNotificationsCount} unread)`}
                className="min-w-[44px] min-h-[44px] px-2.5 flex items-center justify-center gap-1.5 rounded-lg border border-[#D6D8DC] bg-[#F7F6F2] hover:border-[#C2410C] text-[#1E242B] transition-colors cursor-pointer relative"
              >
                <Bell size={18} className={unreadNotificationsCount > 0 ? 'text-[#C2410C]' : 'text-[#525B66]'} />
                {unreadNotificationsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#C2410C] text-white text-[11px] font-mono font-bold tabular-nums leading-none">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#FFFFFF] border border-[#D6D8DC] rounded-xl shadow-lg z-50 overflow-hidden">
                  <div className="px-4 py-3 bg-[#1E242B] text-white flex items-center justify-between">
                    <div>
                      <p className="text-xs font-mono uppercase tracking-wider text-zinc-300">
                        Portal Inbox · {user?.role ?? ''}
                      </p>
                      <p className="text-sm font-semibold">
                        Notifications ({unreadNotificationsCount} unread)
                      </p>
                    </div>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markNotificationRead('all')}
                        className="min-h-[32px] px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-medium text-white flex items-center gap-1 cursor-pointer"
                      >
                        <Check size={12} /> Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-96 overflow-y-auto divide-y divide-[#D6D8DC]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#525B66]">
                        Belum ada notifikasi atau pengingat divisi saat ini.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3.5 text-sm transition-colors ${
                            n.isRead ? 'bg-[#FFFFFF]' : 'bg-amber-50/70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#F7F6F2] border border-[#D6D8DC] text-[#1E242B]">
                              {n.type}
                            </span>
                            <span className="text-[11px] font-mono text-[#525B66] tabular-nums">
                              {n.createdAt.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                          <p className="font-semibold text-[#1E242B] mt-1.5 text-xs">{n.title}</p>
                          <p className="text-xs text-[#525B66] mt-0.5 leading-relaxed">{n.message}</p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <Link
                              href={n.actionUrl}
                              onClick={() => {
                                if (!n.isRead) markNotificationRead(n.id);
                                setNotifOpen(false);
                              }}
                              className="text-xs font-semibold text-[#C2410C] hover:underline inline-flex items-center gap-1"
                            >
                              <span>Buka Modul</span>
                              <ExternalLink size={12} />
                            </Link>
                            {!n.isRead && (
                              <button
                                type="button"
                                onClick={() => markNotificationRead(n.id)}
                                className="text-[11px] font-mono text-[#525B66] hover:text-[#1E242B] cursor-pointer"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {user && portalMeta ? (
              <div className="flex items-center gap-3">
                <div className="text-right hidden md:block">
                  <p className="text-sm font-semibold text-[#1E242B] leading-tight">
                    {user.fullName}
                  </p>
                  <p className="text-xs font-mono text-[#525B66]">
                    {SSA_ROLE_LABELS[user.role]}
                  </p>
                </div>
                <span className="px-2.5 py-1.5 rounded-md bg-[#1E242B] text-white text-xs font-mono font-semibold tabular-nums">
                  {portalMeta.portalName}
                </span>
              </div>
            ) : (
              <span className="text-xs font-mono text-[#525B66]">Loading session...</span>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <ERPProvider>
      <DashboardContent>{children}</DashboardContent>
    </ERPProvider>
  );
}
