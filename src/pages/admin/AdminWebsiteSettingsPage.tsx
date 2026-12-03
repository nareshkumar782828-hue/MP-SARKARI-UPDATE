import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  Globe,
  Lock,
  Mail,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { appCheckStatus } from '../../firebase';
import {
  deleteStorageFileByUrl,
  exportAllPortalDataBackup,
  saveWebsiteSettings,
  subscribeWebsiteSettings,
  uploadThumbnailFile,
} from '../../services/firestoreService';

export function AdminWebsiteSettingsPage() {
  const { user, adminProfile, permissions } = useAuth();

  const [siteName, setSiteName] = useState('MP SARKARI UPDATE');
  const [taglineHi, setTaglineHi] = useState(
    'मध्य प्रदेश की सरकारी योजना, भर्ती और सभी महत्वपूर्ण अपडेट एक ही जगह।'
  );
  const [logoUrl, setLogoUrl] = useState('');
  const [savedLogoUrl, setSavedLogoUrl] = useState('');
  const [logoImgErr, setLogoImgErr] = useState(false);
  const [descriptionHi, setDescriptionHi] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactAddress, setContactAddress] = useState('');
  const [youtubeChannelUrl, setYoutubeChannelUrl] = useState('');
  const [telegramUrl, setTelegramUrl] = useState('');
  const [whatsappChannelUrl, setWhatsappChannelUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [xUrl, setXUrl] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [seoKeywords, setSeoKeywords] = useState('');

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoUploadProgress, setLogoUploadProgress] = useState(0);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const unsub = subscribeWebsiteSettings((s) => {
      if (!s) return;
      setSiteName(s.siteName || 'MP SARKARI UPDATE');
      setTaglineHi(s.taglineHi || '');
      setLogoUrl(s.logoUrl || '');
      setSavedLogoUrl(s.logoUrl || '');
      setLogoImgErr(false);
      setDescriptionHi(s.descriptionHi || '');
      setContactEmail(s.contactEmail || '');
      setContactPhone(s.contactPhone || '');
      setContactAddress(s.contactAddress || '');
      setYoutubeChannelUrl(s.youtubeChannelUrl || '');
      setTelegramUrl(s.telegramUrl || '');
      setWhatsappChannelUrl(s.whatsappChannelUrl || '');
      setFacebookUrl(s.facebookUrl || '');
      setXUrl(s.xUrl || '');
      setSeoTitle(s.seoTitle || '');
      setSeoDescription(s.seoDescription || '');
      setSeoKeywords(s.seoKeywords || '');
    });
    return () => unsub();
  }, []);

  if (!adminProfile) return null;

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedMime.includes((file.type || '').toLowerCase()) || !/\.(jpe?g|png|webp)$/i.test(file.name)) {
      setBanner({ type: 'err', text: 'केवल JPG, JPEG, PNG या WebP लोगो इमेज ही अपलोड की जा सकती है।' });
      e.target.value = '';
      return;
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      setBanner({ type: 'err', text: 'Logo image का आकार 0 KB से अधिक और अधिकतम 5 MB होना चाहिए।' });
      e.target.value = '';
      return;
    }
    setUploadingLogo(true);
    setLogoUploadProgress(0);
    setBanner(null);
    try {
      const url = await uploadThumbnailFile(file, {
        folder: 'logos',
        onProgress: setLogoUploadProgress,
      });
      setLogoUrl(url);
      setLogoImgErr(false);
      setBanner({ type: 'ok', text: 'Logo अपलोड हो गया। बदलाव सुरक्षित करने के लिए Save Settings दबाएं।' });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Logo upload failed. You can paste a direct image URL.',
      });
    } finally {
      setUploadingLogo(false);
      setLogoUploadProgress(0);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissions.canManageWebsiteSettings) {
      setBanner({
        type: 'err',
        text: 'Access Denied: केवल Owner Admin ही वेबसाइट सेटिंग्स बदल सकते हैं।',
      });
      return;
    }
    if (!user) {
      setBanner({
        type: 'err',
        text: 'Firestore में सेटिंग्स सेव करने के लिए कृपया Google से लॉगिन करें (Firebase Auth सत्र सक्रिय नहीं है)।',
      });
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      await saveWebsiteSettings(user.uid, {
        siteName,
        taglineHi,
        logoUrl,
        descriptionHi,
        contactEmail,
        contactPhone,
        contactAddress,
        youtubeChannelUrl,
        telegramUrl,
        whatsappChannelUrl,
        facebookUrl,
        xUrl,
        seoTitle,
        seoDescription,
        seoKeywords,
      });
      if (savedLogoUrl && savedLogoUrl !== logoUrl.trim()) {
        void deleteStorageFileByUrl(savedLogoUrl);
      }
      setSavedLogoUrl(logoUrl.trim());
      setBanner({
        type: 'ok',
        text: 'Website Settings सफलतापूर्वक Firestore में सेव हो गईं। सार्वजनिक वेबसाइट तुरंत अपडेट हो गई है।',
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save website settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadBackup = async () => {
    setExportingBackup(true);
    setBanner(null);
    try {
      const backup = await exportAllPortalDataBackup();
      const jsonText = JSON.stringify(backup, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const dateStr = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mp-sarkari-update-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBanner({
        type: 'ok',
        text: `Portal Backup डाउनलोड हो गया (${backup.counts.posts} Posts, ${backup.counts.categories} Categories, ${backup.counts.importantLinks} Links, ${backup.counts.notificationSources} Sources).`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Backup export failed.',
      });
    } finally {
      setExportingBackup(false);
    }
  };

  if (!permissions.canManageWebsiteSettings) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 max-w-2xl space-y-3">
        <div className="flex items-center gap-2.5 text-red-700 font-bold text-base">
          <Lock className="w-5 h-5" />
          <span>Access Denied – Owner Admin Permission Required</span>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          वेबसाइट ब्रांडिंग, सोशल मीडिया लिंक और SEO सेटिंग्स बदलने का अधिकार केवल अधिकृत{' '}
          <strong>Owner Admin</strong> के पास है। सामान्य एडमिन पोस्ट, श्रेणियाँ, एनालिटिक्स और सूचना
          केंद्र का प्रबंधन कर सकते हैं।
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">वेबसाइट सेटिंग्स (Website Settings)</h1>
        <p className="text-sm text-slate-500">
          वेबसाइट का नाम, लोगो, विवरण, संपर्क जानकारी, सोशल मीडिया लिंक और SEO सेटिंग्स प्रबंधित करें।
        </p>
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

      <form onSubmit={handleSave} className="space-y-6">
        {/* Website Identity & Logo */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <Globe className="w-4 h-4 text-[#0b1f3b]" />
            <h2 className="text-base font-bold text-slate-900">Website Identity &amp; Logo</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Website Name *
              </label>
              <input
                type="text"
                required
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Website Tagline (Hindi)
              </label>
              <input
                type="text"
                value={taglineHi}
                onChange={(e) => setTaglineHi(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Website Logo (URL या Upload — अधिकतम 5 MB)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => {
                  setLogoUrl(e.target.value);
                  setLogoImgErr(false);
                }}
                placeholder="https://... (खाली छोड़ने पर डिफ़ॉल्ट सरकारी प्रतीक लोगो दिखेगा)"
                className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
              />
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap">
                <Upload className="w-4 h-4" />
                <span>{uploadingLogo ? `Uploading ${logoUploadProgress}%` : 'Upload Logo'}</span>
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  disabled={uploadingLogo}
                  onChange={handleUploadLogo}
                  className="hidden"
                />
              </label>
            </div>
            {uploadingLogo && (
              <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-[#0b1f3b] h-1.5 transition-all duration-150"
                  style={{ width: `${logoUploadProgress}%` }}
                />
              </div>
            )}
            {logoUrl && !logoImgErr && (
              <div className="pt-2 flex items-center gap-3">
                <img
                  src={logoUrl}
                  alt="Website Logo Preview"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoImgErr(true)}
                  className="h-14 w-14 object-contain rounded-lg border border-slate-200 bg-slate-50 p-1"
                />
                <button
                  type="button"
                  onClick={() => setLogoUrl('')}
                  className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
                >
                  Remove Custom Logo
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Website Description
            </label>
            <textarea
              rows={3}
              value={descriptionHi}
              onChange={(e) => setDescriptionHi(e.target.value)}
              placeholder="पोर्टल के बारे में संक्षिप्त विवरण (Footer व About संदर्भ में उपयोगी)"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
            />
          </div>
        </section>

        {/* Contact Details */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <Mail className="w-4 h-4 text-[#0b1f3b]" />
            <h2 className="text-base font-bold text-slate-900">Contact Details</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contact Email
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="contact@mpsarkariupdate.in"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contact Phone / Helpline
              </label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 ..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Office Address
              </label>
              <input
                type="text"
                value={contactAddress}
                onChange={(e) => setContactAddress(e.target.value)}
                placeholder="भोपाल, मध्य प्रदेश"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </section>

        {/* Social Media Links */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <Share2 className="w-4 h-4 text-[#0b1f3b]" />
            <h2 className="text-base font-bold text-slate-900">Social Media Links</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                YouTube Channel URL
              </label>
              <input
                type="url"
                value={youtubeChannelUrl}
                onChange={(e) => setYoutubeChannelUrl(e.target.value)}
                placeholder="https://www.youtube.com/..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Telegram Channel URL
              </label>
              <input
                type="url"
                value={telegramUrl}
                onChange={(e) => setTelegramUrl(e.target.value)}
                placeholder="https://t.me/..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                WhatsApp Channel URL
              </label>
              <input
                type="url"
                value={whatsappChannelUrl}
                onChange={(e) => setWhatsappChannelUrl(e.target.value)}
                placeholder="https://whatsapp.com/channel/..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Facebook Page URL
              </label>
              <input
                type="url"
                value={facebookUrl}
                onChange={(e) => setFacebookUrl(e.target.value)}
                placeholder="https://www.facebook.com/..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                X (Twitter) URL
              </label>
              <input
                type="url"
                value={xUrl}
                onChange={(e) => setXUrl(e.target.value)}
                placeholder="https://x.com/..."
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </section>

        {/* SEO Settings */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <Search className="w-4 h-4 text-[#0b1f3b]" />
            <h2 className="text-base font-bold text-slate-900">SEO Settings</h2>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Homepage SEO Title
              </label>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder="MP SARKARI UPDATE – मध्य प्रदेश सरकारी योजना, भर्ती व अपडेट पोर्टल"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                SEO Meta Description
              </label>
              <textarea
                rows={2}
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                placeholder="मध्य प्रदेश की सरकारी योजना, भर्ती, प्रवेश पत्र, परीक्षा परिणाम और सभी महत्वपूर्ण सरकारी अपडेट एक ही जगह।"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                SEO Keywords (comma separated)
              </label>
              <input
                type="text"
                value={seoKeywords}
                onChange={(e) => setSeoKeywords(e.target.value)}
                placeholder="MP Sarkari Update, MP Yojana, MP Government Jobs, MPESB, MPPSC"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold text-white bg-[#0b1f3b] hover:bg-blue-900 rounded-lg cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving Settings...' : 'Save Website Settings'}</span>
          </button>
        </div>
      </form>

      {/* Portal Data Backup & Infrastructure Readiness */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <DatabaseBackup className="w-4 h-4 text-[#0b1f3b]" />
            <h2 className="text-base font-bold text-slate-900">Portal Data JSON Backup</h2>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            सभी प्रकाशित व ड्राफ्ट पोस्ट, श्रेणियाँ, सरकारी पोर्टल लिंक, वेबसाइट सेटिंग्स और अधिसूचना स्रोतों का पूरा JSON बैकअप एक क्लिक में डाउनलोड करें।
          </p>
          <button
            type="button"
            disabled={exportingBackup || !user}
            onClick={() => void handleDownloadBackup()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#1d4ed8] hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{exportingBackup ? 'Exporting JSON Backup...' : 'Download Full Portal JSON Backup'}</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-200">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-900">Infrastructure &amp; Security Status</h2>
          </div>
          <ul className="space-y-2 text-xs text-slate-700">
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Firestore Rules &amp; RBAC
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold">
                Verified Admin Write Only
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Storage Media Guard
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold">
                JPG/PNG/WebP · Max 5 MB
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2
                  className={`w-3.5 h-3.5 ${
                    appCheckStatus.active ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                />
                Firebase App Check
              </span>
              <span
                className={`px-2 py-0.5 rounded font-bold ${
                  appCheckStatus.active
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                {appCheckStatus.active
                  ? appCheckStatus.debugMode
                    ? 'Active (Debug/Test Mode)'
                    : 'Active (reCAPTCHA v3)'
                  : 'Site Key Needed in .env'}
              </span>
            </li>
            <li className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Security &amp; Cache Headers
              </span>
              <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-900 font-bold">
                Noindex / Rate Limit Active
              </span>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
