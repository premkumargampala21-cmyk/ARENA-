import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('firestore.rules includes default-deny global safety net and rules_version 2', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('firestore.rules enforces all 5 collections from firebase-blueprint.json', () => {
  for (const col of ['players', 'scores', 'leaderboard', 'admins', 'siteConfig']) {
    assert.match(rulesText, new RegExp(`match /${col}/`));
  }
});

test('firestore.rules blocks Dirty Dozen attack vectors', () => {
  // 1 & 2: Owner checks & monotonic bestScore (cannot decrease)
  assert.match(rulesText, /incoming\(\)\.bestScore >= existing\(\)\.bestScore/);
  // 3: Strict keys hasAll + hasOnly preventing shadow fields
  assert.match(rulesText, /data\.keys\(\)\.hasOnly\(\[/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(\[/);
  // 4: Self-moderation blocked on create
  assert.match(rulesText, /incoming\(\)\.isModerated == false/);
  // 5: Impossible score plausibility check
  assert.match(rulesText, /data\.score <= data\.durationSeconds \* 4 \+ 25/);
  // 6: Immutable score ledger
  assert.match(rulesText, /allow update, delete: if false;/);
  // 7: Server timestamp enforcement
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);
  // 8: Path ID poisoning guard
  assert.match(rulesText, /function isValidId\(id\)/);
  // 9: Safe HTTPS-only URL guard (blocks javascript: and data:)
  assert.match(rulesText, /url\.matches\('\^https:\/\/\.\*\$'\)/);
  // 10: Admin-only player listing
  assert.match(rulesText, /allow list: if isAdmin\(\);/);
  // 11: Email verified guard on admin email
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  // 12: Bounded array length guard
  assert.match(rulesText, /arr\.size\(\) <= 4/);
});
