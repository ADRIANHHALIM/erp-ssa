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

  return (
    <div className="flex min-h-dvh lg:h-screen w-full overflow-x-clip lg:overflow-hidden bg-[#FBF9CA] text-[#161F12] font-sans">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 inset-x-3 sm:inset-x-auto sm:bottom-6 sm:right-6 z-50 flex items-center justify-between gap-3 px-4 py-3 bg-[#4A5D3B] text-[#FBF9CA] rounded-2xl shadow-[0_10px_28px_rgba(22,31,18,0.18)]"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#F2F098] shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium">{toastMessage}</p>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-[#FBF9CA] hover:bg-white/10 cursor-pointer"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Desktop Floating Borderless Sidebar (20px radius on all 4 corners) */}
      <div className="hidden lg:block sticky top-0 h-screen p-3 shrink-0">
        <aside
          aria-label="Desktop sidebar"
          className={`h-full flex flex-col rounded-[20px] border-0 bg-[#7B9268] text-[#161F12] shadow-[0_10px_28px_rgba(22,31,18,0.10)] transition-all duration-200 ${
            sidebarOpen ? 'w-[268px]' : 'w-[104px]'
          }`}
        >
          {sidebarOpen ? (
            <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
              <BrandLogo
                size="sm"
                tone="olive"
                showWordmark
                subtitle={portalMeta ? portalMeta.badge : 'EPC Operations'}
              />
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-expanded={true}
                aria-label="Collapse navigation sidebar"
                title="Collapse sidebar"
                className="h-9 w-9 rounded-xl bg-[#FBF9CA]/20 hover:bg-[#F2F098] text-[#161F12] transition-colors flex items-center justify-center shrink-0 cursor-pointer"
              >
                <EpcChevronLeftIcon size={18} />
              </button>
            </div>
          ) : (
            <div className="px-2.5 pt-3.5 pb-3 flex items-center justify-between gap-1.5 shrink-0">
              <BrandLogo size="sm" tone="olive" showWordmark={false} />
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-expanded={false}
                aria-label="Expand navigation sidebar"
                title="Expand sidebar"
                className="h-9 w-8 rounded-xl bg-[#FBF9CA]/22 hover:bg-[#F2F098] text-[#161F12] transition-colors flex items-center justify-center shrink-0 cursor-pointer"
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
                        ? 'bg-[#F2F098] text-[#161F12]'
                        : 'text-[#161F12] hover:bg-[#FBF9CA]/28'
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
                      ? 'bg-[#F2F098] text-[#161F12] font-bold'
                      : 'text-[#161F12] hover:bg-[#FBF9CA]/28 font-medium'
                  }`}
                >
                  <IconComponent size={20} className="shrink-0" />
                  <div className="flex items-center justify-between w-full min-w-0">
                    <span className="text-sm truncate">{item.label}</span>
                    {item.badge && (
                      <span
                        className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md tabular-nums shrink-0 ml-2 ${
                          isActive
                            ? 'bg-[#4A5D3B] text-[#FBF9CA]'
                            : 'bg-[#FBF9CA]/55 text-[#161F12]'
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
                className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-xl bg-[#FBF9CA]/16 hover:bg-[#F2F098] text-[#161F12] font-semibold transition-colors cursor-pointer"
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
                className="h-11 w-11 mx-auto rounded-xl flex items-center justify-center bg-[#FBF9CA]/16 hover:bg-[#F2F098] text-[#161F12] transition-colors cursor-pointer"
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
          className="fixed inset-0 z-50 bg-[#161F12]/40 p-3 flex lg:hidden"
        >
          <aside className="w-[min(280px,calc(100vw-24px))] h-full flex flex-col rounded-[20px] border-0 bg-[#7B9268] text-[#161F12] shadow-[0_14px_34px_rgba(22,31,18,0.20)]">
            <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
              <BrandLogo
                size="sm"
                tone="olive"
                showWordmark
                subtitle={portalMeta ? portalMeta.badge : 'EPC Operations'}
              />
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="h-11 w-11 rounded-xl bg-[#FBF9CA]/20 hover:bg-[#F2F098] text-[#161F12] flex items-center justify-center cursor-pointer"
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
                        ? 'bg-[#F2F098] text-[#161F12] font-bold'
                        : 'text-[#161F12] hover:bg-[#FBF9CA]/28 font-medium'
                    }`}
                  >
                    <IconComponent size={20} className="shrink-0" />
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
                className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-xl bg-[#FBF9CA]/16 hover:bg-[#F2F098] text-[#161F12] font-semibold transition-colors cursor-pointer"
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
                className="lg:hidden h-11 w-11 rounded-2xl bg-[#FFFDF5]/95 border border-[#9CB687]/45 shadow-[0_3px_12px_rgba(22,31,18,0.05)] flex items-center justify-center text-[#161F12] hover:bg-[#F2F098]/50 transition-colors cursor-pointer shrink-0"
              >
                <Menu size={18} aria-hidden="true" />
              </button>

              <div className="lg:hidden shrink-0">
                <BrandLogo size="sm" tone="light" showWordmark={false} />
              </div>

              {portalMeta && (
                <div className="hidden sm:inline-flex min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#FFFDF5]/95 border border-[#9CB687]/45 shadow-[0_3px_12px_rgba(22,31,18,0.05)] items-center gap-2 min-w-0 max-w-[260px]">
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-2.5 rounded-full bg-[#F2F098] ring-1 ring-[#7B9268] shrink-0"
                  />
                  <span className="text-xs font-mono font-bold uppercase tracking-wide text-[#161F12] truncate">
                    {portalMeta.portalName}
                  </span>
                </div>
              )}

              <div className="hidden sm:inline-flex min-h-[44px] px-3 py-1 rounded-2xl bg-[#FFFDF5]/95 border border-[#9CB687]/45 shadow-[0_3px_12px_rgba(22,31,18,0.05)] items-center gap-2 min-w-0 flex-1 max-w-sm">
                <EpcSitePinIcon size={18} className="text-[#4A5D3B] shrink-0" />
                <label htmlFor="global-project-select" className="sr-only">
                  Active Project
                </label>
                <select
                  id="global-project-select"
                  value={activeProjectId}
                  onChange={(e) => setActiveProjectId(e.target.value)}
                  disabled={loading || projects.length === 0}
                  className="min-h-[36px] w-full min-w-0 bg-transparent border-0 text-sm font-medium text-[#161F12] tabular-nums focus:outline-none cursor-pointer truncate"
                >
                  {projects.length === 0 ? (
                    <option value="">Loading projects...</option>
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
                  className="min-w-[44px] h-11 px-3 rounded-2xl bg-[#FFFDF5]/95 border border-[#9CB687]/45 shadow-[0_3px_12px_rgba(22,31,18,0.05)] inline-flex items-center justify-center gap-1.5 text-[#161F12] hover:bg-[#F2F098]/50 transition-colors cursor-pointer"
                >
                  <EpcBeaconBellIcon size={19} className="text-[#4A5D3B]" />
                  {unreadNotificationsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-md bg-[#F2F098] text-[#161F12] text-[11px] font-mono font-bold tabular-nums leading-none">
                      {unreadNotificationsCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 max-h-[75dvh] flex flex-col bg-[#FFFDF5] border border-[#9CB687]/45 rounded-[20px] shadow-[0_12px_32px_rgba(22,31,18,0.12)] z-50 overflow-hidden">
                    <div className="px-4 py-3 bg-[#7B9268] text-[#161F12] flex items-center justify-between gap-2 shrink-0">
                      <div className="min-w-0">
                        <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#161F12] truncate">
                          Portal Inbox · {user?.role ?? ''}
                        </p>
                        <p className="text-sm font-semibold text-[#161F12]">
                          Notifications ({unreadNotificationsCount} unread)
                        </p>
                      </div>
                      {unreadNotificationsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markNotificationRead('all')}
                          className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#F2F098] text-[#161F12] text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Check size={12} aria-hidden="true" /> Mark all read
                        </button>
                      )}
                    </div>

                    <div className="overflow-y-auto divide-y divide-[#9CB687]/30 flex-1">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-[#3F4D36]">
                          Belum ada notifikasi atau pengingat divisi saat ini.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`p-3.5 text-sm transition-colors ${
                              n.isRead ? 'bg-[#FFFDF5]' : 'bg-[#F2F098]/30'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <Badge variant={n.isRead ? 'neutral' : 'lemon'}>{n.type}</Badge>
                              <span className="text-[11px] font-mono text-[#3F4D36] tabular-nums shrink-0">
                                {n.createdAt.slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>
                            <p className="font-semibold text-[#161F12] mt-1.5 text-xs">{n.title}</p>
                            <p className="text-xs text-[#3F4D36] mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                            <div className="mt-2 flex items-center justify-between gap-2">
                              <Link
                                href={n.actionUrl}
                                onClick={() => {
                                  if (!n.isRead) markNotificationRead(n.id);
                                  setNotifOpen(false);
                                }}
                                className="text-xs font-semibold text-[#4A5D3B] hover:underline inline-flex items-center gap-1 min-h-[32px]"
                              >
                                <span>Buka Modul</span>
                                <ExternalLink size={12} aria-hidden="true" />
                              </Link>
                              {!n.isRead && (
                                <button
                                  type="button"
                                  onClick={() => markNotificationRead(n.id)}
                                  className="text-[11px] font-mono text-[#3F4D36] hover:text-[#161F12] cursor-pointer min-h-[32px] px-2"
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
                <div className="min-h-[44px] pl-1.5 pr-2 sm:pr-3.5 py-1 rounded-2xl bg-[#FFFDF5]/95 border border-[#9CB687]/45 shadow-[0_3px_12px_rgba(22,31,18,0.05)] inline-flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-xl bg-[#7B9268] text-[#161F12] font-mono text-xs font-bold flex items-center justify-center shrink-0"
                  >
                    {getInitials(user.fullName)}
                  </span>
                  <div className="hidden md:block leading-tight">
                    <p className="text-xs font-bold text-[#161F12]">{user.fullName}</p>
                    <p className="text-[11px] font-mono text-[#3F4D36]">
                      {SSA_ROLE_LABELS[user.role]}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="min-h-[44px] px-3 py-2 rounded-2xl bg-[#FFFDF5]/95 border border-[#9CB687]/45 text-xs font-mono text-[#3F4D36] inline-flex items-center">
                  Loading...
                </div>
              )}
            </div>
          </div>

          {/* Mobile Row 2: Full-width Portal & Project Selector for 320px-639px phones */}
          <div className="flex sm:hidden flex-col gap-2 min-w-0">
            {portalMeta && (
              <div className="min-h-[38px] px-3 py-1.5 rounded-2xl bg-[#FFFDF5]/95 border border-[#9CB687]/45 shadow-[0_3px_12px_rgba(22,31,18,0.05)] inline-flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full bg-[#F2F098] ring-1 ring-[#7B9268] shrink-0"
                />
                <span className="text-[11px] font-mono font-bold uppercase tracking-wide text-[#161F12] truncate">
                  {portalMeta.portalName}
                </span>
              </div>
            )}

            <div className="min-h-[44px] px-3 py-1 rounded-2xl bg-[#FFFDF5]/95 border border-[#9CB687]/45 shadow-[0_3px_12px_rgba(22,31,18,0.05)] flex items-center gap-2 min-w-0 w-full">
              <EpcSitePinIcon size={18} className="text-[#4A5D3B] shrink-0" />
              <label htmlFor="mobile-project-select" className="sr-only">
                Active Project
              </label>
              <select
                id="mobile-project-select"
                value={activeProjectId}
                onChange={(e) => setActiveProjectId(e.target.value)}
                disabled={loading || projects.length === 0}
                className="min-h-[36px] w-full min-w-0 bg-transparent border-0 text-sm font-medium text-[#161F12] tabular-nums focus:outline-none cursor-pointer truncate"
              >
                {projects.length === 0 ? (
                  <option value="">Loading projects...</option>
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
