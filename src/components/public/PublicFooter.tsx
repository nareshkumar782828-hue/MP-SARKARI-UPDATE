import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Globe, Wrench } from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';

export function PublicFooter() {
  const { categories, websiteSettings } = usePublicData();
  const topCats = categories.slice(0, 6);

  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand */}
          <div className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-white">
              {websiteSettings?.siteName || 'MP SARKARI UPDATE'}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              {websiteSettings?.descriptionHi ||
                websiteSettings?.taglineHi ||
                'मध्य प्रदेश की सरकारी योजना, भर्ती और सभी महत्वपूर्ण अपडेट एक ही जगह।'}
            </p>
            {(websiteSettings?.contactEmail || websiteSettings?.contactPhone) && (
              <div className="text-xs text-slate-400 space-y-1">
                {websiteSettings.contactEmail && <p>ईमेल: {websiteSettings.contactEmail}</p>}
                {websiteSettings.contactPhone && <p>संपर्क: {websiteSettings.contactPhone}</p>}
              </div>
            )}
            <p className="text-xs text-slate-500 leading-relaxed">
              अस्वीकरण: यह एक स्वतंत्र नागरिक सूचना पोर्टल है। किसी भी आवेदन से पूर्व संबंधित विभाग की आधिकारिक वेबसाइट अवश्य जांचें।
            </p>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-3">प्रमुख श्रेणियाँ</h3>
            <ul className="space-y-2 text-sm">
              {topCats.map((cat) => (
                <li key={cat.id}>
                  <Link
                    to={`/category/${cat.slug}`}
                    className="text-slate-400 hover:text-white transition-colors"
                  >
                    {cat.nameHi}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Portal Information Pages */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-3">पोर्टल जानकारी व नीतियां</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/about" className="text-slate-400 hover:text-white transition-colors">
                  हमारे बारे में (About Us)
                </Link>
              </li>
              <li>
                <Link to="/contact" className="text-slate-400 hover:text-white transition-colors">
                  संपर्क करें (Contact Us)
                </Link>
              </li>
              <li>
                <Link to="/privacy-policy" className="text-slate-400 hover:text-white transition-colors">
                  गोपनीयता नीति (Privacy Policy)
                </Link>
              </li>
              <li>
                <Link to="/disclaimer" className="text-slate-400 hover:text-white transition-colors">
                  अस्वीकरण (Disclaimer)
                </Link>
              </li>
              <li>
                <Link to="/terms" className="text-slate-400 hover:text-white transition-colors">
                  नियम एवं शर्तें (Terms)
                </Link>
              </li>
              <li>
                <Link to="/editorial-policy" className="text-slate-400 hover:text-white transition-colors">
                  संपादकीय नीति (Editorial Policy)
                </Link>
              </li>
            </ul>
          </div>

          {/* Social & Resources */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-3">आधिकारिक चैनल व संसाधन</h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/tools" className="text-slate-400 hover:text-white transition-colors inline-flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5" />
                  <span>PDF व फोटो टूल्स (JPG to PDF)</span>
                </Link>
              </li>
              <li>
                <Link to="/websites" className="text-slate-400 hover:text-white transition-colors inline-flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  <span>सरकारी वेबसाइट निर्देशिका</span>
                </Link>
              </li>
              <li>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-400 hover:text-white transition-colors inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>XML Sitemap</span>
                </a>
              </li>
              {websiteSettings?.telegramUrl && (
                <li>
                  <a
                    href={websiteSettings.telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-400 hover:text-white transition-colors inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Telegram चैनल</span>
                  </a>
                </li>
              )}
              {websiteSettings?.youtubeChannelUrl && (
                <li>
                  <a
                    href={websiteSettings.youtubeChannelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-400 hover:text-white transition-colors inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>YouTube चैनल</span>
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} MP SARKARI UPDATE. सर्वाधिकार सुरक्षित।</p>
          <div className="flex flex-wrap items-center gap-4">
            <span>मध्य प्रदेश व केंद्र सरकार की सूचनाओं का विश्वसनीय संदर्भ केंद्र</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
