import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Security Rules Structural & Dirty-Dozen Invariant Verification Test
 * Verifies every hardened rule invariant from security_spec.md exists in firestore.rules
 * alongside anti-cheat verification helpers.
 */
const rulesText = fs.readFileSync('firestore.rules', 'utf8');

const requiredAssertions: Array<[string, RegExp]> = [
  ['Global default-deny safety net', /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/],
  ['Path variable hardening helper isValidId', /function isValidId\(id\)/],
  ['Player public blueprint validation', /function isValidPlayerPublic\(data\)/],
  ['Zero shadow fields via hasOnly on PlayerPublic', /data\.keys\(\)\.hasOnly\(/],
  ['Create score locked to 0 (prevents create inflation)', /incoming\(\)\.totalScore == 0/],
  ['Action A profile edit excludes score fields', /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\[\s*'displayName'/],
  ['Action B verified run requires new stageSubmissions atomic batch', /existsAfter\(\/databases\/\$\(database\)\/documents\/stageSubmissions\/\$\(incoming\(\)\.lastSubmissionId\)\)/],
  ['Monotonic score & bounded delta guard', /\(incoming\(\)\.totalScore - existing\(\)\.totalScore\) <= 60000/],
  ['Earliest tie-breaker preservation on scoreAchievedAt', /incoming\(\)\.totalScore > existing\(\)\.totalScore\s*\?\s*incoming\(\)\.scoreAchievedAt == request\.time\s*:\s*incoming\(\)\.scoreAchievedAt == existing\(\)\.scoreAchievedAt/],
  ['Immutable write-once stageSubmissions (no update/delete)', /allow update, delete: if false;/],
  ['Stage score upper bound math ceiling', /data\.score <= data\.totalArrows \* 1600 \+ 8000/],
  ['PII-free players list enforces non-negative score filter', /allow list: if resource\.data\.totalScore >= 0 \|\| resource\.data\.weeklyScore >= 0 \|\| resource\.data\.monthlyScore >= 0;/],
  ['Owner-only isolation for playerPrivate', /match \/playerPrivate\/\{playerId\}\s*\{\s*allow get: if isOwner\(playerId\);\s*allow list: if false;/],
  ['Username uniqueness registry blocks overwrites by non-owners', /existing\(\)\.uid == request\.auth\.uid/],
  ['Strict server timestamp checks (request.time)', /request\.time/],
  ['MilestoneClaim validation blueprint', /function isValidMilestoneClaim\(data\)/],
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
