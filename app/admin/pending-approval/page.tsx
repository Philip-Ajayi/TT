'use client';

import React from "react";
import { Clock, ShieldAlert, ArrowLeft } from "lucide-react";
import { signOut } from "next-auth/react";

export default function PendingApprovalPage() {
  return (
    <div className="w-full min-h-[calc(100vh-80px)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md p-8 sm:p-10 rounded-3xl border border-navy-deep/20 dark:border-white/10 bg-white/60 dark:bg-navy-deep/60 backdrop-blur-md shadow-2xl text-center">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-4 text-amber-500">
          <Clock className="w-7 h-7 animate-pulse" />
        </div>

        <h1 className="text-2xl font-black uppercase tracking-tight mb-2">
          Approval Pending
        </h1>

        <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
          Your admin account registration has been received. A Superadmin must assign your workspace and permissions before you can access the dashboard.
        </p>

        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs flex items-center gap-3 mb-6 text-left">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>Status: <strong>Awaiting Superadmin Review</strong></span>
        </div>

        <button
          onClick={() => {
            document.cookie = "admin_intent=; path=/; max-age=0;";
            signOut({ callbackUrl: '/admin/login' });
          }}
          className="w-full py-3.5 rounded-xl border border-navy-deep/10 dark:border-white/10 hover:bg-black/5 dark:hover:bg-white/5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Sign Out & Return
        </button>
      </div>
    </div>
  );
}