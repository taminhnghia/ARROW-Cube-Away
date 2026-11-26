/**
 * Phase 0 Security Specification Test Suite (Dirty Dozen Payloads)
 * Verifies every adversarial payload against Arrow Puzzle 3D Firestore Rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
  reason: string;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on UserProfile',
    collection: '/users/userA',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userA', isAdmin: true },
    reason: 'Blocked by isValidUserProfile data.keys().hasOnly(...) allowlist.',
  },
  {
    id: 2,
    name: 'Identity Spoofing on UserProfile',
    collection: '/users/userB',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userB' },
    reason: 'Blocked by isOwner(userId) and data.uid == request.auth.uid.',
  },
  {
    id: 3,
    name: 'Cross-User Private Profile Read',
    collection: '/users/userB',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by isOwner(userId) on /users/{userId}.',
  },
  {
    id: 4,
    name: 'Blanket Collection List on Users',
    collection: '/users',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by allow list: if false.',
  },
  {
    id: 5,
    name: 'Unverified Email Write',
    collection: '/users/userA',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by isVerified() checking request.auth.token.email_verified == true.',
  },
  {
    id: 6,
    name: 'Client-Forged Timestamp',
    collection: '/users/userA',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    reason: 'Blocked by incoming().createdAt == request.time.',
  },
  {
    id: 7,
    name: 'Immutable Field Tampering',
    collection: '/users/userA',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'userB' },
    reason: 'Blocked by incoming().uid == existing().uid and affectedKeys().hasOnly().',
  },
  {
    id: 8,
    name: 'Document ID Poisoning',
    collection: '/matches/../../evil$$id',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by isValidId(matchId) regex and size check.',
  },
  {
    id: 9,
    name: 'Resource Exhaustion via Oversized String / Array',
    collection: '/users/userA',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { displayName: 'A'.repeat(500) },
    reason: 'Blocked by isValidString(data.displayName, 1, 40).',
  },
  {
    id: 10,
    name: 'PvP Host Hijacking by Guest',
    collection: '/matches/ROOM01',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { hostProgress: 0, seed: 999 },
    reason: 'Blocked by Action 3 affectedKeys().hasOnly([guestProgress, guestScore, status, winnerId, updatedAt]).',
  },
  {
    id: 11,
    name: 'PvP State Shortcutting on Create',
    collection: '/matches/ROOM02',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { status: 'finished', winnerId: 'userA' },
    reason: 'Blocked by incoming().status == waiting and incoming().winnerId == empty string on create.',
  },
  {
    id: 12,
    name: 'Terminal State Mutation on Finished Match',
    collection: '/matches/ROOM01',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { winnerId: 'userB' },
    reason: 'Blocked by existing().status != finished terminal lock.',
  },
];
