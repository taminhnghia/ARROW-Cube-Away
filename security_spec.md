# Arrow Puzzle 3D — Security Specification (Phase 0: User Management & Admin CMS)

## 1. Data Invariants
1. **Zero-Trust RBAC (`isAdmin()`)**:
   - Bootstrapped Super Admin is verified strictly via `request.auth != null && request.auth.token.email_verified == true && request.auth.token.email == 'taminhnghia.com@gmail.com'`.
   - Delegated Admins are verified via `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` combined with `email_verified == true`.
   - Client claims are NEVER trusted. Regular users can NEVER self-assign `role`, `accountStatus`, `banReason`, or `adminNote`.
2. **Owner-Isolated & Admin-Managed Users (`/users/{userId}`)**:
   - A regular verified user can only `get`, `create`, `update`, and `delete` their own `/users/{userId}` document, and can NEVER set or mutate admin-only fields (`role`, `accountStatus`, `banReason`, `adminNote`).
   - Verified Admins can `get`, `list`, `update`, and `delete` user profiles to support User Management (gifting currency/power-ups, banning/unbanning, moderating roles).
3. **Delegated Admin Registry (`/admins/{adminUid}`)**:
   - A user can `get` only their own `/admins/{uid}` doc (to verify admin role on sign-in); only verified Admins can `list`, `create`, `update`, or `delete` admin grants.
4. **PII-Free Public Leaderboard (`/leaderboard/{userId}`)**:
   - Zero PII stored. Authenticated users can read entries where `isPublic == true`. Owners can update their own entry; Admins can moderate/delete any entry.
5. **Live Admin CMS Config (`/cms_config/{configId}`)**:
   - Publicly readable when `isPublic == true` (so even guests/unauthenticated players receive maintenance & event notices); writable strictly by verified Admins.
6. **CMS Announcements & Gifts (`/cms_announcements/{postId}`) & Featured 3D Cubes (`/cms_levels/{levelId}`)**:
   - Published items (`isPublished == true`) are readable by players; unpublished drafts and all mutations (`create`, `update`, `delete`) are restricted strictly to verified Admins.
7. **PvP Match Integrity (`/matches/{matchId}`)**:
   - Terminal State Lock (`status == 'finished'`) prevents player tampering, with an explicit `isAdmin()` escape hatch so Admins can moderate or close stuck rooms.
8. **Temporal & Volumetric Integrity**:
   - Every `createdAt` / `updatedAt` timestamp must equal `request.time`.
   - Every string has strict `.size()` bounds; every array has `.size() <= MAX` bounds; every single-doc path variable is validated by `isValidId()`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Admin Escalation on `/users/{uid}` Create**: Regular user creating `/users/{uid}` with `role: 'admin'` or `accountStatus: 'active'` shadow admin fields.
2. **Self-Admin Escalation on `/users/{uid}` Update**: Regular user updating their own `role` to `'admin'` or clearing `accountStatus: 'banned'`.
3. **Unauthorized Admin Registry Write**: Non-admin attempting to create `/admins/{attackerUid}` to grant themselves Admin privileges.
4. **Email Spoofing Attack**: Unverified account (`email_verified: false`) matching admin email attempting to read `/users` or write `/cms_config/global`.
5. **Cross-User PII / Profile Read**: Non-admin user reading `/users/victim_uid` or listing `/users`.
6. **Unauthorized CMS Config Hijack**: Non-admin toggling `maintenanceMode: true` or setting `coinRewardMultiplier: 5` on `/cms_config/global`.
7. **Unauthorized CMS Announcement Injection**: Non-admin publishing a fake `giftCoins: 50000` announcement in `/cms_announcements/fake_gift`.
8. **Draft CMS Leak**: Non-admin attempting to read an unpublished draft (`isPublished: false`) in `/cms_announcements/{id}` or `/cms_levels/{id}`.
9. **Fake Client Timestamp**: Admin or user submitting `updatedAt` != `request.time`.
10. **ID Poisoning**: Creating `/cms_announcements/../../hack` or a 200-char document ID.
11. **Value Poisoning / Resource Exhaustion**: Writing a 5,000-character `body` or `coinRewardMultiplier: 999` (above max 5) to `/cms_config/global`.
12. **PvP Terminal State Mutation**: Non-admin player modifying `winnerId` after `status == 'finished'`.
