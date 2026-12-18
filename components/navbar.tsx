// components/Navbar.tsx
"use client";

import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import Image from "next/image";
import { Sun, Moon, Monitor, Menu, X, ShieldCheck, User } from "lucide-react";
import { motion, useScroll } from "framer-motion";
import Link from "next/link";
import { useSession } from "next-auth/react";

export default function Navbar() {
  const [mounted, setMounted] = useState(false);
  const { theme, setTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { scrollYProgress } = useScroll();
  const { data: session } = useSession();

  const user = session?.user as any;
  const userRole = user?.role;
  const isAdminOrSuperAdmin = userRole === "admin" || userRole === "superadmin";

  useEffect(() => setMounted(true), []);

  const navLinks = [
    { name: "Home", href: "/#home" },
    { name: "How It Works", href: "/#how-it-works" },
    { name: "Our Services", href: "/#services" },
    { name: "Why TT", href: "/#why-tt" },
    { name: "Coverage", href: "/#coverage" },
  ];

  return (
    <header className="fixed top-0 left-0 w-full h-20 z-[9999] liquid-glass-light dark:liquid-glass-dark border-b border-navy-deep/10 dark:border-gold-metallic/10 transition-all duration-300">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 group">
          <div className="relative h-10 w-10">
            <Image
              src="/Logo.png"
              alt="Logo"
              fill
              className="object-contain"
              priority
            />
          </div>
        </Link>

        {/* Desktop Anchor Architecture */}
        <nav className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              href={link.href}
              className="text-sm font-medium text-slate-blue dark:text-platinum hover:text-gold-polished dark:hover:text-gold-metallic transition-colors duration-200 relative group"
            >
              {link.name}
              <span className="absolute bottom-[-6px] left-0 w-0 h-[2px] bg-gold-polished dark:bg-gold-metallic group-hover:w-full transition-all duration-300" />
            </Link>
          ))}
        </nav>

        {/* Action Controls Matrix */}
        <div className="hidden md:flex items-center gap-4">
          {/* Admin shortcut if logged in as admin/superadmin */}
          {isAdminOrSuperAdmin && (
            <Link
              href="/admin"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border border-gold-polished/40 text-gold-polished dark:text-gold-metallic hover:bg-gold-polished/10 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin Portal
            </Link>
          )}

          {/* Theme Control System */}
          {mounted && (
            <div className="flex items-center gap-1 bg-white/40 dark:bg-navy-deep/60 p-1 rounded-full border border-navy-deep/10 dark:border-white/10">
              <button 
                onClick={() => setTheme("light")} 
                className={`p-1.5 rounded-full ${theme === "light" ? "bg-gold-polished text-white" : "text-slate-blue"}`} 
                title="Light Mode"
              >
                <Sun className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setTheme("dark")} 
                className={`p-1.5 rounded-full ${theme === "dark" ? "bg-gold-metallic text-navy-deep" : "text-platinum"}`} 
                title="Dark Mode"
              >
                <Moon className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setTheme("system")} 
                className={`p-1.5 rounded-full ${theme === "system" ? "bg-slate-400 text-white" : "text-slate-500"}`} 
                title="System Default"
              >
                <Monitor className="w-4 h-4" />
              </button>
            </div>
          )}

          {session ? (
            <Link
              href="/service"
              className="px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-widest bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark hover:shadow-[0_0_20px_rgba(214,175,85,0.4)] transform hover:-translate-y-0.5 transition-all duration-300"
            >
              Services
            </Link>
          ) : (
            <Link
              href="/login"
              className="px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-widest bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark hover:shadow-[0_0_20px_rgba(214,175,85,0.4)] transform hover:-translate-y-0.5 transition-all duration-300 flex items-center gap-2"
            >
              <User className="w-3.5 h-3.5" />
              Sign In
            </Link>
          )}
        </div>

        {/* Mobile Interaction Trigger */}
        <div className="flex items-center gap-4 md:hidden">
          {mounted && (
            <button 
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")} 
              className="p-2 rounded-full liquid-glass-light dark:liquid-glass-dark text-gold-polished dark:text-gold-metallic"
            >
              {theme === "dark" ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          )}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-navy-deep dark:text-alabaster focus:outline-none"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Kinetic Scrollspy Tracking Node Line */}
      <motion.div
        className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-gold-polished to-gold-pastel dark:from-gold-metallic dark:to-cyan-400 origin-left"
        style={{ scaleX: scrollYProgress }}
      />

      {/* Mobile Dynamic Full Screen Glass Overlay */}
      {mobileMenuOpen && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute top-20 left-0 w-full h-[calc(100vh-80px)] bg-canvas-light/95 dark:bg-canvas-dark/95 backdrop-blur-xl z-[9998] flex flex-col p-6 gap-6 md:hidden overflow-y-auto"
        >
          {navLinks.map((link) => (
            <Link
              key={link.name}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className="text-xl font-semibold border-b border-navy-deep/10 dark:border-white/10 pb-3"
            >
              {link.name}
            </Link>
          ))}

          {isAdminOrSuperAdmin && (
            <Link
              href="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="text-lg font-bold text-gold-polished dark:text-gold-metallic flex items-center gap-2 border-b border-navy-deep/10 dark:border-white/10 pb-3"
            >
              <ShieldCheck className="w-5 h-5" />
              Admin Portal
            </Link>
          )}

          <Link
            href={session ? "/service" : "/login"}
            onClick={() => setMobileMenuOpen(false)}
            className="w-full py-4 text-center rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark font-bold text-base mt-2"
          >
            {session ? "Access Services" : "Sign In"}
          </Link>
        </motion.div>
      )}
    </header>
  );
}