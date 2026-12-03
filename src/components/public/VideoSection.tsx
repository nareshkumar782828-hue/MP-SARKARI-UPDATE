import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Play, X } from 'lucide-react';
import type { Post } from '../../types/portal';
import { getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from '../../utils/youtube';

interface VideoSectionProps {
  posts: Post[];
  title?: string;
}

export function VideoSection({ posts, title = 'नवीनतम सरकारी जानकारी वीडियो' }: VideoSectionProps) {
  const [activeVideo, setActiveVideo] = useState<Post | null>(null);
  const videoPosts = posts.filter((p) => Boolean(getYouTubeEmbedUrl(p.youtubeUrl)));

  if (videoPosts.length === 0) {
    return null;
  }

  const embedUrl = activeVideo ? getYouTubeEmbedUrl(activeVideo.youtubeUrl) : null;

  return (
    <section className="py-10 border-t border-slate-200">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-600 mt-1">
            योजनाओं, ऑनलाइन आवेदन और भर्ती प्रक्रिया को वीडियो के माध्यम से समझें।
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {videoPosts.slice(0, 6).map((post) => {
          const thumb = getYouTubeThumbnailUrl(post.youtubeUrl) || post.thumbnail || '';
          return (
            <div
              key={post.id}
              className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
            >
              <div>
                <button
                  type="button"
                  onClick={() => setActiveVideo(post)}
                  className="relative w-full aspect-video bg-slate-900 overflow-hidden group block cursor-pointer"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={post.title}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-800" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex items-center justify-center">
                    <span className="w-12 h-12 rounded-full bg-white/95 text-blue-900 flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </span>
                  </div>
                </button>

                <div className="p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-medium text-blue-900">{post.categoryNameHi || post.categorySlug}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-tabular">{post.publishedDateLabel || 'वीडियो'}</span>
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 line-clamp-2">
                    <Link to={`/post/${post.slug}`} className="hover:text-blue-900">
                      {post.title}
                    </Link>
                  </h3>
                </div>
              </div>

              <div className="px-4 pb-4 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveVideo(post)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>वीडियो देखें</span>
                </button>
                {post.youtubeUrl && (
                  <a
                    href={post.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    <span>YouTube</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Player */}
      {activeVideo && embedUrl && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl max-w-3xl w-full overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900 truncate pr-4">
                {activeVideo.title}
              </h3>
              <button
                type="button"
                onClick={() => setActiveVideo(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
                aria-label="बंद करें"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-video bg-black">
              <iframe
                src={embedUrl}
                title={activeVideo.title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
