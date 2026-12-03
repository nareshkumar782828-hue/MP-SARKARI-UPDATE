import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink, Search } from 'lucide-react';
import { PostCard } from '../../components/public/PostCard';
import { usePublicData } from '../../context/PublicDataContext';
import { applyPageSeo } from '../../utils/seo';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const [queryText, setQueryText] = useState(initialQ);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const { posts, categories, importantLinks } = usePublicData();

  useEffect(() => {
    setQueryText(searchParams.get('q') || '');
  }, [searchParams]);

  useEffect(() => {
    applyPageSeo({
      title: queryText
        ? `खोज परिणाम: ${queryText} – MP SARKARI UPDATE`
        : 'खोजें (Search) – MP SARKARI UPDATE',
      description: 'MP SARKARI UPDATE पर सरकारी योजनाएं, भर्तियाँ, प्रवेश पत्र, परिणाम और आधिकारिक वेबसाइट खोजें।',
    });
  }, [queryText]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams(queryText.trim() ? { q: queryText.trim() } : {});
  };

  const q = queryText.trim().toLowerCase();

  const matchedPosts = posts.filter((p) => {
    if (selectedCategory !== 'all' && p.categorySlug !== selectedCategory) return false;
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      (p.summary || '').toLowerCase().includes(q) ||
      p.content.toLowerCase().includes(q) ||
      (p.keywords || '').toLowerCase().includes(q) ||
      (p.categoryNameHi || '').toLowerCase().includes(q)
    );
  });

  const matchedCategories = q
    ? categories.filter(
        (c) =>
          c.nameHi.toLowerCase().includes(q) ||
          c.nameEn.toLowerCase().includes(q) ||
          (c.descriptionHi || '').toLowerCase().includes(q)
      )
    : [];

  const matchedLinks = q
    ? importantLinks.filter(
        (l) =>
          l.titleHi.toLowerCase().includes(q) ||
          l.titleEn.toLowerCase().includes(q) ||
          l.url.toLowerCase().includes(q)
      )
    : [];

  return (
    <main className="bg-slate-50 min-h-screen py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            पोर्टल खोज (Website Search)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            योजनाएं, सरकारी भर्ती, प्रवेश पत्र, परिणाम, श्रेणियाँ और आधिकारिक पोर्टल खोजें।
          </p>

          <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-7 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="कीवर्ड लिखें (जैसे: MPESB, समग्र, छात्रवृत्ति, आधार)..."
                className="w-full pl-10 pr-4 py-3 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
            <div className="md:col-span-3">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="w-full px-3.5 py-3 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              >
                <option value="all">सभी श्रेणियाँ</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.nameHi}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full py-3 px-4 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
              >
                खोजें
              </button>
            </div>
          </form>
        </div>

        {matchedCategories.length > 0 && (
          <section>
            <h2 className="text-lg font-bold text-slate-900 mb-3">मिलती-जुलती श्रेणियाँ</h2>
            <div className="flex flex-wrap gap-2">
              {matchedCategories.map((c) => (
                <Link
                  key={c.id}
                  to={`/category/${c.slug}`}
                  className="px-4 py-2 text-sm font-medium text-blue-900 bg-white border border-slate-200 rounded-lg hover:border-blue-900"
                >
                  {c.nameHi}
                </Link>
              ))}
            </div>
          </section>
        )}

        {matchedLinks.length > 0 && (
          <section>
            <h2 className="text-lg font-bold text-slate-900 mb-3">संबंधित सरकारी पोर्टल</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {matchedLinks.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-white border border-slate-200 rounded-xl p-4 hover:border-blue-900 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{link.titleHi}</p>
                    <p className="text-xs text-slate-500">{link.titleEn}</p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-blue-900 shrink-0" />
                </a>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="text-lg font-bold text-slate-900 mb-4">
            लेख व अपडेट ({matchedPosts.length})
          </h2>
          {matchedPosts.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {matchedPosts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
              <p className="text-sm font-semibold text-slate-900">
                आपकी खोज के अनुरूप कोई प्रकाशित लेख नहीं मिला।
              </p>
              <p className="text-xs text-slate-600 mt-1">
                कृपया अन्य कीवर्ड का उपयोग करें या ऊपर दिए गए आधिकारिक सरकारी पोर्टल्स की जांच करें।
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
