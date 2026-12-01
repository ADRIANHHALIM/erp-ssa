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
  X,
  Building2,
  Bell,
  Check,
  ExternalLink,
} from 'lucide-react';
import { ERPProvider, useERP } from '@/lib/erpContext';
import { SSA_PORTAL_META, SSA_ROLE_LABELS } from '@/lib/businessModules';
import { Badge, BrandLogo } from '@/components/ui';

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
    <div className="flex h-screen bg-[var(--ssa-cream)] text-[var(--ssa-ink)] font-sans">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 bg-[var(--ssa-olive-deep)] border border-[var(--ssa-lemon)] text-[var(--ssa-cream)] rounded-xl"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--ssa-lemon)] shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium">{toastMessage}</p>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--ssa-cream)] hover:bg-white/10 cursor-pointer"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 20% Primary Brand Sidebar (#7B9268) */}
      <aside
        className={`${
          sidebarOpen ? 'w-68' : 'w-20'
        } bg-[var(--ssa-olive)] text-[var(--ssa-ink)] border-r border-[var(--ssa-olive-deep)]/40 transition-all duration-200 flex flex-col shrink-0`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-[var(--ssa-olive-deep)]/25 shrink-0">
          <BrandLogo
            size="md"
            tone="olive"
            showWordmark={sidebarOpen}
            subtitle={portalMeta ? portalMeta.badge : 'EPC Operations'}
          />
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
                    ? 'bg-[var(--ssa-lemon)] text-[var(--ssa-ink)] font-bold border border-[var(--ssa-olive-deep)]/35'
                    : 'text-[var(--ssa-ink)] hover:bg-[var(--ssa-cream)]/35 font-medium'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-1 bg-[var(--ssa-olive-deep)] rounded-r"
                  />
                )}
                <IconComponent
                  size={18}
                  aria-hidden="true"
                  className={`shrink-0 ${
                    isActive ? 'text-[var(--ssa-olive-deep)]' : 'text-[var(--ssa-ink)]'
                  }`}
                />
                {sidebarOpen && (
                  <div className="flex items-center justify-between w-full min-w-0">
                    <span className="text-sm truncate">{item.label}</span>
                    {item.badge && (
                      <span
                        className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded tabular-nums shrink-0 ml-2 ${
                          isActive
                            ? 'bg-[var(--ssa-olive-deep)] text-[var(--ssa-cream)]'
                            : 'bg-[var(--ssa-cream)]/70 text-[var(--ssa-ink)]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--ssa-olive-deep)]/25 shrink-0">
          <button
            type="button"
            onClick={logout}
            className="w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded-lg text-[var(--ssa-ink)] hover:bg-[var(--ssa-cream)]/40 transition-colors cursor-pointer font-medium"
          >
            <LogOut size={18} className="shrink-0" aria-hidden="true" />
            {sidebarOpen && <span className="text-sm">Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-16 bg-[var(--ssa-surface)] border-b border-[var(--ssa-border)] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-expanded={sidebarOpen}
              aria-label="Toggle navigation sidebar"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-pure)] text-[var(--ssa-ink)] hover:border-[var(--ssa-olive)] hover:bg-[var(--ssa-sage-soft)] transition-colors cursor-pointer shrink-0"
            >
              <Menu size={18} aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <Building2
                size={16}
                className="text-[var(--ssa-olive-deep)] shrink-0 hidden sm:block"
                aria-hidden="true"
              />
              <label htmlFor="global-project-select" className="sr-only">
                Active Project
              </label>
              <select
                id="global-project-select"
                value={activeProjectId}
                onChange={(e) => setActiveProjectId(e.target.value)}
                disabled={loading || projects.length === 0}
                className="min-h-[44px] max-w-[200px] sm:max-w-xs lg:max-w-sm bg-[var(--ssa-surface-pure)] border border-[var(--ssa-border)] rounded-lg px-3 py-2 text-sm font-medium text-[var(--ssa-ink)] tabular-nums focus:border-[var(--ssa-olive-deep)] outline-none cursor-pointer"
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
                className="min-w-[44px] min-h-[44px] px-2.5 flex items-center justify-center gap-1.5 rounded-lg border border-[var(--ssa-border)] bg-[var(--ssa-surface-pure)] hover:border-[var(--ssa-olive)] text-[var(--ssa-ink)] transition-colors cursor-pointer relative"
              >
                <Bell
                  size={18}
                  aria-hidden="true"
                  className={
                    unreadNotificationsCount > 0
                      ? 'text-[var(--ssa-olive-deep)]'
                      : 'text-[var(--ssa-ink-muted)]'
                  }
                />
                {unreadNotificationsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--ssa-lemon)] border border-[var(--ssa-olive)] text-[var(--ssa-ink)] text-[11px] font-mono font-bold tabular-nums leading-none">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[var(--ssa-surface)] border border-[var(--ssa-border)] rounded-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 bg-[var(--ssa-olive-deep)] text-[var(--ssa-cream)] flex items-center justify-between">
                    <div>
                      <p className="text-xs font-mono uppercase tracking-wider text-[var(--ssa-lemon)]">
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
                        className="min-h-[36px] px-2.5 py-1 rounded bg-[var(--ssa-lemon)] text-[var(--ssa-ink)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Check size={12} aria-hidden="true" /> Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-96 overflow-y-auto divide-y divide-[var(--ssa-border)]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[var(--ssa-ink-muted)]">
                        Belum ada notifikasi atau pengingat divisi saat ini.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3.5 text-sm transition-colors ${
                            n.isRead ? 'bg-[var(--ssa-surface)]' : 'bg-[var(--ssa-lemon)]/25'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <Badge variant={n.isRead ? 'neutral' : 'lemon'}>{n.type}</Badge>
                            <span className="text-[11px] font-mono text-[var(--ssa-ink-muted)] tabular-nums">
                              {n.createdAt.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                          <p className="font-semibold text-[var(--ssa-ink)] mt-1.5 text-xs">
                            {n.title}
                          </p>
                          <p className="text-xs text-[var(--ssa-ink-muted)] mt-0.5 leading-relaxed">
                            {n.message}
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <Link
                              href={n.actionUrl}
                              onClick={() => {
                                if (!n.isRead) markNotificationRead(n.id);
                                setNotifOpen(false);
                              }}
                              className="text-xs font-semibold text-[var(--ssa-olive-deep)] hover:underline inline-flex items-center gap-1"
                            >
                              <span>Buka Modul</span>
                              <ExternalLink size={12} aria-hidden="true" />
                            </Link>
                            {!n.isRead && (
                              <button
                                type="button"
                                onClick={() => markNotificationRead(n.id)}
                                className="text-[11px] font-mono text-[var(--ssa-ink-muted)] hover:text-[var(--ssa-ink)] cursor-pointer"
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
                  <p className="text-sm font-semibold text-[var(--ssa-ink)] leading-tight">
                    {user.fullName}
                  </p>
                  <p className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                    {SSA_ROLE_LABELS[user.role]}
                  </p>
                </div>
                <Badge variant="olive" className="py-1.5">
                  {portalMeta.portalName}
                </Badge>
              </div>
            ) : (
              <span className="text-xs font-mono text-[var(--ssa-ink-muted)]">
                Loading session...
              </span>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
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
