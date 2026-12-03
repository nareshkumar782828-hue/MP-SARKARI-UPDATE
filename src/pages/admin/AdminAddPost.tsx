import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, Eye, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_CATEGORIES, PORTAL_THUMBNAILS } from '../../data/seedData';
import {
  createPost,
  subscribeAllCategoriesAdmin,
  uploadThumbnailFile,
} from '../../services/firestoreService';
import type { Category } from '../../types/portal';
import { getYouTubeThumbnailUrl } from '../../utils/youtube';

interface PrefillNotification {
  notificationId?: string;
  title?: string;
  categorySlug?: string;
  officialWebsiteLink?: string;
  sourceUrl?: string;
  content?: string;
}

const POST_TYPES = [
  'Sarkari Naukri',
  'Sarkari Yojana',
  'Admit Card',
  'Result',
  'Government Order',
  'Admission',
  'Scholarship',
  'Latest Update',
];

export function AdminAddPost() {
  const { user, adminProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const prefill = (location.state as { prefillNotification?: PrefillNotification } | null)
    ?.prefillNotification;

  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState(prefill?.title || '');
  const [categorySlug, setCategorySlug] = useState(
    prefill?.categorySlug || 'mp-government-schemes'
  );
  const [postType, setPostType] = useState('Sarkari Naukri');
  const [departmentName, setDepartmentName] = useState('');
  const [schemeName, setSchemeName] = useState('');
  const [minimumQualification, setMinimumQualification] = useState('');
  const [totalPosts, setTotalPosts] = useState('');
  const [applicationStartDate, setApplicationStartDate] = useState('');
  const [lastDate, setLastDate] = useState('');
  const [applicationStatus, setApplicationStatus] = useState<'Open' | 'Close' | ''>('Open');
  const [ageLimit, setAgeLimit] = useState('');
  const [salary, setSalary] = useState('');
  const [applicationFee, setApplicationFee] = useState('');
  const [thumbnail, setThumbnail] = useState(PORTAL_THUMBNAILS.yojana);
  const [officialWebsiteLink, setOfficialWebsiteLink] = useState(
    prefill?.officialWebsiteLink || ''
  );
  const [applyOnlineLink, setApplyOnlineLink] = useState('');
  const [notificationPdfLink, setNotificationPdfLink] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [content, setContent] = useState(prefill?.content || '');

  // Additional Details & SEO
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [summary, setSummary] = useState('');
  const [importantDates, setImportantDates] = useState('');
  const [eligibility, setEligibility] = useState('');
  const [requiredDocuments, setRequiredDocuments] = useState('');
  const [selectionProcess, setSelectionProcess] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [keywords, setKeywords] = useState('');
  const [isBreaking, setIsBreaking] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeAllCategoriesAdmin((cats) => {
      if (cats.length > 0) {
        setCategories(cats);
      } else {
        setCategories(DEFAULT_CATEGORIES.map((c) => ({ ...c, updatedBy: 'system' })));
      }
    });
    return () => unsub();
  }, []);

  if (!adminProfile) return null;

  const ytPreviewThumb = getYouTubeThumbnailUrl(youtubeUrl);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
    setUploading(true);
    setUploadProgress(0);
    setErrorMsg(null);
    try {
      const url = await uploadThumbnailFile(file, {
        folder: 'thumbnails',
        onProgress: setUploadProgress,
      });
      setThumbnail(url);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Firebase Storage upload failed. You can paste an image URL or choose a preset below.'
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
      e.target.value = '';
    }
  };

  const handleSave = async (status: 'draft' | 'published') => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (title.trim().length < 3 || content.trim().length < 10) {
      setErrorMsg('कृपया कम से कम 3 अक्षरों का Post Title और 10 अक्षरों का Content दर्ज करें।');
      return;
    }

    const firebaseUser = user;
    if (!firebaseUser) {
      setErrorMsg(
        'Firestore में पोस्ट सेव करने के लिए Firebase Auth सत्र सक्रिय होना आवश्यक है। कृपया Google से साइन-इन करें या पासवर्ड लिंक करें।'
      );
      return;
    }

    if (adminProfile.uid && firebaseUser.uid !== adminProfile.uid) {
      setErrorMsg(
        `Auth UID Mismatch: Firebase UID (${firebaseUser.uid}) और Backend Admin UID (${adminProfile.uid}) मेल नहीं खाते। कृपया Sign Out करके पुनः लॉगिन करें।`
      );
      return;
    }

    if (!firebaseUser.emailVerified) {
      setErrorMsg(
        `Email Verification Required: ${firebaseUser.email || 'आपका खाता'} सत्यापित (emailVerified=true) नहीं है। कृपया Google से लॉगिन करें या ईमेल सत्यापित करें।`
      );
      return;
    }

    const cat = categories.find((c) => c.slug === categorySlug);
    setSaving(true);
    try {
      await createPost(firebaseUser.uid, {
        title: title.trim(),
        slug: title.trim(),
        thumbnail: thumbnail.trim() || ytPreviewThumb || PORTAL_THUMBNAILS.docs,
        categorySlug,
        categoryNameHi: cat?.nameHi || categorySlug,
        categoryNameEn: cat?.nameEn || categorySlug,
        postType,
        departmentName: departmentName.trim(),
        schemeName: schemeName.trim(),
        minimumQualification: minimumQualification.trim(),
        totalPosts: totalPosts.trim(),
        applicationStartDate: applicationStartDate.trim(),
        lastDate: lastDate.trim(),
        applicationStatus,
        ageLimit: ageLimit.trim(),
        salary: salary.trim(),
        applicationFee: applicationFee.trim(),
        summary: summary.trim() || content.trim().slice(0, 200),
        content: content.trim(),
        importantDates,
        eligibility,
        requiredDocuments,
        selectionProcess,
        officialWebsiteLink: officialWebsiteLink.trim(),
        notificationPdfLink: notificationPdfLink.trim(),
        applyOnlineLink: applyOnlineLink.trim(),
        youtubeUrl: youtubeUrl.trim(),
        seoTitle: seoTitle.trim() || title.trim(),
        seoDescription: seoDescription.trim() || summary.trim() || content.trim().slice(0, 155),
        keywords,
        status,
        isBreaking,
        isFeatured,
        sourceUrl: prefill?.sourceUrl || officialWebsiteLink,
      });
      setSuccessMsg(
        status === 'published'
          ? 'Post published live to MP SARKARI UPDATE!'
          : 'Draft saved successfully.'
      );
      setTimeout(() => {
        navigate('/admin/posts');
      }, 900);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Failed to save post.';
      try {
        const parsed = JSON.parse(raw) as {
          error?: string;
          operationType?: string;
          path?: string;
          authInfo?: {
            userId?: string | null;
            email?: string | null;
            emailVerified?: boolean | null;
          };
        };
        if (parsed.error) {
          const authSummary = parsed.authInfo
            ? ` | UID: ${parsed.authInfo.userId || 'none'} | Email: ${parsed.authInfo.email || 'none'} | Verified: ${String(parsed.authInfo.emailVerified)}`
            : '';
          setErrorMsg(
            `${parsed.error} (Operation: ${parsed.operationType || 'create'}, Path: ${parsed.path || 'posts'}${authSummary})`
          );
        } else {
          setErrorMsg(raw);
        }
      } catch {
        setErrorMsg(raw);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">नई पोस्ट जोड़ें (Add New Post)</h1>
        <p className="text-sm text-slate-500">
          सत्यापित सरकारी भर्ती, योजना, प्रवेश पत्र, परीक्षा परिणाम या विभागीय आदेश प्रकाशित करें।
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {successMsg}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        {/* 1. Post Title (Always at Top) */}
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1.5">
            Post Title *
          </label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="उदाहरण: MP Police Constable Bharti 2026 – ऑनलाइन आवेदन, योग्यता व अंतिम तिथि"
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
          />
        </div>

        {/* Category & Post Type */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Category *
            </label>
            <select
              value={categorySlug}
              onChange={(e) => setCategorySlug(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.nameHi} ({cat.nameEn})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Post Type
            </label>
            <select
              value={postType}
              onChange={(e) => setPostType(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
            >
              {POST_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Department Name & Scheme */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Department Name
            </label>
            <input
              type="text"
              value={departmentName}
              onChange={(e) => setDepartmentName(e.target.value)}
              placeholder="जैसे: MPESB / MPPSC / स्कूल शिक्षा विभाग"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Scheme (यदि योजना से संबंधित है)
            </label>
            <input
              type="text"
              value={schemeName}
              onChange={(e) => setSchemeName(e.target.value)}
              placeholder="जैसे: लाड़ली बहना योजना / PM किसान सम्मान निधि"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {/* Minimum Qualification, Total Posts, Application Status */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Minimum Qualification
            </label>
            <input
              type="text"
              value={minimumQualification}
              onChange={(e) => setMinimumQualification(e.target.value)}
              placeholder="10th / 12th / Graduate"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Total Posts
            </label>
            <input
              type="text"
              value={totalPosts}
              onChange={(e) => setTotalPosts(e.target.value)}
              placeholder="जैसे: 2500 पद"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Application Status
            </label>
            <select
              value={applicationStatus}
              onChange={(e) => setApplicationStatus(e.target.value as 'Open' | 'Close' | '')}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Open">Open</option>
              <option value="Close">Close</option>
              <option value="">Not Applicable</option>
            </select>
          </div>
        </div>

        {/* Application Dates & Age / Salary / Fee */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Application Start Date
            </label>
            <input
              type="text"
              value={applicationStartDate}
              onChange={(e) => setApplicationStartDate(e.target.value)}
              placeholder="DD/MM/YYYY"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Application Last Date
            </label>
            <input
              type="text"
              value={lastDate}
              onChange={(e) => setLastDate(e.target.value)}
              placeholder="DD/MM/YYYY"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Age Limit
            </label>
            <input
              type="text"
              value={ageLimit}
              onChange={(e) => setAgeLimit(e.target.value)}
              placeholder="18 - 35 वर्ष"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Salary / Benefit
            </label>
            <input
              type="text"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
              placeholder="₹19,500 - ₹62,000"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Application Fee
            </label>
            <input
              type="text"
              value={applicationFee}
              onChange={(e) => setApplicationFee(e.target.value)}
              placeholder="UR: ₹500 / SC-ST: ₹250"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {/* Thumbnail Image Upload (0 KB - 5 MB) */}
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-slate-800">
            Thumbnail Image (0 KB – 5 MB)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={thumbnail}
              onChange={(e) => setThumbnail(e.target.value)}
              placeholder="Thumbnail image URL"
              className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
            />
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap">
              <Upload className="w-4 h-4" />
              <span>{uploading ? `Uploading ${uploadProgress}%` : 'Upload Image (Max 5 MB)'}</span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                disabled={uploading}
                onChange={handleUploadImage}
                className="hidden"
              />
            </label>
          </div>
          {uploading && (
            <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-[#0b1f3b] h-1.5 transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {[
              { label: 'Schemes Preset', url: PORTAL_THUMBNAILS.yojana },
              { label: 'Recruitment Preset', url: PORTAL_THUMBNAILS.bharti },
              { label: 'Education Preset', url: PORTAL_THUMBNAILS.education },
              { label: 'Govt Orders Preset', url: PORTAL_THUMBNAILS.docs },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setThumbnail(p.url)}
                className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                  thumbnail === p.url
                    ? 'bg-[#0b1f3b] text-white border-[#0b1f3b]'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          {thumbnail && (
            <div className="pt-2">
              <img
                src={thumbnail}
                alt="Thumbnail preview"
                referrerPolicy="no-referrer"
                className="h-28 w-44 object-cover rounded-lg border border-slate-200 bg-slate-100"
              />
            </div>
          )}
        </div>

        {/* Official Website / Apply Link & YouTube */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Official Website Link
            </label>
            <input
              type="url"
              value={officialWebsiteLink}
              onChange={(e) => setOfficialWebsiteLink(e.target.value)}
              placeholder="https://mp.gov.in/..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Apply Online Link
            </label>
            <input
              type="url"
              value={applyOnlineLink}
              onChange={(e) => setApplyOnlineLink(e.target.value)}
              placeholder="https://mponline.gov.in/..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Official Notification PDF Link
            </label>
            <input
              type="url"
              value={notificationPdfLink}
              onChange={(e) => setNotificationPdfLink(e.target.value)}
              placeholder="https://.../notification.pdf"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Optional YouTube Video URL
            </label>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {ytPreviewThumb && (
              <p className="text-[11px] text-emerald-700 mt-1">
                Valid YouTube video detected — will appear in Video Section.
              </p>
            )}
          </div>
        </div>

        {/* Content */}
        <div>
          <label className="block text-sm font-semibold text-slate-800 mb-1.5">Content *</label>
          <textarea
            rows={8}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="पोस्ट की पूरी जानकारी, पात्रता, आवेदन प्रक्रिया और आधिकारिक निर्देश हिंदी में लिखें..."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
          />
        </div>

        {/* Collapsible Additional Details & SEO */}
        <div className="border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#0b1f3b] hover:underline cursor-pointer"
          >
            {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            <span>Additional Details &amp; SEO (Documents, Selection Process, Meta Tags)</span>
          </button>

          {showAdvanced && (
            <div className="mt-4 space-y-4 pt-4 border-t border-slate-100">
              <div className="flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isBreaking}
                    onChange={(e) => setIsBreaking(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Show in Breaking News Ticker</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Mark as Featured Post</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Summary Excerpt</label>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Short 1-2 sentence summary"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Important Dates Notes
                  </label>
                  <textarea
                    rows={2}
                    value={importantDates}
                    onChange={(e) => setImportantDates(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Eligibility Notes
                  </label>
                  <textarea
                    rows={2}
                    value={eligibility}
                    onChange={(e) => setEligibility(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Required Documents
                  </label>
                  <textarea
                    rows={2}
                    value={requiredDocuments}
                    onChange={(e) => setRequiredDocuments(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Selection Process
                  </label>
                  <textarea
                    rows={2}
                    value={selectionProcess}
                    onChange={(e) => setSelectionProcess(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SEO Title</label>
                  <input
                    type="text"
                    value={seoTitle}
                    onChange={(e) => setSeoTitle(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    SEO Description
                  </label>
                  <input
                    type="text"
                    value={seoDescription}
                    onChange={(e) => setSeoDescription(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Search Keywords
                  </label>
                  <input
                    type="text"
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    placeholder="comma, separated, keywords"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>Preview Post</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('draft')}
              className="px-5 py-2.5 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-60"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave('published')}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0b1f3b] hover:bg-blue-900 rounded-lg cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Publish'}
            </button>
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <span className="text-xs font-semibold text-[#0b1f3b]">Post Preview</span>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {thumbnail && (
              <img
                src={thumbnail}
                alt={title}
                referrerPolicy="no-referrer"
                className="w-full h-56 object-cover rounded-lg bg-slate-100"
              />
            )}
            <h2 className="text-xl font-bold text-slate-900">{title || 'Untitled Post'}</h2>
            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
              {departmentName && <p><strong>Department:</strong> {departmentName}</p>}
              {postType && <p><strong>Post Type:</strong> {postType}</p>}
              {minimumQualification && <p><strong>Qualification:</strong> {minimumQualification}</p>}
              {totalPosts && <p><strong>Total Posts:</strong> {totalPosts}</p>}
              {salary && <p><strong>Salary:</strong> {salary}</p>}
              {applicationStatus && <p><strong>Status:</strong> {applicationStatus}</p>}
            </div>
            <div className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
              {content || 'No content entered yet.'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
