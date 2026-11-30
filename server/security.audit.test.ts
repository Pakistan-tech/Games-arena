import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import {
  type AuthenticatedFirebaseCaller,
  GUEST_MAX_TOTAL_SCORE,
  createSecurityApiRouter,
  resolveHmacSecret
} from './securityEngine.ts';

async function runAuditSuite() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-security-audit-'));
  const ledgerPath = path.join(tmpDir, 'ledger.json');
  const testSecret = crypto.randomBytes(32).toString('hex');

  const callers: Record<string, AuthenticatedFirebaseCaller> = {
    'tok-player-a': {
      uid: 'player_alice_1001',
      email: 'alice@example.com',
      emailVerified: true,
      signInProvider: 'google.com',
      isAnonymous: false
    },
    'tok-player-b': {
      uid: 'player_bob_2002',
      email: 'bob@example.com',
      emailVerified: true,
      signInProvider: 'facebook.com',
      isAnonymous: false
    },
    'tok-guest': {
      uid: 'guest_charlie_3003',
      email: '',
      emailVerified: false,
      signInProvider: 'anonymous',
      isAnonymous: true
    },
    'tok-unverified-admin': {
      uid: 'unverified_owner_4004',
      email: 'muhammad.ahsan.ext@gmail.com',
      emailVerified: false,
      signInProvider: 'google.com',
      isAnonymous: false
    },
    'tok-owner-admin': {
      uid: 'owner_admin_9999',
      email: 'muhammad.ahsan.ext@gmail.com',
      emailVerified: true,
      signInProvider: 'google.com',
      isAnonymous: false
    }
  };

  const tokenVerifier = async (token: string): Promise<AuthenticatedFirebaseCaller> => {
    const match = callers[token];
    if (!match) throw new Error('Invalid or expired Firebase ID token');
    return match;
  };

  async function listenApp() {
    const app = express();
    app.disable('x-powered-by');
    const sec = createSecurityApiRouter({
      hmacSecret: testSecret,
      ledgerPath,
      tokenVerifier,
      adminEmails: ['muhammad.ahsan.ext@gmail.com']
    });
    app.use('/api', sec.router);
    const srv = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
    });
    return { app, sec, srv };
  }

  let { sec, srv: server } = await listenApp();
  const getBaseUrl = () => {
    const addr = server.address() as { port: number };
    return `http://127.0.0.1:${addr.port}`;
  };

  async function api(
    method: string,
    route: string,
    opts?: { token?: string; body?: unknown; headers?: Record<string, string> }
  ) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(opts?.headers || {})
    };
    if (opts?.token) headers.Authorization = `Bearer ${opts.token}`;
    const resp = await fetch(`${getBaseUrl()}${route}`, {
      method,
      headers,
      body: method !== 'GET' && opts?.body !== undefined ? JSON.stringify(opts.body) : undefined
    });
    const text = await resp.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // non-json
    }
    return { status: resp.status, headers: resp.headers, json };
  }

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let checks = 0;
  const pass = (label: string) => {
    checks += 1;
    console.log(`  PASS  ${label}`);
  };

  try {
    // 1. Secret Management: Production fail-closed checks
    assert.throws(
      () => resolveHmacSecret({ nodeEnv: 'production', envSecret: '' }),
      /FATAL: SUBMISSION_HMAC_SECRET/
    );
    assert.throws(
      () =>
        resolveHmacSecret({
          nodeEnv: 'production',
          envSecret: 'snakes-puzzle-stage-verification-v1'
        }),
      /FATAL: SUBMISSION_HMAC_SECRET/
    );
    assert.throws(
      () => resolveHmacSecret({ nodeEnv: 'production', envSecret: 'replace-with-random-secret' }),
      /FATAL: SUBMISSION_HMAC_SECRET/
    );
    assert.throws(
      () => resolveHmacSecret({ nodeEnv: 'production', envSecret: 'short-secret' }),
      /FATAL: SUBMISSION_HMAC_SECRET/
    );
    const devFallback = resolveHmacSecret({ nodeEnv: 'development', envSecret: '' });
    assert.equal(devFallback.ephemeral, true);
    assert.equal(devFallback.secret.length, 64);
    pass('Production fail-closed HMAC secret enforcement (rejects missing/fallback/short secrets)');

    // 2. Security headers & health endpoint
    const health = await api('GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('x-powered-by'), null);
    assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(health.headers.get('cache-control'), 'no-store');
    pass('Health check & HTTP hardening headers (X-Powered-By disabled, nosniff, no-store)');

    // 3. Unauthenticated & forged token checks
    for (const [m, p] of [
      ['GET', '/api/auth/session-role'],
      ['POST', '/api/runs/start'],
      ['POST', '/api/submissions/verify'],
      ['POST', '/api/milestones/claim']
    ]) {
      const noAuth = await api(m, p, { body: {} });
      assert.equal(noAuth.status, 401, `${m} ${p} must return 401 without token`);
      const badAuth = await api(m, p, { token: 'forged-jwt-token', body: {} });
      assert.equal(badAuth.status, 401, `${m} ${p} must return 401 with invalid token`);
    }
    pass('All sensitive endpoints enforce 401 on missing or invalid Firebase ID tokens');

    // 4. UID Impersonation check
    const impersonate = await api('POST', '/api/submissions/verify', {
      token: 'tok-player-a',
      body: {
        uid: 'player_bob_2002',
        submissionId: 'sub_impersonate_1',
        stageId: 1
      }
    });
    assert.equal(impersonate.status, 403);
    pass('UID impersonation rejected with 403 when body.uid !== authenticated caller uid');

    // 5. Untrusted CORS Origin & Oversized Payload
    const evilOrigin = await api('GET', '/api/health', {
      headers: { Origin: 'https://evil-attacker.example' }
    });
    assert.equal(evilOrigin.status, 403);
    const allowedOrigin = await api('GET', '/api/health', {
      headers: { Origin: 'https://myapp-test.run.app' }
    });
    assert.equal(allowedOrigin.status, 200);
    assert.equal(allowedOrigin.headers.get('access-control-allow-origin'), 'https://myapp-test.run.app');

    const bigPayloadResp = await fetch(`${getBaseUrl()}/api/submissions/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer tok-player-a'
      },
      body: JSON.stringify({ pad: 'A'.repeat(24 * 1024) })
    });
    assert.equal(bigPayloadResp.status, 413);
    pass('Strict CORS origin filtering (403) and 16KB body limit (413)');

    // 6. Stage start progression lock & tampered run tokens
    const skipStage = await api('POST', '/api/runs/start', {
      token: 'tok-player-a',
      body: { mode: 'stage', stageId: 100, expectedArrows: 10 }
    });
    assert.equal(skipStage.status, 403);

    const noTokenVerify = await api('POST', '/api/submissions/verify', {
      token: 'tok-player-a',
      body: {
        submissionId: 'sub_no_token_1',
        mode: 'stage',
        stageId: 1,
        won: true,
        score: 500,
        stars: 3,
        timeSec: 5,
        mistakes: 0,
        arrowsCleared: 5,
        totalArrows: 5,
        maxCombo: 2
      }
    });
    assert.equal(noTokenVerify.status, 403);

    const start1 = await api('POST', '/api/runs/start', {
      token: 'tok-player-a',
      body: { mode: 'stage', stageId: 1, expectedArrows: 6 }
    });
    assert.equal(start1.status, 200);
    const runToken1 = String(start1.json.runToken);

    // Cross-user runToken theft attempt (Bob tries Alice's runToken)
    const stolenToken = await api('POST', '/api/submissions/verify', {
      token: 'tok-player-b',
      body: {
        runToken: runToken1,
        submissionId: 'sub_stolen_1',
        mode: 'stage',
        stageId: 1,
        won: true,
        score: 900,
        stars: 3,
        timeSec: 2,
        mistakes: 0,
        arrowsCleared: 6,
        totalArrows: 6,
        maxCombo: 2
      }
    });
    assert.equal(stolenToken.status, 403);
    pass('Stage progression lock, missing runToken rejection, and cross-user runToken theft blocked (403)');

    // 7. Score inflation, fake arrows, speed-hack, and valid verification
    await sleep(650); // exceed minimum server wall-clock elapsed (0.48s)
    const inflatedScore = await api('POST', '/api/submissions/verify', {
      token: 'tok-player-a',
      body: {
        runToken: runToken1,
        submissionId: 'sub_inflated_1',
        mode: 'stage',
        stageId: 1,
        won: true,
        score: 50000,
        stars: 3,
        timeSec: 1.5,
        mistakes: 0,
        arrowsCleared: 6,
        totalArrows: 6,
        maxCombo: 3
      }
    });
    assert.equal(inflatedScore.status, 400);

    const mismatchArrows = await api('POST', '/api/submissions/verify', {
      token: 'tok-player-a',
      body: {
        runToken: runToken1,
        submissionId: 'sub_bad_arrows_1',
        mode: 'stage',
        stageId: 1,
        won: true,
        score: 1200,
        stars: 3,
        timeSec: 1.5,
        mistakes: 0,
        arrowsCleared: 6,
        totalArrows: 50,
        maxCombo: 3
      }
    });
    assert.equal(mismatchArrows.status, 400);

    // Speed hack attempt (claiming 0.2s on 6 snakes -> < 0.72s)
    const speedHack = await api('POST', '/api/submissions/verify', {
      token: 'tok-player-a',
      body: {
        runToken: runToken1,
        submissionId: 'sub_speed_1',
        mode: 'stage',
        stageId: 1,
        won: true,
        score: 1200,
        stars: 3,
        timeSec: 0.2,
        mistakes: 0,
        arrowsCleared: 6,
        totalArrows: 6,
        maxCombo: 3
      }
    });
    assert.equal(speedHack.status, 400);

    // Valid win on Stage 1
    const validWin = await api('POST', '/api/submissions/verify', {
      token: 'tok-player-a',
      body: {
        runToken: runToken1,
        submissionId: 'sub_alice_stg1',
        mode: 'stage',
        stageId: 1,
        won: true,
        score: 2100,
        stars: 3,
        timeSec: 1.0,
        mistakes: 0,
        arrowsCleared: 6,
        totalArrows: 6,
        maxCombo: 3,
        bombsCollectedDelta: 0,
        bombsUsedDelta: 0,
        coinsEarnedInRun: 15
      }
    });
    assert.equal(validWin.status, 200);
    assert.equal(validWin.json.verified, true);
    assert.equal(validWin.json.awardedDelta, 2100);
    assert.equal(validWin.json.highestVerifiedStage, 1);
    assert.match(String(validWin.json.verificationDigest), /^[a-f0-9]{40}$/);

    // Same runToken reuse attempt (even with new submissionId) -> 409
    const reuseToken = await api('POST', '/api/submissions/verify', {
      token: 'tok-player-a',
      body: {
        runToken: runToken1,
        submissionId: 'sub_alice_stg1_reuse',
        mode: 'stage',
        stageId: 1,
        won: true,
        score: 2100,
        stars: 3,
        timeSec: 1.0,
        mistakes: 0,
        arrowsCleared: 6,
        totalArrows: 6,
        maxCombo: 3
      }
    });
    assert.equal(reuseToken.status, 409);
    pass('Score inflation, puzzle-size tampering, speed hacks blocked (400); runToken single-use enforced (409)');

    // 8. Persistent Replay Protection Across Server Restart
    await new Promise<void>((resolve) => server.close(() => resolve()));
    ({ sec, srv: server } = await listenApp());

    const start2 = await api('POST', '/api/runs/start', {
      token: 'tok-player-a',
      body: { mode: 'stage', stageId: 2, expectedArrows: 6 }
    });
    assert.equal(start2.status, 200);

    const replayAfterRestart = await api('POST', '/api/submissions/verify', {
      token: 'tok-player-a',
      body: {
        runToken: start2.json.runToken,
        submissionId: 'sub_alice_stg1', // Already used BEFORE restart!
        mode: 'stage',
        stageId: 2,
        won: true,
        score: 2100,
        stars: 3,
        timeSec: 1.0,
        mistakes: 0,
        arrowsCleared: 6,
        totalArrows: 6,
        maxCombo: 3
      }
    });
    assert.equal(replayAfterRestart.status, 409);

    const roleAfterRestart = await api('GET', '/api/auth/session-role', {
      token: 'tok-player-a'
    });
    assert.equal(roleAfterRestart.json.highestVerifiedStage, 1);
    pass('Durable replay protection & verified progression survive full server restart (409)');

    // 9. Fake Milestone Claim & Guest Milestone Restriction
    const fakeMilestone = await api('POST', '/api/milestones/claim', {
      token: 'tok-player-a',
      body: { milestoneStage: 100, highestStageCompleted: 2000 } // forged highestStageCompleted ignored!
    });
    assert.equal(fakeMilestone.status, 403);

    const guestMilestone = await api('POST', '/api/milestones/claim', {
      token: 'tok-guest',
      body: { milestoneStage: 100 }
    });
    assert.equal(guestMilestone.status, 403);

    // Unlock Stage 100 on server ledger directly to simulate 100 cleared stages for Alice, then verify claim & duplicate lock across restart
    sec.ledger.getOrCreatePlayer('player_alice_1001').highestVerifiedStage = 100;
    const realClaim = await api('POST', '/api/milestones/claim', {
      token: 'tok-player-a',
      body: { milestoneStage: 100 }
    });
    assert.equal(realClaim.status, 200);
    assert.equal(realClaim.json.verified, true);
    assert.equal(realClaim.json.bonusCoins, 500);
    assert.match(String(realClaim.json.code), /^SP-100-[A-F0-9]{8}-[A-F0-9]{6}$/);
    assert.match(String(realClaim.json.serverSignature), /^[a-f0-9]{40}$/);

    // Duplicate milestone claim across restart
    await new Promise<void>((resolve) => server.close(() => resolve()));
    ({ sec, srv: server } = await listenApp());

    const dupClaim = await api('POST', '/api/milestones/claim', {
      token: 'tok-player-a',
      body: { milestoneStage: 100 }
    });
    assert.equal(dupClaim.status, 409);
    pass('Milestone claims enforce verified server progress, block guests (403), and reject duplicates across restart (409)');

    // 10. Guest stage & score limits + Admin escalation blocking
    sec.ledger.getOrCreatePlayer('guest_charlie_3003').highestVerifiedStage = 50;
    const guestOver50 = await api('POST', '/api/runs/start', {
      token: 'tok-guest',
      body: { mode: 'stage', stageId: 51, expectedArrows: 10 }
    });
    assert.equal(guestOver50.status, 403);

    sec.ledger.getOrCreatePlayer('guest_charlie_3003').totalVerifiedScore = GUEST_MAX_TOTAL_SCORE;
    const guestStartFree = await api('POST', '/api/runs/start', {
      token: 'tok-guest',
      body: { mode: 'free', stageId: 0, expectedArrows: 6 }
    });
    assert.equal(guestStartFree.status, 200);
    await sleep(600);
    const guestOverScore = await api('POST', '/api/submissions/verify', {
      token: 'tok-guest',
      body: {
        runToken: guestStartFree.json.runToken,
        submissionId: 'sub_guest_overcap',
        mode: 'free',
        stageId: 0,
        won: true,
        score: 1200,
        stars: 3,
        timeSec: 1.0,
        mistakes: 0,
        arrowsCleared: 6,
        totalArrows: 6,
        maxCombo: 2
      }
    });
    assert.equal(guestOverScore.status, 403);

    // Admin role check: unverified email / normal user / guest -> isAdmin: false; verified owner -> isAdmin: true
    const rolePlayer = await api('GET', '/api/auth/session-role', { token: 'tok-player-a' });
    const roleUnverified = await api('GET', '/api/auth/session-role', { token: 'tok-unverified-admin' });
    const roleOwner = await api('GET', '/api/auth/session-role', { token: 'tok-owner-admin' });
    assert.equal(rolePlayer.json.isAdmin, false);
    assert.equal(roleUnverified.json.isAdmin, false);
    assert.equal(roleOwner.json.isAdmin, true);

    // Normal player passing isAdminPreview: true gets stage 150 blocked (403)
    const spoofAdminStart = await api('POST', '/api/runs/start', {
      token: 'tok-player-a',
      body: { mode: 'stage', stageId: 150, expectedArrows: 10, isAdminPreview: true }
    });
    assert.equal(spoofAdminStart.status, 403);

    // Verified owner admin previewing stage 150 succeeds but submission awards 0 leaderboard delta (`reviewOnly: true`)
    const ownerAdminStart = await api('POST', '/api/runs/start', {
      token: 'tok-owner-admin',
      body: { mode: 'stage', stageId: 150, expectedArrows: 6, isAdminPreview: true }
    });
    assert.equal(ownerAdminStart.status, 200);
    assert.equal(ownerAdminStart.json.isAdminRun, true);
    await sleep(600);
    const ownerPreviewSubmit = await api('POST', '/api/submissions/verify', {
      token: 'tok-owner-admin',
      body: {
        runToken: ownerAdminStart.json.runToken,
        submissionId: 'sub_owner_preview_150',
        mode: 'stage',
        stageId: 150,
        won: true,
        score: 2000,
        stars: 3,
        timeSec: 1.0,
        mistakes: 0,
        arrowsCleared: 6,
        totalArrows: 6,
        maxCombo: 2
      }
    });
    assert.equal(ownerPreviewSubmit.status, 200);
    assert.equal(ownerPreviewSubmit.json.reviewOnly, true);
    assert.equal(ownerPreviewSubmit.json.awardedDelta, 0);
    pass('Guest caps (Stage <= 50, Score <= 150k), admin escalation blocks, and sandboxed owner review verified');

    // 11. Per-UID Rate Limiter enforcement (429)
    let hit429 = false;
    for (let i = 0; i < 35; i++) {
      const r = await api('POST', '/api/runs/start', {
        token: 'tok-player-b',
        body: { mode: 'stage', stageId: 1, expectedArrows: 5 }
      });
      if (r.status === 429) {
        hit429 = true;
        break;
      }
    }
    assert.equal(hit429, true);
    pass('Sliding-window per-user rate limiter blocks flooding with HTTP 429');

    console.log(`\nALL ${checks} BACKEND SECURITY AUDIT & POC CHECKS PASSED!`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runAuditSuite().catch((err) => {
  console.error(err);
  process.exit(1);
});
