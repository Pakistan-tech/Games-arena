# Snakes Puzzle Security Specification

## 1. Data Invariants
1. **Identity Separation**: Every player has an immutable `uid` matching `request.auth.uid`. Display names (`displayName`) are mutable and mapped uniquely in `/usernames/{nameLower}` without changing `uid` or resetting scores.
2. **PII Isolation**: `/players/{playerId}` contains zero PII (no `email`, `phone`, `address`). Private emails, saved bomb payloads, and stage maps live strictly in `/playerPrivate/{playerId}`, readable and writable only by `request.auth.uid == playerId`.
3. **Anti-Cheat Verified Scoring**:
   - `/players/{playerId}` starts at `totalScore == 0`, `gamesPlayed == 0`, `gamesWon == 0`.
   - Profile edits (`displayName`, `displayNameLower`, `avatarUrl`, `bio`, `updatedAt`) are isolated into a dedicated action branch that cannot alter `totalScore`, `weeklyScore`, `monthlyScore`, `level`, or `gamesWon`.
   - Score updates require an atomic batch with a brand-new immutable `/stageSubmissions/{lastSubmissionId}` document (`existsAfter(...)`), strict `score <= totalArrows * 1600 + 8000` upper bound, `awardedDelta >= 0`, monotonic `totalScore` growth (`incoming().totalScore >= existing().totalScore`), and `gamesPlayed == existing().gamesPlayed + 1`.
4. **No Replay or Duplicate Stage Claims**: `/stageSubmissions/{submissionId}` is write-once (`allow update, delete: if false;`), so submitting the same run ID twice is rejected by Firestore.
5. **Immutable Timestamps**: `createdAt` and `updatedAt` must equal `request.time`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Create/update `/players/userA` with `request.auth == null`.
2. **Identity Spoofing**: Signed in as `userB`, create `/players/userA` or set `uid: "userA"`.
3. **Ghost Shadow Field**: Create `/players/userA` with extra undocumented field `isVerified: true` or `role: "admin"`.
4. **Score Inflation on Create**: Create `/players/userA` with `totalScore: 999999`.
5. **Direct Score Tampering During Profile Edit**: Update `/players/userA` changing `displayName` AND `totalScore` without a `stageSubmissions` write.
6. **Batch-Bypass Score Jump**: Update `/players/userA` incrementing `totalScore` by `+500000` or without `existsAfter(/stageSubmissions/...)`.
7. **Duplicate Stage Submission Replay**: Attempt `update` or duplicate `create` on `/stageSubmissions/run_123`.
8. **Out-of-Bounds Stage Score**: Create `/stageSubmissions/run_bad` with `totalArrows: 10, score: 500000` (exceeds `10 * 1600 + 8000`).
9. **PII Leak Attempt**: Signed in as `userB`, attempt `get` or `list` on `/playerPrivate/userA`.
10. **Username Hijacking**: Signed in as `userB`, overwrite `/usernames/snakeking` owned by `userA`.
11. **Oversized String / Denial of Wallet**: Update `/players/userA` with `bio` > 160 chars or `avatarUrl` > 65000 chars or malformed doc ID `../admin`.
12. **Client Timestamp Forgery**: Create `/stageSubmissions/run_time` with backdated `createdAt` != `request.time`.
