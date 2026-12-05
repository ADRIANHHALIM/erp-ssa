'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, Check, ExternalLink } from 'lucide-react';
import { ERPProvider, useERP } from '@/lib/erpContext';
import { SSA_PORTAL_META, SSA_ROLE_LABELS } from '@/lib/businessModules';
import {
  Badge,
  BrandLogo,
  EPC_NAV_ICON_MAP,
  EpcBeaconBellIcon,
  EpcChevronLeftIcon,
  EpcChevronRightIcon,
  EpcCommandIcon,
  EpcSignOutIcon,
  EpcSitePinIcon,
  LiveWorldClock,
} from '@/components/ui';

function getInitials(name?: string): string {
  if (!name) return 'OP';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function DashboardContent({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const {
    user,
    authStatus,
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
    if (authStatus !== 'authenticated') return;
    const interval = setInterval(() => {
      refreshNotifications();
    }, 30000);
    return () => clearInterval(interval);
  }, [authStatus, refreshNotifications]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setMobileDrawerOpen(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    if (!notifOpen && !mobileDrawerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setMobileDrawerOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (notifOpen && notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [notifOpen, mobileDrawerOpen]);

  const portalMeta = user ? SSA_PORTAL_META[user.role] : null;

  if (authStatus !== 'authenticated' || !user) {
    return (
      <div
        aria-busy="true"
        aria-label="Memuat sesi portal"
        className="flex min-h-dvh w-full bg-[#F3F6F4] text-[#14171A] font-sans p-3 gap-4"
      >
        <div className="hidden lg:flex w-[268px] shrink-0 rounded-[20px] bg-[#E2E8F0]/75 p-4 flex-col gap-3 animate-pulse">
          <div className="h-10 rounded-xl bg-white/70" />
          <div className="h-10 rounded-xl bg-white/50" />
          <div className="h-10 rounded-xl bg-white/50" />
          <div className="h-10 rounded-xl bg-white/50" />
          <div className="mt-auto h-10 rounded-xl bg-white/50" />
        </div>
        <div className="flex-1 flex flex-col gap-4 p-2 sm:p-4">
          <div className="h-12 rounded-2xl bg-white border border-[#D4DDD7] animate-pulse" />
          <div className="h-44 rounded-2xl bg-white border border-[#D4DDD7] animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-32 rounded-2xl bg-white border border-[#D4DDD7] animate-pulse" />
            <div className="h-32 rounded-2xl bg-white border border-[#D4DDD7] animate-pulse" />
            <div className="h-32 rounded-2xl bg-white border border-[#D4DDD7] animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh lg:h-screen w-full overflow-x-clip lg:overflow-hidden bg-[#F3F6F4] text-[#14171A] font-sans">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:bottom-6 sm:right-6 z-50 flex items-center justify-between gap-3 px-4 py-3 bg-[#14171A] text-white rounded-2xl shadow-[0_10px_28px_rgba(20,23,26,0.22)]"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#FF9A00] shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium">{toastMessage}</p>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-white hover:bg-white/10 cursor-pointer"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Desktop Floating Borderless Sidebar (20px radius on all 4 corners) */}
      <div className="hidden lg:block sticky top-0 h-screen p-3 shrink-0">
        <aside
          aria-label="Desktop sidebar"
          className={`h-full flex flex-col rounded-[20px] border-0 bg-[#FF9A00] text-[#14171A] shadow-[0_12px_30px_rgba(20,23,26,0.10)] transition-[width] duration-200 ${
            sidebarOpen ? 'w-[268px]' : 'w-[104px]'
          }`}
        >
          {sidebarOpen ? (
            <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
              <BrandLogo
                size="sm"
                tone="amber"
                showWordmark
                subtitle={portalMeta ? portalMeta.badge : 'EPC Operations'}
              />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-expanded={true}
                aria-label="Collapse navigation sidebar"
                title="Collapse sidebar"
                className="h-9 w-9 rounded-xl bg-[#14171A]/10 hover:bg-[#FFFFFF] text-[#14171A] transition-colors flex items-center justify-center shrink-0 cursor-pointer"
              >
                <EpcChevronLeftIcon size={18} />
              </button>
            </div>
          ) : (
            <div className="px-2.5 pt-3.5 pb-3 flex items-center justify-between gap-1.5 shrink-0">
              <BrandLogo size="sm" tone="amber" showWordmark={false} />
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-expanded={false}
                aria-label="Expand navigation sidebar"
                title="Expand sidebar"
                className="h-9 w-8 rounded-xl bg-[#14171A]/10 hover:bg-[#FFFFFF] text-[#14171A] transition-colors flex items-center justify-center shrink-0 cursor-pointer"
              >
                <EpcChevronRightIcon size={18} />
              </button>
            </div>
          )}

          <nav
            aria-label="Primary"
            className="flex-1 px-3 py-2 space-y-1.5 overflow-y-auto"
          >
            {visibleModules.map((item) => {
              const isActive =
                item.href === '/dashboard'
                  ? pathname === '/dashboard'
                  : pathname.startsWith(item.href);
              const IconComponent = EPC_NAV_ICON_MAP[item.iconName] ?? EpcCommandIcon;

              if (!sidebarOpen) {
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    title={item.label}
                    aria-label={item.label}
                    className={`h-11 w-11 mx-auto rounded-xl flex items-center justify-center transition-colors ${
                      isActive
                        ? 'bg-[#FFFFFF] text-[#FF5A22] shadow-[0_2px_8px_rgba(20,23,26,0.10)]'
                        : 'text-[#14171A] hover:bg-[#14171A]/10'
                    }`}
                  >
                    <IconComponent size={22} />
                  </Link>
                );
              }

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                    isActive
                      ? 'bg-[#FFFFFF] text-[#14171A] font-semibold shadow-[0_2px_8px_rgba(20,23,26,0.10)]'
                      : 'text-[#14171A] hover:bg-[#14171A]/10 font-medium'
                  }`}
                >
                  <IconComponent
                    size={20}
                    className={`shrink-0 ${isActive ? 'text-[#FF5A22]' : 'text-[#14171A]'}`}
                  />
                  <div className="flex items-center justify-between w-full min-w-0">
                    <span className="text-sm truncate">{item.label}</span>
                    {item.badge && (
                      <span
                        className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ml-2 ${
                          isActive
                            ? 'bg-[#FF5A22] text-[#14171A]'
                            : 'bg-[#14171A]/12 text-[#14171A]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </nav>

          <div className="p-3 shrink-0">
            {sidebarOpen ? (
              <button
                type="button"
                onClick={logout}
                className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-xl bg-[#14171A]/10 hover:bg-[#FFFFFF] text-[#14171A] font-semibold transition-colors cursor-pointer"
              >
                <EpcSignOutIcon size={20} className="shrink-0" />
                <span className="text-sm">Keluar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={logout}
                aria-label="Sign Out"
                title="Keluar"
                className="h-11 w-11 mx-auto rounded-xl flex items-center justify-center bg-[#14171A]/10 hover:bg-[#FFFFFF] text-[#14171A] transition-colors cursor-pointer"
              >
                <EpcSignOutIcon size={20} />
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Mobile Floating Drawer */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileDrawerOpen(false);
          }}
          className="fixed inset-0 z-50 bg-[#14171A]/40 p-3 flex lg:hidden"
        >
          <aside className="w-[min(280px,calc(100vw-24px))] h-full flex flex-col rounded-[20px] border-0 bg-[#FF9A00] text-[#14171A] shadow-[0_14px_34px_rgba(20,23,26,0.22)]">
            <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
              <BrandLogo
                size="sm"
                tone="amber"
                showWordmark
                subtitle={portalMeta ? portalMeta.badge : 'EPC Operations'}
              />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="h-11 w-11 rounded-xl bg-[#14171A]/10 hover:bg-[#FFFFFF] text-[#14171A] flex items-center justify-center cursor-pointer"
              >
                <EpcChevronLeftIcon size={18} />
              </button>
            </div>

            <nav aria-label="Mobile primary" className="flex-1 px-3 py-2 space-y-1.5 overflow-y-auto">
              {visibleModules.map((item) => {
                const isActive =
                  item.href === '/dashboard'
                    ? pathname === '/dashboard'
                    : pathname.startsWith(item.href);
                const IconComponent = EPC_NAV_ICON_MAP[item.iconName] ?? EpcCommandIcon;

                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={`min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                      isActive
                        ? 'bg-[#FFFFFF] text-[#14171A] font-semibold shadow-[0_2px_8px_rgba(20,23,26,0.10)]'
                        : 'text-[#14171A] hover:bg-[#14171A]/10 font-medium'
                    }`}
                  >
                    <IconComponent
                      size={20}
                      className={`shrink-0 ${isActive ? 'text-[#FF5A22]' : 'text-[#14171A]'}`}
                    />
                    <span className="text-sm truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="p-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  void logout();
                }}
                className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-xl bg-[#14171A]/10 hover:bg-[#FFFFFF] text-[#14171A] font-semibold transition-colors cursor-pointer"
              >
                <EpcSignOutIcon size={20} className="shrink-0" />
                <span className="text-sm">Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-transparent border-0 px-3 sm:px-5 lg:px-6 pt-3 pb-2 flex flex-col gap-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden h-11 w-11 rounded-2xl bg-[#FFFFFF] border border-[#D4DDD7] shadow-[0_3px_12px_rgba(20,23,26,0.05)] flex items-center justify-center text-[#14171A] hover:border-[#FF9A00] transition-colors cursor-pointer shrink-0"
              >
                <Menu size={18} aria-hidden="true" />
              </button>

              <div className="lg:hidden shrink-0">
                <BrandLogo size="sm" tone="light" showWordmark={false} />
              </div>

              {portalMeta && (
                <div className="hidden sm:inline-flex min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#FFFFFF] border border-[#D4DDD7] shadow-[0_3px_12px_rgba(20,23,26,0.05)] items-center gap-2 min-w-0 max-w-[260px]">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full bg-[#FF5A22] shrink-0"
                  />
                  <span className="text-xs font-mono font-bold uppercase tracking-wide text-[#14171A] truncate">
                    {portalMeta.portalName}
                  </span>
                </div>
              )}

              <div className="hidden sm:inline-flex min-h-[44px] px-3 py-1 rounded-2xl bg-[#FFFFFF] border border-[#D4DDD7] shadow-[0_3px_12px_rgba(20,23,26,0.05)] items-center gap-2 min-w-0 flex-1 max-w-sm">
                <EpcSitePinIcon size={18} className="text-[#14171A] shrink-0" />
                <label htmlFor="global-project-select" className="sr-only">
                  Active Project
                </label>
                <select
                  id="global-project-select"
                  value={activeProjectId}
                  onChange={(e) => setActiveProjectId(e.target.value)}
                  disabled={loading || projects.length === 0}
                  className="min-h-[36px] w-full min-w-0 bg-transparent border-0 text-sm font-medium text-[#14171A] tabular-nums focus:outline-none cursor-pointer truncate"
                >
                  {projects.length === 0 ? (
                    <option value="">
                      {loading ? 'Loading projects...' : 'Belum ada proyek'}
                    </option>
                  ) : (
                    projects.map((proj) => (
                      <option key={proj.id} value={proj.id}>
                        {proj.code} : {proj.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <LiveWorldClock />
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
                  className="min-w-[44px] h-11 px-3 rounded-2xl bg-[#FFFFFF] border border-[#D4DDD7] shadow-[0_3px_12px_rgba(20,23,26,0.05)] inline-flex items-center justify-center gap-1.5 text-[#14171A] hover:border-[#FF9A00] transition-colors cursor-pointer"
                >
                  <EpcBeaconBellIcon size={19} className="text-[#14171A]" />
                  {unreadNotificationsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-[#FF5A22] text-[#14171A] text-[11px] font-mono font-bold tabular-nums leading-none">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 max-h-[75dvh] flex flex-col bg-[#FFFFFF] border border-[#D4DDD7] rounded-[20px] shadow-[0_12px_32px_rgba(20,23,26,0.14)] z-50 overflow-hidden">
                    <div className="px-4 py-3 bg-[#FF9A00] text-[#14171A] flex items-center justify-between gap-2 shrink-0">
                      <div className="min-w-0">
                        <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#14171A] truncate">
                          Portal Inbox · {user?.role ?? ''}
                        </p>
                        <p className="text-sm font-semibold text-[#14171A]">
                          Notifications ({unreadNotificationsCount} unread)
                        </p>
                      </div>
                      {unreadNotificationsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markNotificationRead('all')}
                          className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#FFFFFF] text-[#14171A] text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Check size={12} aria-hidden="true" /> Mark all read
                        </button>
                      )}
                    </div>

                    <div className="overflow-y-auto divide-y divide-[#D4DDD7] flex-1">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-[#4B555E]">
                          Belum ada notifikasi atau pengingat divisi saat ini.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`p-3.5 text-sm transition-colors ${
                              n.isRead ? 'bg-[#FFFFFF]' : 'bg-[#FF9A00]/12'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <Badge variant={n.isRead ? 'neutral' : 'lemon'}>{n.type}</Badge>
                              <span className="text-[11px] font-mono text-[#4B555E] tabular-nums shrink-0">
                                {n.createdAt.slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>
                            <p className="font-semibold text-[#14171A] mt-1.5 text-xs">{n.title}</p>
                            <p className="text-xs text-[#4B555E] mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <Link
                                href={n.actionUrl}
                                onClick={() => {
                                  if (!n.isRead) markNotificationRead(n.id);
                                  setNotifOpen(false);
                                }}
                                className="text-xs font-semibold text-[#B83509] hover:underline inline-flex items-center gap-1 min-h-[32px]"
                              >
                                <span>Buka Modul</span>
                                <ExternalLink size={12} aria-hidden="true" />
                              </Link>
                              {!n.isRead && (
                                <button
                                  type="button"
                                  onClick={() => markNotificationRead(n.id)}
                                  className="text-[11px] font-mono text-[#4B555E] hover:text-[#14171A] cursor-pointer min-h-[32px] px-2"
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

              {user ? (
                <div className="min-h-[44px] pl-1.5 pr-2 sm:pr-3.5 py-1 rounded-2xl bg-[#FFFFFF] border border-[#D4DDD7] shadow-[0_3px_12px_rgba(20,23,26,0.05)] inline-flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-xl bg-[#FF9A00] text-[#14171A] font-mono text-xs font-bold flex items-center justify-center shrink-0"
                  >
                    {getInitials(user.fullName)}
                  </span>
                  <div className="hidden md:block leading-tight">
                    <p className="text-xs font-bold text-[#14171A]">{user.fullName}</p>
                    <p className="text-[11px] font-mono text-[#4B555E]">
                      {SSA_ROLE_LABELS[user.role]}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="min-h-[44px] px-3 py-2 rounded-2xl bg-[#FFFFFF] border border-[#D4DDD7] text-xs font-mono text-[#4B555E] inline-flex items-center">
                  Loading...
                </div>
              )}
            </div>
          </div>

          {/* Mobile Row 2: Full-width Portal & Project Selector for 320px-639px phones */}
          <div className="flex sm:hidden flex-col gap-2 min-w-0">
            {portalMeta && (
              <div className="min-h-[38px] px-3 py-1.5 rounded-2xl bg-[#FFFFFF] border border-[#D4DDD7] shadow-[0_3px_12px_rgba(20,23,26,0.05)] inline-flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-[#FF5A22] shrink-0"
                />
                <span className="text-[11px] font-mono font-bold uppercase tracking-wide text-[#14171A] truncate">
                  {portalMeta.portalName}
                </span>
              </div>
            )}

            <div className="min-h-[44px] px-3 py-1 rounded-2xl bg-[#FFFFFF] border border-[#D4DDD7] shadow-[0_3px_12px_rgba(20,23,26,0.05)] flex items-center gap-2 min-w-0 w-full">
              <EpcSitePinIcon size={18} className="text-[#14171A] shrink-0" />
              <label htmlFor="mobile-project-select" className="sr-only">
                Active Project
              </label>
              <select
                id="mobile-project-select"
                value={activeProjectId}
                onChange={(e) => setActiveProjectId(e.target.value)}
                disabled={loading || projects.length === 0}
                className="min-h-[36px] w-full min-w-0 bg-transparent border-0 text-sm font-medium text-[#14171A] tabular-nums focus:outline-none cursor-pointer truncate"
              >
                {projects.length === 0 ? (
                  <option value="">
                    {loading ? 'Loading projects...' : 'Belum ada proyek'}
                  </option>
                ) : (
                  projects.map((proj) => (
                    <option key={proj.id} value={proj.id}>
                      {proj.code} : {proj.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0 overflow-y-auto pt-2">
          <div className="w-full max-w-[1600px] mx-auto px-3 sm:px-5 lg:px-6 pb-8">
            {children}
          </div>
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
