import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Facebook,
  FileDown,
  Globe,
  MessageCircle,
  Send,
  Share2,
} from 'lucide-react';
import { PostCard } from '../../components/public/PostCard';
import { VideoSection } from '../../components/public/VideoSection';
import { usePublicData } from '../../context/PublicDataContext';
import { getCategoryFallbackThumbnail } from '../../data/seedData';
import {
  getPublishedPostBySlug,
  incrementPostViewCount,
  isLikelyBotTraffic,
} from '../../services/firestoreService';
import type { Post } from '../../types/portal';
import { applyPageSeo } from '../../utils/seo';
import { getYouTubeEmbedUrl } from '../../utils/youtube';

export function PostDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { posts } = usePublicData();
  const [fetchedPost, setFetchedPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const cachedPost = posts.find((p) => p.slug === slug);
  const post = cachedPost || fetchedPost;

  useEffect(() => {
    let active = true;
    async function load() {
      if (cachedPost) {
        setLoading(false);
        return;
      }
      if (!slug) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await getPublishedPostBySlug(slug);
        if (active) setFetchedPost(res);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [slug, cachedPost]);

  useEffect(() => {
    if (!post) return;
    const toIsoDate = (val: unknown): string | undefined => {
      if (!val || typeof val !== 'object') return undefined;
      const secs = (val as { seconds?: number }).seconds;
      return typeof secs === 'number' ? new Date(secs * 1000).toISOString() : undefined;
    };
    const publishedIso = toIsoDate(post.createdAt);
    const modifiedIso = toIsoDate(post.updatedAt) || publishedIso;
    const heroImage = post.thumbnail || getCategoryFallbackThumbnail(post.categorySlug);
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const pageUrl = `${origin}/post/${post.slug}`;

    applyPageSeo({
      title: `${post.seoTitle || post.title} – MP SARKARI UPDATE`,
      description: post.seoDescription || post.summary || post.content.slice(0, 155),
      keywords: post.keywords,
      type: 'article',
      image: heroImage,
      imageAlt: post.title,
      publishedTime: publishedIso,
      modifiedTime: modifiedIso,
      schemaJson: {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Article',
            headline: post.title,
            description: post.seoDescription || post.summary || post.title,
            articleSection: post.categoryNameHi || post.categorySlug,
            inLanguage: 'hi-IN',
            mainEntityOfPage: pageUrl,
            ...(publishedIso ? { datePublished: publishedIso } : {}),
            ...(modifiedIso ? { dateModified: modifiedIso } : {}),
            ...(heroImage
              ? { image: heroImage.startsWith('http') ? heroImage : `${origin}${heroImage}` }
              : {}),
            publisher: {
              '@type': 'Organization',
              name: 'MP SARKARI UPDATE',
            },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'मुख्य पृष्ठ', item: `${origin}/` },
              {
                '@type': 'ListItem',
                position: 2,
                name: post.categoryNameHi || post.categorySlug,
                item: `${origin}/category/${post.categorySlug}`,
              },
              { '@type': 'ListItem', position: 3, name: post.title, item: pageUrl },
            ],
          },
        ],
      },
    });
  }, [post]);

  useEffect(() => {
    if (!post?.id || post.status !== 'published') return;
    if (isLikelyBotTraffic()) return;
    const storageKey = `mp_sarkari_viewed_${post.id}`;
    try {
      if (sessionStorage.getItem(storageKey)) return;
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // ignore sessionStorage restrictions
    }
    void incrementPostViewCount(post.id);
  }, [post?.id, post?.status]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <main className="bg-slate-50 min-h-screen py-12">
        <div className="max-w-4xl mx-auto px-4">
          <div className="h-96 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </main>
    );
  }

  if (!post) {
    return (
      <main className="bg-slate-50 min-h-screen py-16">
        <div className="max-w-xl mx-auto px-4 text-center bg-white border border-slate-200 rounded-xl p-8">
          <h1 className="text-xl font-bold text-slate-900">लेख उपलब्ध नहीं है</h1>
          <p className="text-sm text-slate-600 mt-2">
            यह पोस्ट हटा दी गई है या अभी प्रकाशित नहीं हुई है।
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>मुख्य पृष्ठ पर जाएं</span>
          </Link>
        </div>
      </main>
    );
  }

  const embedUrl = getYouTubeEmbedUrl(post.youtubeUrl);
  const heroImg = post.thumbnail || getCategoryFallbackThumbnail(post.categorySlug);
  const relatedPosts = posts
    .filter((p) => p.id !== post.id && p.categorySlug === post.categorySlug)
    .slice(0, 3);
  const relatedVideos = posts.filter((p) => p.id !== post.id && Boolean(getYouTubeEmbedUrl(p.youtubeUrl)));

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const whatsappShare = `https://wa.me/?text=${encodeURIComponent(`${post.title} - ${shareUrl}`)}`;
  const telegramShare = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(post.title)}`;
  const facebookShare = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;

  const structuredRows = [
    { label: 'पोस्ट प्रकार (Post Type)', value: post.postType },
    { label: 'विभाग का नाम (Department)', value: post.departmentName },
    { label: 'योजना (Scheme)', value: post.schemeName },
    { label: 'कुल पद (Total Posts)', value: post.totalPosts },
    { label: 'न्यूनतम योग्यता (Qualification)', value: post.minimumQualification },
    { label: 'वेतनमान (Salary)', value: post.salary },
    {
      label: 'आवेदन स्थिति (Application Status)',
      value:
        post.applicationStatus === 'Open'
          ? 'Open (आवेदन चालू हैं)'
          : post.applicationStatus === 'Close'
          ? 'Close (आवेदन बंद)'
          : '',
    },
    { label: 'आवेदन प्रारंभ तिथि', value: post.applicationStartDate },
    { label: 'अंतिम तिथि', value: post.lastDate },
    { label: 'महत्वपूर्ण तिथियाँ', value: post.importantDates },
    { label: 'आवेदन शुल्क', value: post.applicationFee },
    { label: 'आयु सीमा', value: post.ageLimit },
    { label: 'पात्रता / योग्यता', value: post.eligibility },
    { label: 'आवश्यक दस्तावेज़', value: post.requiredDocuments },
    { label: 'चयन प्रक्रिया', value: post.selectionProcess },
  ].filter((r) => Boolean(r.value && r.value.trim()));

  return (
    <main className="bg-slate-50 min-h-screen py-8">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-5">
          <Link
            to={`/category/${post.categorySlug}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-900 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{post.categoryNameHi || post.categorySlug}</span>
          </Link>
        </div>

        <article className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {heroImg && (
            <div className="aspect-[16/9] max-h-[420px] w-full bg-slate-100 overflow-hidden">
              <img
                src={heroImg}
                alt={post.title}
                decoding="async"
                fetchPriority="high"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="p-6 sm:p-10 space-y-6">
            {/* Unboxed Metadata */}
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-500">
              <Link
                to={`/category/${post.categorySlug}`}
                className="font-semibold text-blue-900 hover:underline"
              >
                {post.categoryNameHi || post.categorySlug}
              </Link>
              <span aria-hidden="true">·</span>
              <time className="font-tabular">{post.publishedDateLabel || 'नवीनतम'}</time>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-tabular text-slate-600">
                <Eye className="w-3.5 h-3.5 text-slate-400" />
                <span>{(post.viewCount || 0).toLocaleString('en-IN')} बार पढ़ा गया</span>
              </span>
              {post.sourceUrl && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={post.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-700 hover:underline"
                  >
                    आधिकारिक स्रोत सत्यापित
                  </a>
                </>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900 leading-tight">
              {post.title}
            </h1>

            {/* Share Bar */}
            <div className="flex flex-wrap items-center gap-2.5 py-3 border-y border-slate-200">
              <span className="text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5 mr-1">
                <Share2 className="w-3.5 h-3.5" />
                <span>शेयर करें:</span>
              </span>
              <a
                href={whatsappShare}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
              <a
                href={telegramShare}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Telegram</span>
              </a>
              <a
                href={facebookShare}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap"
              >
                <Facebook className="w-3.5 h-3.5" />
                <span>Facebook</span>
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'लिंक कॉपी हुआ' : 'लिंक कॉपी करें'}</span>
              </button>
            </div>

            {/* Article Prose */}
            <div className="max-w-prose text-slate-800 text-base leading-relaxed whitespace-pre-line">
              {post.content}
            </div>

            {/* Structured Government Details Table */}
            {structuredRows.length > 0 && (
              <div className="pt-4">
                <h2 className="text-xl font-bold text-slate-900 mb-3">
                  महत्वपूर्ण विवरण एवं पात्रता
                </h2>
                <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
                  {structuredRows.map((row) => (
                    <div
                      key={row.label}
                      className="grid grid-cols-1 sm:grid-cols-3 bg-white"
                    >
                      <div className="px-4 py-3 text-sm font-semibold text-slate-700 bg-slate-50">
                        {row.label}
                      </div>
                      <div className="sm:col-span-2 px-4 py-3 text-sm text-slate-800 whitespace-pre-line">
                        {row.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Official Links Action Box */}
            {(post.applyOnlineLink || post.notificationPdfLink || post.officialWebsiteLink) && (
              <div className="pt-4">
                <h2 className="text-xl font-bold text-slate-900 mb-3">महत्वपूर्ण आधिकारिक लिंक</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {post.applyOnlineLink && (
                    <a
                      href={post.applyOnlineLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800"
                    >
                      <span>ऑनलाइन आवेदन करें</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  {post.notificationPdfLink && (
                    <a
                      href={post.notificationPdfLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-slate-900 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200"
                    >
                      <FileDown className="w-4 h-4" />
                      <span>आधिकारिक सूचना PDF</span>
                    </a>
                  )}
                  {post.officialWebsiteLink && (
                    <a
                      href={post.officialWebsiteLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-blue-900 bg-white border border-blue-900 rounded-lg hover:bg-blue-50"
                    >
                      <Globe className="w-4 h-4" />
                      <span>आधिकारिक वेबसाइट</span>
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Embedded YouTube Video */}
            {embedUrl && (
              <div className="pt-6 border-t border-slate-200">
                <h2 className="text-xl font-bold text-slate-900 mb-3">संबंधित मार्गदर्शन वीडियो</h2>
                <div className="aspect-video rounded-xl overflow-hidden border border-slate-200 bg-black">
                  <iframe
                    src={embedUrl}
                    title={post.title}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              </div>
            )}
          </div>
        </article>

        {/* Related Posts */}
        {relatedPosts.length > 0 && (
          <section className="mt-12">
            <h2 className="text-xl font-bold text-slate-900 mb-4">संबंधित अपडेट (Related Posts)</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {relatedPosts.map((rp) => (
                <PostCard key={rp.id} post={rp} />
              ))}
            </div>
          </section>
        )}

        {/* Related Videos */}
        {relatedVideos.length > 0 && (
          <div className="mt-8">
            <VideoSection posts={relatedVideos} title="संबंधित वीडियो (Related Videos)" />
          </div>
        )}
      </div>
    </main>
  );
}
