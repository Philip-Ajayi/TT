// app/contact/page.tsx
'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageSquare,
  Package,
  Mail,
  User,
  Phone,
  HelpCircle,
  Send,
  CheckCircle2,
  AlertCircle,
  Building2,
  FileQuestion,
} from 'lucide-react';
import { useSession } from 'next-auth/react';

export default function ContactPage() {
  const { data: session } = useSession();
  const user = session?.user;

  const [complaintType, setComplaintType] = useState<'order' | 'general'>('order');
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: '',
    orderId: '',
    subject: '',
    message: '',
  });

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (complaintType === 'order' && !formData.orderId.trim()) {
      setError('Please provide the Order ID for this order/service complaint.');
      return;
    }

    try {
      setLoading(true);
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          phone: formData.phone,
          type: complaintType,
          orderId: complaintType === 'order' ? formData.orderId.trim() : null,
          subject: formData.subject,
          message: formData.message,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.message || 'Failed to submit complaint. Please try again.');
      }

      setSuccess(data.message || 'Your message has been sent successfully.');
      setFormData({
        name: user?.name || '',
        email: user?.email || '',
        phone: '',
        orderId: '',
        subject: '',
        message: '',
      });
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen pt-28 pb-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto flex flex-col justify-center">
      <div className="text-center space-y-3 mb-8 sm:mb-12">
        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-gold-polished/10 text-gold-polished border border-gold-polished/20">
          <MessageSquare className="w-3.5 h-3.5" /> Customer Support &amp; Feedback
        </span>
        <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tight text-navy-deep dark:text-white">
          Contact{' '}
          <span className="bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel bg-clip-text text-transparent">
            Us
          </span>
        </h1>
        <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
          Need help with an ongoing laundry order, or have a general inquiry? Fill out the form below to notify our facility administrators immediately.
        </p>
      </div>

      <div className="liquid-glass-light dark:liquid-glass-dark border border-navy-deep/10 dark:border-white/10 rounded-3xl p-6 sm:p-10 shadow-2xl">
        {/* Type Toggle Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-1.5 bg-navy-deep/5 dark:bg-white/5 rounded-2xl mb-8">
          <button
            type="button"
            onClick={() => setComplaintType('order')}
            className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              complaintType === 'order'
                ? 'bg-gold-polished text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:text-gold-polished'
            }`}
          >
            <Package className="w-4 h-4 shrink-0" />
            Order / Service Issue
          </button>

          <button
            type="button"
            onClick={() => setComplaintType('general')}
            className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              complaintType === 'general'
                ? 'bg-gold-polished text-white shadow-md'
                : 'text-slate-600 dark:text-slate-300 hover:text-gold-polished'
            }`}
          >
            <HelpCircle className="w-4 h-4 shrink-0" />
            General Inquiry / Feedback
          </button>
        </div>

        {/* Success Alert */}
        {success && (
          <div className="mb-6 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Thank you!</p>
              <p className="mt-0.5">{success}</p>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs sm:text-sm flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="font-semibold">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Contact Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-black uppercase text-slate-400 mb-1.5">
                Your Full Name <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. John Doe"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-canvas-dark/50 text-sm focus:outline-none focus:border-gold-polished"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-black uppercase text-slate-400 mb-1.5">
                Your Email Address <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="name@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-canvas-dark/50 text-sm focus:outline-none focus:border-gold-polished"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-black uppercase text-slate-400 mb-1.5">
                Phone Number (Optional)
              </label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+234..."
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-canvas-dark/50 text-sm focus:outline-none focus:border-gold-polished"
                />
              </div>
            </div>

            {/* Conditionally required Order ID field */}
            <AnimatePresence>
              {complaintType === 'order' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                >
                  <label className="block text-xs font-black uppercase text-slate-400 mb-1.5">
                    Order ID <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Package className="absolute left-3.5 top-3 w-4 h-4 text-gold-polished" />
                    <input
                      type="text"
                      required={complaintType === 'order'}
                      value={formData.orderId}
                      onChange={(e) => setFormData({ ...formData, orderId: e.target.value })}
                      placeholder="e.g. user-0001"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-gold-polished/40 bg-gold-polished/5 text-sm font-mono uppercase focus:outline-none focus:border-gold-polished font-bold"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Subject Field */}
          <div>
            <label className="block text-xs font-black uppercase text-slate-400 mb-1.5">
              Subject <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={formData.subject}
              onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
              placeholder={
                complaintType === 'order'
                  ? 'e.g. Delay in pickup / Item query'
                  : 'e.g. Question regarding pricing / Website inquiry'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-canvas-dark/50 text-sm focus:outline-none focus:border-gold-polished"
            />
          </div>

          {/* Message Field */}
          <div>
            <label className="block text-xs font-black uppercase text-slate-400 mb-1.5">
              Detailed Message / Description <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              value={formData.message}
              onChange={(e) => setFormData({ ...formData, message: e.target.value })}
              placeholder="Please describe your issue or question in detail..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-canvas-dark/50 text-sm focus:outline-none focus:border-gold-polished"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel text-white dark:text-canvas-dark text-sm font-black uppercase tracking-wider shadow-xl hover:opacity-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
          >
            {loading ? (
              <span>Sending complaint...</span>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Submit Message
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}