import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Security Rules Structural & Hardened Invariant Verification Test
 * Verifies every hardened rule invariant in firestore.rules including:
 * auth-provider binding, guest restrictions, cross-document server verification checks,
 * 4-branch playerPrivate economy locks, milestone claim cross-validation, and username protections.
 */
const rulesText = fs.readFileSync('firestore.rules', 'utf8');

const requiredAssertions: Array<[string, RegExp]> = [
  ['Global default-deny safety net', /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/],
  ['Path variable hardening helper isValidId', /function isValidId\(id\)/],
  ['Auth provider binding helper expectedAuthProvider', /function expectedAuthProvider\(\)/],
  ['Guest identity check helper isGuestAuth', /function isGuestAuth\(\)/],
  ['Reserved username blocking (admin/moderator/gamemaster)', /!key\.matches\('\.\*\(admin\|moderator\|gamemaster\|officialstaff\)\.\*'\)/],
  ['Username claim lowercase binding to doc key', /data\.displayName\.lower\(\) == nameLower/],
  ['Player public blueprint validation with authProvider binding', /data\.authProvider == expectedAuthProvider\(\)/],
  ['Zero shadow fields via hasOnly on PlayerPublic', /data\.keys\(\)\.hasOnly\(/],
  ['Create counters locked to zero on players/{playerId}', /incoming\(\)\.totalScore == 0[\s\S]*incoming\(\)\.highestStageCompleted == 0/],
  ['Action A profile edit excludes score fields', /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\[\s*'displayName'/],
  ['Action B verified run requires new stageSubmissions atomic batch', /existsAfter\(\/databases\/\$\(database\)\/documents\/stageSubmissions\/\$\(incoming\(\)\.lastSubmissionId\)\)/],
  ['Action B cross-validates player counters against stageSubmissions doc', /function isValidRunBatchOnPlayer\(playerId\)/],
  ['Monotonic score & bounded delta guard', /\(incoming\(\)\.totalScore - existing\(\)\.totalScore\) <= 60000/],
  ['Guest progression & score caps in Firestore rules', /!isGuestAuth\(\) \|\| \(incoming\(\)\.highestStageCompleted <= 50 && incoming\(\)\.totalScore <= 150000\)/],
  ['Earliest tie-breaker preservation on scoreAchievedAt', /incoming\(\)\.totalScore > existing\(\)\.totalScore\s*\?\s*incoming\(\)\.scoreAchievedAt == request\.time\s*:\s*incoming\(\)\.scoreAchievedAt == existing\(\)\.scoreAchievedAt/],
  ['Immutable write-once stageSubmissions (no update/delete)', /match \/stageSubmissions\/\{submissionId\}[\s\S]*allow update, delete: if false;/],
  ['40-hex server HMAC verificationDigest enforcement', /data\.verificationDigest\.matches\('\^\[a-f0-9\]\{40\}\$'\)/],
  ['StageSubmissions tight authoritative score ceiling', /data\.arrowsCleared \* 100 \* \(data\.maxCombo \+ 1\)/],
  ['PII-free players list enforces non-negative score filter', /allow list: if resource\.data\.totalScore >= 0 \|\| resource\.data\.weeklyScore >= 0 \|\| resource\.data\.monthlyScore >= 0;/],
  ['Owner-only isolation for playerPrivate', /match \/playerPrivate\/\{playerId\}\s*\{\s*allow get: if isOwner\(playerId\);\s*allow list: if false;/],
  ['playerPrivate create initializes at zeroed economy & stage 1', /incoming\(\)\.coins == 0[\s\S]*incoming\(\)\.savedBombs\.size\(\) == 0[\s\S]*incoming\(\)\.currentStageId == 1/],
  ['playerPrivate update locks coins to atomic verified run & milestone branches', /function isValidPrivateRunSync\(playerId\)[\s\S]*function isValidPrivateMilestoneSync\(playerId\)/],
  ['Username uniqueness registry blocks overwrites by non-owners', /existing\(\)\.uid == request\.auth\.uid/],
  ['Strict server timestamp checks (request.time)', /request\.time/],
  ['MilestoneClaim validation blueprint with exact code & 40-hex signature regex', /function isValidMilestoneClaim\(data\)[\s\S]*data\.serverSignature\.matches\('\^\[a-f0-9\]\{40\}\$'\)/],
  ['MilestoneClaim blocks guest accounts & cross-checks players highestStageCompleted', /!isGuestAuth\(\)[\s\S]*get\(\/databases\/\$\(database\)\/documents\/players\/\$\(request\.auth\.uid\)\)\.data\.highestStageCompleted >= incoming\(\)\.milestoneStage/],
  ['MilestoneClaim single-claim deterministic doc ID guard', /claimId == \(request\.auth\.uid \+ '_m' \+ string\(incoming\(\)\.milestoneStage\)\)/],
  ['Immutable write-once milestoneClaims collection', /match \/milestoneClaims\/\{claimId\}[\s\S]*allow update, delete: if false;/]
];

let passed = 0;
for (const [label, regex] of requiredAssertions) {
  assert.match(rulesText, regex, `Missing security rule invariant: ${label}`);
  passed++;
  console.log(`  PASS  ${label}`);
}

console.log(`\nALL ${passed} FIRESTORE SECURITY INVARIANTS VERIFIED!`);
