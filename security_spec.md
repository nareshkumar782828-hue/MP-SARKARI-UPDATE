# Security Specification: MP SARKARI UPDATE

## 1. Data Invariants
1. **Admin Authority**: Only verified administrators (`isBootstrappedAdmin()` matching BOTH `uid == '7tTSsC9Sv0fuTBiNrU905aspwhZ2'` AND verified `email == 'nareshkumar782828@gmail.com'` with `email_verified == true`, or an active verified admin document in `/admins/{uid}`) may create, update, or delete `posts`, `categories`, `importantLinks`, `notifications`, `notificationSources`, `websiteSettings`, `adminSettings`, `government_sources`, `government_notifications`, `notification_logs`, `notification_settings`, `email_logs`, `push_subscriptions`, `published_posts`, and `admin_audit_logs`.
2. **Draft Isolation**: Unauthenticated or non-admin users can only `get` or `list` `/posts/{postId}` where `resource.data.status == 'published'`. Drafts and all Notification Center collections are strictly hidden from public queries.
3. **PII & Token Isolation**: Admin recipient emails (`adminSettings`, `notification_settings`, `email_logs`), FCM push tokens (`push_subscriptions`), contact form submissions (`contactMessages`), audit trails (`admin_audit_logs`), and admin registry (`admins`) are never readable by non-admin users.
4. **Immutable Authorship, Audit Logs & Timestamps**: On creation, `authorId` / `updatedBy` / `createdBy` / `publishedBy` / `adminUid` / `userId` must equal `request.auth.uid`, and `createdAt == request.time`, `updatedAt == request.time`. Log collections (`notification_logs`, `email_logs`, `published_posts`, `admin_audit_logs`) are strictly append-only (`allow update: if false`).
5. **Path ID & Size Enforcement**: Every single-document operation validates `isValidId(docId)` (`^[a-zA-Z0-9_-]+$`, `size <= 128`), and every string/list field enforces explicit `.size()` bounds matching `firebase-blueprint.json`.
6. **Bounded Public View Counter**: Visitors reading a `published` post on `/posts/{postId}` may only increment `viewCount` by `+1` (`affectedKeys().hasOnly(['viewCount'])` and `incoming().viewCount == existing().viewCount + 1` or `1` when unset), with full `isValidPost(incoming())` schema enforcement and zero permission to alter any other field or draft posts.
7. **Bounded Daily Traffic Analytics**: Public page visits can record `+1` view (and `+0` or `+1` visitor/postViews) in `/daily_traffic/{dateKey}` (`YYYY-MM-DD` validated) with `updatedAt == request.time`, while `get`/`list` reads on `/daily_traffic` remain strictly admin-only.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Post Creation**: `create /posts/fake-1` without `request.auth` -> DENIED.
2. **Non-Admin Post Creation**: `create /posts/fake-2` signed in as non-admin user -> DENIED.
3. **Unverified or Mismatched-UID Admin Email Spoof**: `create /posts/fake-3` with `email == 'nareshkumar782828@gmail.com'` and either `email_verified == false` or `uid != '7tTSsC9Sv0fuTBiNrU905aspwhZ2'` -> DENIED.
4. **Public Reading Draft Post**: `get /posts/draft-1` where `status == 'draft'` by unauthenticated client -> DENIED.
5. **Public Listing All Posts Without Status Filter**: `list /posts` without `where('status', '==', 'published')` -> DENIED.
6. **Shadow Field Injection on Post**: Admin creates post with extra ghost field `isVerifiedByGov: true` -> DENIED (`hasOnly` check).
7. **Self-Privilege Escalation**: Non-admin user writes `/admins/{uid}` with `role: 'superadmin'` -> DENIED.
8. **Resource Poisoning via Oversized ID**: `create /posts/<200-char-id>` -> DENIED (`isValidId`).
9. **Resource Poisoning via Oversized Content**: `create /posts/p1` with `content` > 50,000 chars -> DENIED.
10. **PII Leak on Contact Messages**: Unauthenticated or non-admin `get` or `list` on `/contactMessages` -> DENIED.
11. **Contact Message Status Spoofing**: Public submits `/contactMessages/m1` with `status: 'reviewed'` -> DENIED (`status == 'new'`).
12. **Timestamp Tampering**: Admin creates post with `createdAt` forged to past year instead of `request.time` -> DENIED.
