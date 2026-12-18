// app/(admin)/admin/management/page.tsx
'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Pagination } from 'swiper/modules';
import {
  ShieldCheck,
  UserCheck,
  Building2,
  RefreshCw,
  AlertCircle,
  X,
  Edit2,
  CheckCircle,
  XCircle,
  UserMinus,
  MapPin,
  Users,
  Key,
  CheckSquare,
  Square,
  ShieldAlert,
} from 'lucide-react';
import { ALL_SCOPES, SCOPES, AdminScope } from '@/lib/scopes';

import 'swiper/css';
import 'swiper/css/pagination';

// ---------- TYPES ----------
interface Workplace {
  id: string;
  address: string;
  isActive: boolean;
}

interface AdminUser {
  id: string;
  name?: string | null;
  email: string;
  adminApproved: boolean;
  scopes: AdminScope[];
  workspaces: Workplace[];
}

interface CompanyAddress {
  id: string;
  address: string;
}

export default function AdminManagementPage() {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [addresses, setAddresses] = useState<CompanyAddress[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [selectedAdmin, setSelectedAdmin] = useState<AdminUser | null>(null);
  const [modalMode, setModalMode] = useState<'approve' | 'editAccess'>('approve');

  // Form selections inside modal
  const [selectedWorkspaceIds, setSelectedWorkspaceIds] = useState<string[]>([]);
  const [selectedScopes, setSelectedScopes] = useState<AdminScope[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // ---------- FETCH DATA ----------
  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [adminsRes, addressesRes] = await Promise.all([
        fetch('/api/admin'),
        fetch('/api/workplaces'),
      ]);

      if (!adminsRes.ok) throw new Error('Failed to fetch admin accounts.');
      if (!addressesRes.ok) throw new Error('Failed to fetch workplace addresses.');

      const adminsData = await adminsRes.json();
      const addressesData = await addressesRes.json();

      setAdmins(adminsData);
      setAddresses(addressesData.workplaces || []);
    } catch (err: any) {
      setError(err.message || 'An error occurred while loading admin management data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ---------- ACTIONS ----------

  // 1. Direct Revert to Customer
  const handleRevertToCustomer = async (adminId: string, email: string) => {
    if (
      !confirm(
        `Are you sure you want to demote ${email} to customer? All their scopes and workplaces will be revoked.`
      )
    ) {
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(`/api/admin/${adminId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revertToCustomer' }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to revert admin status.');

      fetchData();
    } catch (err: any) {
      alert(err.message || 'Error executing action.');
    } finally {
      setSubmitting(false);
    }
  };

  // 2. Open Modal for Approval or Access Editing
  const openEditModal = (admin: AdminUser, mode: 'approve' | 'editAccess') => {
    setSelectedAdmin(admin);
    setModalMode(mode);
    setActionError(null);

    if (mode === 'approve') {
      // Default: First workplace & all scopes for convenience
      setSelectedWorkspaceIds(addresses.length > 0 ? [addresses[0].id] : []);
      setSelectedScopes([...ALL_SCOPES]);
    } else {
      setSelectedWorkspaceIds(admin.workspaces.map((w) => w.id));
      setSelectedScopes([...(admin.scopes || [])]);
    }

    setIsModalOpen(true);
  };

  // 3. Workspace toggles
  const toggleWorkspace = (id: string) => {
    setSelectedWorkspaceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // 4. Scope toggles
  const toggleScope = (scope: AdminScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleSelectAllScopes = () => setSelectedScopes([...ALL_SCOPES]);
  const handleClearAllScopes = () => setSelectedScopes([]);
  const handleSelectAllWorkplaces = () => setSelectedWorkspaceIds(addresses.map((a) => a.id));
  const handleClearAllWorkplaces = () => setSelectedWorkspaceIds([]);

  // 5. Submit Modal Changes
  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdmin) return;

    if (modalMode === 'approve') {
      if (selectedWorkspaceIds.length === 0) {
        setActionError('Please select at least one workplace to approve this admin.');
        return;
      }
      if (selectedScopes.length === 0) {
        setActionError('Please select at least one permission scope to approve this admin.');
        return;
      }
    }

    // Demotion warning for edit mode
    if (modalMode === 'editAccess') {
      if (selectedWorkspaceIds.length === 0 || selectedScopes.length === 0) {
        const warning =
          selectedWorkspaceIds.length === 0 && selectedScopes.length === 0
            ? 'No workplaces and no scopes are selected.'
            : selectedWorkspaceIds.length === 0
            ? 'No workplaces are selected.'
            : 'No permission scopes are selected.';

        if (
          !confirm(
            `Notice: ${warning} Saving will automatically demote this admin to role "customer". Continue?`
          )
        ) {
          return;
        }
      }
    }

    try {
      setSubmitting(true);
      setActionError(null);

      const res = await fetch(`/api/admin/${selectedAdmin.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: modalMode === 'approve' ? 'approve' : 'updateAccess',
          workspaceIds: selectedWorkspaceIds,
          scopes: selectedScopes,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Operation failed.');

      setIsModalOpen(false);
      setSelectedAdmin(null);
      fetchData();
    } catch (err: any) {
      setActionError(err.message || 'An error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  // Group scopes by category for clean UI rendering
  const scopesByGroup = useMemo(() => {
    const groups: Record<string, AdminScope[]> = {};
    for (const scopeKey of ALL_SCOPES) {
      const g = SCOPES[scopeKey].group || 'General';
      if (!groups[g]) groups[g] = [];
      groups[g].push(scopeKey);
    }
    return groups;
  }, []);

  return (
    <div className="w-full pt-32 pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex-1 flex flex-col">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
        <div>
          <h1 className="text-4xl font-black uppercase tracking-tight mb-2">
            Admin{' '}
            <span className="bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel bg-clip-text text-transparent">
              Management
            </span>
          </h1>
          <p className="text-slate-blue dark:text-platinum text-sm max-w-xl">
            Approve requests, assign workplace facilities, grant fine-grained permission scopes, or demote accounts.
          </p>
        </div>

        <button
          onClick={fetchData}
          disabled={loading}
          className="px-5 py-3 rounded-xl border border-navy-deep/10 dark:border-white/10 hover:bg-navy-deep/5 dark:hover:bg-white/5 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 w-full">
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div
              key="loading"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-24 flex items-center justify-center flex-col gap-3"
            >
              <RefreshCw className="w-8 h-8 text-gold-polished dark:text-gold-metallic animate-spin" />
              <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                Loading admin accounts...
              </p>
            </motion.div>
          ) : error ? (
            <motion.div
              key="error"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="py-16 flex justify-center text-center max-w-md mx-auto"
            >
              <div className="liquid-glass-light dark:liquid-glass-dark border border-red-500/30 p-8 rounded-3xl shadow-xl w-full">
                <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
                <h3 className="text-base font-bold mb-1">Failed to load admins</h3>
                <p className="text-xs text-slate-blue dark:text-platinum mb-4 opacity-80">{error}</p>
                <button
                  onClick={fetchData}
                  className="px-5 py-2 rounded-xl bg-gold-polished text-white text-xs font-bold uppercase tracking-wider shadow-md"
                >
                  Retry Query
                </button>
              </div>
            </motion.div>
          ) : admins.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-20 text-center liquid-glass-light dark:liquid-glass-dark rounded-3xl border border-dashed border-navy-deep/10 dark:border-white/10 p-12"
            >
              <Users className="w-12 h-12 text-slate-400 mx-auto mb-4 opacity-60" />
              <h3 className="text-lg font-bold mb-1 text-navy-deep dark:text-alabaster">
                No Admin Accounts Found
              </h3>
              <p className="text-xs text-slate-blue dark:text-platinum max-w-sm mx-auto opacity-70">
                There are currently no admins awaiting approval or active in the database.
              </p>
            </motion.div>
          ) : (
            <div className="w-full space-y-8">
              {/* DESKTOP TABLE */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="hidden md:block w-full overflow-hidden rounded-3xl border border-navy-deep/10 dark:border-white/10 liquid-glass-light dark:liquid-glass-dark shadow-2xl"
              >
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[900px]">
                    <thead>
                      <tr className="border-b border-navy-deep/10 dark:border-white/10 bg-navy-deep/[2%] dark:bg-white/[2%]">
                        <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Status</th>
                        <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Admin Email / Name</th>
                        <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Assigned Workplace(s)</th>
                        <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400">Active Permissions</th>
                        <th className="px-6 py-4 text-[10px] font-black uppercase tracking-widest text-slate-400 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {admins.map((item, idx) => (
                        <motion.tr
                          key={item.id}
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: idx * 0.03 }}
                          className="border-b border-navy-deep/5 dark:border-white/5 last:border-0 hover:bg-navy-deep/[1%] dark:hover:bg-white/[1%] transition-colors"
                        >
                          {/* Approval Status */}
                          <td className="px-6 py-4">
                            {item.adminApproved ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase bg-green-500/10 text-green-500 border border-green-500/20">
                                <CheckCircle className="w-3.5 h-3.5" /> Approved
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/10 text-amber-500 border border-amber-500/20">
                                <XCircle className="w-3.5 h-3.5" /> Pending
                              </span>
                            )}
                          </td>

                          {/* Admin Details */}
                          <td className="px-6 py-4">
                            <div className="flex flex-col">
                              <span className="text-xs font-bold text-navy-deep dark:text-alabaster">
                                {item.email}
                              </span>
                              {item.name && (
                                <span className="text-[10px] text-slate-400 font-medium">
                                  {item.name}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Workplaces List */}
                          <td className="px-6 py-4 text-xs font-semibold text-slate-blue dark:text-platinum">
                            {item.workspaces && item.workspaces.length > 0 ? (
                              <div className="flex flex-col gap-1 max-w-xs">
                                {item.workspaces.map((w) => (
                                  <div key={w.id} className="flex items-center gap-1.5 text-xs">
                                    <MapPin className="w-3 h-3 text-gold-polished shrink-0" />
                                    <span className="truncate">{w.address}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-red-400 text-xs italic">No Workplaces</span>
                            )}
                          </td>

                          {/* Scopes Badge Summary */}
                          <td className="px-6 py-4">
                            {item.scopes && item.scopes.length > 0 ? (
                              <div className="flex flex-wrap gap-1 max-w-xs">
                                {item.scopes.map((s) => (
                                  <span
                                    key={s}
                                    className="px-2 py-0.5 rounded text-[9px] font-bold bg-navy-deep/5 dark:bg-white/5 border border-navy-deep/10 dark:border-white/10"
                                    title={SCOPES[s]?.description}
                                  >
                                    {SCOPES[s]?.label || s}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-red-400 text-xs italic">No Scopes Granted</span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {!item.adminApproved ? (
                                <button
                                  onClick={() => openEditModal(item, 'approve')}
                                  disabled={submitting}
                                  className="px-3 py-1.5 rounded-xl bg-green-500/10 text-green-500 border border-green-500/20 hover:bg-green-500/20 text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5"
                                  title="Approve Admin"
                                >
                                  <UserCheck className="w-3.5 h-3.5" /> Approve
                                </button>
                              ) : (
                                <button
                                  onClick={() => openEditModal(item, 'editAccess')}
                                  disabled={submitting}
                                  className="px-3 py-1.5 rounded-xl border border-navy-deep/10 dark:border-white/10 hover:bg-navy-deep/5 dark:hover:bg-white/5 text-gold-polished dark:text-gold-metallic text-xs font-bold uppercase tracking-wider flex items-center gap-1.5"
                                  title="Edit Workplaces & Scopes"
                                >
                                  <Edit2 className="w-3.5 h-3.5" /> Manage Access
                                </button>
                              )}

                              <button
                                onClick={() => handleRevertToCustomer(item.id, item.email)}
                                disabled={submitting}
                                className="p-2 rounded-xl bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500/20 transition-all"
                                title="Demote to Customer Role"
                              >
                                <UserMinus className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>

              {/* MOBILE SWIPER VIEW */}
              <div className="block md:hidden w-full">
                <Swiper
                  modules={[Pagination]}
                  spaceBetween={16}
                  slidesPerView={1.05}
                  pagination={{ clickable: true, dynamicBullets: true }}
                  className="pb-12"
                >
                  {admins.map((item) => (
                    <SwiperSlide key={item.id}>
                      <div className="liquid-glass-light dark:liquid-glass-dark p-6 rounded-3xl border border-navy-deep/10 dark:border-white/10 flex flex-col justify-between min-h-[320px] shadow-lg">
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            {item.adminApproved ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-green-500/10 text-green-500 border border-green-500/20">
                                <CheckCircle className="w-3 h-3" /> Approved
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-amber-500/10 text-amber-500 border border-amber-500/20">
                                <XCircle className="w-3 h-3" /> Pending
                              </span>
                            )}

                            <button
                              onClick={() => handleRevertToCustomer(item.id, item.email)}
                              className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          </div>

                          <p className="text-sm font-bold text-navy-deep dark:text-alabaster truncate">
                            {item.email}
                          </p>

                          <div className="mt-3">
                            <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">
                              Assigned Workplaces ({item.workspaces.length})
                            </span>
                            <div className="space-y-1">
                              {item.workspaces.map((w) => (
                                <p key={w.id} className="text-xs text-slate-blue dark:text-platinum flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-gold-polished shrink-0" /> {w.address}
                                </p>
                              ))}
                            </div>
                          </div>

                          <div className="mt-3">
                            <span className="text-[10px] font-bold text-slate-400 block uppercase mb-1">
                              Permissions ({item.scopes.length})
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {item.scopes.map((s) => (
                                <span key={s} className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-navy-deep/5 dark:bg-white/5">
                                  {SCOPES[s]?.label || s}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="pt-4 mt-4 border-t border-navy-deep/5 dark:border-white/5">
                          {!item.adminApproved ? (
                            <button
                              onClick={() => openEditModal(item, 'approve')}
                              className="w-full py-2.5 rounded-xl bg-green-500/10 text-green-500 border border-green-500/20 hover:bg-green-500/20 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5"
                            >
                              <UserCheck className="w-4 h-4" /> Approve Admin
                            </button>
                          ) : (
                            <button
                              onClick={() => openEditModal(item, 'editAccess')}
                              className="w-full py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 text-gold-polished"
                            >
                              <Edit2 className="w-4 h-4" /> Manage Access
                            </button>
                          )}
                        </div>
                      </div>
                    </SwiperSlide>
                  ))}
                </Swiper>
              </div>
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* ACCESS & APPROVAL CONFIGURATION MODAL */}
      <AnimatePresence>
        {isModalOpen && selectedAdmin && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-navy-deep/60 backdrop-blur-md"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl border border-navy-deep/10 dark:border-white/10 bg-white dark:bg-canvas-dark p-6 sm:p-8 shadow-2xl z-10 flex flex-col"
            >
              <div className="flex items-center justify-between pb-4 border-b border-navy-deep/10 dark:border-white/10 mb-5">
                <div>
                  <h3 className="text-lg font-black uppercase tracking-wide flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-gold-polished" />
                    {modalMode === 'approve' ? 'Approve Admin Account' : 'Edit Admin Access'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configuring permissions & workplaces for: <b>{selectedAdmin.email}</b>
                  </p>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 rounded-xl hover:bg-navy-deep/5 dark:hover:bg-white/5 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {actionError && (
                <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {actionError}
                </div>
              )}

              {modalMode === 'editAccess' && (selectedWorkspaceIds.length === 0 || selectedScopes.length === 0) && (
                <div className="mb-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    Warning: Having 0 workplaces or 0 scopes will <b>automatically demote this user to a regular customer</b>.
                  </span>
                </div>
              )}

              <form onSubmit={handleSaveModal} className="space-y-6">
                {/* 1. WORKPLACES MULTI-SELECT */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-gold-polished" /> Assigned Facility Workplaces
                    </label>
                    <div className="flex items-center gap-3 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={handleSelectAllWorkplaces}
                        className="text-gold-polished hover:underline"
                      >
                        Select All
                      </button>
                      <span className="text-slate-300 dark:text-white/20">|</span>
                      <button
                        type="button"
                        onClick={handleClearAllWorkplaces}
                        className="text-red-500 hover:underline"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>

                  {addresses.length === 0 ? (
                    <p className="text-xs text-red-500">No workplaces found in database.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1 border rounded-2xl border-navy-deep/10 dark:border-white/10">
                      {addresses.map((addr) => {
                        const checked = selectedWorkspaceIds.includes(addr.id);
                        return (
                          <div
                            key={addr.id}
                            onClick={() => toggleWorkspace(addr.id)}
                            className={`p-3 rounded-xl border cursor-pointer text-xs flex items-center gap-2.5 transition-all ${
                              checked
                                ? 'border-gold-polished/60 bg-gold-polished/10 font-bold'
                                : 'border-navy-deep/5 dark:border-white/5 hover:border-gold-polished/20'
                            }`}
                          >
                            {checked ? (
                              <CheckSquare className="w-4 h-4 text-gold-polished shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate">{addr.address}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 2. SCOPES MULTI-SELECT WITH CATEGORIES */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Key className="w-3.5 h-3.5 text-gold-polished" /> Permission Scopes ({selectedScopes.length}/{ALL_SCOPES.length})
                    </label>
                    <div className="flex items-center gap-3 text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={handleSelectAllScopes}
                        className="text-gold-polished hover:underline"
                      >
                        Add All Scopes
                      </button>
                      <span className="text-slate-300 dark:text-white/20">|</span>
                      <button
                        type="button"
                        onClick={handleClearAllScopes}
                        className="text-red-500 hover:underline"
                      >
                        Remove All Scopes
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
                    {Object.entries(scopesByGroup).map(([groupName, groupScopes]) => (
                      <div key={groupName} className="space-y-1.5">
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                          {groupName}
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {groupScopes.map((scope) => {
                            const checked = selectedScopes.includes(scope);
                            const info = SCOPES[scope];
                            return (
                              <div
                                key={scope}
                                onClick={() => toggleScope(scope)}
                                className={`p-2.5 rounded-xl border cursor-pointer text-xs flex items-start gap-2.5 transition-all ${
                                  checked
                                    ? 'border-gold-polished/60 bg-gold-polished/10'
                                    : 'border-navy-deep/5 dark:border-white/5 hover:border-gold-polished/20'
                                }`}
                              >
                                {checked ? (
                                  <CheckSquare className="w-4 h-4 text-gold-polished shrink-0 mt-0.5" />
                                ) : (
                                  <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                                )}
                                <div>
                                  <span className="font-bold block leading-tight">{info.label}</span>
                                  <span className="text-[10px] text-slate-400 leading-tight block">
                                    {info.description}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* MODAL FOOTER */}
                <div className="pt-4 border-t border-navy-deep/10 dark:border-white/10 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-5 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-semibold uppercase hover:bg-navy-deep/5 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase tracking-wider shadow-md hover:opacity-90 disabled:opacity-50 transition-opacity flex items-center gap-2"
                  >
                    {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    {modalMode === 'approve' ? 'Approve Admin' : 'Save Access Changes'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}