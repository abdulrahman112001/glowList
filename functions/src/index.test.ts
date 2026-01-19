import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import request from 'supertest';
import axios from 'axios';
import { app, pruneOldAnalytics } from './index';

// ---------------------
// Mock Axios for login
// ---------------------
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// ----------------------
// Mock Pub/Sub behavior
// ----------------------
const mockPubSubMessages: { topic: string; payload: any }[] = [];
jest.mock('@google-cloud/pubsub', () => ({
  PubSub: jest.fn(() => ({
    topic: (name: string) => ({
      publishMessage: jest.fn(async ({ json }) => {
        mockPubSubMessages.push({ topic: name, payload: json });
      }),
    }),
  })),
}));

// ----------------------------------
// In-memory Firestore “mock store”
// ----------------------------------
const mockStore: {
  users: Record<string, any>;
  redemptions: Record<string, any>;
  redemptionAnalytics: any[];
  promoCodes: Array<Record<string, any>>;
  products: Record<string, any>;
  merchantConfigs: Record<string, { secret: string; createdAt?: Date }>;
} = {
  users: {
    u1: { role: 'merchant' },
    u2: { role: 'merchant' },
    user1: { role: 'user' },
  },
  redemptions: {},
  redemptionAnalytics: [],
  promoCodes: [{ slug: 'PROMO10', discountPercentage: 10 }],
  products: {
    prod1: { name: 'Instore Product', price: '50', merchantId: 'u1', optionalURL: undefined },
    prod2: { name: 'Online Product', price: '100', merchantId: 'u1', optionalURL: 'https://merchant.example.com/p/online-1' },
    prod3: { name: 'Bad Online', price: '100', merchantId: 'u2', optionalURL: undefined },
    badPrice: { name: 'BadPrice', price: '0', merchantId: 'u1', optionalURL: 'https://merchant.example.com/p/bad' },
    badUrl: { name: 'BadUrl', price: '100', merchantId: 'u1', optionalURL: 'http://insecure.com' },
  },
  merchantConfigs: {
    u1: { secret: 'a'.repeat(64) },
    u2: { secret: 'b'.repeat(64) },
  },
};

jest.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: jest.fn(async (token: string) => {
      if (token === 'userTok') return { uid: 'user1' };
      if (token === 'u1Token') return { uid: 'u1' };
      if (token === 'u2Token') return { uid: 'u2' };
      throw new Error('Invalid token');
    }),
  }),
}));

jest.mock('firebase-admin/firestore', () => {
  const FieldValue = { serverTimestamp: () => new Date() };
  return {
    FieldValue,
    getFirestore: () => ({
      runTransaction: async (fn: any) =>
        fn({
          get: (ref: any) => ref.get(),
          set: (ref: any, obj: any) => ref.set(obj),
          update: (ref: any, obj: any) => ref.update(obj),
        }),
      batch: () => ({
        delete: (ref: any) => mockStore.redemptionAnalytics.splice(
          mockStore.redemptionAnalytics.findIndex(d => d === ref.data()),
          1
        ),
        commit: async () => {},
      }),
      collection: (name: string) => {
        if (name === 'users') {
          return {
            doc: (id?: string) => ({
              id,
              async get() {
                const data = mockStore.users[id!];
                return { exists: !!data, data: () => data };
              },
              set: (_: any) => { /* not needed */ },
              update: (_: any) => { /* not needed */ },
            }),
          };
        }
        if (name === 'redemptions' || name === 'products' || name === 'merchantConfigs') {
          return {
            doc: (id?: string) => ({
              id,
              async get() {
                const data = mockStore[name][id!];
                return { exists: !!data, data: () => data };
              },
              set(obj: any) {
                mockStore[name][id!] = obj;
              },
              update(obj: any) {
                mockStore[name][id!] = { ...mockStore[name][id!], ...obj };
              },
            }),
            where(field: string, op: string, val: any) {
              return {
                async get() {
                  const entries = Object.entries(mockStore[name])
                    .filter(([, d]) => (op === '==' ? d[field] === val : true))
                    .map(([i, d]) => ({ id: i, data: () => d }));
                  return { empty: entries.length === 0, docs: entries };
                },
                where: function() { return this; },
                limit: function() { return this; },
              };
            },
            add: async (obj: any) => {
              mockStore.redemptionAnalytics.push(obj);
              return { id: `ana_${mockStore.redemptionAnalytics.length}` };
            },
          };
        }
        if (name === 'promoCodes') {
          return {
            where(field: string, op: string, val: any) {
              return {
                limit: () => ({
                  async get() {
                    const pc = mockStore.promoCodes.find(p => p.slug === val);
                    if (!pc) return { empty: true, docs: [] };
                    return { empty: false, docs: [{ data: () => ({ discountPercentage: pc.discountPercentage }) }] };
                  },
                }),
              };
            },
          };
        }
        if (name === 'redemptionAnalytics') {
          return {
            add: async (obj: any) => {
              mockStore.redemptionAnalytics.push(obj);
              return { id: `ana_${mockStore.redemptionAnalytics.length}` };
            },
            where(field: string, op: string, val: any) {
              return {
                async get() {
                  const matches = mockStore.redemptionAnalytics.filter(d => (
                    op === '<' ? d[field] < val : d[field] === val
                  ));
                  return {
                    size: matches.length,
                    docs: matches.map(d => ({ ref: { data: () => d }, data: () => d }))
                  };
                },
                limit: (n: number) => ({
                  async get() {
                    const matches = mockStore.redemptionAnalytics
                      .filter(d => (op === '<' ? d[field] < val : d[field] === val))
                      .slice(0, n);
                    return {
                      size: matches.length,
                      docs: matches.map(d => ({ ref: { data: () => d }, data: () => d }))
                    };
                  },
                }),
              };
            },
          };
        }
        return {
          doc: () => ({ get: async () => ({ exists: false }), set: () => {}, update: () => {} }),
          where: () => ({ limit: () => ({ async get() { return { empty: true, docs: [] }; } }) }),
          add: async () => ({ id: 'x' }),
        };
      },
    }),
  };
});

describe('Redeem API Comprehensive Tests', () => {
  let instoreToken: string;
  let onlineToken: string;
  let apiKey: string;
  let apiKey2: string; // For merchant u2

  beforeEach(async () => {
    mockStore.redemptions = {};
    mockStore.redemptionAnalytics = [];
    mockStore.users = {
      u1: { role: 'merchant' },
      u2: { role: 'merchant' },
      user1: { role: 'user' },
    };
    mockStore.merchantConfigs = {
      u1: { secret: 'a'.repeat(64) },
      u2: { secret: 'b'.repeat(64) },
    };
    mockPubSubMessages.length = 0;
    jest.clearAllMocks();

    // Reset rate-limit before every test
    await request(app).post('/__test__/resetRateLimit');
  });

  // ───────── Health Checks ─────────
  describe('Health Checks', () => {
    it('GET /v1/health → 200 OK', async () => {
      const res = await request(app).get('/v1/health');
      expect(res.status).toBe(200);
      expect(res.text).toBe('OK');
    });
    it('GET /v1/healthz → 200 {status:ok}', async () => {
      const res = await request(app).get('/v1/healthz');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok' });
    });
    it('Invalid route → 404 Not found', async () => {
      const res = await request(app).get('/v1/does-not-exist');
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'Not found' });
    });
  });

  // ────────────────────────────────────────────────────────────────
  // Merchant Login & Key Management (merged endpoint)
  // ────────────────────────────────────────────────────────────────
  describe('Merchant Login & Key Management (POST /v1/merchant/login)', () => {
    it('Missing payload fields → 422', async () => {
      const res = await request(app)
        .post('/v1/merchant/login')
        .send({ email: 'x@x.com', password: 'pw' }); // missing "action"
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: 'Validation failed' });
    });

    it('Invalid email format → 422', async () => {
      const res = await request(app)
        .post('/v1/merchant/login')
        .send({ email: 'not-an-email', password: 'pw', action: 1 });
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: 'Validation failed' });
    });

    it('Invalid action value → 422', async () => {
      const res = await request(app)
        .post('/v1/merchant/login')
        .send({ email: 'x@x.com', password: 'pw', action: 3 });
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: 'Validation failed' });
    });

    it('Invalid credentials → 401', async () => {
      mockedAxios.post.mockRejectedValueOnce({ response: {} });
      const res = await request(app)
        .post('/v1/merchant/login')
        .send({ email: 'x@x.com', password: 'bad', action: 1 });
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'Invalid email or password' });
    });

    it('Non-merchant user → 403', async () => {
      mockedAxios.post.mockResolvedValueOnce({ data: { idToken: 'userTok' } });
      const res = await request(app)
        .post('/v1/merchant/login')
        .send({ email: 'u@e.com', password: 'pw', action: 1 });
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'Not a merchant' });
    });

    it('Retrieve existing API key (action=1) → 200 + apiKey', async () => {
      mockedAxios.post.mockResolvedValueOnce({ data: { idToken: 'u1Token' } });
      const res = await request(app)
        .post('/v1/merchant/login')
        .send({ email: 'm@e.com', password: 'pw', action: 1 });
      expect(res.status).toBe(200);
      expect(res.body.apiKey).toHaveLength(64);
      expect(res.body.apiKey).toBe('a'.repeat(64));
      expect(res.body.message).toMatch(/Here is your API key.*a{64}/);
      apiKey = res.body.apiKey;
    });

    it('Rotate API key (action=2) → 200 + new apiKey', async () => {
      mockedAxios.post.mockResolvedValueOnce({ data: { idToken: 'u1Token' } });
      const before = mockStore.merchantConfigs.u1.secret;
      const res = await request(app)
        .post('/v1/merchant/login')
        .send({ email: 'm@e.com', password: 'pw', action: 2 });
      expect(res.status).toBe(200);
      expect(res.body.apiKey).toHaveLength(64);
      expect(res.body.apiKey).not.toBe(before);
      expect(res.body.message).toMatch(/Here is your new API key.*[a-f0-9]{64}/);
      apiKey = res.body.apiKey;
      expect(mockStore.merchantConfigs.u1.secret).toBe(apiKey);
    });
  });

  // ────────────────────────────────────────────────────────────────
  // Redemption Creation
  // ────────────────────────────────────────────────────────────────
  describe('Redemption Creation', () => {
    it('Missing auth → 401', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .send({ productId: 'prod1', redemptionType: 'instore' });
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'Unauthorized' });
    });

    it('Invalid JSON payload → 400', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Content-Type', 'application/json')
        .set('Authorization', 'Bearer u1Token')
        .send('{ not: "json" ');
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Invalid JSON payload' });
    });

    it('Overly large JSON → 413', async () => {
      const big = { data: 'x'.repeat(9 * 1024) };
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .set('Content-Length', '8192')
        .send(big);
      expect(res.status).toBe(413);
      expect(res.body).toEqual({ error: 'Payload Too Large' });
    });

    it('Missing redemptionType → 422', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod1' });
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: 'Validation failed' });
    });

    it('Invalid redemptionType → 422', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod1', redemptionType: 'invalid' });
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: 'Validation failed' });
    });

    it('Invalid product → 422', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'nope', redemptionType: 'instore' });
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: 'Product not found' });
    });

    it('Bad price (product price = 0, no originalPrice) → 400', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'badPrice', redemptionType: 'instore' });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Missing price: supply originalPrice' });
    });

    it('Invalid promo code → 422', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod2', redemptionType: 'online', promoCode: 'NOPE' });
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: 'Invalid promo code' });
    });

    it('Missing optionalURL for online → 422', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod3', redemptionType: 'online' });
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: 'Product has no optionalURL' });
    });

    it('In-store create → 201 + analytics + Pub/Sub', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod1', redemptionType: 'instore', idempotencyKey: 'k1' });
      expect(res.status).toBe(201);
      expect(typeof res.body.token).toBe('string');
      instoreToken = res.body.token;

      const redemption = mockStore.redemptions[instoreToken];
      expect(redemption).toMatchObject({
        productId: 'prod1',
        userId: 'u1',
        merchantId: 'u1',
        originalPrice: 50,
        finalPrice: 50,
        discountPct: 0,
        commissionRate: 0.1,
        redemptionType: 'instore',
        used: false,
        confirmed: false,
        idempotencyKey: 'k1',
      });

      expect(mockStore.redemptionAnalytics).toHaveLength(1);
      expect(mockStore.redemptionAnalytics[0]).toMatchObject({
        redemptionId: instoreToken,
        productId: 'prod1',
        merchantId: 'u1',
        userId: 'u1',
        redemptionType: 'instore',
        originalPrice: 50,
        finalPrice: 50,
        discountPct: 0,
        commissionRate: 0.1,
      });

      expect(mockPubSubMessages).toHaveLength(1);
      expect(mockPubSubMessages[0]).toMatchObject({
        topic: 'redemption-create',
        payload: {
          redemptionId: instoreToken,
          productId: 'prod1',
          merchantId: 'u1',
          userId: 'u1',
          redemptionType: 'instore',
          finalPrice: 50,
        },
      });
    });

    it('Online create with promo → 201 + analytics + Pub/Sub', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod2', redemptionType: 'online', promoCode: 'PROMO10', idempotencyKey: 'k2' });
      expect(res.status).toBe(201);
      expect(typeof res.body.token).toBe('string');
      onlineToken = res.body.token;

      const redemption = mockStore.redemptions[onlineToken];
      expect(redemption).toMatchObject({
        productId: 'prod2',
        userId: 'u1',
        merchantId: 'u1',
        originalPrice: 100,
        finalPrice: 90,
        discountPct: 10,
        commissionRate: 0.1,
        redemptionType: 'online',
        promoCode: 'PROMO10',
        optionalURL: 'https://merchant.example.com/p/online-1',
        used: false,
        confirmed: false,
        idempotencyKey: 'k2',
      });

      expect(mockStore.redemptionAnalytics).toHaveLength(1);
      expect(mockStore.redemptionAnalytics[0]).toMatchObject({
        redemptionId: onlineToken,
        productId: 'prod2',
        merchantId: 'u1',
        userId: 'u1',
        redemptionType: 'online',
        originalPrice: 100,
        finalPrice: 90,
        discountPct: 10,
        commissionRate: 0.1,
      });

      expect(mockPubSubMessages).toHaveLength(1);
      expect(mockPubSubMessages[0]).toMatchObject({
        topic: 'redemption-create',
        payload: {
          redemptionId: onlineToken,
          productId: 'prod2',
          merchantId: 'u1',
          userId: 'u1',
          redemptionType: 'online',
          finalPrice: 90,
        },
      });
    });

    it('Idempotent create → 200 + same token', async () => {
      const first = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod1', redemptionType: 'instore', idempotencyKey: 'k3' });
      const second = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod1', redemptionType: 'instore', idempotencyKey: 'k3' });
      expect(second.status).toBe(200);
      expect(second.body.token).toBe(first.body.token);
      expect(mockStore.redemptionAnalytics).toHaveLength(1);
      expect(mockPubSubMessages).toHaveLength(1);
    });

    it('Create without idempotencyKey → 201', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod1', redemptionType: 'instore' });
      expect(res.status).toBe(201);
      expect(mockStore.redemptions[res.body.token].idempotencyKey).toBeNull();
    });

    it('Empty promoCode → 201 no discount', async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod2', redemptionType: 'online', promoCode: '' });
      expect(res.status).toBe(201);
      expect(mockStore.redemptions[res.body.token]).toMatchObject({
        finalPrice: 100,
        discountPct: 0,
        promoCode: null,
      });
    });

    it('Rate limit create >100 → 429', async () => {
      for (let i = 0; i < 100; i++) {
        await request(app)
          .post('/v1/redeem/create')
          .set('Authorization', 'Bearer u1Token')
          .send({ productId: 'prod1', redemptionType: 'instore', idempotencyKey: `r${i}` });
      }
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod1', redemptionType: 'instore', idempotencyKey: 'overflow' });
      expect(res.status).toBe(429);
      expect(res.body).toEqual({ error: 'Too many requests, please try again later.' });
    });
  });

  // ────────────────────────────────────────────────────────────────
  // In-Store Redemption Confirmation
  // ────────────────────────────────────────────────────────────────
  describe('In-Store Redemption Confirmation', () => {
    beforeEach(async () => {
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod1', redemptionType: 'instore', idempotencyKey: 'k4' });
      instoreToken = res.body.token;

      // Clear out any Pub/Sub messages from the "create" step
      mockPubSubMessages.length = 0;
    });

    it('Confirm → 200 + commission + analytics', async () => {
      const res = await request(app)
        .post('/v1/redeem/confirm')
        .set('Authorization', 'Bearer u1Token')
        .send({ token: instoreToken });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ status: 'success', commission: 5 });

      const redemption = mockStore.redemptions[instoreToken];
      expect(redemption).toMatchObject({ used: true, confirmed: true });

      expect(mockStore.redemptionAnalytics).toHaveLength(2);
      expect(mockStore.redemptionAnalytics[1]).toMatchObject({
        redemptionId: instoreToken,
        productId: 'prod1',
        merchantId: 'u1',
        userId: 'u1',
        redemptionType: 'instore_confirm',
        originalPrice: 50,
        finalPrice: 50,
        commission: 5,
        confirmed: true,
      });

      // Only one Pub/Sub message (from the confirm itself)
      expect(mockPubSubMessages).toHaveLength(1);
      expect(mockPubSubMessages[0]).toMatchObject({
        topic: 'redemption-confirm',
        payload: expect.objectContaining({ redemptionId: instoreToken, commission: 5 }),
      });
    });

    it('Confirm non-existent token → 404', async () => {
      const res = await request(app)
        .post('/v1/redeem/confirm')
        .set('Authorization', 'Bearer u1Token')
        .send({ token: 'nope' });
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'Not found' });
    });

    it('Confirm already used → 409', async () => {
      await request(app)
        .post('/v1/redeem/confirm')
        .set('Authorization', 'Bearer u1Token')
        .send({ token: instoreToken });
      const res = await request(app)
        .post('/v1/redeem/confirm')
        .set('Authorization', 'Bearer u1Token')
        .send({ token: instoreToken });
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: 'Already redeemed' });

      // Analytics count remains 2
      expect(mockStore.redemptionAnalytics).toHaveLength(2);
    });

    it('Confirm non-owner → 403', async () => {
      const res = await request(app)
        .post('/v1/redeem/confirm')
        .set('Authorization', 'Bearer userTok')
        .send({ token: instoreToken });
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'Forbidden' });
    });

    it('Missing auth → 401', async () => {
      const res = await request(app)
        .post('/v1/redeem/confirm')
        .send({ token: instoreToken });
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'Unauthorized' });
    });

    it('Missing token → 422', async () => {
      const res = await request(app)
        .post('/v1/redeem/confirm')
        .set('Authorization', 'Bearer u1Token')
        .send({});
      expect(res.status).toBe(422);
      expect(res.body).toEqual({ error: 'Validation failed' });
    });

    it('Rate limit confirm >30 → 429', async () => {
      for (let i = 0; i < 30; i++) {
        const c = await request(app)
          .post('/v1/redeem/create')
          .set('Authorization', 'Bearer u1Token')
          .send({ productId: 'prod1', redemptionType: 'instore', idempotencyKey: `c${i}` });
        await request(app)
          .post('/v1/redeem/confirm')
          .set('Authorization', 'Bearer u1Token')
          .send({ token: c.body.token });
      }
      const res = await request(app)
        .post('/v1/redeem/confirm')
        .set('Authorization', 'Bearer u1Token')
        .send({ token: instoreToken });
      expect(res.status).toBe(429);
      expect(res.body).toEqual({ error: 'Too many confirms, please try again later.' });
    });
  });

  // ────────────────────────────────────────────────────────────────
  // Online Redemption & Webhook
  // ────────────────────────────────────────────────────────────────
  describe('Online Redemption & Webhook', () => {
    beforeEach(async () => {
      // login u1 → get apiKey (action=1)
      mockedAxios.post.mockResolvedValueOnce({ data: { idToken: 'u1Token' } });
      const login = await request(app)
        .post('/v1/merchant/login')
        .send({ email: 'm@e.com', password: 'pw', action: 1 });
      apiKey = login.body.apiKey;

      // login u2 → get apiKey2 (action=1)
      mockedAxios.post.mockResolvedValueOnce({ data: { idToken: 'u2Token' } });
      const login2 = await request(app)
        .post('/v1/merchant/login')
        .send({ email: 'm2@e.com', password: 'pw', action: 1 });
      apiKey2 = login2.body.apiKey;

      // create an online redemption
      const res = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod2', redemptionType: 'online', promoCode: 'PROMO10', idempotencyKey: 'k5' });
      onlineToken = res.body.token;

      // create an in-store redemption so instoreToken is defined
      const inst = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'prod1', redemptionType: 'instore', idempotencyKey: 'kInstore' });
      instoreToken = inst.body.token;
    });

    it('Redirect → 302 + analytics + Pub/Sub', async () => {
      const res = await request(app).get(`/v1/redeem/online/${onlineToken}`);
      expect(res.status).toBe(302);

      // Now the redirect URL should contain only ?token=<uuid>
      expect(res.headers.location).toBe(
        `https://merchant.example.com/p/online-1?token=${encodeURIComponent(onlineToken)}`
      );

      // Analytics should have 3 rows:
      //  0 = (online-create), 1 = (instore-create), 2 = (online_click)
      expect(mockStore.redemptionAnalytics).toHaveLength(3);
      expect(mockStore.redemptionAnalytics[2]).toMatchObject({
        redemptionId: onlineToken,
        productId: 'prod2',
        merchantId: 'u1',
        userId: 'u1',
        redemptionType: 'online_click',
        originalPrice: 100,
        finalPrice: 90,
        discountPct: 10,
        commissionRate: 0.1,
      });

      // Pub/Sub should have 3 messages:
      //   0 = (online-create), 1 = (instore-create), 2 = (online-click)
      expect(mockPubSubMessages).toHaveLength(3);
      expect(mockPubSubMessages[2]).toMatchObject({
        topic: 'redemption-click',
        payload: {
          redemptionId: onlineToken,
          productId: 'prod2',
          merchantId: 'u1',
          userId: 'u1',
          redemptionType: 'online_click',
          finalPrice: 90,
        },
      });

      expect(mockStore.redemptions[onlineToken].clickAt).toBeDefined();
    });

    it('Redirect invalid token format → 404', async () => {
      const res = await request(app).get(`/v1/redeem/online/!${'a'.repeat(64)}`);
      expect(res.status).toBe(404);
      expect(res.text).toBe('Redemption not found');
    });

    it('Redirect non-existent token → 404', async () => {
      const res = await request(app).get('/v1/redeem/online/notfound');
      expect(res.status).toBe(404);
      expect(res.text).toBe('Redemption not found');
    });

    it('Redirect non-online redemption → 400', async () => {
      const res = await request(app).get(`/v1/redeem/online/${instoreToken}`);
      expect(res.status).toBe(400);
      expect(res.text).toBe('Not an online redemption');
    });

    it('Redirect malformed URL → 302 (logs error)', async () => {
      // Create a “badUrl” redemption that has an insecure (http://) optionalURL
      const r = await request(app)
        .post('/v1/redeem/create')
        .set('Authorization', 'Bearer u1Token')
        .send({ productId: 'badUrl', redemptionType: 'online' });
      const t = r.body.token;

      const redirect = await request(app).get(`/v1/redeem/online/${t}`);
      expect(redirect.status).toBe(302);
      expect(redirect.headers.location).toMatch(/^http:\/\/insecure\.com\/\?token=/);
    });

    it('Webhook success → 200 + analytics + Pub/Sub', async () => {
      // Simulate the “online click” first:
      await request(app).get(`/v1/redeem/online/${onlineToken}`);

      // Now call the webhook:
      const res = await request(app)
        .post('/v1/redeem/online/webhook')
        .send({ token: onlineToken, apiKey });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok' });

      const redemption = mockStore.redemptions[onlineToken];
      expect(redemption).toMatchObject({ used: true, confirmed: true });

      // Analytics should have 4 entries:
      //   0 = (online-create), 1 = (instore-create), 2 = (online-click), 3 = (online_webhook)
      expect(mockStore.redemptionAnalytics).toHaveLength(4);
      expect(mockStore.redemptionAnalytics[3]).toMatchObject({
        redemptionId: onlineToken,
        productId: 'prod2',
        merchantId: 'u1',
        userId: 'u1',
        redemptionType: 'online_webhook',
        originalPrice: 100,
        finalPrice: 90,
        discountPct: 10,
        commission: 9,
        confirmed: true,
      });

      // Pub/Sub count = 4 (last one is online_webhook)
      expect(mockPubSubMessages).toHaveLength(4);
      expect(mockPubSubMessages[3]).toMatchObject({
        topic: 'redemption-confirm',
        payload: { redemptionId: onlineToken, commission: 9 },
      });
    });

    it('Webhook non-existent token → 404', async () => {
      const res = await request(app)
        .post('/v1/redeem/online/webhook')
        .send({ token: 'notfound', apiKey });
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: 'Not found' });
    });

    it('Webhook expired token (>36h since create) → 400', async () => {
      // Back-date createdAt beyond 36 hours
      mockStore.redemptions[onlineToken].createdAt = { toMillis: () => Date.now() - 37 * 3600 * 1000 };

      const res = await request(app)
        .post('/v1/redeem/online/webhook')
        .send({ token: onlineToken, apiKey });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Token expired' });
    });

    it('Webhook already used → 409', async () => {
      // Simulate the “online click” first:
      await request(app).get(`/v1/redeem/online/${onlineToken}`);
      // First, do a successful webhook:
      await request(app)
        .post('/v1/redeem/online/webhook')
        .send({ token: onlineToken, apiKey });

      // Now attempt to “redeem” again with the same token:
      const res = await request(app)
        .post('/v1/redeem/online/webhook')
        .send({ token: onlineToken, apiKey });
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: 'Already redeemed' });

      // Analytics count remains at 4
      expect(mockStore.redemptionAnalytics).toHaveLength(4);
    });

    it('Webhook non-online redemption → 400', async () => {
      const res = await request(app)
        .post('/v1/redeem/online/webhook')
        .send({ token: instoreToken, apiKey });
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: 'Not an online redemption' });
    });

    it('Webhook wrong merchant → 403', async () => {
      // Simulate the “online click” first:
      await request(app).get(`/v1/redeem/online/${onlineToken}`);

      // Now try to redeem it with merchant u2’s API key:
      const res = await request(app)
        .post('/v1/redeem/online/webhook')
        .send({ token: onlineToken, apiKey: apiKey2 });
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ error: 'Forbidden' });
    });

    it('Webhook missing merchantConfig → 401', async () => {
      delete mockStore.merchantConfigs.u1;
      // Simulate the “online click” first:
      await request(app).get(`/v1/redeem/online/${onlineToken}`);

      const res = await request(app)
        .post('/v1/redeem/online/webhook')
        .send({ token: onlineToken, apiKey });
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ error: 'Invalid API key' });
    });
  });

  // ────────────────────────────────────────────────────────────────
  // Scheduled Cleanup
  // ────────────────────────────────────────────────────────────────
  describe('Scheduled Cleanup', () => {
    it('Prunes analytics older than 90 days', async () => {
      const oldDate = new Date(Date.now() - 91 * 24 * 3600 * 1000);
      mockStore.redemptionAnalytics.push(
        { redemptionId: 'old1', createdAt: oldDate },
        { redemptionId: 'old2', createdAt: oldDate },
        { redemptionId: 'new1', createdAt: new Date() }
      );

      await pruneOldAnalytics({} as any, {} as any);
      expect(mockStore.redemptionAnalytics).toHaveLength(1);
      expect(mockStore.redemptionAnalytics[0].redemptionId).toBe('new1');
    });

    it('Handles empty analytics', async () => {
      mockStore.redemptionAnalytics = [];
      await pruneOldAnalytics({} as any, {} as any);
      expect(mockStore.redemptionAnalytics).toHaveLength(0);
    });
  });

  // ────────────────────────────────────────────────────────────────
  // Security Headers and CORS
  // ────────────────────────────────────────────────────────────────
  describe('Security Headers and CORS', () => {
    it('Sets helmet security headers', async () => {
      const res = await request(app).get('/v1/health');
      expect(res.headers['strict-transport-security']).toBe('max-age=63072000; preload');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['cross-origin-resource-policy']).toBe('same-origin');
      expect(res.headers['x-powered-by']).toBeUndefined();
    });

    it('Sets CORS headers', async () => {
      const res = await request(app).get('/v1/health');
      expect(res.headers['access-control-allow-origin']).toBe('*');
      expect(res.headers['access-control-allow-methods']).toBe('GET,POST,OPTIONS');
      expect(res.headers['access-control-allow-headers']).toBe('Content-Type,Authorization');
    });
  });
});
