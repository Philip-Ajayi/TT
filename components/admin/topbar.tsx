// components/admin/topbar.tsx
'use client';

import React, { useState, useRef, useEffect } from "react";
import { useTheme } from "next-themes";
import { useSession, signOut } from "next-auth/react";
import {
  Menu,
  Sun,
  Moon,
  User,
  ChevronDown,
  LogOut,
  ShoppingBag,
  ExternalLink,
  PackageCheck,
  ArrowLeftRight,
  Bell,
  Building2,
  CheckCheck,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface TopbarProps {
  onMenuClick: () => void;
}

interface AdminNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  orderId?: string | null;
  facility: string;
  createdAt: string;
  isRead: boolean;
}

export default function AdminTopbar({ onMenuClick }: TopbarProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { data: session } = useSession();
  const [profileOpen, setProfileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Company Notification State
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const fetchAdminNotifications = async () => {
    try {
      const res = await fetch('/api/admin/notifications');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (e) {
      console.error('Failed to fetch admin notifications', e);
    }
  };

  useEffect(() => {
    setMounted(true);
    fetchAdminNotifications();
    const interval = setInterval(fetchAdminNotifications, 30000); // 30-sec polling
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotificationsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleMarkAsRead = async (notificationId: string, orderId?: string | null) => {
    try {
      await fetch('/api/admin/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId }),
      });

      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));

      if (orderId) {
        setNotificationsOpen(false);
        router.push(`/admin/orders?search=${orderId}`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await fetch('/api/admin/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error(err);
    }
  };

  if (!mounted) return <div className="h-16 bg-canvas-light dark:bg-canvas-dark border-b" />;

  const user = session?.user;
  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
    : "?";

  return (
    <header className="sticky top-0 z-20 h-16 flex items-center justify-between px-4 lg:px-8 bg-white/70 dark:bg-canvas-dark/70 backdrop-blur-lg border-b border-navy-deep/5 dark:border-white/5">
      {/* Mobile menu toggle */}
      <button
        onClick={onMenuClick}
        aria-label="Open menu"
        className="lg:hidden p-2 rounded-xl text-slate-blue dark:text-platinum hover:bg-navy-deep/5 dark:hover:bg-white/5"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Right-side actions */}
      <div className="flex items-center gap-2 sm:gap-4 ml-auto">
        {/* Quick Switch to Buyer/Customer View */}
        <Link
          href="/service"
          className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gold-polished/30 bg-gold-polished/5 dark:bg-gold-metallic/10 text-gold-polished dark:text-gold-metallic hover:bg-gold-polished hover:text-white dark:hover:bg-gold-metallic dark:hover:text-canvas-dark text-xs font-bold tracking-wide transition-all shadow-sm"
          title="Switch to customer ordering view"
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Customer View</span>
          <ExternalLink className="w-3 h-3 opacity-70" />
        </Link>

        {/* Company Notifications Popover */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => setNotificationsOpen(!notificationsOpen)}
            className="p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum hover:text-gold-polished dark:hover:text-gold-metallic transition-all relative cursor-pointer"
            title="Company Facility Alerts"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center shadow-md animate-pulse">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <AnimatePresence>
            {notificationsOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-navy-deep/10 dark:border-white/10 bg-white dark:bg-canvas-dark shadow-2xl p-3 z-50"
              >
                <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-navy-deep/5 dark:border-white/5">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Workspace Alerts ({unreadCount} unread)
                  </span>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllAsRead}
                      className="text-[10px] font-bold text-gold-polished dark:text-gold-metallic hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck className="w-3 h-3" /> Mark all read
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                  {notifications.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">
                      No notifications for your assigned facilities.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => handleMarkAsRead(n.id, n.orderId)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer text-left ${
                          !n.isRead
                            ? 'bg-amber-500/10 border-amber-500/20 font-semibold'
                            : 'border-navy-deep/5 dark:border-white/5 opacity-70 hover:opacity-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 mb-1">
                          <span className="flex items-center gap-1 font-bold text-gold-polished truncate max-w-[200px]">
                            <Building2 className="w-3 h-3 shrink-0" /> {n.facility}
                          </span>
                          {!n.isRead && (
                            <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                          )}
                        </div>
                        <h4 className="text-xs text-navy-deep dark:text-alabaster leading-snug">
                          {n.title}
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                          {n.message}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Theme toggle */}
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum hover:text-gold-polished dark:hover:text-gold-metallic transition-all cursor-pointer"
          aria-label="Toggle theme"
        >
          {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Profile dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center gap-2 px-2.5 sm:px-3 py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 hover:bg-gold-metallic/5 transition-all cursor-pointer"
          >
            <div className="w-7 h-7 rounded-full bg-gold-polished/20 dark:bg-gold-metallic/20 flex items-center justify-center text-xs font-bold text-gold-polished dark:text-gold-metallic">
              {initials}
            </div>
            <span className="hidden sm:block text-xs font-semibold uppercase tracking-wide text-slate-blue dark:text-platinum max-w-[140px] truncate">
              {user?.name || "Admin"}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-blue dark:text-platinum" />
          </button>

          <AnimatePresence>
            {profileOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute right-0 mt-2 w-56 rounded-2xl border border-navy-deep/10 dark:border-white/10 bg-white dark:bg-canvas-dark shadow-2xl p-1.5 z-50"
              >
                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Admin Workspace
                </div>

                <Link
                  href="/admin/profile"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-blue dark:text-platinum hover:bg-navy-deep/5 dark:hover:bg-white/5 transition-colors"
                >
                  <User className="w-4 h-4 text-slate-400" />
                  Admin Profile
                </Link>

                <div className="my-1 border-t border-navy-deep/5 dark:border-white/5" />

                <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Customer Workspace
                </div>

                <Link
                  href="/service"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-gold-polished dark:text-gold-pastel hover:bg-gold-polished/10 transition-colors"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Place Order / Services
                </Link>

                <Link
                  href="/orders"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-blue dark:text-platinum hover:bg-navy-deep/5 dark:hover:bg-white/5 transition-colors"
                >
                  <PackageCheck className="w-4 h-4 text-slate-400" />
                  My Personal Orders
                </Link>

                <div className="my-1 border-t border-navy-deep/5 dark:border-white/5" />

                <button
                  onClick={() => {
                    setProfileOpen(false);
                    signOut({ callbackUrl: "/admin/login" });
                  }}
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-slate-blue dark:text-platinum hover:bg-gold-polished/10 hover:text-gold-polished transition-colors cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                  Switch Account
                </button>

                <button
                  onClick={() => {
                    setProfileOpen(false);
                    signOut({ callbackUrl: "/" });
                  }}
                  className="flex items-center gap-2.5 w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}