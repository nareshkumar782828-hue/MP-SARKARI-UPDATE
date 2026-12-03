import React, { useEffect, useMemo, useState } from 'react';
import { FileEdit, FolderKanban, Plus, Search, Trash2, X } from 'lucide-react';
import { ConfirmModal } from '../../components/admin/ConfirmModal';
import { useAuth } from '../../context/AuthContext';
import {
  deleteCategory,
  saveCategory,
  subscribeAllCategoriesAdmin,
  subscribeAllPostsAdmin,
} from '../../services/firestoreService';
import type { Category, Post } from '../../types/portal';

export function AdminCategoriesPage() {
  const { user, adminProfile } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [searchText, setSearchText] = useState('');

  // Form State
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [nameEn, setNameEn] = useState('');
  const [nameHi, setNameHi] = useState('');
  const [slug, setSlug] = useState('');
  const [descriptionHi, setDescriptionHi] = useState('');
  const [order, setOrder] = useState<number>(1);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const unsubCats = subscribeAllCategoriesAdmin((cats) => {
      setCategories(cats);
      if (!editingCat) {
        setOrder(cats.length + 1);
      }
    });
    const unsubPosts = subscribeAllPostsAdmin(setPosts);
    return () => {
      unsubCats();
      unsubPosts();
    };
  }, [editingCat]);

  const statsBySlug = useMemo(() => {
    const map = new Map<string, { count: number; views: number }>();
    for (const p of posts) {
      const current = map.get(p.categorySlug) || { count: 0, views: 0 };
      current.count += 1;
      current.views += p.viewCount || 0;
      map.set(p.categorySlug, current);
    }
    return map;
  }, [posts]);

  const filteredCategories = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.nameEn.toLowerCase().includes(q) ||
        c.nameHi.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
    );
  }, [categories, searchText]);

  const resetForm = () => {
    setEditingCat(null);
    setNameEn('');
    setNameHi('');
    setSlug('');
    setDescriptionHi('');
    setOrder(categories.length + 1);
    setIsActive(true);
  };

  if (!adminProfile) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setBanner({
        type: 'err',
        text: 'Firestore में कैटेगरी सेव करने के लिए Firebase Auth सत्र सक्रिय होना आवश्यक है।',
      });
      return;
    }
    if (!nameEn.trim() || !nameHi.trim()) {
      setBanner({ type: 'err', text: 'कृपया Category का English और Hindi नाम दोनों दर्ज करें।' });
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      const derivedSlug =
        slug.trim() ||
        nameEn
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
      await saveCategory(
        user.uid,
        {
          nameEn: nameEn.trim(),
          nameHi: nameHi.trim(),
          slug: derivedSlug,
          descriptionHi: descriptionHi.trim(),
          order: Number(order) || 1,
          isActive,
        },
        editingCat || undefined
      );
      setBanner({
        type: 'ok',
        text: editingCat
          ? 'Category सफलतापूर्वक अपडेट हो गई।'
          : 'नई Category सफलतापूर्वक जोड़ी गई।',
      });
      resetForm();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save category.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCategory(deleteTarget.id);
      setBanner({
        type: 'ok',
        text: `Category "${deleteTarget.nameHi}" सफलतापूर्वक डिलीट हो गई।`,
      });
      if (editingCat?.id === deleteTarget.id) {
        resetForm();
      }
      setDeleteTarget(null);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete category.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const totalViewsAcrossCategories = Array.from(statsBySlug.values()).reduce(
    (acc, item) => acc + item.views,
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">कैटेगरी प्रबंधक (Category Manager)</h1>
          <p className="text-sm text-slate-500">
            वेबसाइट की सभी श्रेणियां जोड़ें, संपादित करें और प्रत्येक श्रेणी के पोस्ट व कुल व्यू देखें।
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2 font-tabular">
          <span>कुल श्रेणियां: {categories.length}</span>
          <span className="text-slate-300">|</span>
          <span>सक्रिय: {categories.filter((c) => c.isActive).length}</span>
          <span className="text-slate-300">|</span>
          <span>कुल व्यू: {totalViewsAcrossCategories.toLocaleString('en-IN')}</span>
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-bold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add / Edit Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-[#0b1f3b]" />
              <h2 className="text-base font-bold text-slate-900">
                {editingCat ? 'कैटेगरी संपादित करें' : 'नई कैटेगरी जोड़ें'}
              </h2>
            </div>
            {editingCat && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel Edit</span>
              </button>
            )}
          </div>

          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category Name (Hindi) *
              </label>
              <input
                type="text"
                required
                value={nameHi}
                onChange={(e) => setNameHi(e.target.value)}
                placeholder="जैसे: मध्य प्रदेश सरकारी योजनाएं"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Category Name (English) *
              </label>
              <input
                type="text"
                required
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. MP Government Schemes"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  URL Slug
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="mp-government-schemes"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Display Order
                </label>
                <input
                  type="number"
                  min={1}
                  value={order}
                  onChange={(e) => setOrder(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-tabular focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Hindi Description
              </label>
              <textarea
                rows={3}
                value={descriptionHi}
                onChange={(e) => setDescriptionHi(e.target.value)}
                placeholder="इस श्रेणी से संबंधित संक्षिप्त विवरण लिखें..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Active on Public Website</span>
            </label>
          </div>

          <div className="pt-2 flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#0b1f3b] hover:bg-blue-900 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Saving...' : editingCat ? 'Update Category' : 'Add Category'}</span>
            </button>
          </div>
        </form>

        {/* Right: Categories List & Metrics */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">सभी श्रेणियां</h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="श्रेणी खोजें..."
                className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
              />
            </div>
          </div>

          {filteredCategories.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              कोई मिलान करने वाली श्रेणी नहीं मिली।
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <th className="py-3 px-4 font-semibold">Sr.</th>
                    <th className="py-3 px-4 font-semibold">Category Name</th>
                    <th className="py-3 px-4 font-semibold">Posts</th>
                    <th className="py-3 px-4 font-semibold">Views</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCategories.map((cat, idx) => {
                    const st = statsBySlug.get(cat.slug) || { count: 0, views: 0 };
                    return (
                      <tr key={cat.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-tabular text-slate-500">{idx + 1}</td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{cat.nameHi}</p>
                          <p className="text-[11px] text-slate-500">
                            {cat.nameEn} · /{cat.slug}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-tabular font-semibold text-slate-800">
                          {st.count}
                        </td>
                        <td className="py-3 px-4 font-tabular font-semibold text-blue-800">
                          {st.views.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-xs font-bold ${
                              cat.isActive ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {cat.isActive ? 'Active' : 'Hidden'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCat(cat);
                                setNameEn(cat.nameEn);
                                setNameHi(cat.nameHi);
                                setSlug(cat.slug);
                                setDescriptionHi(cat.descriptionHi || '');
                                setOrder(cat.order);
                                setIsActive(cat.isActive);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0b1f3b] bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                            >
                              <FileEdit className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(cat)}
                              className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                              aria-label={`Delete ${cat.nameEn}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Category?"
        message={
          deleteTarget
            ? `क्या आप वाकई श्रेणी "${deleteTarget.nameHi}" (${deleteTarget.nameEn}) को स्थायी रूप से हटाना चाहते हैं?`
            : ''
        }
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
