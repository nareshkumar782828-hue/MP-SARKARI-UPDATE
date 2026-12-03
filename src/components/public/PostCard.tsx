import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, FileText } from 'lucide-react';
import { getCategoryFallbackThumbnail } from '../../data/seedData';
import type { Post } from '../../types/portal';
import { getYouTubeThumbnailUrl } from '../../utils/youtube';

interface PostCardProps {
  post: Post;
  compact?: boolean;
}

export function PostCard({ post, compact = false }: PostCardProps) {
  const [imgError, setImgError] = useState(false);
  const ytThumb = getYouTubeThumbnailUrl(post.youtubeUrl);
  const imageSrc = post.thumbnail || ytThumb || getCategoryFallbackThumbnail(post.categorySlug);

  return (
    <article className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-colors hover:border-slate-300">
      {!compact && (
        <Link to={`/post/${post.slug}`} className="block aspect-[4/3] bg-slate-100 overflow-hidden relative">
          {!imgError && imageSrc ? (
            <img
              src={imageSrc}
              alt={post.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-100 to-slate-200 flex flex-col items-center justify-center p-4 text-center">
              <FileText className="w-8 h-8 text-slate-400 mb-2" />
              <span className="text-xs font-medium text-slate-600 line-clamp-2">{post.title}</span>
            </div>
          )}
        </Link>
      )}

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          {/* Unboxed static metadata with typographic separator (Zero-Pill Discipline) */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-blue-900">
              {post.categoryNameHi || post.categorySlug}
            </span>
            <span aria-hidden="true">·</span>
            <time className="font-tabular">
              {post.publishedDateLabel || 'नवीनतम अपडेट'}
            </time>
            {post.lastDate && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-800 font-medium">अंतिम तिथि: {post.lastDate}</span>
              </>
            )}
          </div>

          <h3 className="text-base sm:text-lg font-semibold text-slate-900 leading-snug group-hover:text-blue-900 transition-colors line-clamp-2">
            <Link to={`/post/${post.slug}`}>{post.title}</Link>
          </h3>

          {!compact && post.summary && (
            <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
              {post.summary}
            </p>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
          <Link
            to={`/post/${post.slug}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-900 hover:text-blue-700 transition-colors whitespace-nowrap"
          >
            <span>पूरी जानकारी पढ़ें</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}
