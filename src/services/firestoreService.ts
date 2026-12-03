import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, handleFirestoreError, OperationType, storage } from '../firebase';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_IMPORTANT_LINKS,
  DEFAULT_NOTIFICATION_SOURCES,
} from '../data/seedData';
import type {
  AdminNotificationSetting,
  Category,
  ContactMessage,
  DailyTraffic,
  ImportantLink,
  NotificationItem,
  NotificationSource,
  Post,
  WebsiteSetting,
} from '../types/portal';

export function sanitizeSlug(input: string, fallbackPrefix = 'item'): string {
  const ascii = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\x00-\x7F]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  if (ascii && ascii.length >= 2) return ascii;
  return `${fallbackPrefix}-${Date.now().toString(36)}`;
}

export function sanitizeId(input: string, fallbackPrefix = 'id'): string {
  const cleaned = input.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
  return cleaned.length >= 2 ? cleaned : `${fallbackPrefix}-${Date.now().toString(36)}`;
}

function clampStr(val: string | undefined, max: number): string {
  return (val || '').trim().slice(0, max);
}

function logFirestoreListenerError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
    },
  };
  console.error('Firestore Listener Error: ', JSON.stringify(errInfo));
}

// ==========================================
// BOOTSTRAP INITIAL OFFICIAL TAXONOMY
// ==========================================
export async function bootstrapDatabaseIfEmpty(
  uid: string,
  email: string,
  role: 'owner' | 'admin' = 'owner'
): Promise<void> {
  if (!uid || !email) return;

  // Owner-only collections: /admins, /websiteSettings, /adminSettings
  if (role === 'owner') {
    try {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          email: clampStr(email, 200),
          username: 'owner',
          displayName: 'Owner Admin',
          role: 'owner',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      logFirestoreListenerError(err, OperationType.WRITE, `admins/${uid}`);
    }

    try {
      const webRef = doc(db, 'websiteSettings', 'global');
      const webSnap = await getDoc(webRef);
      if (!webSnap.exists()) {
        await setDoc(webRef, {
          siteName: 'MP SARKARI UPDATE',
          taglineHi: 'मध्य प्रदेश की सरकारी योजना, भर्ती और सभी महत्वपूर्ण अपडेट एक ही जगह।',
          youtubeChannelUrl: 'https://www.youtube.com/',
          telegramUrl: 'https://t.me/',
          whatsappChannelUrl: 'https://whatsapp.com/',
          facebookUrl: 'https://facebook.com/',
          xUrl: 'https://x.com/',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      logFirestoreListenerError(err, OperationType.WRITE, 'websiteSettings/global');
    }

    try {
      const adminSettingsRef = doc(db, 'adminSettings', 'notifications');
      const adminSettingsSnap = await getDoc(adminSettingsRef);
      if (!adminSettingsSnap.exists()) {
        await setDoc(adminSettingsRef, {
          enableAdminPanelAlerts: true,
          enableGmailAlerts: false,
          enableBrowserPush: true,
          alertRecipientEmail: clampStr(email, 200),
          enabledCategorySlugs: DEFAULT_CATEGORIES.map((c) => c.slug),
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      logFirestoreListenerError(err, OperationType.WRITE, 'adminSettings/notifications');
    }
  }

  // Seed Categories if empty (never overwrite existing)
  try {
    const catSnap = await getDocs(collection(db, 'categories'));
    if (catSnap.empty) {
      for (const cat of DEFAULT_CATEGORIES) {
        await setDoc(doc(db, 'categories', cat.id), {
          nameEn: cat.nameEn,
          nameHi: cat.nameHi,
          slug: cat.slug,
          descriptionHi: cat.descriptionHi || '',
          order: cat.order,
          isActive: cat.isActive,
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    logFirestoreListenerError(err, OperationType.WRITE, 'categories');
  }

  // Seed Important Links if empty (never overwrite existing)
  try {
    const linksSnap = await getDocs(collection(db, 'importantLinks'));
    if (linksSnap.empty) {
      for (const link of DEFAULT_IMPORTANT_LINKS) {
        await setDoc(doc(db, 'importantLinks', link.id), {
          titleHi: link.titleHi,
          titleEn: link.titleEn,
          url: link.url,
          group: link.group,
          descriptionHi: link.descriptionHi || '',
          order: link.order,
          isActive: link.isActive,
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    logFirestoreListenerError(err, OperationType.WRITE, 'importantLinks');
  }

  // Seed Notification Sources if empty (never overwrite existing)
  try {
    const srcSnap = await getDocs(collection(db, 'notificationSources'));
    if (srcSnap.empty) {
      for (const src of DEFAULT_NOTIFICATION_SOURCES) {
        await setDoc(doc(db, 'notificationSources', src.id), {
          name: src.name,
          department: src.department,
          url: src.url,
          feedUrl: src.feedUrl || '',
          sourceType: src.sourceType,
          categorySlug: src.categorySlug || 'mp-government-news',
          isEnabled: src.isEnabled,
          lastCheckedAt: '',
          lastStatus: 'Ready to monitor',
          updatedBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    logFirestoreListenerError(err, OperationType.WRITE, 'notificationSources');
  }
}

// ==========================================
// POSTS CRUD & SUBSCRIPTIONS
// ==========================================
export function subscribePublishedPosts(
  onData: (posts: Post[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'posts'),
    where('status', '==', 'published')
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: Post[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Post, 'id'>),
      }));
      items.sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
        return bSec - aSec;
      });
      onData(items);
    },
    (error) => logFirestoreListenerError(error, OperationType.LIST, 'posts')
  );
}

export function subscribeAllPostsAdmin(
  onData: (posts: Post[]) => void
): Unsubscribe {
  const q = query(collection(db, 'posts'), orderBy('updatedAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const items: Post[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Post, 'id'>),
      }));
      onData(items);
    },
    (error) => logFirestoreListenerError(error, OperationType.LIST, 'posts')
  );
}

export async function getPublishedPostBySlug(slug: string): Promise<Post | null> {
  try {
    const q = query(
      collection(db, 'posts'),
      where('status', '==', 'published')
    );
    const snap = await getDocs(q);
    const match = snap.docs.find((d) => d.data().slug === slug);
    if (!match) return null;
    return { id: match.id, ...(match.data() as Omit<Post, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `posts/${slug}`);
  }
}

export async function createPost(
  uid: string,
  payload: Omit<Post, 'id' | 'authorId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!uid || !currentUser || currentUser.uid !== uid) {
    throw new Error('Firebase Auth सत्र सक्रिय नहीं है या UID मेल नहीं खाती। कृपया पुनः लॉगिन करें।');
  }
  if (!currentUser.emailVerified) {
    throw new Error('पोस्ट बनाने के लिए आपका ईमेल सत्यापित (emailVerified=true) होना आवश्यक है।');
  }
  await currentUser.getIdToken(true);

  const cleanTitle = clampStr(payload.title, 240);
  const cleanContent = clampStr(payload.content, 50000);
  if (cleanTitle.length < 3) {
    throw new Error('पोस्ट का शीर्षक कम से कम 3 अक्षरों का होना चाहिए।');
  }
  if (cleanContent.length < 10) {
    throw new Error('पोस्ट का विवरण (Content) कम से कम 10 अक्षरों का होना चाहिए।');
  }

  const slug = sanitizeSlug(payload.slug || cleanTitle, 'post').slice(0, 90).replace(/-+$/, '') || 'post';
  const docId = sanitizeId(`${slug}-${Date.now().toString(36).slice(-4)}`, 'post');
  const safeViewCount = Number.isFinite(Number(payload.viewCount))
    ? Math.max(0, Math.floor(Number(payload.viewCount)))
    : 0;

  const cleanData = {
    title: cleanTitle,
    slug: sanitizeSlug(docId, 'post'),
    thumbnail: clampStr(payload.thumbnail, 1000),
    categorySlug: sanitizeSlug(payload.categorySlug, 'other-government-updates'),
    categoryNameHi: clampStr(payload.categoryNameHi, 120),
    categoryNameEn: clampStr(payload.categoryNameEn, 120),
    summary: clampStr(payload.summary || cleanContent.slice(0, 220), 600),
    content: cleanContent,
    importantDates: clampStr(payload.importantDates, 2000),
    applicationStartDate: clampStr(payload.applicationStartDate, 60),
    lastDate: clampStr(payload.lastDate, 60),
    applicationFee: clampStr(payload.applicationFee, 500),
    ageLimit: clampStr(payload.ageLimit, 500),
    eligibility: clampStr(payload.eligibility, 2000),
    requiredDocuments: clampStr(payload.requiredDocuments, 2000),
    selectionProcess: clampStr(payload.selectionProcess, 2000),
    officialWebsiteLink: clampStr(payload.officialWebsiteLink, 1000),
    notificationPdfLink: clampStr(payload.notificationPdfLink, 1000),
    applyOnlineLink: clampStr(payload.applyOnlineLink, 1000),
    youtubeUrl: clampStr(payload.youtubeUrl, 500),
    seoTitle: clampStr(payload.seoTitle || cleanTitle, 180),
    seoDescription: clampStr(payload.seoDescription || payload.summary || cleanContent.slice(0, 155), 320),
    keywords: clampStr(payload.keywords, 500),
    status: payload.status === 'published' ? 'published' : 'draft',
    isBreaking: Boolean(payload.isBreaking),
    isFeatured: Boolean(payload.isFeatured),
    viewCount: safeViewCount,
    postType: clampStr(payload.postType, 80),
    minimumQualification: clampStr(payload.minimumQualification, 500),
    departmentName: clampStr(payload.departmentName, 200),
    totalPosts: clampStr(payload.totalPosts, 80),
    schemeName: clampStr(payload.schemeName, 200),
    applicationStatus:
      payload.applicationStatus === 'Open' || payload.applicationStatus === 'Close'
        ? payload.applicationStatus
        : '',
    salary: clampStr(payload.salary, 200),
    sourceUrl: clampStr(payload.sourceUrl, 1000),
    publishedDateLabel: clampStr(
      payload.publishedDateLabel ||
        new Date().toLocaleDateString('hi-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      40
    ),
    authorId: currentUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'posts', docId), cleanData);
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `posts/${docId}`);
  }
}

export async function updatePost(
  postId: string,
  existingPost: Post,
  payload: Partial<Post>
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Firebase Auth सत्र सक्रिय नहीं है। कृपया पुनः लॉगिन करें।');
  }
  await currentUser.getIdToken();

  const rawView = payload.viewCount ?? existingPost.viewCount ?? 0;
  const safeViewCount = Number.isFinite(Number(rawView))
    ? Math.max(0, Math.floor(Number(rawView)))
    : 0;

  const cleanTitle = clampStr(payload.title ?? existingPost.title, 240);
  const cleanContent = clampStr(payload.content ?? existingPost.content, 50000);
  if (cleanTitle.length < 3 || cleanContent.length < 10) {
    throw new Error('पोस्ट का शीर्षक (कम से कम 3 अक्षर) और विवरण (कम से कम 10 अक्षर) आवश्यक है।');
  }

  const cleanData = {
    title: cleanTitle,
    slug: sanitizeSlug(payload.slug ?? existingPost.slug, 'post'),
    thumbnail: clampStr(payload.thumbnail ?? existingPost.thumbnail, 1000),
    categorySlug: sanitizeSlug(payload.categorySlug ?? existingPost.categorySlug, 'other-government-updates'),
    categoryNameHi: clampStr(payload.categoryNameHi ?? existingPost.categoryNameHi, 120),
    categoryNameEn: clampStr(payload.categoryNameEn ?? existingPost.categoryNameEn, 120),
    summary: clampStr(payload.summary ?? existingPost.summary, 600),
    content: cleanContent,
    importantDates: clampStr(payload.importantDates ?? existingPost.importantDates, 2000),
    applicationStartDate: clampStr(payload.applicationStartDate ?? existingPost.applicationStartDate, 60),
    lastDate: clampStr(payload.lastDate ?? existingPost.lastDate, 60),
    applicationFee: clampStr(payload.applicationFee ?? existingPost.applicationFee, 500),
    ageLimit: clampStr(payload.ageLimit ?? existingPost.ageLimit, 500),
    eligibility: clampStr(payload.eligibility ?? existingPost.eligibility, 2000),
    requiredDocuments: clampStr(payload.requiredDocuments ?? existingPost.requiredDocuments, 2000),
    selectionProcess: clampStr(payload.selectionProcess ?? existingPost.selectionProcess, 2000),
    officialWebsiteLink: clampStr(payload.officialWebsiteLink ?? existingPost.officialWebsiteLink, 1000),
    notificationPdfLink: clampStr(payload.notificationPdfLink ?? existingPost.notificationPdfLink, 1000),
    applyOnlineLink: clampStr(payload.applyOnlineLink ?? existingPost.applyOnlineLink, 1000),
    youtubeUrl: clampStr(payload.youtubeUrl ?? existingPost.youtubeUrl, 500),
    seoTitle: clampStr(payload.seoTitle ?? existingPost.seoTitle, 180),
    seoDescription: clampStr(payload.seoDescription ?? existingPost.seoDescription, 320),
    keywords: clampStr(payload.keywords ?? existingPost.keywords, 500),
    status: (payload.status ?? existingPost.status) === 'published' ? 'published' : 'draft',
    isBreaking: Boolean(payload.isBreaking ?? existingPost.isBreaking),
    isFeatured: Boolean(payload.isFeatured ?? existingPost.isFeatured),
    viewCount: safeViewCount,
    postType: clampStr(payload.postType ?? existingPost.postType, 80),
    minimumQualification: clampStr(
      payload.minimumQualification ?? existingPost.minimumQualification,
      500
    ),
    departmentName: clampStr(payload.departmentName ?? existingPost.departmentName, 200),
    totalPosts: clampStr(payload.totalPosts ?? existingPost.totalPosts, 80),
    schemeName: clampStr(payload.schemeName ?? existingPost.schemeName, 200),
    applicationStatus: (() => {
      const nextStatus = payload.applicationStatus ?? existingPost.applicationStatus;
      return nextStatus === 'Open' || nextStatus === 'Close' ? nextStatus : '';
    })(),
    salary: clampStr(payload.salary ?? existingPost.salary, 200),
    sourceUrl: clampStr(payload.sourceUrl ?? existingPost.sourceUrl, 1000),
    publishedDateLabel: clampStr(payload.publishedDateLabel ?? existingPost.publishedDateLabel, 40),
    authorId: existingPost.authorId || currentUser.uid,
    createdAt: existingPost.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'posts', postId), cleanData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function deleteStorageFileByUrl(url?: string): Promise<boolean> {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.startsWith('data:')) {
    return false;
  }
  const bucket = firebaseConfig.storageBucket || 'mp-sarkari-update-b627c.firebasestorage.app';
  const isProjectStorageUrl =
    trimmed.includes(`firebasestorage.googleapis.com/v0/b/${bucket}/o/`) ||
    trimmed.includes(`${bucket}/o/`);
  if (!isProjectStorageUrl) return false;

  try {
    const fileRef = ref(storage, trimmed);
    await deleteObject(fileRef);
    return true;
  } catch {
    // Non-blocking: object may already be removed or outside owned bucket rules
    return false;
  }
}

export async function deletePost(postId: string, thumbnailUrl?: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Firebase Auth सत्र सक्रिय नहीं है। कृपया पुनः लॉगिन करें।');
  }
  await currentUser.getIdToken();
  try {
    await deleteDoc(doc(db, 'posts', postId));
    if (thumbnailUrl) {
      void deleteStorageFileByUrl(thumbnailUrl);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `posts/${postId}`);
  }
}

export async function incrementPostViewCount(postId: string): Promise<void> {
  if (!postId) return;
  try {
    await updateDoc(doc(db, 'posts', postId), {
      viewCount: increment(1),
    });
  } catch {
    // Non-blocking view counter: never interrupt article reading if offline or blocked
  }
}

// ==========================================
// CATEGORIES CRUD
// ==========================================
export function subscribeActiveCategories(onData: (cats: Category[]) => void): Unsubscribe {
  const q = query(collection(db, 'categories'), where('isActive', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
        .sort((a, b) => a.order - b.order);
      onData(items);
    },
    (error) => logFirestoreListenerError(error, OperationType.LIST, 'categories')
  );
}

export function subscribeAllCategoriesAdmin(onData: (cats: Category[]) => void): Unsubscribe {
  const q = query(collection(db, 'categories'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
        .sort((a, b) => a.order - b.order);
      onData(items);
    },
    (error) => logFirestoreListenerError(error, OperationType.LIST, 'categories')
  );
}

export async function saveCategory(
  uid: string,
  cat: Partial<Category> & { nameEn: string; nameHi: string; slug: string },
  existingCat?: Category
): Promise<void> {
  const id = existingCat?.id || sanitizeId(cat.slug, 'cat');
  try {
    if (existingCat) {
      await updateDoc(doc(db, 'categories', id), {
        nameEn: clampStr(cat.nameEn, 100),
        nameHi: clampStr(cat.nameHi, 120),
        slug: sanitizeSlug(cat.slug, 'cat'),
        descriptionHi: clampStr(cat.descriptionHi, 300),
        order: Number(cat.order ?? existingCat.order ?? 1),
        isActive: cat.isActive ?? existingCat.isActive,
        updatedBy: uid,
        createdAt: existingCat.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'categories', id), {
        nameEn: clampStr(cat.nameEn, 100),
        nameHi: clampStr(cat.nameHi, 120),
        slug: sanitizeSlug(cat.slug, 'cat'),
        descriptionHi: clampStr(cat.descriptionHi, 300),
        order: Number(cat.order ?? 15),
        isActive: cat.isActive ?? true,
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
  }
}

export async function deleteCategory(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${id}`);
  }
}

// ==========================================
// IMPORTANT LINKS CRUD
// ==========================================
export function subscribeActiveImportantLinks(onData: (links: ImportantLink[]) => void): Unsubscribe {
  const q = query(collection(db, 'importantLinks'), where('isActive', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ImportantLink, 'id'>) }))
        .sort((a, b) => a.order - b.order);
      onData(items);
    },
    (error) => logFirestoreListenerError(error, OperationType.LIST, 'importantLinks')
  );
}

export function subscribeAllLinksAdmin(onData: (links: ImportantLink[]) => void): Unsubscribe {
  const q = query(collection(db, 'importantLinks'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<ImportantLink, 'id'>) }))
        .sort((a, b) => a.order - b.order);
      onData(items);
    },
    (error) => logFirestoreListenerError(error, OperationType.LIST, 'importantLinks')
  );
}

export async function saveImportantLink(
  uid: string,
  link: Partial<ImportantLink> & { titleHi: string; titleEn: string; url: string; group: 'MP' | 'CENTRAL' },
  existingLink?: ImportantLink
): Promise<void> {
  const id = existingLink?.id || sanitizeId(link.titleEn, 'link');
  try {
    if (existingLink) {
      await updateDoc(doc(db, 'importantLinks', id), {
        titleHi: clampStr(link.titleHi, 150),
        titleEn: clampStr(link.titleEn, 150),
        url: clampStr(link.url, 500),
        group: link.group,
        descriptionHi: clampStr(link.descriptionHi, 300),
        order: Number(link.order ?? existingLink.order ?? 1),
        isActive: link.isActive ?? existingLink.isActive,
        updatedBy: uid,
        createdAt: existingLink.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'importantLinks', id), {
        titleHi: clampStr(link.titleHi, 150),
        titleEn: clampStr(link.titleEn, 150),
        url: clampStr(link.url, 500),
        group: link.group,
        descriptionHi: clampStr(link.descriptionHi, 300),
        order: Number(link.order ?? 20),
        isActive: link.isActive ?? true,
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `importantLinks/${id}`);
  }
}

export async function deleteImportantLink(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'importantLinks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `importantLinks/${id}`);
  }
}

// ==========================================
// NOTIFICATIONS & SOURCES (ADMIN)
// ==========================================
export function subscribeNotificationsAdmin(onData: (items: NotificationItem[]) => void): Unsubscribe {
  const q = query(collection(db, 'notifications'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'notifications')
  );
}

export function subscribeNotificationSourcesAdmin(onData: (items: NotificationSource[]) => void): Unsubscribe {
  const q = query(collection(db, 'notificationSources'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationSource, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'notificationSources')
  );
}

export async function createNotificationItem(
  uid: string,
  item: Omit<NotificationItem, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = sanitizeId(`${item.sourceName || 'notif'}-${Date.now().toString(36)}`, 'notif');
  try {
    await setDoc(doc(db, 'notifications', id), {
      title: clampStr(item.title, 300),
      department: clampStr(item.department, 150),
      sourceName: clampStr(item.sourceName, 150),
      sourceUrl: clampStr(item.sourceUrl, 1000),
      officialLink: clampStr(item.officialLink, 1000),
      categorySlug: clampStr(item.categorySlug, 120),
      summary: clampStr(item.summary, 1500),
      detectedAt: clampStr(item.detectedAt || new Date().toISOString(), 60),
      verificationStatus: item.verificationStatus,
      reviewStatus: item.reviewStatus,
      isRead: Boolean(item.isRead),
      emailSent: Boolean(item.emailSent),
      pushSent: Boolean(item.pushSent),
      publishedPostId: clampStr(item.publishedPostId, 128),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function updateNotificationItem(
  existingItem: NotificationItem,
  patch: Partial<NotificationItem>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', existingItem.id), {
      title: clampStr(patch.title ?? existingItem.title, 300),
      department: clampStr(patch.department ?? existingItem.department, 150),
      sourceName: clampStr(patch.sourceName ?? existingItem.sourceName, 150),
      sourceUrl: clampStr(patch.sourceUrl ?? existingItem.sourceUrl, 1000),
      officialLink: clampStr(patch.officialLink ?? existingItem.officialLink, 1000),
      categorySlug: clampStr(patch.categorySlug ?? existingItem.categorySlug, 120),
      summary: clampStr(patch.summary ?? existingItem.summary, 1500),
      detectedAt: clampStr(patch.detectedAt ?? existingItem.detectedAt, 60),
      verificationStatus: patch.verificationStatus ?? existingItem.verificationStatus,
      reviewStatus: patch.reviewStatus ?? existingItem.reviewStatus,
      isRead: patch.isRead ?? existingItem.isRead,
      emailSent: patch.emailSent ?? existingItem.emailSent ?? false,
      pushSent: patch.pushSent ?? existingItem.pushSent ?? false,
      publishedPostId: clampStr(patch.publishedPostId ?? existingItem.publishedPostId, 128),
      createdBy: existingItem.createdBy,
      createdAt: existingItem.createdAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${existingItem.id}`);
  }
}

export async function deleteNotificationItem(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notifications', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${id}`);
  }
}

export async function saveNotificationSource(
  uid: string,
  src: Partial<NotificationSource> & { name: string; department: string; url: string; sourceType: 'rss' | 'api' | 'manual' },
  existingSrc?: NotificationSource
): Promise<void> {
  const id = existingSrc?.id || sanitizeId(src.name, 'source');
  try {
    if (existingSrc) {
      await updateDoc(doc(db, 'notificationSources', id), {
        name: clampStr(src.name, 150),
        department: clampStr(src.department, 150),
        url: clampStr(src.url, 1000),
        feedUrl: clampStr(src.feedUrl, 1000),
        sourceType: src.sourceType,
        categorySlug: clampStr(src.categorySlug, 120),
        isEnabled: src.isEnabled ?? existingSrc.isEnabled,
        lastCheckedAt: clampStr(src.lastCheckedAt ?? existingSrc.lastCheckedAt, 60),
        lastStatus: clampStr(src.lastStatus ?? existingSrc.lastStatus, 200),
        updatedBy: uid,
        createdAt: existingSrc.createdAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'notificationSources', id), {
        name: clampStr(src.name, 150),
        department: clampStr(src.department, 150),
        url: clampStr(src.url, 1000),
        feedUrl: clampStr(src.feedUrl, 1000),
        sourceType: src.sourceType,
        categorySlug: clampStr(src.categorySlug || 'mp-government-news', 120),
        isEnabled: src.isEnabled ?? true,
        lastCheckedAt: '',
        lastStatus: 'Added manually',
        updatedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `notificationSources/${id}`);
  }
}

export async function deleteNotificationSource(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'notificationSources', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notificationSources/${id}`);
  }
}

// ==========================================
// WEBSITE & ADMIN SETTINGS
// ==========================================
export function subscribeWebsiteSettings(onData: (s: WebsiteSetting | null) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'websiteSettings', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<WebsiteSetting, 'id'>) });
    },
    (error) => logFirestoreListenerError(error, OperationType.GET, 'websiteSettings/global')
  );
}

export async function saveWebsiteSettings(
  uid: string,
  settings: Partial<WebsiteSetting>
): Promise<void> {
  try {
    await setDoc(doc(db, 'websiteSettings', 'global'), {
      siteName: clampStr(settings.siteName || 'MP SARKARI UPDATE', 120),
      taglineHi: clampStr(
        settings.taglineHi || 'मध्य प्रदेश की सरकारी योजना, भर्ती और सभी महत्वपूर्ण अपडेट एक ही जगह।',
        240
      ),
      logoUrl: clampStr(settings.logoUrl, 1000),
      descriptionHi: clampStr(settings.descriptionHi, 1000),
      contactEmail: clampStr(settings.contactEmail, 200),
      contactPhone: clampStr(settings.contactPhone, 60),
      contactAddress: clampStr(settings.contactAddress, 300),
      seoTitle: clampStr(settings.seoTitle, 180),
      seoDescription: clampStr(settings.seoDescription, 320),
      seoKeywords: clampStr(settings.seoKeywords, 500),
      youtubeChannelUrl: clampStr(settings.youtubeChannelUrl, 500),
      telegramUrl: clampStr(settings.telegramUrl, 500),
      whatsappChannelUrl: clampStr(settings.whatsappChannelUrl, 500),
      facebookUrl: clampStr(settings.facebookUrl, 500),
      xUrl: clampStr(settings.xUrl, 500),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'websiteSettings/global');
  }
}

export function getTodayIstDateKey(): string {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function isLikelyBotTraffic(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return true;
  if (window.location.pathname.startsWith('/admin')) return true;
  if ((navigator as { webdriver?: boolean }).webdriver) return true;
  const ua = navigator.userAgent || '';
  if (
    /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|whatsapp|telegrambot|twitterbot|linkedinbot|headless|lighthouse|gtmetrix|pagespeed|curl|wget|python-requests/i.test(
      ua
    )
  ) {
    return true;
  }
  return false;
}

export async function recordDailyTrafficView(isPostView = false): Promise<void> {
  if (isLikelyBotTraffic()) return;

  // Throttle identical route reloads within 10 seconds to prevent inflated traffic metrics
  try {
    const pathKey = `${window.location.pathname}${window.location.search}`;
    const lastHitRaw = sessionStorage.getItem('mp_sarkari_last_hit');
    const now = Date.now();
    if (lastHitRaw) {
      const parsed = JSON.parse(lastHitRaw) as { path?: string; ts?: number };
      if (parsed.path === pathKey && typeof parsed.ts === 'number' && now - parsed.ts < 10000) {
        return;
      }
    }
    sessionStorage.setItem('mp_sarkari_last_hit', JSON.stringify({ path: pathKey, ts: now }));
  } catch {
    // ignore storage errors
  }

  const dateKey = getTodayIstDateKey();
  let isUniqueVisitor = false;
  try {
    const lastVisitDate = localStorage.getItem('mp_sarkari_daily_visit');
    if (lastVisitDate !== dateKey) {
      isUniqueVisitor = true;
      localStorage.setItem('mp_sarkari_daily_visit', dateKey);
    }
  } catch {
    isUniqueVisitor = false;
  }

  const refDoc = doc(db, 'daily_traffic', dateKey);
  try {
    await updateDoc(refDoc, {
      views: increment(1),
      visitors: increment(isUniqueVisitor ? 1 : 0),
      postViews: increment(isPostView ? 1 : 0),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'not-found' || msg.includes('No document to update')) {
      try {
        await setDoc(refDoc, {
          dateKey,
          views: 1,
          visitors: isUniqueVisitor ? 1 : 0,
          postViews: isPostView ? 1 : 0,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Concurrent creation by another visitor on the first request of the day
        try {
          await updateDoc(refDoc, {
            views: increment(1),
            visitors: increment(isUniqueVisitor ? 1 : 0),
            postViews: increment(isPostView ? 1 : 0),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Ignore analytics write issues on public navigation
        }
      }
    }
  }
}

export function subscribeDailyTrafficAdmin(
  onData: (items: DailyTraffic[]) => void
): Unsubscribe {
  const q = query(collection(db, 'daily_traffic'), orderBy('dateKey', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DailyTraffic, 'id'>),
        }))
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'daily_traffic')
  );
}

export function subscribeAdminNotificationSettings(
  onData: (s: AdminNotificationSetting | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'adminSettings', 'notifications'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<AdminNotificationSetting, 'id'>) });
    },
    (error) => handleFirestoreError(error, OperationType.GET, 'adminSettings/notifications')
  );
}

export async function saveAdminNotificationSettings(
  uid: string,
  settings: Omit<AdminNotificationSetting, 'id' | 'updatedBy' | 'updatedAt'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'adminSettings', 'notifications'), {
      enableAdminPanelAlerts: Boolean(settings.enableAdminPanelAlerts),
      enableGmailAlerts: Boolean(settings.enableGmailAlerts),
      enableBrowserPush: Boolean(settings.enableBrowserPush),
      alertRecipientEmail: clampStr(settings.alertRecipientEmail, 200),
      enabledCategorySlugs: (settings.enabledCategorySlugs || []).slice(0, 20),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'adminSettings/notifications');
  }
}

// ==========================================
// CONTACT MESSAGES & BROWSER PUSH
// ==========================================
export async function submitContactMessage(payload: {
  name: string;
  email: string;
  subject: string;
  message: string;
}): Promise<void> {
  const id = sanitizeId(`msg-${Date.now().toString(36)}`, 'msg');
  try {
    await setDoc(doc(db, 'contactMessages', id), {
      name: clampStr(payload.name, 120),
      email: clampStr(payload.email, 160),
      subject: clampStr(payload.subject, 200),
      message: clampStr(payload.message, 3000),
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `contactMessages/${id}`);
  }
}

export function subscribeContactMessagesAdmin(onData: (msgs: ContactMessage[]) => void): Unsubscribe {
  const q = query(collection(db, 'contactMessages'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ContactMessage, 'id'>) })));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'contactMessages')
  );
}

export async function markContactMessageReviewed(msg: ContactMessage): Promise<void> {
  try {
    await updateDoc(doc(db, 'contactMessages', msg.id), {
      name: msg.name,
      email: msg.email,
      subject: msg.subject,
      message: msg.message,
      status: msg.status === 'new' ? 'reviewed' : 'new',
      createdAt: msg.createdAt,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contactMessages/${msg.id}`);
  }
}

export async function registerPushSubscriber(token: string, categories: string[]): Promise<void> {
  const id = sanitizeId(token.slice(0, 64), 'sub');
  try {
    await setDoc(doc(db, 'pushSubscribers', id), {
      token: clampStr(token, 500),
      categories: categories.slice(0, 20),
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pushSubscribers/${id}`);
  }
}

export async function exportAllPortalDataBackup(): Promise<{
  exportedAt: string;
  projectId: string;
  databaseId: string;
  counts: {
    posts: number;
    categories: number;
    importantLinks: number;
    notificationSources: number;
  };
  data: {
    posts: Record<string, unknown>[];
    categories: Record<string, unknown>[];
    importantLinks: Record<string, unknown>[];
    websiteSettings: Record<string, unknown> | null;
    notificationSettings: Record<string, unknown> | null;
    governmentSources: Record<string, unknown>[];
  };
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('बैकअप डाउनलोड करने के लिए Firebase Auth सत्र सक्रिय होना आवश्यक है।');
  }
  await currentUser.getIdToken();

  const [postsSnap, catsSnap, linksSnap, webSnap, notifSetSnap, sourcesSnap] = await Promise.all([
    getDocs(collection(db, 'posts')),
    getDocs(collection(db, 'categories')),
    getDocs(collection(db, 'importantLinks')),
    getDoc(doc(db, 'websiteSettings', 'global')),
    getDoc(doc(db, 'notification_settings', 'global')),
    getDocs(collection(db, 'government_sources')),
  ]);

  const posts = postsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const categories = catsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const importantLinks = linksSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const governmentSources = sourcesSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    exportedAt: new Date().toISOString(),
    projectId: firebaseConfig.projectId || 'mp-sarkari-update-b627c',
    databaseId: firebaseConfig.firestoreDatabaseId || 'ai-studio-bffe21e3-480d-43e3-9077-da3fd9738b84',
    counts: {
      posts: posts.length,
      categories: categories.length,
      importantLinks: importantLinks.length,
      notificationSources: governmentSources.length,
    },
    data: {
      posts,
      categories,
      importantLinks,
      websiteSettings: webSnap.exists() ? { id: webSnap.id, ...webSnap.data() } : null,
      notificationSettings: notifSetSnap.exists()
        ? { id: notifSetSnap.id, ...notifSetSnap.data() }
        : null,
      governmentSources,
    },
  };
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i;

export async function uploadThumbnailFile(
  file: File,
  options?: {
    onProgress?: (percent: number) => void;
    folder?: 'thumbnails' | 'logos';
  }
): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('इमेज अपलोड करने के लिए कृपया Google / Admin सत्र से लॉगिन करें।');
  }

  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(mime) || !ALLOWED_IMAGE_EXT_RE.test(file.name)) {
    throw new Error('केवल JPG, JPEG, PNG या WebP इमेज फ़ाइल ही अपलोड की जा सकती है।');
  }

  const maxBytes = 5 * 1024 * 1024;
  if (file.size <= 0 || file.size > maxBytes) {
    throw new Error('इमेज फ़ाइल का आकार 0 KB से अधिक और अधिकतम 5 MB होना चाहिए।');
  }

  const folder = options?.folder || 'thumbnails';
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  const storageRef = ref(storage, `${folder}/${Date.now()}_${safeName}`);

  return new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: mime,
      cacheControl: 'public, max-age=31536000',
    });

    const timeoutHandle = setTimeout(() => {
      try {
        task.cancel();
      } catch {
        // ignore cancel error
      }
      reject(
        new Error(
          'Firebase Storage अपलोड समय सीमा समाप्त हो गई। कृपया Firebase Console में Storage CORS जांचें या सीधे Image URL पेस्ट करें।'
        )
      );
    }, 25000);

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.totalBytes > 0) {
          const pct = Math.min(100, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          options?.onProgress?.(pct);
        }
      },
      (err) => {
        clearTimeout(timeoutHandle);
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('storage/unauthorized') || msg.includes('storage/unauthenticated')) {
          reject(
            new Error(
              'Firebase Storage अनुमति अस्वीकृत (Unauthorized)। कृपया Storage Rules जांचें या सीधे Thumbnail Image URL पेस्ट करें।'
            )
          );
          return;
        }
        if (msg.includes('storage/canceled')) {
          reject(new Error('इमेज अपलोड रद्द कर दिया गया या समय समाप्त हो गया।'));
          return;
        }
        reject(err instanceof Error ? err : new Error(msg));
      },
      async () => {
        clearTimeout(timeoutHandle);
        try {
          options?.onProgress?.(100);
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      }
    );
  });
}
