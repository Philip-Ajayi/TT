// components/customer/navbar.tsx
'use client';

import React, { useEffect, useState, useRef } from "react";
import { useTheme } from "next-themes";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ShoppingBasket,
  Sun,
  Moon,
  Coins,
  Menu,
  X,
  User,
  ChevronDown,
  LogOut,
  Bell,
  CheckCheck,
  ExternalLink,
} from "lucide-react";
import { useCart, CurrencyInfo } from "@/context/cart-context";
import { useSession, signOut } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import CartDrawer from "./cart";

interface CustomerNotification {
  id: string;
  title: string;
  message: string;
  read: boolean;
  orderId?: string | null;
  createdAt: string;
}

export default function Navbar() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { items, currency, setCurrency, stack, fetchStack, stackLoading } = useCart();
  const { data: session } = useSession();
  const [mounted, setMounted] = useState(false);
  const [currencyDropdownOpen, setCurrencyDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Notification State
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    if (!session?.user) return;
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch (e) {
      console.error('Failed to fetch notifications', e);
    }
  };

  useEffect(() => {
    setMounted(true);
    const persistedCurrency = localStorage.getItem("tt_selected_currency");
    if (persistedCurrency && stack?.currencies) {
      try {
        const parsed = JSON.parse(persistedCurrency) as CurrencyInfo;
        const matched = stack.currencies.find((c) => c.id === parsed.id);
        if (matched) setCurrency(matched);
      } catch (e) {
        console.error("Error restoring currency configuration", e);
      }
    }
  }, [stack, setCurrency]);

  useEffect(() => {
    if (session?.user) {
      fetchNotifications();
      const interval = setInterval(fetchNotifications, 30000);
      return () => clearInterval(interval);
    }
  }, [session]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleMarkAsRead = async (notificationId: string, orderId?: string | null) => {
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId }),
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      if (orderId) {
        setNotificationsOpen(false);
        setMobileMenuOpen(false);
        router.push(`/orders/${orderId}`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markAll: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCurrencyChange = (curr: CurrencyInfo) => {
    setCurrency(curr);
    localStorage.setItem("tt_selected_currency", JSON.stringify(curr));
    setCurrencyDropdownOpen(false);
  };

  const handleOpenCart = () => {
    if (!stack && !stackLoading) fetchStack();
    setMobileMenuOpen(false);
    setCartDrawerOpen(true);
  };

  const totalCartQuantity = items.reduce((acc, currentItem) => acc + currentItem.quantity, 0);

  if (!mounted) {
    return (
      <div className="h-20 w-full bg-canvas-light dark:bg-canvas-dark border-b border-navy-deep/5 dark:border-white/5" />
    );
  }

  const user = session?.user;
  const initials = user?.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
    : "?";

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 h-20 z-50 border-b border-navy-deep/10 dark:border-white/5 bg-white/80 dark:bg-canvas-dark/80 backdrop-blur-md transition-all duration-300">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 group shrink-0" onClick={() => setMobileMenuOpen(false)}>
            <div className="relative h-12 w-12">
              <Image
                src="/Logo.png"
                alt="Logo"
                fill
                className="object-contain"
                priority
              />
            </div>
          </Link>

          {/* Desktop Controls */}
          <div className="hidden md:flex items-center gap-4 lg:gap-6">
            <Link
              href="/service"
              className="text-sm font-semibold tracking-wide hover:text-gold-polished dark:hover:text-gold-metallic transition-colors whitespace-nowrap"
            >
              Services Catalog
            </Link>

            <Link
              href="/orders"
              className="text-sm font-semibold tracking-wide hover:text-gold-polished dark:hover:text-gold-metallic transition-colors whitespace-nowrap"
            >
              Orders
            </Link>

            {/* Currency Dropdown */}
            <div className="relative">
              <button
                onClick={() => setCurrencyDropdownOpen(!currencyDropdownOpen)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider border border-navy-deep/10 dark:border-white/10 flex items-center gap-2 hover:bg-gold-metallic/5 transition-all whitespace-nowrap"
              >
                <Coins className="w-3.5 h-3.5 text-gold-polished dark:text-gold-metallic shrink-0" />
                {currency ? currency.code : "Currency"}
              </button>

              <AnimatePresence>
                {currencyDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute right-0 mt-2 w-48 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white dark:bg-canvas-dark shadow-2xl p-1 overflow-hidden z-50"
                  >
                    {stack?.currencies?.map((curr) => (
                      <button
                        key={curr.id}
                        onClick={() => handleCurrencyChange(curr)}
                        className={`w-full text-left px-4 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wide transition-colors ${
                          currency?.id === curr.id
                            ? "bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark"
                            : "hover:bg-navy-deep/5 dark:hover:bg-white/5 text-slate-blue dark:text-platinum"
                        }`}
                      >
                        {curr.code}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Theme Toggle */}
            <button
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              className="p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum hover:text-gold-polished dark:hover:text-gold-metallic transition-all"
              aria-label="Toggle Theme Mode"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Cart */}
            <button
              onClick={handleOpenCart}
              aria-label="Open shopping cart"
              className="relative p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum hover:text-gold-polished dark:hover:text-gold-metallic transition-all cursor-pointer"
            >
              <ShoppingBasket className="w-4 h-4" />
              {totalCartQuantity > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-[10px] font-black flex items-center justify-center shadow-md animate-pulse">
                  {totalCartQuantity}
                </span>
              )}
            </button>

            {/* Customer Notification Popover */}
            {session && (
              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => setNotificationsOpen(!notificationsOpen)}
                  aria-label="View notifications"
                  className="relative p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum hover:text-gold-polished dark:hover:text-gold-metallic transition-all cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-black flex items-center justify-center shadow-md animate-pulse">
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
                        <span className="text-xs font-bold uppercase tracking-wider">
                          Notifications ({unreadCount} unread)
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

                      <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                        {notifications.length === 0 ? (
                          <p className="text-xs text-slate-400 py-6 text-center">
                            No notifications yet.
                          </p>
                        ) : (
                          notifications.map((n) => (
                            <div
                              key={n.id}
                              onClick={() => handleMarkAsRead(n.id, n.orderId)}
                              className={`p-3 rounded-xl border transition-all cursor-pointer text-left ${
                                !n.read
                                  ? 'bg-gold-polished/5 border-gold-polished/20 font-semibold'
                                  : 'border-navy-deep/5 dark:border-white/5 opacity-70 hover:opacity-100'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <h4 className="text-xs text-navy-deep dark:text-alabaster">
                                  {n.title}
                                </h4>
                                {!n.read && (
                                  <span className="w-2 h-2 rounded-full bg-gold-polished shrink-0 mt-1" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                                {n.message}
                              </p>
                              {n.orderId && (
                                <span className="inline-flex items-center gap-1 text-[10px] text-gold-polished mt-1.5 font-bold">
                                  View Order <ExternalLink className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Profile / Sign In */}
            {session ? (
              <div className="relative">
                <button
                  onClick={() => setProfileOpen(!profileOpen)}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 hover:bg-gold-metallic/5 transition-all cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-full bg-gold-polished/20 dark:bg-gold-metallic/20 flex items-center justify-center text-xs font-bold text-gold-polished dark:text-gold-metallic">
                    {initials}
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-blue dark:text-platinum" />
                </button>

                <AnimatePresence>
                  {profileOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute right-0 mt-2 w-44 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white dark:bg-canvas-dark shadow-2xl p-1 z-50"
                    >
                      <Link
                        href="/profile"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2 w-full text-left px-4 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wide hover:bg-navy-deep/5 dark:hover:bg-white/5 text-slate-blue dark:text-platinum transition-colors"
                      >
                        <User className="w-4 h-4" />
                        Profile
                      </Link>
                      <button
                        onClick={() => {
                          setProfileOpen(false);
                          signOut({ callbackUrl: "/" });
                        }}
                        className="flex items-center gap-2 w-full text-left px-4 py-2.5 rounded-lg text-xs font-semibold uppercase tracking-wide hover:bg-red-50 dark:hover:bg-red-900/20 text-red-600 dark:text-red-400 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        Sign Out
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <Link
                href="/login"
                className="text-sm font-semibold tracking-wide hover:text-gold-polished dark:hover:text-gold-metallic transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <User className="w-4 h-4" />
                Sign In
              </Link>
            )}
          </div>

          {/* Mobile Toggles */}
          <div className="flex md:hidden items-center gap-2.5">
            {/* Mobile Notification Icon if Logged in */}
            {session && (
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setNotificationsOpen(!notificationsOpen);
                }}
                className="relative p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={handleOpenCart}
              aria-label="Open shopping cart"
              className="relative p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum"
            >
              <ShoppingBasket className="w-4 h-4" />
              {totalCartQuantity > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-[10px] font-black flex items-center justify-center shadow-md">
                  {totalCartQuantity}
                </span>
              )}
            </button>

            {/* Hamburger Button */}
            <button
              onClick={() => {
                setNotificationsOpen(false);
                setMobileMenuOpen(!mobileMenuOpen);
              }}
              aria-label="Toggle menu"
              className="p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* 👇 NEW: MOBILE DROPDOWN MENU */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25 }}
              className="md:hidden border-b border-navy-deep/10 dark:border-white/10 bg-white/95 dark:bg-canvas-dark/95 backdrop-blur-xl px-4 py-6 shadow-2xl overflow-hidden"
            >
              <div className="flex flex-col gap-4">
                {/* User Info Header if Logged In */}
                {session?.user && (
                  <div className="flex items-center gap-3 pb-3 border-b border-navy-deep/5 dark:border-white/5">
                    <div className="w-9 h-9 rounded-full bg-gold-polished/20 dark:bg-gold-metallic/20 flex items-center justify-center text-sm font-bold text-gold-polished dark:text-gold-metallic">
                      {initials}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-navy-deep dark:text-alabaster">
                        {session.user.name || "Customer"}
                      </p>
                      <p className="text-xs text-slate-400 truncate max-w-[200px]">
                        {session.user.email}
                      </p>
                    </div>
                  </div>
                )}

                {/* Navigation Links */}
                <Link
                  href="/service"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-base font-semibold text-navy-deep dark:text-alabaster hover:text-gold-polished py-1.5 transition-colors"
                >
                  Services Catalog
                </Link>

                <Link
                  href="/orders"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-base font-semibold text-navy-deep dark:text-alabaster hover:text-gold-polished py-1.5 transition-colors"
                >
                  Orders
                </Link>

                {session ? (
                  <Link
                    href="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-base font-semibold text-navy-deep dark:text-alabaster hover:text-gold-polished py-1.5 transition-colors"
                  >
                    My Profile
                  </Link>
                ) : (
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-base font-semibold text-gold-polished py-1.5 transition-colors"
                  >
                    Sign In
                  </Link>
                )}

                {/* Currency & Theme Row */}
                <div className="pt-4 border-t border-navy-deep/5 dark:border-white/5 flex items-center justify-between">
                  {/* Currency Picker */}
                  <div className="flex items-center gap-2">
                    <Coins className="w-4 h-4 text-gold-polished" />
                    <select
                      value={currency?.id || ""}
                      onChange={(e) => {
                        const selected = stack?.currencies?.find(
                          (c) => c.id === e.target.value
                        );
                        if (selected) handleCurrencyChange(selected);
                      }}
                      className="bg-transparent border border-navy-deep/10 dark:border-white/10 rounded-lg px-2.5 py-1 text-xs font-bold uppercase text-navy-deep dark:text-alabaster focus:outline-none"
                    >
                      {stack?.currencies?.map((c) => (
                        <option key={c.id} value={c.id} className="bg-white dark:bg-canvas-dark text-black dark:text-white">
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Dark Mode Toggle */}
                  <button
                    onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                    className="p-2 rounded-xl border border-navy-deep/10 dark:border-white/10 flex items-center gap-2 text-xs font-semibold text-slate-blue dark:text-platinum"
                  >
                    {theme === "dark" ? (
                      <>
                        <Sun className="w-4 h-4 text-gold-polished" /> Light Mode
                      </>
                    ) : (
                      <>
                        <Moon className="w-4 h-4 text-slate-blue" /> Dark Mode
                      </>
                    )}
                  </button>
                </div>

                {/* Sign Out Option */}
                {session && (
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      signOut({ callbackUrl: "/" });
                    }}
                    className="mt-2 w-full py-2.5 rounded-xl border border-red-200 dark:border-red-900/30 text-red-600 dark:text-red-400 font-semibold text-xs flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-4 h-4" /> Sign Out
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* Cart Drawer */}
      <CartDrawer isOpen={cartDrawerOpen} onClose={() => setCartDrawerOpen(false)} />
    </>
  );
}
