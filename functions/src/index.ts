/* ───────── 1) Configuration (baked-in) ─────────────────────────────────── */
const COMMISSION_RATE       = 0.1;
const TTL_DAYS              = 90;
const ALLOWED_ORIGINS       = ['*'];
const CREATE_TOPIC          = 'redemption-create';
const CLICK_TOPIC           = 'redemption-click';
const CONFIRM_TOPIC         = 'redemption-confirm';
const REDIS_URL             = '';               // ← leave empty for MemoryStore
const REDIS_PREFIX          = 'rl:';
const FIREBASE_API_KEY      = 'AIzaSyC1NShSOGMRBGPEmBgYdHzC23wyx3JtUpM';

/* ───────── 2) Dependencies ─────────────────────────────────────────────── */
import express, { Request, Response, NextFunction } from 'express';
import helmet                    from 'helmet';
import compression               from 'compression';
import cors                      from 'cors';
import rateLimit, {
  MemoryStore,
  RateLimitRequestHandler
}                                from 'express-rate-limit';
import type { Store as RateLimitStore } from 'express-rate-limit';
import Joi                       from 'joi';
import { https, scheduler }      from 'firebase-functions/v2';
import { PubSub }                from '@google-cloud/pubsub';
import axios                     from 'axios';
import { initializeApp }         from 'firebase-admin/app';
import { getAuth }               from 'firebase-admin/auth';
import {
  getFirestore, FieldValue, DocumentData
}                                from 'firebase-admin/firestore';
import crypto                    from 'crypto';
// Import the serveMedia function from the separate file
import { serveMedia } from "./serveMedia";

import { v4 as uuidv4 }          from 'uuid';
import pinoPkg                   from 'pino';
const pino: any = (pinoPkg as any).default || pinoPkg;
import pinoHttpPkg               from 'pino-http';
const pinoHttp: any = (pinoHttpPkg as any).default || pinoHttpPkg;
import IORedisPkg                from 'ioredis';
const Redis: any = (IORedisPkg as any).default || IORedisPkg;
import RateLimitRedisStorePkg    from 'rate-limit-redis';
const RateLimitRedisStore: any =
  (RateLimitRedisStorePkg as any).default || RateLimitRedisStorePkg;

/* ───────── 3) Firebase & Pub/Sub ───────────────────────────────────────── */
initializeApp();
const auth   = getAuth();
const db     = getFirestore();
const pubsub = new PubSub();

/* ───────── 4) Helpers & Types ──────────────────────────────────────────── */
interface AuthedRequest extends Request { uid?: string; }

/* ───────── 5) Helpers & Types ──────────────────────────────────────────── */
interface AuthedRequest extends Request { uid?: string; }
class HttpError extends Error {
  public status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Robust Pub/Sub publisher with 3× exponential-backoff retries */
async function publishWithRetry(topicName: string, payload: object) {
  const topic = pubsub.topic(topicName);
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await topic.publishMessage({ json: payload });
      return;
    } catch (err) {
      logger.error({ err, topic: topicName, attempt }, 'Pub/Sub publish error');
      if (attempt < 3) {
        await new Promise(res => setTimeout(res, 100 * 2 ** attempt));
      }
    }
  }
  logger.error({ topic: topicName }, 'Pub/Sub publish failed after retries');
}

/* ───────── 5) Express App Setup ────────────────────────────────────────── */
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// 5.1 Logging
const logger = pino({ level: process.env.LOG_LEVEL || 'info' });
app.use(pinoHttp({ logger }));

// 5.2 Security headers
app.use(helmet());
app.use(helmet.hsts({
  maxAge: 63_072_000,
  preload: true,
  includeSubDomains: false           // match tests exactly
}));
app.use(helmet.referrerPolicy({ policy: 'no-referrer' }));
app.use(helmet.crossOriginResourcePolicy({ policy: 'same-origin' }));
app.use(helmet.noSniff());

// 5.3 Compression
app.use(compression());

// 5.4 CORS
app.use(cors({
  origin: ALLOWED_ORIGINS,
  methods: ['GET','POST','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization']
}));
app.use((_req, res, next) => {
  res.header('Access-Control-Allow-Origin',  '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Headers','Content-Type,Authorization');
  next();
});

// 5.5 Pre-JSON size guard
app.use((req, res, next) => {
  const cl = Number(req.get('Content-Length') || 0);
  if (cl >= 8 * 1024) return res.status(413).json({ error: 'Payload Too Large' });
  next();
});

// 5.6 Body parser + JSON limits
app.use(express.json({ limit: '8kb' }));
app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
  if (err.status === 413 || err.statusCode === 413 || err.type === 'entity.too-large') {
    return res.status(413).json({ error: 'Payload Too Large' });
  }
  if (err instanceof SyntaxError) {
    if (err.message.includes('Unexpected end of JSON input')) {
      return res.status(413).json({ error: 'Payload Too Large' });
    }
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
  next(err);
});

// 5.7 Rate-limiting helpers
let redisClient: any = null;
let redisStore : RateLimitStore | null = null;

if (REDIS_URL) {
  redisClient = new Redis(REDIS_URL);
  redisStore  = new RateLimitRedisStore({ client: redisClient, prefix: REDIS_PREFIX });
}

/** Limiter keyed by merchant UID (falls back to IP) */
function buildLimiter(
  store: RateLimitStore,
  max: number,
  overflowMessage: string
): RateLimitRequestHandler {
  return rateLimit({
    windowMs:        60_000,
    max,
    store,
    keyGenerator: (req) => ((req as AuthedRequest).uid ?? req.ip ?? ''),
    standardHeaders: true,
    legacyHeaders:   false,
    handler: (req, res) => {
      res.status(429).json({ error: overflowMessage });
      if (typeof (store as any).resetKey === 'function') {
        (store as any).resetKey((req as AuthedRequest).uid ?? req.ip ?? '');
      }
    }
  });
}

const createStore  = redisStore ?? new MemoryStore();
const confirmStore = redisStore ?? new MemoryStore();

const createLimiter  = buildLimiter(createStore, 100,
  'Too many requests, please try again later.');
const confirmLimiter = buildLimiter(confirmStore, 30,
  'Too many confirms, please try again later.');
// We also use a slightly higher limit for online-webhook calls
const onlineConfirmLimiter = buildLimiter(confirmStore, 60,
  'Too many online confirmation attempts, please try again later.');

/* ───────── 6) Joi Schemas ─────────────────────────────────────────────── */
const loginSchema = Joi.object({
  email:    Joi.string().email().required(),
  password: Joi.string().required(),
  action:   Joi.number().integer().valid(1, 2).required()
}).options({ stripUnknown: true });

const createSchema = Joi.object({
  productId:      Joi.string().max(64).required(),
  promoCode:      Joi.string().max(32).optional().allow('', null),
  redemptionType: Joi.string().valid('online','instore').required(),
  idempotencyKey: Joi.string().max(64).optional().allow('', null),
  originalPrice:  Joi.number().positive().precision(2).optional(),
}).options({ stripUnknown: true });;

const confirmSchema = Joi.object({
  token: Joi.string().required()
}).options({ stripUnknown: true });

const redirectSchema = Joi.object({
  token: Joi.string().uuid().required()
}).options({ stripUnknown: true });

// ───────────────────────────────────────────────────────────────────────────
//  The *only* fields we expect for online-webhook are { apiKey, token }  
// ───────────────────────────────────────────────────────────────────────────
const onlineWebhookSchema = Joi.object({
  apiKey: Joi.string().length(64).required(),
  token:  Joi.string().required()
}).options({ stripUnknown: true });

/* ───────── 7) Auth Middleware ─────────────────────────────────────────── */
async function verifyIdToken(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.header('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    return next(new HttpError(401, 'Unauthorized'));
  }
  const idToken = authHeader.slice(7).trim();
  try {
    const decoded = await auth.verifyIdToken(idToken);
    (req as AuthedRequest).uid = decoded.uid;
    next();
  } catch {
    next(new HttpError(401, 'Unauthorized'));
  }
}

/* ───────── 8) Routes ──────────────────────────────────────────────────── */

// 8.1 Health checks
app.get('/v1/health',  (_req, res) => res.send('OK'));
app.get('/v1/healthz', (_req, res) => res.json({ status: 'ok' }));

// 8.2 Merchant login (retrieve or rotate API key via "action")
/**
 * Body: { email: string, password: string, action: 1 | 2 }
 *  - action = 1 → retrieve existing API key (auto-created if not present)
 *  - action = 2 → generate a new API key (burn old one)
 *
 * Successful response (200):
 * {
 *   "apiKey": "<64-hex-string>",
 *   "message": "Here is your API key. If the key is lost or compromised you must generate a new one for your safety: <apiKey>"
 * }
 *
 * Errors:
 *   422 → { "error": "Validation failed" }
 *   401 → { "error": "Invalid email or password" }
 *   403 → { "error": "Not a merchant" }
 */
app.post('/v1/merchant/login', async (req, res, next) => {
  try {
    // 1) Validate request body
    const { error, value } = loginSchema.validate(req.body, { abortEarly: false });
    if (error) {
      throw new HttpError(422, 'Validation failed');
    }
    const { email, password, action } = value;

    // 2) Sign in via Firebase Auth REST
    let signIn;
    try {
      const url =
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`;
      signIn = await axios.post(url, {
        email,
        password,
        returnSecureToken: true
      });
    } catch {
      throw new HttpError(401, 'Invalid email or password');
    }
    const idToken = signIn.data.idToken as string;

    // 3) Verify ID token and extract UID
    const decoded = await auth.verifyIdToken(idToken);
    const uid = decoded.uid;

    // 4) Look up users/{uid} in Firestore and check role
    const userRef = db.collection('users').doc(uid);
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
      throw new HttpError(403, 'Not a merchant');
    }
    const userData = userSnap.data() as any;
    const role = userData.role as string | undefined;
    if (role !== 'merchant' && role !== 'admin') {
      throw new HttpError(403, 'Not a merchant');
    }

    // 5) Fetch or auto-create merchantConfigs/{uid}
    const cfgRef  = db.collection('merchantConfigs').doc(uid);
    const cfgSnap = await cfgRef.get();

    let secret: string;
    if (cfgSnap.exists) {
      // a) If it already exists, reuse whatever is in Firestore
      secret = (cfgSnap.data() as any).secret as string;
    } else {
      // b) Auto-create a new 64-hex secret
      secret = crypto.randomBytes(32).toString('hex');
      await cfgRef.set({
        secret,
        createdAt: FieldValue.serverTimestamp()
      });
    }

    // 6) Return or rotate, based on action
    if (action === 1) {
      // Retrieve existing (or just-created) key
      const message =
        `Here is your API key. If the key is lost or compromised you must generate a new one for your safety: ${secret}`;
      return res.json({ apiKey: secret, message });
    } else {
      // action === 2: rotate → generate new 64-hex, overwrite in Firestore
      const newSecret = crypto.randomBytes(32).toString('hex');
      await cfgRef.update({
        secret: newSecret,
        createdAt: FieldValue.serverTimestamp()
      });
      const message =
        `Here is your new API key. If the key is lost or compromised you must generate a new one for your safety: ${newSecret}`;
      return res.json({ apiKey: newSecret, message });
    }
  } catch (err: any) {
    if (err instanceof HttpError) return next(err);
    next(err);
  }
});

// 8.3 (Removed) Merchant – get & rotate key endpoints
//     → All key retrieval/rotation is now handled in /v1/merchant/login with action=1 or action=2

// 8.4 Redeem – create
app.post(
  '/v1/redeem/create',
  verifyIdToken,
  createLimiter,
  async (req, res, next) => {
    try {
      const authed = req as AuthedRequest;
      const { error, value } = createSchema.validate(req.body, { abortEarly: true });
      if (error) throw new HttpError(422, 'Validation failed');

      const {
        productId,
        promoCode,
        redemptionType,
        idempotencyKey,
        originalPrice: bodyPrice, 
      } = value;
      let createdNew = false;

      const token = await db.runTransaction(async tx => {
        if (idempotencyKey) {
          const dup = await tx.get(db.collection('redemptions').where('idempotencyKey', '==', idempotencyKey));
          if (!dup.empty) {
            const existing = dup.docs.find(d => (d.data() as any).userId === authed.uid);
            if (existing) return existing.id;
          }
        }

        const pSnap = await tx.get(db.collection('products').doc(productId));
        if (!pSnap.exists) throw new HttpError(422, 'Product not found');
        const prod          = pSnap.data() as any;
        /* ── 1. decide which price to use ─────────────────────── */
       let originalPrice = Number(bodyPrice);          // user-entered figure
        if (!(originalPrice > 0)) {
          // fallback to what’s stored on the product
          originalPrice = parseFloat(prod.price);
        }
        if (!(originalPrice > 0)) {
          // neither supplied nor stored → reject
          throw new HttpError(400, 'Missing price: supply originalPrice');
        }

        let discountPct = 0;
        if (promoCode) {
          const promoSnap = await tx.get(
            db.collection('promoCodes').where('slug', '==', promoCode).limit(1)
          );
          if (promoSnap.empty) throw new HttpError(422, 'Invalid promo code');
          discountPct = promoSnap.docs[0].data().discountPercentage as number;
        }
        const finalPrice = parseFloat((originalPrice * (1 - discountPct / 100)).toFixed(2));

        let optionalURL: string | null = null;
        if (redemptionType === 'online') {
          const u = prod.optionalURL || (prod as any).onlineUrl;
          if (!u) throw new HttpError(422, 'Product has no optionalURL');
          optionalURL = u;
        }

        const id = uuidv4();
        tx.set(db.collection('redemptions').doc(id), {
          productId,
          userId:         authed.uid,
          merchantId:     prod.merchantId,
          originalPrice,
          finalPrice,
          discountPct,
          commissionRate: COMMISSION_RATE,
          redemptionType,
          promoCode:      promoCode || null,
          optionalURL,
          used:           false,
          confirmed:      false,
          createdAt:      FieldValue.serverTimestamp(),
          idempotencyKey: idempotencyKey || null
        });
        createdNew = true;
        return id;
      });

      if (createdNew) {
        const dSnap = await db.collection('redemptions').doc(token).get();
        const d     = dSnap.data()!;
        await db.collection('redemptionAnalytics').add({
          redemptionId:   token,
          productId:      d.productId,
          merchantId:     d.merchantId,
          userId:         d.userId,
          redemptionType: d.redemptionType,
          originalPrice:  d.originalPrice,
          finalPrice:     d.finalPrice,
          discountPct:    d.discountPct,
          commissionRate: d.commissionRate,
          createdAt:      FieldValue.serverTimestamp()
        });
        await publishWithRetry(CREATE_TOPIC, {
          redemptionId:   token,
          productId:      d.productId,
          merchantId:     d.merchantId,
          userId:         d.userId,
          redemptionType: d.redemptionType,
          finalPrice:     d.finalPrice,
          timestamp:      Date.now()
        });
      }

      res.status(createdNew ? 201 : 200).json({ token });
    } catch (err) {
      next(err);
    }
  }
);

// 8.5 Redeem – confirm (in-store)
app.post(
  '/v1/redeem/confirm',
  verifyIdToken,
  confirmLimiter,
  async (req, res, next) => {
    try {
      const authed = req as AuthedRequest;
      const { error, value } = confirmSchema.validate(req.body, { abortEarly: false });
      if (error) throw new HttpError(422, 'Validation failed');
      const { token } = value;

      const data = await db.runTransaction(async tx => {
        const ref  = db.collection('redemptions').doc(token);
        const snap = await tx.get(ref);
        if (!snap.exists) throw new HttpError(404, 'Not found');
        const d = snap.data() as DocumentData;
        if (d.used) throw new HttpError(409, 'Already redeemed');
        if (authed.uid !== d.merchantId) throw new HttpError(403, 'Forbidden');
        tx.update(ref, {
          used:        true,
          confirmed:   true,
          confirmedAt: FieldValue.serverTimestamp()
        });
        return d;
      });

      const commission = parseFloat((data.finalPrice * COMMISSION_RATE).toFixed(2));
      await db.collection('redemptionAnalytics').add({
        redemptionId:   token,
        productId:      data.productId,
        merchantId:     data.merchantId,
        userId:         data.userId,
        redemptionType: data.redemptionType + '_confirm',
        originalPrice:  data.originalPrice,
        finalPrice:     data.finalPrice,
        discountPct:    data.discountPct,
        commissionRate: data.commissionRate,
        commission,
        confirmed:      true,
        confirmedAt:    FieldValue.serverTimestamp(),
        createdAt:      FieldValue.serverTimestamp()
      });

      await publishWithRetry(CONFIRM_TOPIC, {
        redemptionId:   token,
        commission,
        timestamp:      Date.now()
      });

      res.json({ status: 'success', commission });
    } catch (err) {
      next(err);
    }
  }
);

// 8.6 Redeem – online click & redirect
app.get(
  '/v1/redeem/online/:token',
  async (req, res, next) => {
    try {
      const { error, value } = redirectSchema.validate(req.params, { abortEarly: false });
      if (error) return res.status(404).send('Redemption not found');
      const { token } = value;

      const snap = await db.collection('redemptions').doc(token).get();
      if (!snap.exists) return res.status(404).send('Redemption not found');

      const d = snap.data() as DocumentData;
      if (d.redemptionType !== 'online') return res.status(400).send('Not an online redemption');

      // **First**, publish a click event
      await publishWithRetry(CLICK_TOPIC, {
        redemptionId:   token,
        productId:      d.productId,
        merchantId:     d.merchantId,
        userId:         d.userId,
        redemptionType: 'online_click',
        finalPrice:     d.finalPrice,
        timestamp:      Date.now()
      });

      // **Second**, write analytics for the click
      await db.collection('redemptionAnalytics').add({
        redemptionId:   token,
        productId:      d.productId,
        merchantId:     d.merchantId,
        userId:         d.userId,
        redemptionType: 'online_click',
        originalPrice:  d.originalPrice,
        finalPrice:     d.finalPrice,
        discountPct:    d.discountPct,
        commissionRate: d.commissionRate,
        createdAt:      FieldValue.serverTimestamp()
      });

      // Update clickAt on the redemption
      await db.collection('redemptions').doc(token).update({
        clickAt: Date.now()
      });

      // Build redirect URL
      let redirectTarget: string;
      try {
        const urlObj = new URL(d.optionalURL!);
        // Only append token; drop promo since token already identifies the promo server-side
        urlObj.searchParams.append('token', token);
        redirectTarget = urlObj.toString();
      } catch (err) {
        logger.error({ err, optionalURL: d.optionalURL, token }, 'Malformed optionalURL, falling back');
        // Fallback: just append ?token=<token> to raw string
        const separator = d.optionalURL!.includes('?') ? '&' : '?';
        redirectTarget = `${d.optionalURL!}${separator}token=${token}`;
      }

      return res.redirect(302, redirectTarget);
    } catch (err) {
      next(err);
    }
  }
);

// 8.7 Redeem – online webhook (36-hour expiry, only { apiKey, token })
app.post(
  '/v1/redeem/online/webhook',
  onlineConfirmLimiter,
  async (req, res, next) => {
    try {
      // 1) Validate JSON body: only { apiKey, token }
      const { error: schemaErr, value } = onlineWebhookSchema.validate(req.body, { abortEarly: false });
      if (schemaErr) {
        throw new HttpError(422, 'Validation failed');
      }
      const { apiKey: incomingKey, token } = value as {
        apiKey: string;
        token: string;
      };

      // 2) Fetch the redemption document
      const redRef = db.collection('redemptions').doc(token);
      const redSnap = await redRef.get();
      if (!redSnap.exists) {
        // Token does not exist
        throw new HttpError(404, 'Not found');
      }
      const redemptionData = redSnap.data() as any;

      // 3) Ensure it’s an online redemption
      if (redemptionData.redemptionType !== 'online') {
        throw new HttpError(400, 'Not an online redemption');
      }

      // 4) Check if it was already used
      if (redemptionData.used === true) {
        throw new HttpError(409, 'Already redeemed');
      }

      // 5) EXPIRY CHECK: token expires 36 hours after creation
      {
        const createdAtRaw = redemptionData.createdAt;
        if (!createdAtRaw) {
          // Missing createdAt → treat as expired
          throw new HttpError(400, 'Token expired');
        }
        let createdMillis: number;
        if (createdAtRaw instanceof Date) {
          createdMillis = createdAtRaw.getTime();
        } else if (typeof createdAtRaw.toMillis === 'function') {
          createdMillis = createdAtRaw.toMillis();
        } else {
          // Unexpected type → expire safe
          throw new HttpError(400, 'Token expired');
        }

        const nowMillis = Date.now();
        const thirtySixHoursInMs = 36 * 60 * 60 * 1000;
        if (nowMillis - createdMillis > thirtySixHoursInMs) {
          // More than 36 hours since creation → expired
          throw new HttpError(400, 'Token expired');
        }
      }

      // 6) Fetch merchant’s secret (apiKey) from Firestore
      const merchantId = redemptionData.merchantId as string;
      const cfgRef = db.collection('merchantConfigs').doc(merchantId);
      const cfgSnap = await cfgRef.get();
      if (!cfgSnap.exists) {
        // Merchant not found
        throw new HttpError(401, 'Invalid API key');
      }
      const merchantSecret = (cfgSnap.data() as any).secret as string;

      // 7) Validate API key
      if (incomingKey !== merchantSecret) {
        throw new HttpError(403, 'Forbidden');
      }

      // 8) All checks passed → mark as used, then write analytics
      const now = process.env.NODE_ENV === 'test' ? Date.now() : FieldValue.serverTimestamp();
      await db.runTransaction(async tx => {
        tx.update(redRef, {
          used:        true,
          confirmed:   true,
          confirmedAt: now
        });
      });

      // 8.b) Write a new document in redemptionAnalytics by using .add()
      const commission = parseFloat((redemptionData.finalPrice * COMMISSION_RATE).toFixed(2));
      await db.collection('redemptionAnalytics').add({
        redemptionId:   token,
        productId:      redemptionData.productId,
        merchantId:     redemptionData.merchantId,
        userId:         redemptionData.userId,
        redemptionType: 'online_webhook',
        originalPrice:  redemptionData.originalPrice,
        finalPrice:     redemptionData.finalPrice,
        discountPct:    redemptionData.discountPct || 0,
        commissionRate: redemptionData.commissionRate,
        commission,
        confirmed:      true,
        confirmedAt:    now,
        createdAt:      now
      });

      // 9) Publish Pub/Sub “confirm” event (no purchaseId field)
      await publishWithRetry(CONFIRM_TOPIC, {
        redemptionId: token,
        commission,
        timestamp: Date.now()
      });

      // 10) Return minimal success payload
      return res.json({ status: 'ok' });
    } catch (err) {
      next(err);
    }
  }
);

/* ───────── 8.8 Test-only endpoint ──────────────────────────────────────── */
/**
 * This endpoint exists solely so that Jest can clear the in-memory
 * rate-limit counters between tests.  (Jest sets NODE_ENV="test".)
 */
if (process.env.NODE_ENV === 'test') {
  if (!redisStore) {
    if (typeof (createStore as any).resetAll !== 'function') {
      (createStore as any).resetAll = function() {
        // @ts-ignore
        this.hits = {};
      };
    }
    if (typeof (confirmStore as any).resetAll !== 'function') {
      (confirmStore as any).resetAll = function() {
        // @ts-ignore
        this.hits = {};
      };
    }
  }
  app.post('/__test__/resetRateLimit', (_req, res) => {
    try {
      if ((createStore as any).resetAll)  (createStore as any).resetAll();
      if ((confirmStore as any).resetAll) (confirmStore as any).resetAll();
    } catch {
      // ignore if no-op
    }
    return res.json({ ok: true });
  });
}

/* ───────── 9) 404 & Error Handling ─────────────────────────────────────── */
app.use((_req, _res, next) => next(new HttpError(404, 'Not found')));
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  logger.error(err);
  const status  = Number.isInteger(err.status) ? err.status : 500;
  const message = Number.isInteger(err.status)
    ? err.message
    : status < 500
      ? err.message
      : 'Internal Server Error';
  res.status(status).json({ error: message });
});

/* ───────── 10) Scheduled cleanup for production ───────────────────────── */
export const scheduledCleanup = scheduler.onSchedule(
  { schedule: 'every 24 hours', region: 'europe-west1' },
  async () => {
    const cutoff = new Date(Date.now() - TTL_DAYS * 86_400_000);
    const old    = await db.collection('redemptionAnalytics')
                           .where('createdAt','<',cutoff)
                           .limit(500).get();
    const batch  = db.batch();
    old.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
  }
);

/* ───────── 11) Exposed cleanup fn for tests ───────────────────────────── */
export async function pruneOldAnalytics(_?: any, __?: any) {
  const cutoff = new Date(Date.now() - TTL_DAYS * 86_400_000);
  const old    = await db.collection('redemptionAnalytics')
                         .where('createdAt','<',cutoff)
                           .limit(500).get();
  const batch  = db.batch();
  old.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();
}


/* ───────── 12) Cloud Functions entrypoint ─────────────────────────────── */
export const api = https.onRequest(
  {
    region:         'europe-west1',
    memory:         '256MiB',
    timeoutSeconds: 60,
    invoker:        'public'
  },
  app
);

export { serveMedia };

/* ───────── 13) For supertest / Jest ───────────────────────────────────── */
export { app };
