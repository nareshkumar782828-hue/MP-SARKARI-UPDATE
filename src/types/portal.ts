export type PostStatus = 'draft' | 'published';

export interface Post {
  id: string;
  title: string;
  slug: string;
  thumbnail?: string;
  categorySlug: string;
  categoryNameHi?: string;
  categoryNameEn?: string;
  summary?: string;
  content: string;
  importantDates?: string;
  applicationStartDate?: string;
  lastDate?: string;
  applicationFee?: string;
  ageLimit?: string;
  eligibility?: string;
  requiredDocuments?: string;
  selectionProcess?: string;
  officialWebsiteLink?: string;
  notificationPdfLink?: string;
  applyOnlineLink?: string;
  youtubeUrl?: string;
  seoTitle?: string;
  seoDescription?: string;
  keywords?: string;
  status: PostStatus;
  isBreaking?: boolean;
  isFeatured?: boolean;
  viewCount?: number;
  postType?: string;
  minimumQualification?: string;
  departmentName?: string;
  totalPosts?: string;
  schemeName?: string;
  applicationStatus?: 'Open' | 'Close' | '';
  salary?: string;
  sourceUrl?: string;
  publishedDateLabel?: string;
  authorId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  nameEn: string;
  nameHi: string;
  slug: string;
  descriptionHi?: string;
  order: number;
  isActive: boolean;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ImportantLink {
  id: string;
  titleHi: string;
  titleEn: string;
  url: string;
  group: 'MP' | 'CENTRAL';
  descriptionHi?: string;
  order: number;
  isActive: boolean;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  title: string;
  department: string;
  sourceName?: string;
  sourceUrl: string;
  officialLink?: string;
  categorySlug?: string;
  summary?: string;
  detectedAt?: string;
  verificationStatus: 'verified_rss' | 'verified_http' | 'manual';
  reviewStatus: 'pending' | 'approved' | 'rejected' | 'published';
  isRead: boolean;
  emailSent?: boolean;
  pushSent?: boolean;
  publishedPostId?: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationSource {
  id: string;
  name: string;
  department: string;
  url: string;
  feedUrl?: string;
  sourceType: 'rss' | 'api' | 'manual';
  categorySlug?: string;
  isEnabled: boolean;
  lastCheckedAt?: string;
  lastStatus?: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName?: string;
  role: 'admin' | 'superadmin';
  isActive: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WebsiteSetting {
  id: string;
  siteName: string;
  taglineHi: string;
  logoUrl?: string;
  descriptionHi?: string;
  contactEmail?: string;
  contactPhone?: string;
  contactAddress?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  youtubeChannelUrl?: string;
  telegramUrl?: string;
  whatsappChannelUrl?: string;
  facebookUrl?: string;
  xUrl?: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface DailyTraffic {
  id: string;
  dateKey: string;
  views: number;
  visitors: number;
  postViews: number;
  updatedAt?: unknown;
}

export interface AdminNotificationSetting {
  id: string;
  enableAdminPanelAlerts: boolean;
  enableGmailAlerts: boolean;
  enableBrowserPush: boolean;
  alertRecipientEmail?: string;
  enabledCategorySlugs?: string[];
  updatedBy: string;
  updatedAt?: unknown;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'reviewed';
  createdAt?: unknown;
}

export type GovLevel = 'Central' | 'State';
export type GovSourceType = 'rss' | 'api' | 'sitemap' | 'html' | 'manual';
export type SourceConnectionStatus =
  | 'connected'
  | 'blocked'
  | 'failed'
  | 'unsupported'
  | 'needs_config'
  | 'error'
  | 'manual'
  | 'pending';
export type GovNotificationStatus = 'new' | 'reviewed' | 'approved' | 'rejected' | 'published';

export interface GovernmentSource {
  id: string;
  departmentName: string;
  govLevel: GovLevel;
  state: string;
  category: string;
  officialUrl: string;
  rssFeedUrl?: string;
  apiEndpoint?: string;
  sourceType: GovSourceType;
  isEnabled: boolean;
  lastCheckedAt?: string;
  connectionStatus: SourceConnectionStatus;
  lastSuccessfulFetch?: string;
  errorMessage?: string;
  failureCount?: number;
  lastItemsFound?: number;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GovernmentNotification {
  id: string;
  uniqueId: string;
  title: string;
  description?: string;
  department: string;
  category: string;
  govLevel: GovLevel;
  state: string;
  sourceId?: string;
  sourceUrl: string;
  pdfUrl?: string;
  applyUrl?: string;
  importantDates?: string;
  publishDate?: string;
  detectedAt?: string;
  verificationMethod?: GovSourceType;
  status: GovNotificationStatus;
  reviewedBy?: string;
  createdPostId?: string;
  emailSent: boolean;
  pushSent: boolean;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationLog {
  id: string;
  sourceId: string;
  sourceName: string;
  status: 'success' | 'blocked' | 'error' | 'unsupported' | 'needs_config' | 'manual';
  itemsFound: number;
  newItemsAdded: number;
  duplicatesSkipped: number;
  errorMessage?: string;
  durationMs?: number;
  checkedAt: string;
  triggeredBy?: string;
  createdAt?: unknown;
}

export interface NotificationSetting {
  id: string;
  autoCheckEnabled: boolean;
  checkIntervalMinutes: number;
  gmailAlertsEnabled: boolean;
  gmailRecipient?: string;
  dailySummaryEnabled?: boolean;
  errorAlertsEnabled?: boolean;
  browserPushEnabled: boolean;
  enabledCategories?: string[];
  enabledStates?: string[];
  updatedBy: string;
  updatedAt?: unknown;
}

export interface EmailLog {
  id: string;
  notificationId?: string;
  recipient: string;
  subject: string;
  eventType: 'alert' | 'test' | 'error_alert' | 'daily_summary';
  status: 'sent' | 'failed' | 'skipped';
  errorMessage?: string;
  sentAt: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface PushSubscription {
  id: string;
  token: string;
  deviceLabel?: string;
  browserName?: string;
  isActive: boolean;
  userId: string;
  lastVerifiedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublishedPostRef {
  id: string;
  postId: string;
  notificationId?: string;
  slug: string;
  title: string;
  categorySlug: string;
  publishedBy: string;
  publishedAt?: unknown;
}

export interface AdminAuditLog {
  id: string;
  action: string;
  targetType?: string;
  targetId?: string;
  summary?: string;
  adminUid: string;
  adminEmail: string;
  createdAt?: unknown;
}

