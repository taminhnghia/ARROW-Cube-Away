# Arrow Puzzle 3D — Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner-Isolated Cloud Saves (`/users/{userId}`)**: A user profile can only be read, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`. No `list` queries are permitted on `/users`.
2. **PII-Free Public Leaderboard (`/leaderboard/{userId}`)**: Leaderboard documents contain zero PII (no emails, phones, addresses). Only authenticated users can read entries where `isPublic == true`, and only the owner (`uid == request.auth.uid`) can write their own record.
3. **PvP Match Integrity (`/matches/{matchId}`)**:
   - Only a verified user can create a match with `hostId == request.auth.uid`, `status == 'waiting'`, `guestId == ''`, and `winnerId == ''`.
   - Terminal State Lock: Once `status == 'finished'`, no further updates are permitted.
   - Tiered Action Updates: Guests can only join `waiting` rooms (cannot overwrite `hostId` or `seed`). During `playing`, the host can only update `hostProgress`/`hostScore`/`status`/`winnerId`, and the guest can only update `guestProgress`/`guestScore`/`status`/`winnerId`.
4. **Temporal & Volumetric Integrity**: All `createdAt`/`updatedAt` timestamps must match `request.time`. All strings and arrays have strict `.size()` bounds. All document IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow Field Injection on `/users/{uid}`**: Adding `isAdmin: true` to a user profile create/update payload.
2. **Identity Spoofing on `/users/{uid}`**: Creating `/users/victim_uid` while signed in as `attacker_uid`.
3. **PII / Cross-User Read on `/users/{uid}`**: Reading `/users/victim_uid` as another signed-in user.
4. **Blanket User Scraping**: Listing `/users` collection as any signed-in user.
5. **Unverified Email Write**: Writing to `/users/{uid}` when `request.auth.token.email_verified == false`.
6. **Fake Client Timestamp**: Sending a backdated `createdAt` or `updatedAt` != `request.time`.
7. **Immutable Field Tampering**: Changing `uid` or `createdAt` during an update on `/users/{uid}`.
8. **ID Poisoning**: Creating a `/matches/{matchId}` with a 200-character or special-character document ID.
9. **Resource Exhaustion / Value Poisoning**: Sending a 500-character `displayName` or 100-item `friendIds` array.
10. **PvP Host Hijacking**: Guest updating `hostProgress`, `seed`, or `hostId` during an active match.
11. **PvP State Shortcutting**: Creating a match directly with `status: 'finished'` and `winnerId: attacker_uid`.
12. **Terminal State Mutation**: Modifying `winnerId` or `hostScore` after `status == 'finished'`.
