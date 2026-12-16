# VSM FACE FLYER — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Integrity**: Every document in `players/{uid}` and `leaderboard/{uid}` must have `uid == request.auth.uid` on player writes and match the document ID `{uid}`. Every document in `scores/{scoreId}` must have `uid == request.auth.uid`.
2. **Monotonic High Scores**: A player's `bestScore` in `players/{uid}` and `leaderboard/{uid}` may never decrease during a player update (`incoming().bestScore >= existing().bestScore`).
3. **Immutable Score Ledger**: `scores/{scoreId}` records can only be created once with a valid server-issued `sessionToken` and plausible `score`/`durationSeconds` ratio; updates and deletes are strictly forbidden.
4. **Public vs Private Isolation**: `leaderboard/{uid}` contains zero PII (only `displayName`, `photoURL`, `bestScore`, `countryCode`, `bestDifficulty`, `bestMode`, `isPublic: true`) and enforces `existing().isPublic == true` on `allow list`. `players/{uid}` restricts `get` to owner or verified admin and `list` exclusively to verified admins.
5. **Verified Admin Moderation**: Admin access requires either an entry in `admins/{uid}` or the bootstrapped admin email with `request.auth.token.email_verified == true`. Non-admins can never set `isModerated: true` or modify another player's document.
6. **Strict Schema & Bounds**: Every string field enforces `.size()`, every array enforces `.size() <= 4` and element type checks, every document ID matches `^[a-zA-Z0-9_\\-]+$`, and all timestamps strictly equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-user leaderboard hijack**: User B attempts `update` on `/leaderboard/userA` with `bestScore: 9999`.
2. **Score decrease manipulation**: User A attempts `update` on `/leaderboard/userA` lowering `bestScore` from `50` to `5`.
3. **Shadow field injection**: User A attempts `create` on `/players/userA` with an extra ghost field `isAdmin: true`.
4. **Self-moderation tamper**: User A attempts `create` on `/players/userA` with `isModerated: true`.
5. **Impossible score spike**: User A attempts `create` on `/scores/run_1` with `score: 5000, durationSeconds: 1`.
6. **Score ledger tampering**: User A attempts `update` or `delete` on `/scores/run_1`.
7. **Timestamp forgery**: User A attempts `create` on `/players/userA` with client-supplied `createdAt` instead of `request.time`.
8. **ID poisoning (1.5KB doc ID)**: User A attempts `create` on `/scores/<1500-char-id>`.
9. **Value poisoning on photoURL**: User A sends a `photoURL` of 10,000 characters or `javascript:alert(1)`.
10. **PII / player list scraping**: Non-admin signed-in User A attempts `list` on `/players`.
11. **Unverified admin email spoof**: Attacker with `email: 'anandhuu0414@gmail.com'` and `email_verified: false` attempts `update` on `/siteConfig/branding`.
12. **Unbounded array overflow**: User A attempts `update` on `/players/userA` with `unlockedLevels` containing 20 strings.
