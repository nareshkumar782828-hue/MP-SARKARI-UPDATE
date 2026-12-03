import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  Globe,
  Image as ImageIcon,
  Loader2,
  Save,
  Send,
  X,
} from 'lucide-react';
import {
  generateHindiPostDraftFromNotification,
  type HindiPostDraft,
} from '../../../data/indiaData';
import { DEFAULT_CATEGORIES } from '../../../data/seedData';
import { uploadThumbnailFile } from '../../../services/firestoreService';
import { saveOrPublishPostFromNotification } from '../../../services/notificationCenterService';
import type { Category, GovernmentNotification } from '../../../types/portal';

interface DirectCreatePostModalProps {
  notification: GovernmentNotification;
  categories: Category[];
  uid: string;
  adminEmail: string;
  initialPreview?: boolean;
  onClose: () => void;
  onSuccess: (message: string, slug: string, status: 'draft' | 'published') => void;
}

export function DirectCreatePostModal({
  notification,
  categories,
  uid,
  adminEmail,
  initialPreview = false,
  onClose,
  onSuccess,
}: DirectCreatePostModalProps) {
  const [draft, setDraft] = useState<HindiPostDraft>(() =>
    generateHindiPostDraftFromNotification(notification)
  );
  const [previewMode, setPreviewMode] = useState(initialPreview);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [thumbProgress, setThumbProgress] = useState(0);
  const [savingStatus, setSavingStatus] = useState<'draft' | 'published' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const availableCategories =
    categories.length > 0
      ? categories
      : DEFAULT_CATEGORIES.map((c) => ({ ...c, updatedBy: uid }));

  const handleCategoryChange = (slug: string) => {
    const matched = availableCategories.find((c) => c.slug === slug);
    setDraft((prev) => ({
      ...prev,
      categorySlug: slug,
      categoryNameHi: matched?.nameHi || prev.categoryNameHi,
      categoryNameEn: matched?.nameEn || prev.categoryNameEn,
    }));
  };

  const handleThumbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedMime.includes((file.type || '').toLowerCase()) || !/\.(jpe?g|png|webp)$/i.test(file.name)) {
      setErrorMsg('केवल JPG, JPEG, PNG या WebP इमेज फ़ाइल ही अपलोड की जा सकती है।');
      e.target.value = '';
      return;
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      setErrorMsg('Thumbnail image का आकार 0 KB से अधिक और अधिकतम 5 MB होना चाहिए।');
      e.target.value = '';
      return;
    }
    setUploadingThumb(true);
    setThumbProgress(0);
    setErrorMsg('');
    try {
      const url = await uploadThumbnailFile(file, {
        folder: 'thumbnails',
        onProgress: setThumbProgress,
      });
      setDraft((prev) => ({ ...prev, thumbnail: url }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Thumbnail upload failed.');
    } finally {
      setUploadingThumb(false);
      setThumbProgress(0);
      e.target.value = '';
    }
  };

  const handleSave = async (targetStatus: 'draft' | 'published') => {
    if (!draft.title.trim() || draft.content.trim().length < 20) {
      setErrorMsg('Hindi Post Title और विवरण (कम से कम 20 अक्षर) आवश्यक है।');
      return;
    }
    setSavingStatus(targetStatus);
    setErrorMsg('');
    try {
      const result = await saveOrPublishPostFromNotification(
        uid,
        adminEmail,
        notification,
        draft,
        targetStatus
      );
      onSuccess(
        targetStatus === 'published'
          ? `पोस्ट सफलतापूर्वक वेबसाइट Homepage व ${draft.categoryNameHi} में प्रकाशित हुई (/post/${result.slug})।`
          : 'पोस्ट ड्राफ्ट सफलतापूर्वक सेव किया गया।',
        result.slug,
        targetStatus
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'पोस्ट सेव करने में त्रुटि हुई।');
      setSavingStatus(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col">
        {/* Dark Navy Modal Header */}
        <div className="px-5 py-4 border-b border-slate-800 bg-[#0b1f3b] text-white rounded-t-2xl flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">
              {previewMode
                ? 'पोस्ट Preview एवं प्रकाशन स्वीकृति – MP SARKARI UPDATE'
                : 'Preview व संपादन (Direct Hindi Post Creation)'}
            </h2>
            <p className="text-xs text-blue-200 mt-0.5">
              {draft.departmentName} · {notification.state} · {notification.category}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewMode((p) => !p)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{previewMode ? 'संपादन करें (Edit Fields)' : 'Preview देखें'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-2.5 rounded-lg text-xs font-medium">
              {errorMsg}
            </div>
          )}

          <div className="bg-slate-50 border border-slate-200 text-slate-700 px-3.5 py-2.5 rounded-lg text-xs">
            केवल आधिकारिक स्रोत से प्राप्त सत्यापित जानकारी ही स्वचालित भरी गई है। अधूरी जानकारी खुद से नहीं जोड़ी गई है—प्रकाशन से पहले कृपया सभी विवरण जांच लें।
          </div>

          {previewMode ? (
            <div className="border border-slate-200 rounded-xl p-5 bg-white space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-blue-900">{draft.categoryNameHi}</span>
                <span aria-hidden="true">·</span>
                <span>{draft.departmentName}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{draft.importantDates}</span>
              </div>

              <h1 className="text-xl font-bold text-slate-900 leading-snug">{draft.title}</h1>

              {draft.thumbnail && (
                <div className="relative rounded-lg overflow-hidden border border-slate-200 max-h-56 bg-slate-900">
                  <img
                    src={draft.thumbnail}
                    alt={draft.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-52 object-cover opacity-90"
                  />
                  {draft.thumbnailText && (
                    <div className="absolute bottom-2 left-2 right-2 bg-[#0b1f3b]/90 text-white px-3 py-1.5 rounded text-xs font-semibold">
                      {draft.thumbnailText}
                    </div>
                  )}
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700 space-y-1">
                <p>
                  <strong>Hindi Description:</strong> {draft.summary}
                </p>
                <p>
                  <strong>SEO Title:</strong> {draft.seoTitle}
                </p>
                <p>
                  <strong>SEO Description:</strong> {draft.seoDescription}
                </p>
                <p>
                  <strong>Tags:</strong> {draft.keywords}
                </p>
              </div>

              <div className="border border-slate-200 rounded-lg p-4 whitespace-pre-wrap text-sm text-slate-800 leading-relaxed">
                {draft.content}
              </div>

              <div className="flex flex-wrap gap-3 text-xs pt-1">
                {draft.officialWebsiteLink && (
                  <a
                    href={draft.officialWebsiteLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 text-white font-medium hover:bg-blue-800"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Official Website Link</span>
                  </a>
                )}
                {draft.notificationPdfLink && (
                  <a
                    href={draft.notificationPdfLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-700 text-white font-medium hover:bg-red-800"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Official PDF</span>
                  </a>
                )}
                {draft.applyOnlineLink && (
                  <a
                    href={draft.applyOnlineLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-medium hover:bg-emerald-800"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Application Link</span>
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hindi Post Title *
                </label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-800 outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Hindi Description (संक्षिप्त विवरण) *
                </label>
                <textarea
                  rows={2}
                  value={draft.summary}
                  onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department Name *
                </label>
                <input
                  type="text"
                  value={draft.departmentName}
                  onChange={(e) => setDraft({ ...draft, departmentName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Website Category *
                </label>
                <select
                  value={draft.categorySlug}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                >
                  {availableCategories.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.nameHi} ({c.nameEn})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Important Dates (सत्यापित तिथियां)
                </label>
                <input
                  type="text"
                  value={draft.importantDates}
                  onChange={(e) => setDraft({ ...draft, importantDates: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Thumbnail Text
                </label>
                <input
                  type="text"
                  value={draft.thumbnailText}
                  onChange={(e) => setDraft({ ...draft, thumbnailText: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official Website Link
                </label>
                <input
                  type="url"
                  value={draft.officialWebsiteLink}
                  onChange={(e) => setDraft({ ...draft, officialWebsiteLink: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Official PDF Link
                </label>
                <input
                  type="url"
                  value={draft.notificationPdfLink}
                  onChange={(e) => setDraft({ ...draft, notificationPdfLink: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Application Link
                </label>
                <input
                  type="url"
                  value={draft.applyOnlineLink}
                  onChange={(e) => setDraft({ ...draft, applyOnlineLink: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tags (Keywords)
                </label>
                <input
                  type="text"
                  value={draft.keywords}
                  onChange={(e) => setDraft({ ...draft, keywords: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SEO Title
                </label>
                <input
                  type="text"
                  value={draft.seoTitle}
                  onChange={(e) => setDraft({ ...draft, seoTitle: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SEO Description
                </label>
                <input
                  type="text"
                  value={draft.seoDescription}
                  onChange={(e) => setDraft({ ...draft, seoDescription: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Thumbnail Image URL or Upload
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={draft.thumbnail}
                    onChange={(e) => setDraft({ ...draft, thumbnail: e.target.value })}
                    className="flex-1 min-w-[200px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer border border-slate-300">
                    <ImageIcon className="w-4 h-4" />
                    <span>{uploadingThumb ? `Uploading ${thumbProgress}%` : 'Upload Thumbnail'}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleThumbUpload}
                      disabled={uploadingThumb}
                      className="hidden"
                    />
                  </label>
                </div>
                {uploadingThumb && (
                  <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden mt-2">
                    <div
                      className="bg-[#0b1f3b] h-1.5 transition-all duration-150"
                      style={{ width: `${thumbProgress}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  पूर्ण हिंदी लेख (Full Article Content) *
                </label>
                <textarea
                  rows={9}
                  value={draft.content}
                  onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono leading-relaxed"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(savingStatus)}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 cursor-pointer"
          >
            रद्द करें (Cancel)
          </button>
          <button
            type="button"
            onClick={() => void handleSave('draft')}
            disabled={Boolean(savingStatus)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-800 bg-slate-200 hover:bg-slate-300 cursor-pointer disabled:opacity-60"
          >
            {savingStatus === 'draft' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>ड्राफ्ट सेव करें (Save Draft)</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave('published')}
            disabled={Boolean(savingStatus)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
          >
            {savingStatus === 'published' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>स्वीकृत व प्रकाशित करें (Approve & Publish)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
