import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, FileEdit, Search, Trash2, Upload, Video, X } from 'lucide-react';
import { ConfirmModal } from '../../components/admin/ConfirmModal';
import { DEFAULT_CATEGORIES, PORTAL_THUMBNAILS } from '../../data/seedData';
import {
  deletePost,
  deleteStorageFileByUrl,
  subscribeAllCategoriesAdmin,
  subscribeAllPostsAdmin,
  updatePost,
  uploadThumbnailFile,
} from '../../services/firestoreService';
import type { Category, Post } from '../../types/portal';

const PAGE_SIZE = 10;

export function AdminEditPosts({ heading = 'सभी पोस्ट प्रबंधक व एडिट / डिलीट' }: { heading?: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [posts, setPosts] = useState<Post[]>([]);
  const [categories, setCategories] = useState<Category[]>(
    DEFAULT_CATEGORIES.map((c) => ({ ...c, updatedBy: 'system' }))
  );
  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [page, setPage] = useState(1);

  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Post | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const unsubPosts = subscribeAllPostsAdmin(setPosts);
    const unsubCats = subscribeAllCategoriesAdmin((cats) => {
      if (cats.length > 0) setCategories(cats);
    });
    return () => {
      unsubPosts();
      unsubCats();
    };
  }, []);

  useEffect(() => {
    const editId = searchParams.get('edit');
    if (editId && posts.length > 0) {
      const found = posts.find((p) => p.id === editId);
      if (found) {
        setEditingPost((prev) => (prev && prev.id === editId ? prev : found));
      }
    }
  }, [searchParams, posts]);

  const filteredPosts = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return posts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && p.categorySlug !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        (p.categoryNameEn || '').toLowerCase().includes(q) ||
        (p.categoryNameHi || '').toLowerCase().includes(q) ||
        (p.departmentName || '').toLowerCase().includes(q)
      );
    });
  }, [posts, searchText, categoryFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedPosts = filteredPosts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [searchText, categoryFilter, statusFilter]);

  const handleToggleStatus = async (post: Post) => {
    const nextStatus = post.status === 'published' ? 'draft' : 'published';
    try {
      await updatePost(post.id, post, { status: nextStatus });
      setBanner({ type: 'ok', text: `Post moved to ${nextStatus}.` });
      setTimeout(() => setBanner(null), 3000);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update post status.',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deletePost(deleteTarget.id, deleteTarget.thumbnail);
      if (editingPost?.id === deleteTarget.id) {
        setEditingPost(null);
        setSearchParams({});
      }
      setBanner({ type: 'ok', text: `Post "${deleteTarget.title}" deleted permanently.` });
      setDeleteTarget(null);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to delete post.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;
    if (editingPost.title.trim().length < 3 || editingPost.content.trim().length < 10) {
      setBanner({
        type: 'err',
        text: 'कृपया कम से कम 3 अक्षरों का Post Title और 10 अक्षरों का Content दर्ज करें।',
      });
      return;
    }
    setSaving(true);
    try {
      const original = posts.find((p) => p.id === editingPost.id) || editingPost;
      const cat = categories.find((c) => c.slug === editingPost.categorySlug);
      await updatePost(editingPost.id, original, {
        ...editingPost,
        categoryNameEn: cat?.nameEn || editingPost.categoryNameEn,
        categoryNameHi: cat?.nameHi || editingPost.categoryNameHi,
      });
      if (original.thumbnail && editingPost.thumbnail !== original.thumbnail) {
        void deleteStorageFileByUrl(original.thumbnail);
      }
      setEditingPost(null);
      setSearchParams({});
      setBanner({ type: 'ok', text: 'Post updated successfully.' });
      setTimeout(() => setBanner(null), 3000);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update post.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{heading}</h1>
          <p className="text-sm text-slate-500">
            सभी पोस्ट खोजें, श्रेणी व स्थिति से फ़िल्टर करें, संपादित करें या सुरक्षित पुष्टि से डिलीट करें।
          </p>
        </div>
        <Link
          to="/admin/add-post"
          className="px-4 py-2 text-sm font-semibold text-white bg-[#0b1f3b] hover:bg-blue-900 rounded-lg whitespace-nowrap shrink-0"
        >
          + नई पोस्ट जोड़ें
        </Link>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-lg border text-sm ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Search & Filter */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="शीर्षक, विभाग या श्रेणी से पोस्ट खोजें..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
          >
            <option value="all">सभी श्रेणियां</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.nameHi}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'published', 'draft'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize cursor-pointer ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Posts Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {paginatedPosts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            कोई मिलान करने वाली पोस्ट नहीं मिली।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 font-semibold">Sr. No.</th>
                  <th className="py-3 px-4 font-semibold">Post Title</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Post Date</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Views</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {paginatedPosts.map((post, idx) => (
                  <tr key={post.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs text-slate-500 font-tabular">
                      {(safePage - 1) * PAGE_SIZE + idx + 1}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={post.thumbnail || PORTAL_THUMBNAILS.docs}
                          alt={post.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = PORTAL_THUMBNAILS.docs;
                          }}
                          className="w-12 h-9 rounded object-cover border border-slate-200 bg-slate-100 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 line-clamp-1">
                            {post.title}
                          </div>
                          {post.youtubeUrl && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                              <Video className="w-3 h-3" />
                              <span>Includes Video</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {post.categoryNameHi || post.categorySlug}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 font-tabular whitespace-nowrap">
                      {post.publishedDateLabel || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-bold ${
                          post.status === 'published' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {post.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-bold text-[#0b1f3b] font-tabular whitespace-nowrap">
                      {(post.viewCount || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(post)}
                          className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                            post.status === 'published'
                              ? 'text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200'
                              : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                          }`}
                        >
                          {post.status === 'published' ? 'Unpublish' : 'Publish'}
                        </button>
                        {post.status === 'published' && (
                          <Link
                            to={`/post/${post.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-slate-500 hover:text-blue-900"
                            title="View Live"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingPost(post)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0b1f3b] bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer"
                        >
                          <FileEdit className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(post)}
                          className="p-1.5 text-slate-400 hover:text-red-700 cursor-pointer"
                          aria-label={`Delete ${post.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-tabular">
              Page {safePage} of {totalPages} ({filteredPosts.length} posts)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold disabled:opacity-50 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold disabled:opacity-50 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit Post Modal */}
      {editingPost && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2 className="text-lg font-bold text-slate-900">Edit Post</h2>
              <button
                type="button"
                onClick={() => {
                  setEditingPost(null);
                  setSearchParams({});
                }}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Post Title *
                </label>
                <input
                  type="text"
                  required
                  value={editingPost.title}
                  onChange={(e) => setEditingPost({ ...editingPost, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={editingPost.categorySlug}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, categorySlug: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.nameHi} ({c.nameEn})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={editingPost.status}
                  onChange={(e) =>
                    setEditingPost({
                      ...editingPost,
                      status: e.target.value as 'draft' | 'published',
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Post Type</label>
                <input
                  type="text"
                  value={editingPost.postType || ''}
                  onChange={(e) => setEditingPost({ ...editingPost, postType: e.target.value })}
                  placeholder="Sarkari Naukri / Sarkari Yojana"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department Name
                </label>
                <input
                  type="text"
                  value={editingPost.departmentName || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, departmentName: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Scheme Name
                </label>
                <input
                  type="text"
                  value={editingPost.schemeName || ''}
                  onChange={(e) => setEditingPost({ ...editingPost, schemeName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Minimum Qualification
                </label>
                <input
                  type="text"
                  value={editingPost.minimumQualification || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, minimumQualification: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Total Posts
                </label>
                <input
                  type="text"
                  value={editingPost.totalPosts || ''}
                  onChange={(e) => setEditingPost({ ...editingPost, totalPosts: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Application Status
                </label>
                <select
                  value={editingPost.applicationStatus || ''}
                  onChange={(e) =>
                    setEditingPost({
                      ...editingPost,
                      applicationStatus: e.target.value as 'Open' | 'Close' | '',
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Open">Open</option>
                  <option value="Close">Close</option>
                  <option value="">Not Applicable</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Application Start Date
                </label>
                <input
                  type="text"
                  value={editingPost.applicationStartDate || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, applicationStartDate: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Application Last Date
                </label>
                <input
                  type="text"
                  value={editingPost.lastDate || ''}
                  onChange={(e) => setEditingPost({ ...editingPost, lastDate: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Age Limit</label>
                <input
                  type="text"
                  value={editingPost.ageLimit || ''}
                  onChange={(e) => setEditingPost({ ...editingPost, ageLimit: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Salary</label>
                <input
                  type="text"
                  value={editingPost.salary || ''}
                  onChange={(e) => setEditingPost({ ...editingPost, salary: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Application Fee
                </label>
                <input
                  type="text"
                  value={editingPost.applicationFee || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, applicationFee: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Thumbnail Image URL or Upload (Max 5 MB)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={editingPost.thumbnail || ''}
                    onChange={(e) => setEditingPost({ ...editingPost, thumbnail: e.target.value })}
                    className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploading ? `Uploading ${uploadProgress}%` : 'Upload Image'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      disabled={uploading}
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file || !editingPost) return;
                        const allowedMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
                        if (!allowedMime.includes((file.type || '').toLowerCase()) || !/\.(jpe?g|png|webp)$/i.test(file.name)) {
                          setBanner({
                            type: 'err',
                            text: 'केवल JPG, JPEG, PNG या WebP इमेज फ़ाइल ही अपलोड की जा सकती है।',
                          });
                          e.target.value = '';
                          return;
                        }
                        if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
                          setBanner({
                            type: 'err',
                            text: 'Thumbnail image का आकार 0 KB से अधिक और अधिकतम 5 MB होना चाहिए।',
                          });
                          e.target.value = '';
                          return;
                        }
                        setUploading(true);
                        setUploadProgress(0);
                        try {
                          const url = await uploadThumbnailFile(file, {
                            folder: 'thumbnails',
                            onProgress: setUploadProgress,
                          });
                          setEditingPost({ ...editingPost, thumbnail: url });
                        } catch (err) {
                          const msg = err instanceof Error ? err.message : String(err);
                          setBanner({
                            type: 'err',
                            text: `Upload failed (${msg}). Verify Storage or paste an image URL.`,
                          });
                        } finally {
                          setUploading(false);
                          setUploadProgress(0);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                </div>
                {uploading && (
                  <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden mt-2">
                    <div
                      className="bg-[#0b1f3b] h-1.5 transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
                {editingPost.thumbnail && (
                  <div className="pt-2">
                    <img
                      src={editingPost.thumbnail}
                      alt="Thumbnail preview"
                      referrerPolicy="no-referrer"
                      className="h-24 w-40 object-cover rounded-lg border border-slate-200 bg-slate-100"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  YouTube Video URL
                </label>
                <input
                  type="url"
                  value={editingPost.youtubeUrl || ''}
                  onChange={(e) => setEditingPost({ ...editingPost, youtubeUrl: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Website Link
                </label>
                <input
                  type="url"
                  value={editingPost.officialWebsiteLink || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, officialWebsiteLink: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Apply Online Link
                </label>
                <input
                  type="url"
                  value={editingPost.applyOnlineLink || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, applyOnlineLink: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notification PDF Link
                </label>
                <input
                  type="url"
                  value={editingPost.notificationPdfLink || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, notificationPdfLink: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2 flex gap-6">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPost.isBreaking)}
                    onChange={(e) =>
                      setEditingPost({ ...editingPost, isBreaking: e.target.checked })
                    }
                  />
                  <span>Breaking News Ticker</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPost.isFeatured)}
                    onChange={(e) =>
                      setEditingPost({ ...editingPost, isFeatured: e.target.checked })
                    }
                  />
                  <span>Featured Post</span>
                </label>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Summary Excerpt
                </label>
                <input
                  type="text"
                  value={editingPost.summary || ''}
                  onChange={(e) => setEditingPost({ ...editingPost, summary: e.target.value })}
                  placeholder="Short 1-2 sentence summary"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Content *</label>
                <textarea
                  rows={8}
                  required
                  value={editingPost.content}
                  onChange={(e) => setEditingPost({ ...editingPost, content: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Important Dates Notes
                </label>
                <textarea
                  rows={2}
                  value={editingPost.importantDates || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, importantDates: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Eligibility Notes
                </label>
                <textarea
                  rows={2}
                  value={editingPost.eligibility || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, eligibility: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Required Documents
                </label>
                <textarea
                  rows={2}
                  value={editingPost.requiredDocuments || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, requiredDocuments: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Selection Process
                </label>
                <textarea
                  rows={2}
                  value={editingPost.selectionProcess || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, selectionProcess: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SEO Title
                </label>
                <input
                  type="text"
                  value={editingPost.seoTitle || ''}
                  onChange={(e) => setEditingPost({ ...editingPost, seoTitle: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SEO Description
                </label>
                <input
                  type="text"
                  value={editingPost.seoDescription || ''}
                  onChange={(e) =>
                    setEditingPost({ ...editingPost, seoDescription: e.target.value })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Search Keywords
                </label>
                <input
                  type="text"
                  value={editingPost.keywords || ''}
                  onChange={(e) => setEditingPost({ ...editingPost, keywords: e.target.value })}
                  placeholder="comma, separated, keywords"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setEditingPost(null);
                  setSearchParams({});
                }}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-semibold text-white bg-[#0b1f3b] hover:bg-blue-900 rounded-lg cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Updating...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Post Permanently?"
        message={
          deleteTarget
            ? `क्या आप वाकई पोस्ट "${deleteTarget.title}" को स्थायी रूप से हटाना चाहते हैं? यह क्रिया वापस नहीं ली जा सकती।`
            : ''
        }
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
