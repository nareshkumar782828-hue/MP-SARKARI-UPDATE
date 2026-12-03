import React, { useEffect, useState } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext';
import { applyPageSeo } from '../../utils/seo';

export function WebsitesPage() {
  const { importantLinks } = usePublicData();
  const [filter, setFilter] = useState('');

  useEffect(() => {
    applyPageSeo({
      title: 'महत्वपूर्ण सरकारी वेबसाइट्स – MP SARKARI UPDATE',
      description: 'मध्य प्रदेश शासन (MP Online, MPESB, MPPSC, Samagra) एवं भारत सरकार (UPSC, SSC, RRB, UIDAI, NSP) के आधिकारिक पोर्टल लिंक।',
    });
  }, []);

  const q = filter.trim().toLowerCase();
  const filtered = importantLinks.filter(
    (l) =>
      !q ||
      l.titleHi.toLowerCase().includes(q) ||
      l.titleEn.toLowerCase().includes(q) ||
      l.url.toLowerCase().includes(q)
  );

  const mpLinks = filtered.filter((l) => l.group === 'MP');
  const centralLinks = filtered.filter((l) => l.group === 'CENTRAL');

  return (
    <main className="bg-slate-50 min-h-screen py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              महत्वपूर्ण सरकारी वेबसाइट्स निर्देशिका
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              मध्य प्रदेश और केंद्र सरकार के सत्यापित आधिकारिक पोर्टल।
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="पोर्टल खोजें..."
              className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-lg font-bold text-slate-900 pb-3 border-b border-slate-200 mb-4">
              मध्य प्रदेश शासन (Madhya Pradesh)
            </h2>
            <div className="divide-y divide-slate-100">
              {mpLinks.map((link) => (
                <div key={link.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{link.titleHi}</p>
                    <p className="text-xs text-slate-500">{link.titleEn} · {link.url}</p>
                  </div>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shrink-0"
                  >
                    <span>पोर्टल खोलें</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <h2 className="text-lg font-bold text-slate-900 pb-3 border-b border-slate-200 mb-4">
              केंद्र सरकार (Central Government)
            </h2>
            <div className="divide-y divide-slate-100">
              {centralLinks.map((link) => (
                <div key={link.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{link.titleHi}</p>
                    <p className="text-xs text-slate-500">{link.titleEn} · {link.url}</p>
                  </div>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg shrink-0"
                  >
                    <span>पोर्टल खोलें</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
