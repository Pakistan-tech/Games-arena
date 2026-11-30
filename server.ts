import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const SUBMISSION_HMAC_SECRET =
  process.env.SUBMISSION_HMAC_SECRET || 'snakes-puzzle-stage-verification-v1';

interface VerifyBody {
  uid?: string;
  submissionId?: string;
  mode?: string;
  stageId?: number;
  won?: boolean;
  score?: number;
  stars?: number;
  timeSec?: number;
  mistakes?: number;
  arrowsCleared?: number;
  totalArrows?: number;
  maxCombo?: number;
  bombsCollectedDelta?: number;
  bombsUsedDelta?: number;
}

const processedNonces = new Set<string>();
const claimedMilestoneKeys = new Set<string>();

const MILESTONE_REWARDS: Record<
  number,
  { rewardTitle: string; rewardSummary: string; bonusCoins: number; instructions: string }
> = {
  100: {
    rewardTitle: 'Emerald Century Vault Chest',
    rewardSummary: '+500 Bonus Coins · Emerald Century Crown Badge · Verified Gift Code',
    bonusCoins: 500,
    instructions:
      'Present or enter this unique Stage 100 code in the Snakes Puzzle Rewards & Partner Portal within 90 days.'
  },
  500: {
    rewardTitle: 'Sovereign Sapphire Treasury Pack',
    rewardSummary: '+1,500 Bonus Coins · Citadel Conqueror Emblem · Verified Gift Code',
    bonusCoins: 1500,
    instructions:
      'Your Stage 500 code is bound to your account. Redeem it in the Rewards & Partner Portal within 90 days.'
  },
  1000: {
    rewardTitle: 'Astral Golden Serpent Grand Prize',
    rewardSummary: '+3,500 Bonus Coins · Millennium Monarch Crest · Verified Gift Code',
    bonusCoins: 3500,
    instructions:
      'Stage 1000 Halfway Champion code ready! Enter it in the Rewards & Partner Portal within 90 days.'
  },
  1500: {
    rewardTitle: 'Celestial Phoenix Royal Crate',
    rewardSummary: '+6,000 Bonus Coins · Celestial Vanguard Seal · Verified Gift Code',
    bonusCoins: 6000,
    instructions:
      'Stage 1500 Grandmaster code issued! Redeem within 90 days in the Rewards & Partner Portal.'
  },
  2000: {
    rewardTitle: 'Mythic Eternal Dragon Grand Championship Reward',
    rewardSummary: '+15,000 Bonus Coins · Eternal Dragon Crown · Supreme Verified Champion Code',
    bonusCoins: 15000,
    instructions:
      'SUPREME STAGE 2000 CHAMPION CODE! Redeem within 90 days in the Rewards & Partner Portal.'
  }
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'snakes-puzzle', timestamp: Date.now() });
  });

  app.post('/api/submissions/verify', (req, res) => {
    const body = (req.body || {}) as VerifyBody;
    const uid = String(body.uid || '');
    const submissionId = String(body.submissionId || '');
    const mode = String(body.mode || 'stage');
    const stageId = Number(body.stageId ?? 1);
    const won = Boolean(body.won);
    const score = Number(body.score ?? 0);
    const timeSec = Number(body.timeSec ?? 0);
    const mistakes = Number(body.mistakes ?? 0);
    const arrowsCleared = Number(body.arrowsCleared ?? 0);
    const totalArrows = Number(body.totalArrows ?? 0);
    const maxCombo = Number(body.maxCombo ?? 0);

    if (!uid || uid.length < 3 || !submissionId || submissionId.length < 6) {
      res.status(400).json({ verified: false, rejectedReason: 'Missing identity or submission ID.' });
      return;
    }

    const dedupeKey = `${uid}:${submissionId}`;
    if (processedNonces.has(dedupeKey)) {
      res.status(409).json({ verified: false, rejectedReason: 'Duplicate stage submission rejected.' });
      return;
    }

    if (!['stage', 'picture', 'free', 'daily'].includes(mode)) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid game mode.' });
      return;
    }
    if (!Number.isInteger(totalArrows) || totalArrows < 1 || totalArrows > 400) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid puzzle size.' });
      return;
    }
    if (!Number.isInteger(arrowsCleared) || arrowsCleared < 0 || arrowsCleared > totalArrows) {
      res.status(400).json({ verified: false, rejectedReason: 'Manipulated clear count.' });
      return;
    }
    if (!Number.isInteger(maxCombo) || maxCombo < 0 || maxCombo > totalArrows) {
      res.status(400).json({ verified: false, rejectedReason: 'Manipulated combo streak.' });
      return;
    }
    if (!Number.isFinite(timeSec) || timeSec < 0.1 || timeSec > 3600) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid completion time.' });
      return;
    }
    if (!Number.isInteger(mistakes) || mistakes < 0 || mistakes > 200) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid mistake count.' });
      return;
    }

    const maxLegalScore = totalArrows * 1600 + 8000;
    if (!Number.isInteger(score) || score < 0 || score > maxLegalScore) {
      res.status(400).json({
        verified: false,
        rejectedReason: `Manipulated score (${score} exceeds ${maxLegalScore}).`
      });
      return;
    }
    if (!won && score > 0 && arrowsCleared === 0) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid non-zero score on 0 clears.' });
      return;
    }

    processedNonces.add(dedupeKey);
    if (processedNonces.size > 5000) {
      const first = processedNonces.values().next().value;
      if (first) processedNonces.delete(first);
    }

    const awardedDelta = won ? score : 0;
    const verificationDigest = crypto
      .createHmac('sha256', SUBMISSION_HMAC_SECRET)
      .update(`${uid}|${submissionId}|${mode}|${stageId}|${score}|${arrowsCleared}|${totalArrows}`)
      .digest('hex')
      .slice(0, 40);

    res.json({
      verified: true,
      submissionId,
      awardedDelta,
      verificationDigest
    });
  });

  app.post('/api/milestones/claim', (req, res) => {
    const body = (req.body || {}) as {
      uid?: string;
      milestoneStage?: number;
      highestStageCompleted?: number;
      stageProofDigest?: string;
    };

    const uid = String(body.uid || '').trim();
    const milestoneStage = Number(body.milestoneStage ?? 0);
    const highestStageCompleted = Number(body.highestStageCompleted ?? 0);

    if (!uid || !/^[a-zA-Z0-9_-]{3,128}$/.test(uid)) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid player identity.' });
      return;
    }

    const rewardMeta = MILESTONE_REWARDS[milestoneStage];
    if (!rewardMeta) {
      res.status(400).json({ verified: false, rejectedReason: 'Unsupported milestone stage.' });
      return;
    }

    if (
      !Number.isInteger(highestStageCompleted) ||
      highestStageCompleted < milestoneStage ||
      highestStageCompleted > 2000
    ) {
      res.status(403).json({
        verified: false,
        rejectedReason: `Stage ${milestoneStage} has not been verified as completed yet.`
      });
      return;
    }

    const claimId = `${uid}_m${milestoneStage}`;
    if (claimedMilestoneKeys.has(claimId)) {
      res.status(409).json({
        verified: false,
        alreadyClaimed: true,
        rejectedReason: `Stage ${milestoneStage} milestone reward has already been claimed on this account.`
      });
      return;
    }

    claimedMilestoneKeys.add(claimId);
    const claimedAtMs = Date.now();
    const expiresAtMs = claimedAtMs + 90 * 24 * 60 * 60 * 1000;
    const randHex = crypto.randomBytes(4).toString('hex').toUpperCase();
    const serverSignature = crypto
      .createHmac('sha256', SUBMISSION_HMAC_SECRET)
      .update(`MILESTONE|${uid}|${milestoneStage}|${randHex}|${claimedAtMs}`)
      .digest('hex')
      .slice(0, 40);

    const shortSig = serverSignature.slice(0, 6).toUpperCase();
    const code = `SP-${milestoneStage}-${randHex}-${shortSig}`;

    res.json({
      verified: true,
      claimId,
      uid,
      milestoneStage,
      highestStageCompleted,
      code,
      serverSignature,
      rewardTitle: rewardMeta.rewardTitle,
      rewardSummary: rewardMeta.rewardSummary,
      bonusCoins: rewardMeta.bonusCoins,
      instructions: rewardMeta.instructions,
      claimedAtMs,
      expiresAtMs,
      redeemed: false
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Snakes Puzzle server listening on http://${HOST}:${PORT}`);
  });
}

startServer();
