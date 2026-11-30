import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface AuthenticatedFirebaseCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  signInProvider: string;
  isAnonymous: boolean;
}

export type FirebaseTokenVerifier = (idToken: string) => Promise<AuthenticatedFirebaseCaller>;

export interface ClaimedMilestoneEntry {
  claimId: string;
  milestoneStage: number;
  code: string;
  serverSignature: string;
  rewardTitle: string;
  bonusCoins: number;
  claimedAtMs: number;
  expiresAtMs: number;
}

export interface PlayerLedgerRecord {
  uid: string;
  highestVerifiedStage: number;
  totalVerifiedScore: number;
  verifiedCoins: number;
  gamesPlayed: number;
  gamesWon: number;
  claimedMilestones: Record<number, ClaimedMilestoneEntry>;
  updatedAtMs: number;
}

export interface LedgerSnapshot {
  version: number;
  players: Record<string, PlayerLedgerRecord>;
  processedSubmissions: Record<string, number>;
  consumedRuns: Record<string, number>;
}

export interface MilestoneRewardMeta {
  rewardTitle: string;
  rewardSummary: string;
  bonusCoins: number;
  instructions: string;
}

export const MILESTONE_REWARDS: Record<number, MilestoneRewardMeta> = {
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

export const GUEST_MAX_STAGE_ID = 50;
export const GUEST_MAX_TOTAL_SCORE = 150000;
export const MAX_STAGE_ID_SERVER = 2000;
const RUN_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const SUBMISSION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

const WEAK_PLACEHOLDER_SECRETS = new Set([
  'replace-with-random-secret',
  'snakes-puzzle-stage-verification-v1',
  'secret',
  'changeme',
  'dev-secret'
]);

export function resolveHmacSecret(options?: {
  nodeEnv?: string;
  envSecret?: string;
}): { secret: string; ephemeral: boolean } {
  const isProd = (options?.nodeEnv ?? process.env.NODE_ENV) === 'production';
  const candidate = (options?.envSecret ?? process.env.SUBMISSION_HMAC_SECRET ?? '').trim();

  const isInvalidOrWeak =
    !candidate ||
    candidate.length < 32 ||
    WEAK_PLACEHOLDER_SECRETS.has(candidate.toLowerCase());

  if (isInvalidOrWeak) {
    if (isProd) {
      throw new Error(
        'FATAL: SUBMISSION_HMAC_SECRET environment variable must be set to a cryptographically strong secret (at least 32 characters) in production.'
      );
    }
    return {
      secret: crypto.randomBytes(32).toString('hex'),
      ephemeral: true
    };
  }

  return { secret: candidate, ephemeral: false };
}

export function loadFirebaseProjectId(configPath?: string): string {
  const resolved = configPath || path.resolve(process.cwd(), 'firebase-applet-config.json');
  try {
    const raw = fs.readFileSync(resolved, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed.projectId;
    }
  } catch {
    // Fallback handled below
  }
  return process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '';
}

export function createFirebaseTokenVerifier(projectId?: string): FirebaseTokenVerifier {
  const targetProjectId = projectId || loadFirebaseProjectId();
  if (!targetProjectId) {
    return async () => {
      throw new Error('Firebase projectId is not configured.');
    };
  }

  const app = getApps().length
    ? getApp()
    : initializeApp({
        projectId: targetProjectId
      });
  const adminAuth = getAuth(app);

  return async (idToken: string): Promise<AuthenticatedFirebaseCaller> => {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const provider = String(decoded.firebase?.sign_in_provider || 'anonymous');
    return {
      uid: decoded.uid,
      email: typeof decoded.email === 'string' ? decoded.email : '',
      emailVerified: Boolean(decoded.email_verified),
      signInProvider: provider,
      isAnonymous: provider === 'anonymous'
    };
  };
}

export class PersistentSecurityLedger {
  private readonly filePath: string;
  private state: LedgerSnapshot;

  constructor(filePath?: string) {
    this.filePath =
      filePath || path.resolve(process.cwd(), '.data', 'security-ledger.json');
    this.state = this.loadFromDisk();
  }

  private loadFromDisk(): LedgerSnapshot {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<LedgerSnapshot>;
        return {
          version: 1,
          players: parsed.players && typeof parsed.players === 'object' ? parsed.players : {},
          processedSubmissions:
            parsed.processedSubmissions && typeof parsed.processedSubmissions === 'object'
              ? parsed.processedSubmissions
              : {},
          consumedRuns:
            parsed.consumedRuns && typeof parsed.consumedRuns === 'object'
              ? parsed.consumedRuns
              : {}
        };
      }
    } catch {
      // Corrupted file fallback starts empty rather than granting invalid claims
    }
    return {
      version: 1,
      players: {},
      processedSubmissions: {},
      consumedRuns: {}
    };
  }

  private persistToDisk(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
    const now = Date.now();
    for (const [runId, exp] of Object.entries(this.state.consumedRuns)) {
      if (exp < now) {
        delete this.state.consumedRuns[runId];
      }
    }
    for (const [subKey, ts] of Object.entries(this.state.processedSubmissions)) {
      if (now - ts > SUBMISSION_RETENTION_MS) {
        delete this.state.processedSubmissions[subKey];
      }
    }
    const tmpPath = `${this.filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), { mode: 0o600 });
    fs.renameSync(tmpPath, this.filePath);
  }

  public getOrCreatePlayer(uid: string): PlayerLedgerRecord {
    const existing = this.state.players[uid];
    if (existing) {
      return existing;
    }
    const fresh: PlayerLedgerRecord = {
      uid,
      highestVerifiedStage: 0,
      totalVerifiedScore: 0,
      verifiedCoins: 0,
      gamesPlayed: 0,
      gamesWon: 0,
      claimedMilestones: {},
      updatedAtMs: Date.now()
    };
    this.state.players[uid] = fresh;
    return fresh;
  }

  public hasSubmission(uid: string, submissionId: string): boolean {
    return Object.prototype.hasOwnProperty.call(
      this.state.processedSubmissions,
      `${uid}:${submissionId}`
    );
  }

  public isRunConsumed(runId: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.state.consumedRuns, runId);
  }

  public recordVerifiedRun(params: {
    uid: string;
    runId: string;
    runExpiresAtMs: number;
    submissionId: string;
    mode: string;
    stageId: number;
    won: boolean;
    awardedDelta: number;
    coinsDelta: number;
    reviewOnly: boolean;
  }): PlayerLedgerRecord {
    const player = this.getOrCreatePlayer(params.uid);
    this.state.consumedRuns[params.runId] = params.runExpiresAtMs;
    this.state.processedSubmissions[`${params.uid}:${params.submissionId}`] = Date.now();

    if (!params.reviewOnly) {
      player.gamesPlayed += 1;
      if (params.won) {
        player.gamesWon += 1;
        player.totalVerifiedScore += params.awardedDelta;
        player.verifiedCoins = Math.max(0, player.verifiedCoins + params.coinsDelta);
        if (params.mode === 'stage' && params.stageId > player.highestVerifiedStage) {
          player.highestVerifiedStage = params.stageId;
        }
      }
      player.updatedAtMs = Date.now();
    }

    this.persistToDisk();
    return player;
  }

  public getClaimedMilestone(uid: string, milestoneStage: number): ClaimedMilestoneEntry | null {
    const player = this.getOrCreatePlayer(uid);
    return player.claimedMilestones[milestoneStage] || null;
  }

  public recordMilestoneClaim(uid: string, entry: ClaimedMilestoneEntry): void {
    const player = this.getOrCreatePlayer(uid);
    player.claimedMilestones[entry.milestoneStage] = entry;
    player.verifiedCoins = Math.max(0, player.verifiedCoins + entry.bonusCoins);
    player.updatedAtMs = Date.now();
    this.persistToDisk();
  }
}

interface RunTokenPayload {
  runId: string;
  uid: string;
  mode: 'stage' | 'picture' | 'free' | 'daily';
  stageId: number;
  expectedArrows: number;
  totalStageTime: number;
  isAdminRun: boolean;
  issuedAtMs: number;
  expiresAtMs: number;
}

function signPayloadHmac(payloadB64: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`RUN_TOKEN|${payloadB64}`)
    .digest('base64url');
}

export function issueSignedRunToken(payload: RunTokenPayload, secret: string): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayloadHmac(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export function verifySignedRunToken(token: string, secret: string): RunTokenPayload | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig || sig.length > 128) return null;

  const expectedSig = signPayloadHmac(payloadB64, secret);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as RunTokenPayload;
    if (
      !decoded ||
      typeof decoded.runId !== 'string' ||
      typeof decoded.uid !== 'string' ||
      typeof decoded.expiresAtMs !== 'number' ||
      Date.now() > decoded.expiresAtMs
    ) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxKeys = 10000;

  public consume(key: string, limit: number, windowMs: number, nowMs: number = Date.now()): {
    allowed: boolean;
    retryAfterSec: number;
  } {
    const existing = this.hits.get(key) || [];
    const cutoff = nowMs - windowMs;
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= limit) {
      this.hits.set(key, recent);
      const oldest = recent[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
      return { allowed: false, retryAfterSec };
    }

    recent.push(nowMs);
    this.hits.set(key, recent);

    if (this.hits.size > this.maxKeys) {
      const firstKey = this.hits.keys().next().value;
      if (firstKey) this.hits.delete(firstKey);
    }

    return { allowed: true, retryAfterSec: 0 };
  }
}

export function isAllowedOrigin(origin: string | undefined, extraAllowedOrigins: string[] = []): boolean {
  if (!origin) return true; // Non-browser / same-origin native requests without Origin header
  if (extraAllowedOrigins.includes(origin)) return true;

  try {
    const url = new URL(origin);
    if (url.protocol === 'capacitor:' || url.protocol === 'ionic:') {
      return url.hostname === 'localhost';
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return false;
    }
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') {
      return true;
    }
    if (
      url.protocol === 'https:' &&
      (host.endsWith('.run.app') ||
        host.endsWith('.web.app') ||
        host.endsWith('.firebaseapp.com') ||
        host.endsWith('.aistudio.google.com'))
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function computeMaxAuthoritativeScore(params: {
  mode: string;
  stageId: number;
  totalArrows: number;
  arrowsCleared: number;
  maxCombo: number;
  mistakes: number;
  bombsUsedDelta: number;
  totalStageTime: number;
  won: boolean;
}): number {
  const n = params.arrowsCleared;
  const c = params.maxCombo;
  const maxTapPoints =
    n === 0
      ? 0
      : c > 0
      ? 100 * ((c * (c + 1)) / 2 + Math.max(0, n - c) * c)
      : n * 100;

  const bombVictimsBound = Math.min(params.totalArrows, params.bombsUsedDelta * 12);
  const maxBombPoints =
    params.bombsUsedDelta > 0
      ? bombVictimsBound * 120 + params.bombsUsedDelta * 150
      : 0;

  if (!params.won) {
    return maxTapPoints + maxBombPoints;
  }

  const speedBonus = Math.max(0, Math.floor(params.totalStageTime * 20));
  const comboBonus = c > 1 ? c * 100 : 0;
  const flawlessBonus = params.mistakes === 0 ? 500 : 0;
  const royalBonus = params.mode === 'stage' && params.stageId % 10 === 0 ? 2500 : 500;

  return maxTapPoints + maxBombPoints + speedBonus + comboBonus + flawlessBonus + royalBonus;
}

export interface SecurityAppOptions {
  hmacSecret?: string;
  ledgerPath?: string;
  tokenVerifier?: FirebaseTokenVerifier;
  adminEmails?: string[];
  allowedOrigins?: string[];
  rateLimiter?: SlidingWindowRateLimiter;
}

interface RequestWithAuth extends Request {
  authUser?: AuthenticatedFirebaseCaller;
  isVerifiedAdmin?: boolean;
}

export function createSecurityApiRouter(options: SecurityAppOptions = {}): {
  router: express.Router;
  ledger: PersistentSecurityLedger;
  hmacSecret: string;
  adminEmails: Set<string>;
} {
  const { secret: hmacSecret } = options.hmacSecret
    ? resolveHmacSecret({ envSecret: options.hmacSecret, nodeEnv: process.env.NODE_ENV })
    : resolveHmacSecret();

  const ledger = new PersistentSecurityLedger(options.ledgerPath);
  const verifyToken = options.tokenVerifier || createFirebaseTokenVerifier();
  const rateLimiter = options.rateLimiter || new SlidingWindowRateLimiter();

  const configuredAdminList =
    options.adminEmails ??
    (process.env.ADMIN_EMAILS || 'muhammad.ahsan.ext@gmail.com')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  const adminEmails = new Set(configuredAdminList.map((e) => e.toLowerCase()));

  const extraOrigins =
    options.allowedOrigins ??
    (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const router = express.Router();

  // Security & no-store headers for API routes
  router.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Strict CORS check (never wildcard * on authenticated APIs)
  router.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      if (!isAllowedOrigin(origin, extraOrigins)) {
        res.status(403).json({ error: 'Origin not allowed.' });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Global per-IP rate limit across /api/*
  router.use((req, res, next) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const check = rateLimiter.consume(`ip:${clientIp}`, 120, 60_000);
    if (!check.allowed) {
      res.setHeader('Retry-After', String(check.retryAfterSec));
      res.status(429).json({
        verified: false,
        rejectedReason: 'Too many requests. Please wait a moment and try again.'
      });
      return;
    }
    next();
  });

  router.use(express.json({ limit: '16kb' }));
  router.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError) {
      res.status(400).json({ verified: false, rejectedReason: 'Malformed JSON payload.' });
      return;
    }
    if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.too.large') {
      res.status(413).json({ verified: false, rejectedReason: 'Request payload too large.' });
      return;
    }
    next(err);
  });

  router.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'snakes-puzzle', timestamp: Date.now() });
  });

  // Auth middleware verifying Firebase ID tokens cryptographically
  const requireFirebaseAuth = async (
    req: RequestWithAuth,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const authHeader = String(req.headers.authorization || '');
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        verified: false,
        rejectedReason: 'Authentication required. Missing Bearer token.'
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token || token.length > 8192) {
      res.status(401).json({
        verified: false,
        rejectedReason: 'Invalid authentication token.'
      });
      return;
    }

    try {
      const caller = await verifyToken(token);
      if (!caller.uid || !/^[a-zA-Z0-9_-]{3,128}$/.test(caller.uid)) {
        res.status(401).json({ verified: false, rejectedReason: 'Invalid user identity.' });
        return;
      }

      // Check UID mismatch if client also sent uid in body
      const bodyUid =
        req.body && typeof req.body === 'object' && 'uid' in req.body
          ? String((req.body as { uid?: unknown }).uid || '').trim()
          : '';
      if (bodyUid && bodyUid !== caller.uid) {
        res.status(403).json({
          verified: false,
          rejectedReason: 'Authenticated user mismatch. Cannot act on behalf of another player.'
        });
        return;
      }

      req.authUser = caller;
      req.isVerifiedAdmin =
        !caller.isAnonymous &&
        caller.emailVerified &&
        Boolean(caller.email) &&
        adminEmails.has(caller.email.toLowerCase());
      next();
    } catch {
      res.status(401).json({
        verified: false,
        rejectedReason: 'Invalid or expired authentication token.'
      });
    }
  };

  // Server-authoritative session role & progress summary
  router.get('/auth/session-role', requireFirebaseAuth, (req: RequestWithAuth, res: Response) => {
    const authUser = req.authUser!;
    const player = ledger.getOrCreatePlayer(authUser.uid);
    res.json({
      uid: authUser.uid,
      isAnonymous: authUser.isAnonymous,
      provider: authUser.signInProvider,
      isAdmin: Boolean(req.isVerifiedAdmin),
      highestVerifiedStage: player.highestVerifiedStage,
      totalVerifiedScore: player.totalVerifiedScore
    });
  });

  // Issue signed short-lived run token bound to authenticated user & stage constraints
  router.post('/runs/start', requireFirebaseAuth, (req: RequestWithAuth, res: Response) => {
    const authUser = req.authUser!;
    const uidLimit = rateLimiter.consume(`start:${authUser.uid}`, 30, 60_000);
    if (!uidLimit.allowed) {
      res.setHeader('Retry-After', String(uidLimit.retryAfterSec));
      res.status(429).json({
        ok: false,
        rejectedReason: 'Too many stage starts. Please slow down.'
      });
      return;
    }

    const body = (req.body || {}) as {
      mode?: unknown;
      stageId?: unknown;
      expectedArrows?: unknown;
      isAdminPreview?: unknown;
    };

    const mode = String(body.mode || 'stage') as RunTokenPayload['mode'];
    if (!['stage', 'picture', 'free', 'daily'].includes(mode)) {
      res.status(400).json({ ok: false, rejectedReason: 'Invalid game mode.' });
      return;
    }

    const stageId = Number(body.stageId ?? 1);
    if (
      !Number.isInteger(stageId) ||
      (mode === 'stage' ? stageId < 1 : stageId < 0) ||
      stageId > MAX_STAGE_ID_SERVER
    ) {
      res.status(400).json({ ok: false, rejectedReason: 'Invalid stage identifier.' });
      return;
    }

    const expectedArrows = Number(body.expectedArrows ?? 0);
    if (!Number.isInteger(expectedArrows) || expectedArrows < 1 || expectedArrows > 160) {
      res.status(400).json({ ok: false, rejectedReason: 'Invalid puzzle snake count.' });
      return;
    }

    const player = ledger.getOrCreatePlayer(authUser.uid);

    if (authUser.isAnonymous && mode === 'stage' && stageId > GUEST_MAX_STAGE_ID) {
      res.status(403).json({
        ok: false,
        rejectedReason: `Guest accounts can progress up to Stage ${GUEST_MAX_STAGE_ID}. Link Google or Facebook to continue!`
      });
      return;
    }

    const wantsAdminPreview = Boolean(body.isAdminPreview);
    const isAdminRun = Boolean(req.isVerifiedAdmin && wantsAdminPreview);

    if (mode === 'stage' && !isAdminRun && stageId > player.highestVerifiedStage + 1) {
      res.status(403).json({
        ok: false,
        rejectedReason: `Stage ${stageId} is locked. Complete Stage ${player.highestVerifiedStage + 1} first.`
      });
      return;
    }

    const nowMs = Date.now();
    const totalStageTime = Math.round(expectedArrows * 1.5 * 10) / 10;
    const payload: RunTokenPayload = {
      runId: `run_${crypto.randomBytes(12).toString('hex')}`,
      uid: authUser.uid,
      mode,
      stageId,
      expectedArrows,
      totalStageTime,
      isAdminRun,
      issuedAtMs: nowMs,
      expiresAtMs: nowMs + RUN_TOKEN_TTL_MS
    };

    const runToken = issueSignedRunToken(payload, hmacSecret);
    res.json({
      ok: true,
      runToken,
      runId: payload.runId,
      isAdminRun,
      expiresAtMs: payload.expiresAtMs
    });
  });

  // Verify stage run outcome using authenticated identity, run token, physics/time bounds & durable ledger
  router.post('/submissions/verify', requireFirebaseAuth, (req: RequestWithAuth, res: Response) => {
    const authUser = req.authUser!;
    const uid = authUser.uid;

    const uidLimit = rateLimiter.consume(`submit:${uid}`, 30, 60_000);
    if (!uidLimit.allowed) {
      res.setHeader('Retry-After', String(uidLimit.retryAfterSec));
      res.status(429).json({
        verified: false,
        rejectedReason: 'Too many score submissions. Please wait a moment.'
      });
      return;
    }

    const body = (req.body || {}) as {
      uid?: unknown;
      runToken?: unknown;
      submissionId?: unknown;
      mode?: unknown;
      stageId?: unknown;
      won?: unknown;
      score?: unknown;
      stars?: unknown;
      timeSec?: unknown;
      mistakes?: unknown;
      arrowsCleared?: unknown;
      totalArrows?: unknown;
      maxCombo?: unknown;
      bombsCollectedDelta?: unknown;
      bombsUsedDelta?: unknown;
      coinsEarnedInRun?: unknown;
    };

    const submissionId = String(body.submissionId || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,128}$/.test(submissionId)) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid submission identifier.' });
      return;
    }

    if (ledger.hasSubmission(uid, submissionId)) {
      res.status(409).json({
        verified: false,
        rejectedReason: 'Duplicate stage submission rejected.'
      });
      return;
    }

    const runTokenRaw = typeof body.runToken === 'string' ? body.runToken.trim() : '';
    const verifiedRun = verifySignedRunToken(runTokenRaw, hmacSecret);
    if (!verifiedRun) {
      res.status(403).json({
        verified: false,
        rejectedReason: 'Missing, expired, or invalid stage run token.'
      });
      return;
    }

    if (verifiedRun.uid !== uid) {
      res.status(403).json({
        verified: false,
        rejectedReason: 'Run token does not belong to authenticated user.'
      });
      return;
    }

    if (ledger.isRunConsumed(verifiedRun.runId)) {
      res.status(409).json({
        verified: false,
        rejectedReason: 'Stage run token was already consumed.'
      });
      return;
    }

    const mode = String(body.mode || 'stage');
    const stageId = Number(body.stageId ?? 1);
    const won = Boolean(body.won);
    const score = Number(body.score ?? 0);
    const stars = Number(body.stars ?? 0);
    const timeSec = Number(body.timeSec ?? 0);
    const mistakes = Number(body.mistakes ?? 0);
    const arrowsCleared = Number(body.arrowsCleared ?? 0);
    const totalArrows = Number(body.totalArrows ?? 0);
    const maxCombo = Number(body.maxCombo ?? 0);
    const bombsCollectedDelta = Number(body.bombsCollectedDelta ?? 0);
    const bombsUsedDelta = Number(body.bombsUsedDelta ?? 0);
    const coinsEarnedInRun = Number(body.coinsEarnedInRun ?? 0);

    if (mode !== verifiedRun.mode || stageId !== verifiedRun.stageId) {
      res.status(400).json({
        verified: false,
        rejectedReason: 'Submitted stage or mode does not match started run.'
      });
      return;
    }

    if (
      !Number.isInteger(totalArrows) ||
      totalArrows !== verifiedRun.expectedArrows ||
      totalArrows < 1 ||
      totalArrows > 160
    ) {
      res.status(400).json({
        verified: false,
        rejectedReason: 'Submitted puzzle size does not match stage configuration.'
      });
      return;
    }

    if (!Number.isInteger(arrowsCleared) || arrowsCleared < 0 || arrowsCleared > totalArrows) {
      res.status(400).json({ verified: false, rejectedReason: 'Manipulated clear count.' });
      return;
    }
    if (won && arrowsCleared < 1) {
      res.status(400).json({ verified: false, rejectedReason: 'Win requires clearing at least one snake.' });
      return;
    }
    if (!Number.isInteger(maxCombo) || maxCombo < 0 || maxCombo > arrowsCleared) {
      res.status(400).json({ verified: false, rejectedReason: 'Manipulated combo streak.' });
      return;
    }
    if (!Number.isInteger(mistakes) || mistakes < 0 || mistakes > 200) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid mistake count.' });
      return;
    }
    if (!Number.isInteger(stars) || stars < 0 || stars > 3 || (won && stars < 1) || (stars === 3 && mistakes > 0)) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid star rating.' });
      return;
    }
    if (
      !Number.isInteger(bombsCollectedDelta) ||
      bombsCollectedDelta < 0 ||
      bombsCollectedDelta > 10 ||
      !Number.isInteger(bombsUsedDelta) ||
      bombsUsedDelta < 0 ||
      bombsUsedDelta > 10
    ) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid bomb telemetry.' });
      return;
    }

    if (!Number.isFinite(timeSec) || timeSec < 0.1 || timeSec > 3600) {
      res.status(400).json({ verified: false, rejectedReason: 'Invalid completion time.' });
      return;
    }

    const wallElapsedSec = Math.max(0.1, (Date.now() - verifiedRun.issuedAtMs) / 1000);
    if (won && arrowsCleared >= 4 && timeSec < Math.max(0.5, arrowsCleared * 0.12)) {
      res.status(400).json({
        verified: false,
        rejectedReason: 'Implausible completion speed detected.'
      });
      return;
    }
    if (won && arrowsCleared >= 4 && wallElapsedSec < Math.max(0.4, arrowsCleared * 0.08)) {
      res.status(400).json({
        verified: false,
        rejectedReason: 'Run completed faster than server-elapsed minimum time.'
      });
      return;
    }
    if (timeSec > wallElapsedSec + 5) {
      res.status(400).json({
        verified: false,
        rejectedReason: 'Submitted time exceeds actual run duration.'
      });
      return;
    }

    const maxLegalScore = computeMaxAuthoritativeScore({
      mode,
      stageId,
      totalArrows,
      arrowsCleared,
      maxCombo,
      mistakes,
      bombsUsedDelta,
      totalStageTime: verifiedRun.totalStageTime,
      won
    });

    if (!Number.isInteger(score) || score < 0 || score > maxLegalScore) {
      res.status(400).json({
        verified: false,
        rejectedReason: `Manipulated score (${score} exceeds authoritative ceiling ${maxLegalScore}).`
      });
      return;
    }
    if (!won && score > 0 && arrowsCleared === 0) {
      res.status(400).json({
        verified: false,
        rejectedReason: 'Invalid non-zero score on 0 clears.'
      });
      return;
    }

    const player = ledger.getOrCreatePlayer(uid);
    if (mode === 'stage' && won && !verifiedRun.isAdminRun && stageId > player.highestVerifiedStage + 1) {
      res.status(403).json({
        verified: false,
        rejectedReason: `Stage ${stageId} cannot be verified before Stage ${player.highestVerifiedStage + 1}.`
      });
      return;
    }

    if (authUser.isAnonymous && mode === 'stage' && stageId > GUEST_MAX_STAGE_ID) {
      res.status(403).json({
        verified: false,
        rejectedReason: `Guest stage verification is capped at Stage ${GUEST_MAX_STAGE_ID}. Link Google or Facebook to continue!`
      });
      return;
    }

    const awardedDelta = won && !verifiedRun.isAdminRun ? score : 0;
    if (
      authUser.isAnonymous &&
      !verifiedRun.isAdminRun &&
      player.totalVerifiedScore + awardedDelta > GUEST_MAX_TOTAL_SCORE
    ) {
      res.status(403).json({
        verified: false,
        rejectedReason: `Guest verified score cap (${GUEST_MAX_TOTAL_SCORE.toLocaleString()}) reached. Link Google or Facebook to keep climbing!`
      });
      return;
    }

    const safeCoinsDelta =
      verifiedRun.isAdminRun || !Number.isFinite(coinsEarnedInRun)
        ? 0
        : Math.max(0, Math.min(350, Math.floor(coinsEarnedInRun)));

    const updatedPlayer = ledger.recordVerifiedRun({
      uid,
      runId: verifiedRun.runId,
      runExpiresAtMs: verifiedRun.expiresAtMs,
      submissionId,
      mode,
      stageId,
      won,
      awardedDelta,
      coinsDelta: safeCoinsDelta,
      reviewOnly: verifiedRun.isAdminRun
    });

    const verificationDigest = crypto
      .createHmac('sha256', hmacSecret)
      .update(`${uid}|${submissionId}|${mode}|${stageId}|${score}|${arrowsCleared}|${totalArrows}`)
      .digest('hex')
      .slice(0, 40);

    res.json({
      verified: true,
      submissionId,
      awardedDelta,
      highestVerifiedStage: updatedPlayer.highestVerifiedStage,
      reviewOnly: verifiedRun.isAdminRun,
      verificationDigest
    });
  });

  // Claim milestone reward strictly from server-verified progression (never client claims)
  router.post('/milestones/claim', requireFirebaseAuth, (req: RequestWithAuth, res: Response) => {
    const authUser = req.authUser!;
    const uid = authUser.uid;

    const uidLimit = rateLimiter.consume(`milestone:${uid}`, 10, 60_000);
    if (!uidLimit.allowed) {
      res.setHeader('Retry-After', String(uidLimit.retryAfterSec));
      res.status(429).json({
        verified: false,
        rejectedReason: 'Too many milestone claim attempts. Please try again shortly.'
      });
      return;
    }

    if (authUser.isAnonymous) {
      res.status(403).json({
        verified: false,
        rejectedReason: 'Guest accounts cannot claim milestone codes. Link Google or Facebook first!'
      });
      return;
    }

    const body = (req.body || {}) as { milestoneStage?: unknown };
    const milestoneStage = Number(body.milestoneStage ?? 0);

    const rewardMeta = MILESTONE_REWARDS[milestoneStage];
    if (!rewardMeta) {
      res.status(400).json({ verified: false, rejectedReason: 'Unsupported milestone stage.' });
      return;
    }

    const player = ledger.getOrCreatePlayer(uid);
    if (player.highestVerifiedStage < milestoneStage) {
      res.status(403).json({
        verified: false,
        rejectedReason: `Stage ${milestoneStage} has not been verified as completed on the server yet (current verified stage: ${player.highestVerifiedStage}).`
      });
      return;
    }

    const existingClaim = ledger.getClaimedMilestone(uid, milestoneStage);
    if (existingClaim) {
      res.status(409).json({
        verified: false,
        alreadyClaimed: true,
        rejectedReason: `Stage ${milestoneStage} milestone reward has already been claimed on this account.`
      });
      return;
    }

    const claimId = `${uid}_m${milestoneStage}`;
    const claimedAtMs = Date.now();
    const expiresAtMs = claimedAtMs + 90 * 24 * 60 * 60 * 1000;
    const randHex = crypto.randomBytes(4).toString('hex').toUpperCase();
    const serverSignature = crypto
      .createHmac('sha256', hmacSecret)
      .update(`MILESTONE|${uid}|${milestoneStage}|${randHex}|${claimedAtMs}`)
      .digest('hex')
      .slice(0, 40);

    const shortSig = serverSignature.slice(0, 6).toUpperCase();
    const code = `SP-${milestoneStage}-${randHex}-${shortSig}`;

    ledger.recordMilestoneClaim(uid, {
      claimId,
      milestoneStage,
      code,
      serverSignature,
      rewardTitle: rewardMeta.rewardTitle,
      bonusCoins: rewardMeta.bonusCoins,
      claimedAtMs,
      expiresAtMs
    });

    res.json({
      verified: true,
      claimId,
      uid,
      milestoneStage,
      highestStageCompleted: player.highestVerifiedStage,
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

  return { router, ledger, hmacSecret, adminEmails };
}
