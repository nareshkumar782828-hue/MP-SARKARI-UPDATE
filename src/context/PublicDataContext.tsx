import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_IMPORTANT_LINKS,
} from '../data/seedData';
import {
  subscribeActiveCategories,
  subscribeActiveImportantLinks,
  subscribePublishedPosts,
  subscribeWebsiteSettings,
} from '../services/firestoreService';
import type { Category, ImportantLink, Post, WebsiteSetting } from '../types/portal';

interface PublicDataContextValue {
  posts: Post[];
  categories: Category[];
  importantLinks: ImportantLink[];
  websiteSettings: WebsiteSetting | null;
  loading: boolean;
}

const PublicDataContext = createContext<PublicDataContextValue | null>(null);

const FALLBACK_CATEGORIES: Category[] = DEFAULT_CATEGORIES.map((c) => ({
  ...c,
  updatedBy: 'system',
}));

const FALLBACK_LINKS: ImportantLink[] = DEFAULT_IMPORTANT_LINKS.map((l) => ({
  ...l,
  updatedBy: 'system',
}));

export function PublicDataProvider({ children }: { children: React.ReactNode }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [categories, setCategories] = useState<Category[]>(FALLBACK_CATEGORIES);
  const [importantLinks, setImportantLinks] = useState<ImportantLink[]>(FALLBACK_LINKS);
  const [websiteSettings, setWebsiteSettings] = useState<WebsiteSetting | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let postsLoaded = false;

    const unsubPosts = subscribePublishedPosts((items) => {
      setPosts(items);
      postsLoaded = true;
      setLoading(false);
    });

    const unsubCats = subscribeActiveCategories((items) => {
      if (items.length > 0) {
        setCategories(items);
      }
    });

    const unsubLinks = subscribeActiveImportantLinks((items) => {
      if (items.length > 0) {
        setImportantLinks(items);
      }
    });

    const unsubSettings = subscribeWebsiteSettings((s) => {
      setWebsiteSettings(s);
    });

    const timer = setTimeout(() => {
      if (!postsLoaded) setLoading(false);
    }, 2500);

    return () => {
      clearTimeout(timer);
      unsubPosts();
      unsubCats();
      unsubLinks();
      unsubSettings();
    };
  }, []);

  return (
    <PublicDataContext.Provider
      value={{
        posts,
        categories,
        importantLinks,
        websiteSettings,
        loading,
      }}
    >
      {children}
    </PublicDataContext.Provider>
  );
}

export function usePublicData() {
  const ctx = useContext(PublicDataContext);
  if (!ctx) throw new Error('usePublicData must be used inside PublicDataProvider');
  return ctx;
}
