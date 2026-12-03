import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { PostCard } from '../../components/public/PostCard';
import { usePublicData } from '../../context/PublicDataContext';
import { applyPageSeo } from '../../utils/seo';

export function CategoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const { posts, categories, loading } = usePublicData();
  const [filterText, setFilterText] = useState('');

  const category = categories.find((c) => c.slug === slug);
  const categoryPosts = posts.filter((p) => {
    if (p.categorySlug !== slug) return false;
    if (!filterText.trim()) return true;
    const q = filterText.trim().toLowerCase();
    return (
      p.title.toLowerCase().includes(q) ||
      (p.summary || '').toLowerCase().includes(q) ||
      (p.keywords || '').toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    const title = category
      ? `${category.nameHi} (${category.nameEn}) – MP SARKARI UPDATE`
      : 'श्रेणी अपडेट – MP SARKARI UPDATE';
    const desc =
      category?.descriptionHi ||
      'मध्य प्रदेश एवं केंद्र सरकार की नवीनतम योजना, भर्ती, प्रवेश पत्र और परिणाम अपडेट।';
    applyPageSeo({ title, description: desc, type: 'website' });
  }, [category]);

  return (
    <main className="bg-slate-50 min-h-screen py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-900 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>मुख्य पृष्ठ पर लौटें</span>
          </Link>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-blue-900">
                {category?.nameEn || 'Government Updates'}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
                {category?.nameHi || slug}
              </h1>
              {category?.descriptionHi && (
                <p className="text-sm text-slate-600 mt-2 max-w-2xl">{category.descriptionHi}</p>
              )}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="इस श्रेणी में खोजें..."
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {[1, 2].map((n) => (
                  <div key={n} className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
                ))}
              </div>
            ) : categoryPosts.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {categoryPosts.map((post) => (
                  <PostCard key={post.id} post={post} />
                ))}
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
                <p className="text-base font-semibold text-slate-900">
                  इस श्रेणी में अभी कोई प्रकाशित पोस्ट नहीं है।
                </p>
                <p className="text-sm text-slate-600 mt-2">
                  नई अधिसूचना जारी होने व सत्यापन के बाद अपडेट यहाँ प्रदर्शित किए जाएंगे।
                </p>
              </div>
            )}
          </div>

          <aside className="lg:col-span-4 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-base font-bold text-slate-900 pb-3 border-b border-slate-200 mb-3">
                अन्य सभी श्रेणियाँ
              </h2>
              <ul className="space-y-1.5">
                {categories.map((c) => (
                  <li key={c.id}>
                    <Link
                      to={`/category/${c.slug}`}
                      className={`block px-3 py-2 rounded-lg text-sm transition-colors ${
                        c.slug === slug
                          ? 'bg-blue-900 text-white font-semibold'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {c.nameHi}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
