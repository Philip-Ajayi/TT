// app/(admin)/cloth/edit/page.tsx
'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Pagination, Navigation } from 'swiper/modules';
import {
  Trash2,
  Edit3,
  Plus,
  X,
  Check,
  Shirt,
  AlertCircle,
  RefreshCw,
  Layers,
  Sparkles,
  Upload,
  Loader2,
} from 'lucide-react';

import 'swiper/css';
import 'swiper/css/pagination';
import 'swiper/css/navigation';

interface VariantPartialService {
  id: string;
  name: string;
  price: number | null;
}

interface Variant {
  id: string;
  name: string;
  price: number | null;
  isPriceNull: boolean;
  variantPartialServices: VariantPartialService[];
}

interface ClothPartialService {
  id: string;
  name: string;
  price: number | null;
}

interface Cloth {
  id: string;
  name: string;
  price: number | null;
  isPriceNull: boolean;
  imageUrl?: string;
  description?: string;
  clothPartialServices: ClothPartialService[];
  variants: Variant[];
}

export default function ClothEditPage() {
  const [cloths, setCloths] = useState<Cloth[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedClothId, setSelectedClothId] = useState<string | null>(null);

  // Modals state
  const [addClothSubModalOpen, setAddClothSubModalOpen] = useState(false);
  const [addVariantServiceModalOpen, setAddVariantServiceModalOpen] = useState<string | null>(null);
  const [editClothModalOpen, setEditClothModalOpen] = useState(false);

  // Inline editing state
  const [editingItem, setEditingItem] = useState<{
    type: 'v' | 'cps' | 'vps';
    id: string;
    name: string;
    price: string;
  } | null>(null);

  // Add Cloth Sub-Item form
  const [clothSubCategory, setClothSubCategory] = useState<'variant' | 'cps'>('cps');
  const [variantsToAdd, setVariantsToAdd] = useState<
    Array<{
      name: string;
      price: string;
      services: Array<{ name: string; price: string }>;
    }>
  >([{ name: '', price: '', services: [] }]);
  const [cpsToAdd, setCpsToAdd] = useState<Array<{ name: string; price: string }>>([
    { name: '', price: '' },
  ]);

  // Add Variant Partial Service form
  const [vpsToAdd, setVpsToAdd] = useState<{ name: string; price: string }>({
    name: '',
    price: '',
  });

  // Edit Cloth form
  const [editClothForm, setEditClothForm] = useState({
    name: '',
    description: '',
    price: '',
    isPriceNull: false,
    isSpecialOrder: false,
  });

  // Image file upload state
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const editFileInputRef = useRef<HTMLInputElement>(null);

  // Fetch Cloth Data
  const fetchClothData = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/stack/cloth');
      if (!res.ok) throw new Error('Failed to fetch cloth details');
      const data: Cloth[] = await res.json();
      setCloths(data);
      if (data.length > 0 && !selectedClothId) {
        setSelectedClothId(data[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred fetching cloth records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClothData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeCloth = useMemo(
    () => cloths.find((c) => c.id === selectedClothId) || cloths[0],
    [cloths, selectedClothId]
  );

  // Pre-fill Edit Cloth Modal and reset file state when opened
  useEffect(() => {
    if (activeCloth && editClothModalOpen) {
      setEditClothForm({
        name: activeCloth.name || '',
        description: activeCloth.description || '',
        price: activeCloth.price !== null ? String(activeCloth.price) : '',
        isPriceNull: activeCloth.isPriceNull,
        isSpecialOrder: !activeCloth.isPriceNull && activeCloth.price === null,
      });
      setEditImageFile(null);
      setEditImagePreview(null);
      if (editFileInputRef.current) editFileInputRef.current.value = '';
    }
  }, [editClothModalOpen, activeCloth]);

  // Adjust modal locked-in options for Rule #5a
  useEffect(() => {
    if (activeCloth) {
      if (activeCloth.variants && activeCloth.variants.length > 0) {
        setClothSubCategory('variant');
      } else if (
        activeCloth.clothPartialServices.length > 0 ||
        (activeCloth.price !== null && activeCloth.price > 0)
      ) {
        setClothSubCategory('cps');
      }
    }
  }, [addClothSubModalOpen, activeCloth]);

  // Handlers for Deletion
  const handleDelete = async (type: 'c' | 'v' | 'cps' | 'vps', id: string) => {
    if (!confirm('Are you sure you want to delete this item?')) return;
    try {
      const res = await fetch(`/api/stack/cloth/${id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.message || 'Deletion failed');
      }
      await fetchClothData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Handlers for Inline Editing Save
  const handleInlineSave = async () => {
    if (!editingItem) return;
    try {
      const body: any = {
        type: editingItem.type,
        name: editingItem.name,
      };

      if (editingItem.price === 'SPECIAL') {
        body.toggletospecial = true;
      } else if (editingItem.price === 'PRICENULL') {
        body.toggletopricenull = true;
      } else if (editingItem.price !== '') {
        body.price = parseFloat(editingItem.price);
      }

      const res = await fetch(`/api/stack/cloth/${editingItem.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Update failed');
      }

      setEditingItem(null);
      await fetchClothData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Handler for Submitting Cloth Add Modal (#5)
  const handleAddClothSubItems = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCloth) return;

    try {
      const body: any = { type: 'c' };

      if (clothSubCategory === 'cps') {
        body.clothPartialServices = cpsToAdd
          .filter((i) => i.name.trim() !== '')
          .map((i) => ({
            name: i.name,
            price: i.price !== '' ? parseFloat(i.price) : 0,
          }));
      } else {
        body.variants = variantsToAdd
          .filter((v) => v.name.trim() !== '')
          .map((v) => ({
            name: v.name,
            price: v.price !== '' ? parseFloat(v.price) : undefined,
            variantPartialServices: v.services
              .filter((s) => s.name.trim() !== '')
              .map((s) => ({
                name: s.name,
                price: s.price !== '' ? parseFloat(s.price) : 0,
              })),
          }));
      }

      const res = await fetch(`/api/stack/cloth/${activeCloth.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Creation failed');
      }

      setAddClothSubModalOpen(false);
      setCpsToAdd([{ name: '', price: '' }]);
      setVariantsToAdd([{ name: '', price: '', services: [] }]);
      await fetchClothData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Handler for Variant Partial Service Add (#4)
  const handleAddVariantService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addVariantServiceModalOpen) return;

    try {
      const body = {
        type: 'v',
        name: vpsToAdd.name,
        price: vpsToAdd.price !== '' ? parseFloat(vpsToAdd.price) : 0,
      };

      const res = await fetch(`/api/stack/cloth/${addVariantServiceModalOpen}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Creation failed');
      }

      setAddVariantServiceModalOpen(null);
      setVpsToAdd({ name: '', price: '' });
      await fetchClothData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  // Image file handling
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setEditImageFile(file);
      const reader = new FileReader();
      reader.onload = (ev) => setEditImagePreview(ev.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  const clearImageFile = () => {
    setEditImageFile(null);
    setEditImagePreview(null);
    if (editFileInputRef.current) editFileInputRef.current.value = '';
  };

  // Handler for Editing Parent Cloth (#6)
  const handleSaveClothEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCloth) return;
    setIsUploadingImage(true);

    try {
      if (editImageFile) {
        const formData = new FormData();
        formData.append('type', 'c');
        formData.append('name', editClothForm.name);
        if (editClothForm.description) formData.append('description', editClothForm.description);

        if (editClothForm.isPriceNull) {
          formData.append('toggletopricenull', 'true');
        } else if (editClothForm.isSpecialOrder) {
          formData.append('toggletospecial', 'true');
        } else if (editClothForm.price !== '') {
          formData.append('price', editClothForm.price);
        }

        formData.append('image', editImageFile);

        const res = await fetch(`/api/stack/cloth/${activeCloth.id}`, {
          method: 'PUT',
          body: formData,
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Cloth update failed');
      } else {
        const body: any = {
          type: 'c',
          name: editClothForm.name,
          description: editClothForm.description || undefined,
        };

        if (editClothForm.isPriceNull) {
          body.toggletopricenull = true;
        } else if (editClothForm.isSpecialOrder) {
          body.toggletospecial = true;
        } else if (editClothForm.price !== '') {
          body.price = parseFloat(editClothForm.price);
        }

        const res = await fetch(`/api/stack/cloth/${activeCloth.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Cloth update failed');
      }

      setEditClothModalOpen(false);
      await fetchClothData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsUploadingImage(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full pt-28 sm:pt-32 pb-24 flex items-center justify-center flex-col gap-3 px-4">
        <RefreshCw className="w-8 h-8 text-gold-polished dark:text-gold-metallic animate-spin" />
        <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">
          Loading Cloth Hierarchy...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full pt-28 sm:pt-32 pb-24 flex justify-center px-4">
        <div className="liquid-glass-light dark:liquid-glass-dark border border-red-500/30 p-6 sm:p-8 rounded-3xl text-center max-w-md w-full">
          <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
          <h3 className="text-base font-bold mb-1">Error Loading Configuration</h3>
          <p className="text-xs text-slate-blue dark:text-platinum mb-4 break-words">{error}</p>
          <button
            onClick={fetchClothData}
            className="px-5 py-2.5 rounded-xl bg-gold-polished text-white text-xs font-bold uppercase tracking-wider"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full pt-24 sm:pt-28 pb-16 sm:pb-24 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto flex-1 flex flex-col">
      {/* Header Bar */}
      <div className="mb-6 sm:mb-8 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black uppercase tracking-tight">
            Cloth Hierarchy{' '}
            <span className="bg-gradient-to-r from-gold-polished via-gold-metallic to-gold-pastel bg-clip-text text-transparent">
              Manager
            </span>
          </h1>
          <p className="text-slate-blue dark:text-platinum text-xs sm:text-sm mt-1">
            Manage items, pricing, cloth types, and individual services.
          </p>
        </div>
      </div>

      {/* Swiper Selector for Parent Cloths */}
      {cloths.length > 0 && (
        <div className="mb-8 sm:mb-10 w-full overflow-hidden">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-3">
            Select Cloth
          </p>
          <Swiper
            modules={[Pagination, Navigation]}
            spaceBetween={12}
            slidesPerView={1.2}
            navigation
            pagination={{ clickable: true, dynamicBullets: true }}
            breakpoints={{
              540: { slidesPerView: 2.1, spaceBetween: 14 },
              768: { slidesPerView: 2.8, spaceBetween: 16 },
              1024: { slidesPerView: 4, spaceBetween: 16 },
            }}
            className="!pb-10 [&_.swiper-button-next]:hidden sm:[&_.swiper-button-next]:flex [&_.swiper-button-prev]:hidden sm:[&_.swiper-button-prev]:flex [&_.swiper-button-next]:!w-8 [&_.swiper-button-next]:!h-8 [&_.swiper-button-prev]:!w-8 [&_.swiper-button-prev]:!h-8 [&_.swiper-button-next:after]:!text-sm [&_.swiper-button-prev:after]:!text-sm"
          >
            {cloths.map((cloth) => {
              const isSelected = activeCloth?.id === cloth.id;
              return (
                <SwiperSlide key={cloth.id} className="!h-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedClothId(cloth.id);
                      setEditingItem(null);
                    }}
                    className={`w-full h-full text-left cursor-pointer p-3.5 sm:p-4 rounded-2xl border transition-all duration-300 flex items-center gap-3 min-w-0 ${
                      isSelected
                        ? 'liquid-glass-light dark:liquid-glass-dark border-gold-polished dark:border-gold-metallic ring-2 ring-gold-polished/20 shadow-xl'
                        : 'bg-white/40 dark:bg-navy-deep/40 border-navy-deep/10 dark:border-white/10 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-gold-polished/10 dark:bg-gold-metallic/10 flex items-center justify-center text-gold-polished dark:text-gold-metallic shrink-0">
                      <Shirt className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold truncate text-navy-deep dark:text-alabaster">
                        {cloth.name}
                      </h4>
                      <p className="text-[10px] font-semibold text-slate-400 truncate">
                        {cloth.isPriceNull
                          ? 'Type Pricing'
                          : cloth.price != null
                          ? `₦${Number(cloth.price).toFixed(2)}`
                          : 'Special Order'}
                      </p>
                    </div>
                  </button>
                </SwiperSlide>
              );
            })}
          </Swiper>
        </div>
      )}

      {/* Main Hierarchy Tree View */}
      {activeCloth && (
        <motion.div
          key={activeCloth.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full rounded-2xl sm:rounded-3xl border border-navy-deep/10 dark:border-white/10 liquid-glass-light dark:liquid-glass-dark p-3.5 sm:p-6 shadow-2xl space-y-5 sm:space-y-6"
        >
          {/* LEVEL 1: ROOT CLOTH ITEM */}
          <div className="p-4 sm:p-5 rounded-2xl bg-navy-deep/5 dark:bg-white/5 border border-navy-deep/10 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gold-polished/20 dark:bg-gold-metallic/20 flex items-center justify-center text-gold-polished dark:text-gold-metallic shrink-0">
                <Shirt className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black text-navy-deep dark:text-alabaster uppercase break-words">
                    {activeCloth.name}
                  </h2>
                  <span className="text-[10px] px-2 py-0.5 rounded-full uppercase font-bold tracking-wider bg-gold-polished/10 text-gold-polished dark:text-gold-metallic border border-gold-polished/20 shrink-0">
                    Parent Cloth
                  </span>
                </div>
                <p className="text-xs text-slate-blue dark:text-platinum mt-1 break-words">
                  Price Status:{' '}
                  <b className="text-navy-deep dark:text-alabaster">
                    {activeCloth.isPriceNull
                      ? 'Priced by Type (Not a service)'
                      : activeCloth.price != null
                      ? `₦${Number(activeCloth.price).toFixed(2)}`
                      : 'Special Order (Empty Price)'}
                  </b>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
              <button
                onClick={() => setAddClothSubModalOpen(true)}
                title="Add Type or Individual Service"
                className="flex-1 sm:flex-none justify-center p-2.5 px-3 rounded-xl border border-gold-polished/30 text-gold-polished dark:text-gold-metallic hover:bg-gold-metallic/10 transition-colors flex items-center gap-1.5 text-xs font-bold uppercase whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" /> Add Sub-Item
              </button>
              <button
                onClick={() => setEditClothModalOpen(true)}
                title="Edit Cloth Details"
                aria-label="Edit cloth details"
                className="p-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-slate-blue dark:text-platinum hover:bg-navy-deep/5 transition-colors"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => handleDelete('c', activeCloth.id)}
                title="Delete Cloth"
                aria-label="Delete cloth"
                className="p-2.5 rounded-xl border border-red-500/20 text-red-500 hover:bg-red-500/10 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* LEVEL 2: BRANCHES (Types or Individual Services) */}
          <div className="pl-3 sm:pl-4 md:pl-8 border-l-2 border-dashed border-navy-deep/10 dark:border-white/10 space-y-5 sm:space-y-6">
            {/* Individual Services Branch */}
            {activeCloth.clothPartialServices.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <Layers className="w-4 h-4 text-gold-polished shrink-0" /> Individual Services
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeCloth.clothPartialServices.map((cps) => (
                    <div
                      key={cps.id}
                      className="p-3 sm:p-3.5 rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 flex items-center justify-between gap-2 min-w-0"
                    >
                      {editingItem?.id === cps.id ? (
                        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 w-full">
                          <input
                            type="text"
                            value={editingItem.name}
                            onChange={(e) =>
                              setEditingItem({ ...editingItem, name: e.target.value })
                            }
                            placeholder="Service name"
                            className="w-full sm:flex-1 sm:min-w-[120px] px-2.5 py-2 sm:py-1 text-sm sm:text-xs rounded-lg border border-gold-polished/40 bg-white/80 dark:bg-navy-deep/80 text-navy-deep dark:text-alabaster focus:outline-none"
                          />
                          <select
                            value={editingItem.price === 'SPECIAL' ? 'SPECIAL' : 'NUMERIC'}
                            onChange={(e) => {
                              if (e.target.value === 'SPECIAL') {
                                setEditingItem({ ...editingItem, price: 'SPECIAL' });
                              } else {
                                setEditingItem({ ...editingItem, price: '' });
                              }
                            }}
                            className="w-full sm:w-auto px-2.5 py-2 sm:py-1 text-sm sm:text-xs rounded-lg border border-gold-polished/40 bg-white/80 dark:bg-navy-deep/80 text-navy-deep dark:text-alabaster focus:outline-none"
                          >
                            <option value="NUMERIC">Numeric Price</option>
                            <option value="SPECIAL">Special Order</option>
                          </select>
                          {editingItem.price !== 'SPECIAL' && (
                            <input
                              type="number"
                              placeholder="Price"
                              value={editingItem.price}
                              onChange={(e) =>
                                setEditingItem({ ...editingItem, price: e.target.value })
                              }
                              className="w-full sm:w-24 px-2.5 py-2 sm:py-1 text-sm sm:text-xs rounded-lg border border-gold-polished/40 bg-white/80 dark:bg-navy-deep/80 text-navy-deep dark:text-alabaster focus:outline-none"
                            />
                          )}
                          <div className="flex items-center justify-end gap-1.5 shrink-0">
                            <button
                              onClick={handleInlineSave}
                              aria-label="Save service"
                              className="p-2 sm:p-1.5 rounded-lg bg-green-500 text-white"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingItem(null)}
                              aria-label="Cancel edit"
                              className="p-2 sm:p-1.5 rounded-lg bg-slate-400 text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-navy-deep dark:text-alabaster break-words">
                              {cps.name}
                            </p>
                            <p className="text-[10px] text-slate-400 font-semibold">
                              {cps.price != null
                                ? `₦${Number(cps.price).toFixed(2)}`
                                : 'Special Order'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() =>
                                setEditingItem({
                                  type: 'cps',
                                  id: cps.id,
                                  name: cps.name,
                                  price: cps.price !== null ? String(cps.price) : 'SPECIAL',
                                })
                              }
                              aria-label={`Edit ${cps.name}`}
                              className="p-2 sm:p-1.5 rounded-lg hover:bg-navy-deep/5 dark:hover:bg-white/5 text-slate-blue dark:text-platinum"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete('cps', cps.id)}
                              aria-label={`Delete ${cps.name}`}
                              className="p-2 sm:p-1.5 rounded-lg hover:bg-red-500/10 text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Types Branch */}
            {activeCloth.variants.length > 0 && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <Sparkles className="w-4 h-4 text-gold-polished shrink-0" /> Cloth Types
                </div>

                {activeCloth.variants.map((variant) => (
                  <div
                    key={variant.id}
                    className="p-3.5 sm:p-4 rounded-2xl border border-navy-deep/10 dark:border-white/10 bg-white/30 dark:bg-navy-deep/30 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {editingItem?.id === variant.id ? (
                        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 w-full">
                          <input
                            type="text"
                            value={editingItem.name}
                            onChange={(e) =>
                              setEditingItem({ ...editingItem, name: e.target.value })
                            }
                            placeholder="Type name"
                            className="w-full sm:flex-1 sm:min-w-[120px] px-2.5 py-2 sm:py-1 text-sm sm:text-xs rounded-lg border border-gold-polished/40 bg-white/80 dark:bg-navy-deep/80 text-navy-deep dark:text-alabaster focus:outline-none"
                          />
                          <select
                            value={editingItem.price}
                            onChange={(e) =>
                              setEditingItem({ ...editingItem, price: e.target.value })
                            }
                            className="w-full sm:w-auto px-2.5 py-2 sm:py-1 text-sm sm:text-xs rounded-lg border border-gold-polished/40 bg-white/80 dark:bg-navy-deep/80 text-navy-deep dark:text-alabaster focus:outline-none"
                          >
                            <option value="">Numeric Price...</option>
                            <option value="SPECIAL">Special Order (Null Price)</option>
                            <option value="PRICENULL">Not a Service (Price Null Flag)</option>
                          </select>
                          {editingItem.price !== 'SPECIAL' &&
                            editingItem.price !== 'PRICENULL' && (
                              <input
                                type="number"
                                placeholder="Price"
                                value={editingItem.price}
                                onChange={(e) =>
                                  setEditingItem({ ...editingItem, price: e.target.value })
                                }
                                className="w-full sm:w-24 px-2.5 py-2 sm:py-1 text-sm sm:text-xs rounded-lg border border-gold-polished/40 bg-white/80 dark:bg-navy-deep/80 text-navy-deep dark:text-alabaster focus:outline-none"
                              />
                            )}
                          <div className="flex items-center justify-end gap-1.5 shrink-0">
                            <button
                              onClick={handleInlineSave}
                              aria-label="Save type"
                              className="p-2 sm:p-1.5 rounded-lg bg-green-500 text-white"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setEditingItem(null)}
                              aria-label="Cancel edit"
                              className="p-2 sm:p-1.5 rounded-lg bg-slate-400 text-white"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-navy-deep dark:text-alabaster flex flex-wrap items-center gap-2 break-words">
                              <span>{variant.name}</span>
                              {variant.isPriceNull && (
                                <span className="text-[9px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20 shrink-0">
                                  Price Null
                                </span>
                              )}
                            </h3>
                            <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
                              {variant.isPriceNull
                                ? 'Not Direct Service'
                                : variant.price != null
                                ? `₦${Number(variant.price).toFixed(2)}`
                                : 'Special Order'}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              onClick={() => setAddVariantServiceModalOpen(variant.id)}
                              title="Add Type Service"
                              className="flex-1 sm:flex-none justify-center px-2.5 py-2 sm:py-1.5 rounded-lg border border-gold-polished/30 text-gold-polished dark:text-gold-metallic text-xs font-bold flex items-center gap-1 whitespace-nowrap"
                            >
                              <Plus className="w-3.5 h-3.5 shrink-0" /> Add Service
                            </button>
                            <button
                              onClick={() =>
                                setEditingItem({
                                  type: 'v',
                                  id: variant.id,
                                  name: variant.name,
                                  price: variant.price !== null ? String(variant.price) : '',
                                })
                              }
                              aria-label={`Edit ${variant.name}`}
                              className="p-2 sm:p-1.5 rounded-lg hover:bg-navy-deep/5 dark:hover:bg-white/5 text-slate-blue dark:text-platinum"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete('v', variant.id)}
                              aria-label={`Delete ${variant.name}`}
                              className="p-2 sm:p-1.5 rounded-lg hover:bg-red-500/10 text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    {/* LEVEL 3: TYPE SERVICES BRANCH */}
                    {variant.variantPartialServices.length > 0 && (
                      <div className="pl-3 sm:pl-4 border-l-2 border-navy-deep/10 dark:border-white/10 space-y-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Type Services
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {variant.variantPartialServices.map((vps) => (
                            <div
                              key={vps.id}
                              className="p-3 sm:p-2.5 rounded-lg border border-navy-deep/5 dark:border-white/5 bg-white/60 dark:bg-navy-deep/60 flex items-center justify-between gap-2 min-w-0"
                            >
                              {editingItem?.id === vps.id ? (
                                <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 w-full">
                                  <input
                                    type="text"
                                    value={editingItem.name}
                                    onChange={(e) =>
                                      setEditingItem({ ...editingItem, name: e.target.value })
                                    }
                                    placeholder="Service name"
                                    className="w-full sm:flex-1 sm:min-w-[100px] px-2.5 py-2 sm:py-1 text-sm sm:text-xs rounded border border-gold-polished/40 bg-white/80 dark:bg-navy-deep/80 text-navy-deep dark:text-alabaster focus:outline-none"
                                  />
                                  <select
                                    value={editingItem.price === 'SPECIAL' ? 'SPECIAL' : 'NUMERIC'}
                                    onChange={(e) => {
                                      if (e.target.value === 'SPECIAL') {
                                        setEditingItem({ ...editingItem, price: 'SPECIAL' });
                                      } else {
                                        setEditingItem({ ...editingItem, price: '' });
                                      }
                                    }}
                                    className="w-full sm:w-auto px-2.5 py-2 sm:py-1 text-sm sm:text-xs rounded border border-gold-polished/40 bg-white/80 dark:bg-navy-deep/80 text-navy-deep dark:text-alabaster focus:outline-none"
                                  >
                                    <option value="NUMERIC">Numeric Price</option>
                                    <option value="SPECIAL">Special Order</option>
                                  </select>
                                  {editingItem.price !== 'SPECIAL' && (
                                    <input
                                      type="number"
                                      placeholder="Price"
                                      value={editingItem.price}
                                      onChange={(e) =>
                                        setEditingItem({ ...editingItem, price: e.target.value })
                                      }
                                      className="w-full sm:w-20 px-2.5 py-2 sm:py-1 text-sm sm:text-xs rounded border border-gold-polished/40 bg-white/80 dark:bg-navy-deep/80 text-navy-deep dark:text-alabaster focus:outline-none"
                                    />
                                  )}
                                  <div className="flex items-center justify-end gap-1.5 shrink-0">
                                    <button
                                      onClick={handleInlineSave}
                                      aria-label="Save type service"
                                      className="p-2 sm:p-1 rounded bg-green-500 text-white"
                                    >
                                      <Check className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                    </button>
                                    <button
                                      onClick={() => setEditingItem(null)}
                                      aria-label="Cancel edit"
                                      className="p-2 sm:p-1 rounded bg-slate-400 text-white"
                                    >
                                      <X className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-navy-deep dark:text-alabaster break-words">
                                      {vps.name}
                                    </p>
                                    <p className="text-[10px] text-slate-400">
                                      {vps.price != null
                                        ? `₦${Number(vps.price).toFixed(2)}`
                                        : 'Special Order'}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      onClick={() =>
                                        setEditingItem({
                                          type: 'vps',
                                          id: vps.id,
                                          name: vps.name,
                                          price: vps.price !== null ? String(vps.price) : 'SPECIAL',
                                        })
                                      }
                                      aria-label={`Edit ${vps.name}`}
                                      className="p-1.5 sm:p-1 rounded hover:bg-navy-deep/5 dark:hover:bg-white/5 text-slate-blue dark:text-platinum"
                                    >
                                      <Edit3 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                    </button>
                                    <button
                                      onClick={() => handleDelete('vps', vps.id)}
                                      aria-label={`Delete ${vps.name}`}
                                      className="p-1.5 sm:p-1 rounded hover:bg-red-500/10 text-red-500"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* MODAL 1: ADD CLOTH SUB-ITEM MULTI-FORM (#5) */}
      <AnimatePresence>
        {addClothSubModalOpen && activeCloth && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-navy-deep/60 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-xl rounded-2xl sm:rounded-3xl border border-navy-deep/10 dark:border-white/10 bg-white dark:bg-canvas-dark shadow-2xl max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden"
            >
              {/* Sticky Header */}
              <div className="flex items-center justify-between gap-3 p-4 sm:p-6 pb-3 sm:pb-4 border-b border-navy-deep/10 dark:border-white/10 shrink-0">
                <h3 className="text-base sm:text-lg font-black uppercase text-navy-deep dark:text-alabaster break-words min-w-0">
                  Add Sub-Item to {activeCloth.name}
                </h3>
                <button
                  onClick={() => setAddClothSubModalOpen(false)}
                  aria-label="Close modal"
                  className="p-2 rounded-xl text-slate-400 hover:text-navy-deep dark:hover:text-alabaster shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={handleAddClothSubItems}
                className="flex-1 min-h-0 flex flex-col"
              >
                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
                  <div className="flex rounded-xl p-1 bg-navy-deep/5 dark:bg-white/5 border border-navy-deep/10 dark:border-white/10">
                    <button
                      type="button"
                      disabled={activeCloth.variants.length > 0}
                      onClick={() => setClothSubCategory('cps')}
                      className={`flex-1 py-2.5 sm:py-2 px-2 text-[11px] sm:text-xs font-bold uppercase rounded-lg transition-all ${
                        clothSubCategory === 'cps'
                          ? 'bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark shadow-md'
                          : 'text-slate-400 opacity-70'
                      } ${
                        activeCloth.variants.length > 0
                          ? 'cursor-not-allowed opacity-30'
                          : ''
                      }`}
                    >
                      Individual Service
                    </button>
                    <button
                      type="button"
                      disabled={
                        activeCloth.clothPartialServices.length > 0 ||
                        (activeCloth.price !== null && activeCloth.price > 0)
                      }
                      onClick={() => setClothSubCategory('variant')}
                      className={`flex-1 py-2.5 sm:py-2 px-2 text-[11px] sm:text-xs font-bold uppercase rounded-lg transition-all ${
                        clothSubCategory === 'variant'
                          ? 'bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark shadow-md'
                          : 'text-slate-400 opacity-70'
                      } ${
                        activeCloth.clothPartialServices.length > 0 ||
                        (activeCloth.price !== null && activeCloth.price > 0)
                          ? 'cursor-not-allowed opacity-30'
                          : ''
                      }`}
                    >
                      Type(s)
                    </button>
                  </div>

                  {clothSubCategory === 'cps' && (
                    <div className="space-y-3">
                      <p className="text-xs font-semibold text-slate-blue dark:text-platinum">
                        Enter individual service details for this cloth:
                      </p>
                      {cpsToAdd.map((cps, index) => (
                        <div
                          key={index}
                          className="flex flex-col sm:flex-row gap-2 sm:items-center p-2.5 sm:p-0 rounded-xl border sm:border-0 border-navy-deep/10 dark:border-white/10"
                        >
                          <input
                            type="text"
                            required
                            placeholder="Service Name (e.g., Stain Removal)"
                            value={cps.name}
                            onChange={(e) => {
                              const updated = [...cpsToAdd];
                              updated[index].name = e.target.value;
                              setCpsToAdd(updated);
                            }}
                            className="w-full sm:flex-1 px-3 py-2 text-sm sm:text-xs rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 focus:outline-none"
                          />
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              placeholder="Price (Optional)"
                              value={cps.price}
                              onChange={(e) => {
                                const updated = [...cpsToAdd];
                                updated[index].price = e.target.value;
                                setCpsToAdd(updated);
                              }}
                              className="flex-1 sm:flex-none sm:w-28 px-3 py-2 text-sm sm:text-xs rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 focus:outline-none"
                            />
                            {cpsToAdd.length > 1 && (
                              <button
                                type="button"
                                aria-label="Remove service row"
                                onClick={() =>
                                  setCpsToAdd(cpsToAdd.filter((_, i) => i !== index))
                                }
                                className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => setCpsToAdd([...cpsToAdd, { name: '', price: '' }])}
                        className="text-xs font-bold text-gold-polished dark:text-gold-metallic flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Another Individual Service
                      </button>
                    </div>
                  )}

                  {clothSubCategory === 'variant' && (
                    <div className="space-y-4">
                      {variantsToAdd.map((v, vIndex) => (
                        <div
                          key={vIndex}
                          className="p-3.5 sm:p-4 rounded-2xl border border-navy-deep/10 dark:border-white/10 bg-navy-deep/5 dark:bg-white/5 space-y-3"
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-gold-polished uppercase">
                              Type #{vIndex + 1}
                            </span>
                            {variantsToAdd.length > 1 && (
                              <button
                                type="button"
                                aria-label="Remove type"
                                onClick={() =>
                                  setVariantsToAdd(
                                    variantsToAdd.filter((_, i) => i !== vIndex)
                                  )
                                }
                                className="text-red-500 p-1"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              required
                              placeholder="Type Name (e.g. Silk, Extra Large)"
                              value={v.name}
                              onChange={(e) => {
                                const updated = [...variantsToAdd];
                                updated[vIndex].name = e.target.value;
                                setVariantsToAdd(updated);
                              }}
                              className="w-full px-3 py-2 text-sm sm:text-xs rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 focus:outline-none"
                            />
                            <input
                              type="number"
                              placeholder="Type Base Price (Optional)"
                              value={v.price}
                              onChange={(e) => {
                                const updated = [...variantsToAdd];
                                updated[vIndex].price = e.target.value;
                                setVariantsToAdd(updated);
                              }}
                              className="w-full px-3 py-2 text-sm sm:text-xs rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 focus:outline-none"
                            />
                          </div>

                          <div className="pl-3 border-l-2 border-gold-polished/30 space-y-2">
                            <p className="text-[10px] font-bold uppercase text-slate-400">
                              Nested Services for this Type
                            </p>
                            {v.services.map((s, sIndex) => (
                              <div key={sIndex} className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  placeholder="Service Name"
                                  value={s.name}
                                  onChange={(e) => {
                                    const updated = [...variantsToAdd];
                                    updated[vIndex].services[sIndex].name = e.target.value;
                                    setVariantsToAdd(updated);
                                  }}
                                  className="w-full sm:flex-1 px-2.5 py-2 sm:py-1.5 text-sm sm:text-xs rounded-lg border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 focus:outline-none"
                                />
                                <input
                                  type="number"
                                  placeholder="Price"
                                  value={s.price}
                                  onChange={(e) => {
                                    const updated = [...variantsToAdd];
                                    updated[vIndex].services[sIndex].price = e.target.value;
                                    setVariantsToAdd(updated);
                                  }}
                                  className="w-full sm:w-24 px-2.5 py-2 sm:py-1.5 text-sm sm:text-xs rounded-lg border border-navy-deep/10 dark:border-white/10 bg-white/50 dark:bg-navy-deep/50 focus:outline-none"
                                />
                              </div>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                const updated = [...variantsToAdd];
                                updated[vIndex].services.push({ name: '', price: '' });
                                setVariantsToAdd(updated);
                              }}
                              className="text-[10px] font-bold text-gold-polished dark:text-gold-metallic flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" /> Add Type Service
                            </button>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() =>
                          setVariantsToAdd([
                            ...variantsToAdd,
                            { name: '', price: '', services: [] },
                          ])
                        }
                        className="text-xs font-bold text-gold-polished dark:text-gold-metallic flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Another Type
                      </button>
                    </div>
                  )}
                </div>

                {/* Sticky Footer */}
                <div className="p-4 sm:p-6 pt-3 sm:pt-4 border-t border-navy-deep/10 dark:border-white/10 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 shrink-0 bg-white dark:bg-canvas-dark">
                  <button
                    type="button"
                    onClick={() => setAddClothSubModalOpen(false)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase shadow-md"
                  >
                    Save Sub-Items
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 2: ADD TYPE SERVICE (#4) */}
      <AnimatePresence>
        {addVariantServiceModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-navy-deep/60 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md max-h-[92vh] sm:max-h-[90vh] overflow-y-auto rounded-2xl sm:rounded-3xl border border-navy-deep/10 dark:border-white/10 bg-white dark:bg-canvas-dark p-4 sm:p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-black uppercase text-navy-deep dark:text-alabaster">
                  Add Type Service
                </h3>
                <button
                  onClick={() => setAddVariantServiceModalOpen(null)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-navy-deep dark:hover:text-alabaster"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddVariantService} className="space-y-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">
                    Service Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Deep Wash"
                    value={vpsToAdd.name}
                    onChange={(e) => setVpsToAdd({ ...vpsToAdd, name: e.target.value })}
                    className="px-3 py-2.5 text-sm sm:text-xs rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">
                    Service Price
                  </label>
                  <input
                    type="number"
                    placeholder="e.g. 15.00"
                    value={vpsToAdd.price}
                    onChange={(e) => setVpsToAdd({ ...vpsToAdd, price: e.target.value })}
                    className="px-3 py-2.5 text-sm sm:text-xs rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 focus:outline-none"
                  />
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 pt-3">
                  <button
                    type="button"
                    onClick={() => setAddVariantServiceModalOpen(null)}
                    className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase shadow-md"
                  >
                    Add Service
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* MODAL 3: EDIT PARENT CLOTH (#6) */}
      <AnimatePresence>
        {editClothModalOpen && activeCloth && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-navy-deep/60 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg rounded-2xl sm:rounded-3xl border border-navy-deep/10 dark:border-white/10 bg-white dark:bg-canvas-dark shadow-2xl max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden"
            >
              {/* Sticky Header */}
              <div className="flex items-center justify-between gap-3 p-4 sm:p-6 pb-3 sm:pb-4 border-b border-navy-deep/10 dark:border-white/10 shrink-0">
                <h3 className="text-base sm:text-lg font-black uppercase text-navy-deep dark:text-alabaster truncate">
                  Edit Cloth Configuration
                </h3>
                <button
                  onClick={() => setEditClothModalOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-navy-deep dark:hover:text-alabaster shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveClothEdit} className="flex-1 min-h-0 flex flex-col">
                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">
                      Cloth Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editClothForm.name}
                      onChange={(e) =>
                        setEditClothForm({ ...editClothForm, name: e.target.value })
                      }
                      className="px-3 py-2.5 text-sm sm:text-xs rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={editClothForm.description}
                      onChange={(e) =>
                        setEditClothForm({
                          ...editClothForm,
                          description: e.target.value,
                        })
                      }
                      className="px-3 py-2 text-sm sm:text-xs rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 focus:outline-none"
                    />
                  </div>

                  {/* IMAGE FILE UPLOAD SECTION */}
                  <div className="flex flex-col gap-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase">
                      Item Image
                    </label>

                    <div className="flex flex-col gap-3">
                      <div
                        className={`relative border-2 border-dashed rounded-2xl p-4 sm:p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                          editImageFile
                            ? 'border-green-500 bg-green-50/20'
                            : 'border-navy-deep/20 dark:border-white/20 hover:border-gold-polished hover:bg-navy-deep/5 dark:hover:bg-white/5'
                        }`}
                        onClick={() => editFileInputRef.current?.click()}
                      >
                        {editImagePreview ? (
                          <div className="relative w-full">
                            <img
                              src={editImagePreview}
                              alt="Preview"
                              className="w-full max-h-36 object-contain rounded-lg"
                            />
                            <button
                              type="button"
                              aria-label="Remove selected image"
                              onClick={(e) => {
                                e.stopPropagation();
                                clearImageFile();
                              }}
                              className="absolute top-2 right-2 p-1.5 rounded-full bg-red-500/80 text-white hover:bg-red-600 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : activeCloth.imageUrl ? (
                          <div className="relative w-full">
                            <img
                              src={activeCloth.imageUrl}
                              alt="Current cloth"
                              className="w-full max-h-36 object-contain rounded-lg"
                            />
                            <div className="absolute inset-0 bg-black/30 rounded-lg flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                              <Upload className="w-6 h-6 text-white" />
                            </div>
                          </div>
                        ) : (
                          <>
                            <Upload className="w-8 h-8 text-slate-400 mb-2" />
                            <p className="text-xs font-medium text-slate-400">
                              Drop new image or click to browse
                            </p>
                            <p className="text-[10px] text-slate-400 opacity-70">
                              PNG, JPG, WEBP (max 5MB)
                            </p>
                          </>
                        )}
                        <input
                          type="file"
                          ref={editFileInputRef}
                          accept="image/*"
                          onChange={handleImageFileChange}
                          className="hidden"
                        />
                      </div>

                      {editImageFile && (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={clearImageFile}
                            className="px-3 py-1.5 rounded-lg border border-red-500/30 text-red-500 text-xs font-bold"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                    <p className="text-[9px] text-slate-400">
                      Leave empty to keep the current image. Upload a new one to replace it.
                    </p>
                  </div>

                  {/* Base Price Controls (Conditional on types) */}
                  {activeCloth.variants.length === 0 ? (
                    <div className="space-y-3 pt-2 border-t border-navy-deep/10 dark:border-white/10">
                      <p className="text-[10px] font-bold text-slate-400 uppercase">
                        Pricing Mode
                      </p>
                      <div className="flex flex-col gap-2">
                        <label className="flex items-start gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editClothForm.isSpecialOrder}
                            onChange={(e) =>
                              setEditClothForm({
                                ...editClothForm,
                                isSpecialOrder: e.target.checked,
                                isPriceNull: false,
                                price: e.target.checked ? '' : editClothForm.price,
                              })
                            }
                            className="rounded text-gold-polished mt-0.5 shrink-0"
                          />
                          <span>Toggle Special Order (Empty Price Field)</span>
                        </label>

                        <label className="flex items-start gap-2 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editClothForm.isPriceNull}
                            onChange={(e) =>
                              setEditClothForm({
                                ...editClothForm,
                                isPriceNull: e.target.checked,
                                isSpecialOrder: false,
                                price: e.target.checked ? '' : editClothForm.price,
                              })
                            }
                            className="rounded text-gold-polished mt-0.5 shrink-0"
                          />
                          <span>Toggle Price Null (Not a Direct Service)</span>
                        </label>
                      </div>

                      {!editClothForm.isSpecialOrder && !editClothForm.isPriceNull && (
                        <div className="flex flex-col gap-1 pt-1">
                          <label className="text-[10px] font-bold text-slate-400 uppercase">
                            Base Price
                          </label>
                          <input
                            type="number"
                            value={editClothForm.price}
                            onChange={(e) =>
                              setEditClothForm({
                                ...editClothForm,
                                price: e.target.value,
                              })
                            }
                            className="px-3 py-2 text-sm sm:text-xs rounded-xl border border-navy-deep/10 dark:border-white/10 bg-white/40 dark:bg-navy-deep/40 focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 text-xs">
                      Base price editing is disabled because this cloth has types.
                    </div>
                  )}
                </div>

                {/* Sticky Footer */}
                <div className="p-4 sm:p-6 pt-3 sm:pt-4 border-t border-navy-deep/10 dark:border-white/10 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3 shrink-0 bg-white dark:bg-canvas-dark">
                  <button
                    type="button"
                    onClick={() => setEditClothModalOpen(false)}
                    className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl border border-navy-deep/10 dark:border-white/10 text-xs font-bold uppercase"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUploadingImage}
                    className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-xl bg-gold-polished dark:bg-gold-metallic text-white dark:text-canvas-dark text-xs font-bold uppercase shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isUploadingImage && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save Changes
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