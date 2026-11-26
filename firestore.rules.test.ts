/**
 * Arrow Puzzle 3D — Security Rules TDD Specification (Phase 0 & Phase 5)
 * Verifies all "Dirty Dozen" adversarial payloads against firestore.rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: { uid: string; email?: string; email_verified: boolean };
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Admin Escalation on /users/{uid} Create',
    collection: 'users/attacker_1',
    operation: 'create',
    actor: { uid: 'attacker_1', email: 'a@example.com', email_verified: true },
    payload: { uid: 'attacker_1', displayName: 'Hacker', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Self-Admin Escalation on /users/{uid} Update',
    collection: 'users/attacker_1',
    operation: 'update',
    actor: { uid: 'attacker_1', email: 'a@example.com', email_verified: true },
    payload: { role: 'admin', accountStatus: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unauthorized /admins/{uid} Registry Write',
    collection: 'admins/attacker_1',
    operation: 'create',
    actor: { uid: 'attacker_1', email: 'a@example.com', email_verified: true },
    payload: { uid: 'attacker_1', displayName: 'Fake Admin', role: 'admin', grantedBy: 'attacker_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Spoofing Bootstrap Admin',
    collection: 'cms_config/global',
    operation: 'update',
    actor: { uid: 'spoof_1', email: 'taminhnghia.com@gmail.com', email_verified: false },
    payload: { maintenanceMode: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Cross-User Private Profile Read & List Scraping',
    collection: 'users',
    operation: 'list',
    actor: { uid: 'player_2', email: 'p2@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Unauthorized CMS Global Config Hijack',
    collection: 'cms_config/global',
    operation: 'update',
    actor: { uid: 'player_2', email: 'p2@example.com', email_verified: true },
    payload: { coinRewardMultiplier: 5, bannerEnabled: true, bannerText: 'Hacked' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unauthorized CMS Gift Announcement Injection',
    collection: 'cms_announcements/fake_gift',
    operation: 'create',
    actor: { uid: 'player_2', email: 'p2@example.com', email_verified: true },
    payload: { postId: 'fake_gift', title: 'Free Coins', body: 'Hack', giftCoins: 50000, isPublished: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Unpublished CMS Draft Leak to Non-Admin',
    collection: 'cms_announcements/draft_event_1',
    operation: 'get',
    actor: { uid: 'player_2', email: 'p2@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Fake Client Timestamp on Update',
    collection: 'cms_config/global',
    operation: 'update',
    actor: { uid: 'admin_1', email: 'taminhnghia.com@gmail.com', email_verified: true },
    payload: { coinRewardMultiplier: 2, updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'ID Poisoning on CMS Collection',
    collection: 'cms_levels/../../invalid$id!',
    operation: 'create',
    actor: { uid: 'admin_1', email: 'taminhnghia.com@gmail.com', email_verified: true },
    payload: { levelId: '../../invalid$id!', name: 'Bad' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning / Volumetric Overflow on CMS Config',
    collection: 'cms_config/global',
    operation: 'update',
    actor: { uid: 'admin_1', email: 'taminhnghia.com@gmail.com', email_verified: true },
    payload: { coinRewardMultiplier: 999, bannerText: 'x'.repeat(2000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'PvP Terminal State Mutation by Non-Admin',
    collection: 'matches/ROOM99',
    operation: 'update',
    actor: { uid: 'player_2', email: 'p2@example.com', email_verified: true },
    payload: { winnerId: 'player_2', status: 'finished' },
    expected: 'PERMISSION_DENIED',
  },
];
