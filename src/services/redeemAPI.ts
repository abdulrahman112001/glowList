/* ──────────────────────────────────────────────────────────────
 * redeemAPI.ts · All redemption-related network helpers
 * – Supports dynamic (user-entered) prices
 * – Idempotent by default via uuid v4
 * – Fully typed end-to-end
 * ---------------------------------------------------------------- */

import auth from '@react-native-firebase/auth';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

/* ───────── constants ───────────────────────────────────────── */

export const BASE = 'https://api-dx77xghrpq-ew.a.run.app/v1';

/* ───────── generic helpers ─────────────────────────────────── */

async function retry<T>(
  fn: () => Promise<T>,
  attempts = 3,
  delay = 500,
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (attempts <= 1) throw err;
    await new Promise(res => setTimeout(res, delay));
    return retry(fn, attempts - 1, delay * 2);
  }
}

async function fetchWithTimeout(
  url: string,
  opts: RequestInit,
  ms = 6000,
): Promise<Response> {
  const ctl   = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctl.signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('Network request timed out');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function getIdToken(): Promise<string> {
  const user = auth().currentUser;
  if (!user) throw new Error('Not authenticated');
  return user.getIdToken(); // fresh enough; no force-refresh
}

/* ───────── API payload/return types ────────────────────────── */

export interface RedemptionCreatePayload {
  productId: string;
  promoCode?: string | null;
  redemptionType?: 'instore' | 'online';
  /** Full *pre-discount* price typed in by the user (optional). */
  originalPrice?: number;
  /** Discount percentage (can be 0 if no discount). */
  discountPercentage?: number;
}

/* ───────── public helpers ──────────────────────────────────── */

/** Create a redemption → returns one-time token the merchant scans. */
export async function createRedemption(
  payload: RedemptionCreatePayload,
): Promise<string> {
  const idToken        = await getIdToken();
  const idempotencyKey = uuidv4();

  const body: Record<string, unknown> = {
    productId: payload.productId,
    redemptionType: payload.redemptionType ?? 'instore',
    idempotencyKey,
    ...(payload.promoCode ? { promoCode: payload.promoCode } : {}),
  };

  // ✅ بس نضيف الخصم لو > 0
  if (typeof payload.discountPercentage === 'number') {
    body.discountPercentage = payload.discountPercentage ?? 0;
  }

  if (typeof payload.originalPrice === 'number' && payload.originalPrice > 0) {
    body.originalPrice = payload.originalPrice;
  }

  console.log('Redeem body →', body);

  const res = await retry(() =>
    fetchWithTimeout(`${BASE}/redeem/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(body),
    }),
  );

  const json = await res.json().catch(async () => {
    throw new Error(`Unexpected server response: ${await res.text()}`);
  });

  if (!res.ok) {
    throw new Error(json?.error || `Error ${res.status}`);
  }
  if (typeof json.token !== 'string') {
    throw new Error(`Invalid token in response: ${JSON.stringify(json)}`);
  }
  return json.token;
}

/** Merchant-side confirmation → returns commission owed to Glowlist. */
export async function confirmRedemption(
  token: string,
): Promise<{ commission: number }> {
  const idToken = await getIdToken();

  const res = await retry(() =>
    fetchWithTimeout(`${BASE}/redeem/confirm`, {
      method:  'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization:  `Bearer ${idToken}`,
      },
      body: JSON.stringify({ token }),
    }),
  );

  const json = await res.json().catch(async () => {
    throw new Error(`Unexpected server response: ${await res.text()}`);
  });

  if (!res.ok) {
    throw new Error(json?.error || `Error ${res.status}`);
  }
  if (typeof json.commission !== 'number') {
    throw new Error(`Invalid commission returned: ${JSON.stringify(json)}`);
  }
  return { commission: json.commission };
}