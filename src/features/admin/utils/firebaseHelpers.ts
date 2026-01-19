//path: GlowList/src/features/admin/utils/firebaseHelpers.ts
/* eslint-disable @typescript-eslint/explicit-module-boundary-types */

import "react-native-get-random-values";

const DEBUG = __DEV__;
function logDebug(msg: string) {
  if (DEBUG) console.log(msg);
}
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system";
import * as Network from "expo-network";
import * as Crypto from "expo-crypto";
import crashlytics from "@react-native-firebase/crashlytics";

// ▶️ UI picker with built-in cropping/trimming
import * as ImagePicker from "expo-image-picker";
// ▶️ Video thumbnail generation
import * as VideoThumbnails from "expo-video-thumbnails";

import { Platform, Alert, Linking, Dimensions } from "react-native";
import { v4 as uuidv4 } from "uuid";

import {
  collection,
  doc,
  query,
  orderBy,
  limit,
  startAfter,
  where,
  getDocs as firebaseGetDocs,
  getDoc as firebaseGetDoc,
  updateDoc as firebaseUpdateDoc,
  deleteDoc as firebaseDeleteDoc,
  onSnapshot,
  Timestamp as FireTimestamp,
} from "@react-native-firebase/firestore";
import type { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import { firestore, storage, serverTimestamp } from "../../../services/firebase";
export { serverTimestamp };
// ▶️ Unified compressor for images & videos
import { Image as RCImage, Video as RCVideo } from "react-native-compressor";

import * as ImageManipulator from 'expo-image-manipulator';
import { Image as RNImage} from 'react-native';
// In-memory map for quick image URI lookup
const memoryImageCache: Record<string, string> = {};
/* ──────────────────────────────────────────────────────────────────────────
   HELPERS
────────────────────────────────────────────────────────────────────────── */
function logError(e: unknown): void {
  if (e instanceof Error) crashlytics().recordError(e);
  else crashlytics().recordError(new Error(String(e)));
}

/* ────────────────────────────────────────────────────────────── */
/* CDN UTIL                                                       */
/* ────────────────────────────────────────────────────────────── */
const CDN_BASE = "https://glowlist-1.web.app";
const USE_CDN  = true;
export function toCdn(url?: string | null): string | undefined {
  if (!USE_CDN || !url) return url ?? undefined;
  const i = url.indexOf("/o/");
  if (i === -1) return url;
  const pathPart = decodeURIComponent(url.slice(i + 3).split("?")[0]);
  return `${CDN_BASE}/${encodeURI(pathPart)}`;
}

/* ──────────────────────────────────────────────────────────────────────────
   TYPES & GENERAL HELPERS
────────────────────────────────────────────────────────────────────────── */
export interface CategoryCreateInput {
  name: string;
  icon: string;
  categoryType: "product" | "article";
  createdAt?: FireTimestamp;
  updatedAt?: FireTimestamp;
}
export interface Category extends CategoryCreateInput { id: string; }

export interface Review {
  id: string;
  userId: string;
  username: string;
  rating: number;
  review: string;
  verified: boolean;
  createdAt: Date;
}

export interface FirebaseProduct {
  id: string;
  name: string;
  price: string;
  imageUrl?: string;
  productImageUrl?: string;
  optionalURL?: string | null;
  description?: string;
  promoCode?: string;
  discountPercentage: number;
  merchantName?: string;
  merchantId?: string;
  ratingCount: number;
  ratingTotal: number;
  category: string;
  featured?: boolean;
  type: "product";
  locationName?: string | null;
  locationLink?: string | null;
  createdAt: Date;
}

export interface ProductByCat {
  id: string;
  name: string;
  price: string;
  imageUrl?: string;
  productImageUrl?: string;
  merchantName?: string;
  discountPercentage: number;
  ratingCount: number;
  ratingTotal: number;
  promoCode?: string;
  category: string;
  type: "product";
}

export interface Article {
  id: string;
  title: string;
  coverImageUri: string;
  createdAt: Date;
}

export interface ArticleWithAuthor extends Article {
  authorName: string;
}

export interface HomeData {
  categories: Category[];
  featuredProducts: FirebaseProduct[];
  latestArticles: ArticleWithAuthor[];
}

export function toDate(ts?: FireTimestamp | Date): Date {
  if (!ts) return new Date(0);
  return ts instanceof FireTimestamp ? ts.toDate() : ts;
}

/* bump on breaking cache/schema changes */  
import Constants from "expo-constants";
const APP_VER              = Constants.expoConfig?.version ?? "dev";
const INTERNAL_CACHE_VER   = "v2";
const VERSION              = `${INTERNAL_CACHE_VER}_${APP_VER}`;


function keyOf(base: string, params?: string): string {
  return params ? `${VERSION}_${base}_${params}` : `${VERSION}_${base}`;
}

/* ──────────────────────────────────────────────────────────────────────────
   CACHE/CONFIG CONSTANTS
────────────────────────────────────────────────────────────────────────── */
const DEFAULT_TTL = 8 * 60_000;
const CATEGORY_TTL = 24 * 60 * 60_000;
const FEATURED_TTL = 60 * 60_000;
const IMAGE_TTL = 30 * 60_000;
const PAGINATION_TTL = 30 * 60_000;

const MANIFEST_KEY = `${VERSION}_cache_manifest`;
const DISK_CACHE_DISABLED_KEY = `${VERSION}_diskCacheDisabled`;

export const DISK_CACHE_SIZE = 200;
export const MEM_CACHE_SIZE  = 100;
const MEM_CACHE_PAYLOAD_LIMIT = 200 * 1024;

type CacheEntry = { data: any; ts: number };

/* ──────────────────────────────────────────────────────────────────────────
   LRU CACHE IMPLEMENTATION
────────────────────────────────────────────────────────────────────────── */
class LRUCache<V> {
  private map = new Map<string, V>();
  constructor(private max: number) {}
  get(key: string): V | undefined {
    const v = this.map.get(key);
    if (!v) return;
    this.map.delete(key);
    this.map.set(key, v);
    return v;
  }
  set(key: string, val: V): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, val);
    if (this.map.size > this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest) this.map.delete(oldest);
    }
  }
  delete(key: string): void {
    this.map.delete(key);
  }
}

const diskCache = new LRUCache<CacheEntry>(DISK_CACHE_SIZE);
const memoryCache = new LRUCache<CacheEntry>(MEM_CACHE_SIZE);

/* ──────────────────────────────────────────────────────────────────────────
   INITIALIZATION
────────────────────────────────────────────────────────────────────────── */
let useDiskCache = true;
export async function initFirebaseHelpers(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(DISK_CACHE_DISABLED_KEY);
    useDiskCache = raw !== "true";
    // Ensure image cache directory is created on startup
    await ensureImageDir();
  } catch (e) {
    logError(e);
    useDiskCache = false;
  }
}


/* ────────────────────────────────────────────────────────────── */
/* NEW: AGGRESSIVE PREFETCH WORKER                                */
/* ────────────────────────────────────────────────────────────── */
const PREFETCH_CONCURRENCY = 4;
let  prefetchQueue: string[] = [];
let  prefetchRunning        = false;

/**
 * Pull local copies of the provided CDN URLs in the background.
 * Queued calls piggy-back onto the same worker – no duplicate downloads.
 */
export async function preloadImages(urls: string[]): Promise<void> {
  prefetchQueue.push(...urls.filter(Boolean));
  if (prefetchRunning) return;

  prefetchRunning = true;
  try {
    while (prefetchQueue.length) {
      const batch = prefetchQueue.splice(0, PREFETCH_CONCURRENCY);
      await Promise.all(
        batch.map((u) => cacheImage(u).catch(() => null)),
      );
    }
  } finally {
    prefetchRunning = false;
  }
}

/* ──────────────────────────────────────────────────────────────────────────
   NETWORK GUARD
────────────────────────────────────────────────────────────────────────── */
async function withNetwork<T>(fn: () => Promise<T>): Promise<T> {
  logDebug(`[Network] checking connectivity`);
  const state = await Network.getNetworkStateAsync();
  if (!state.isConnected) {
    const err = new Error("No network connection");
    crashlytics().recordError(err);
    throw err;
  }
  return fn();
}

/* ──────────────────────────────────────────────────────────────────────────
   GENERIC RETRY
────────────────────────────────────────────────────────────────────────── */
async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 3,
  baseDelay = 200
): Promise<T> {
  for (let i = 1; i <= retries; i++) {
    try {
      return await fn();
    } catch (e) {
      logDebug(`[Retry] attempt #${i} failed: ${e}`);
      if (i === retries) {
        logError(e);
        throw e;
      }
      await new Promise(r => setTimeout(r, baseDelay * 2 ** (i - 1)));
    }
  }
  throw new Error("Unreachable");
}

/* ──────────────────────────────────────────────────────────────────────────
   SAFE ASYNCSTORAGE HELPERS
────────────────────────────────────────────────────────────────────────── */
function isQuotaError(e: any): boolean {
  return (
    e?.message?.toLowerCase().includes("quota") ||
    e?.code === "QuotaExceededError"
  );
}
async function safeSetItem(key: string, value: string): Promise<void> {
  if (!useDiskCache) return;
  try {
    await AsyncStorage.setItem(key, value);
  } catch (e: any) {
    logError(e);
    console.warn(`[firebaseHelpers] AsyncStorage.set failed for ${key}`, e);
    if (isQuotaError(e)) {
      useDiskCache = false;
      await AsyncStorage.setItem(DISK_CACHE_DISABLED_KEY, "true");
    }
  }
}
async function safeParse<T>(key: string): Promise<T | undefined> {
  if (!useDiskCache) return undefined;
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return undefined;
    if (raw.length > 1_000_000) {
      return new Promise<T>((resolve, reject) =>
        setTimeout(() => {
          try {
            resolve(JSON.parse(raw) as T);
          } catch (e) {
            reject(e);
          }
        }, 0)
      );
    }
    return JSON.parse(raw) as T;
  } catch (e) {
    logError(e);
    await AsyncStorage.removeItem(key);
    return undefined;
  }
}

/* ──────────────────────────────────────────────────────────────────────────
   IMAGE DIR INITIALISATION & PRUNING
────────────────────────────────────────────────────────────────────────── */
let imageDirInitialized = false;
function getImageDir(): string {
  return Platform.OS === "android" && Platform.Version >= 29
    ? FileSystem.documentDirectory! + "glowlist_images/"
    : FileSystem.cacheDirectory! + "glowlist_images/";
}

async function pruneOldImages(): Promise<void> {
  try {
    const dir = getImageDir();
    const files = await withRetry(() => FileSystem.readDirectoryAsync(dir));

    const batchSize = 20;
    const infos: Array<{ path: string; size: number; mtime: number } | null> = [];
    for (let i = 0; i < files.length; i += batchSize) {
      const batch = files.slice(i, i + batchSize);
      const batchInfos = await Promise.all(
        batch.map(async (name) => {
          const p = dir + name;
          try {
            const info = (await withRetry(() =>
              FileSystem.getInfoAsync(p, { size: true })
            )) as any;
            return info.exists
              ? { path: p, size: info.size, mtime: info.modificationTime ?? 0 }
              : null;
          } catch {
            return null;
          }
        })
      );
      infos.push(...batchInfos);
      // yield
      await new Promise((r) => setTimeout(r, 0));
    }

    const nowSec = Date.now() / 1000;
    const sevenDays = 7 * 24 * 60 * 60;
    let total = 0;
    const keep: any[] = [];

    infos.forEach((fi) => {
      if (!fi) return;
      if (nowSec - fi.mtime > sevenDays) {
        FileSystem.deleteAsync(fi.path).catch(logError);
      } else {
        total += fi.size;
        keep.push(fi);
      }
    });

    const MAX = 100 * 1024 * 1024;
    if (total > MAX) {
      keep.sort((a, b) => a.mtime - b.mtime);
      for (const fi of keep) {
        if (total <= MAX) break;
        await withRetry(() => FileSystem.deleteAsync(fi.path));
        total -= fi.size;
      }
    }
  } catch (e) {
    logError(e);
  }
}


/* ───────────────── ensureImageDir (safe) ───────────────── */
async function ensureImageDir(): Promise<void> {
  if (imageDirInitialized) return;               // already done ✅

  const dir = getImageDir();
  try {
    await withRetry(() =>
      FileSystem.makeDirectoryAsync(dir, { intermediates: true })
        .catch((e: any) => {
          // Ignore “directory exists” on both iOS & Android
          if (e?.message?.includes('EEXIST')) return;
          throw e;
        }),
    );

    /* kick off pruning **once** per launch, non-blocking */
    pruneOldImages().catch(logError);

    imageDirInitialized = true;
    logDebug(`[ImageCache] directory ready: ${dir}`);
  } catch (e) {
    logError(e);
    useDiskCache = false;                        // fallback to memory only
    await AsyncStorage.setItem(DISK_CACHE_DISABLED_KEY, "true");
  }
}

/* ──────────────────────────────────────────────────────────────────────────
   DEBOUNCED INVALIDATION
────────────────────────────────────────────────────────────────────────── */
const invalidationQueue = new Set<string>();
let invalidationTimer: NodeJS.Timeout | null = null;

async function processInvalidations(): Promise<void> {
  try {
    const prefixes = Array.from(invalidationQueue);
    invalidationQueue.clear();
    const manifest = (await safeParse<string[]>(MANIFEST_KEY)) || [];
    const toRemove: string[] = [];
    prefixes.forEach((p) => {
      manifest.forEach((k) => {
        if (k.startsWith(`${VERSION}_${p}`)) toRemove.push(k);
      });
    });
    if (toRemove.length) {
      await AsyncStorage.multiRemove(toRemove);
      const remaining = manifest.filter((k) => !toRemove.includes(k));
      await safeSetItem(MANIFEST_KEY, JSON.stringify(remaining));
      toRemove.forEach((k) => diskCache.delete(k));
      toRemove.forEach((k) => memoryCache.delete(k));
      logDebug(`[Cache] cleared memory cache keys: ${toRemove.join(", ")}`);
    }
  } catch (e) {
    logError(e);
  }
}

export async function invalidate(prefix: string): Promise<void> {
  invalidationQueue.add(prefix);
  if (invalidationTimer) clearTimeout(invalidationTimer);
  invalidationTimer = setTimeout(processInvalidations, 500);
}

/* ──────────────────────────────────────────────────────────────────────────
   CORE FETCH+STORE LOGIC
────────────────────────────────────────────────────────────────────────── */
async function _fetchAndStore<T>(
  cacheKey: string,
  ttl: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const now = Date.now();
  const fetcherName = cacheKey.split("_")[1] || "unknown";
  logDebug(`[Cache][${fetcherName}] miss key=${cacheKey}, invoking fetcher`);
  const memHit = memoryCache.get(cacheKey);
  if (memHit && now - memHit.ts < ttl) {
    return memHit.data as T;
  }

  const diskHit = diskCache.get(cacheKey);
  if (diskHit && now - diskHit.ts < ttl) {
    memoryCache.set(cacheKey, diskHit);
    return diskHit.data as T;
  }

  if (useDiskCache) {
    const entry = await safeParse<CacheEntry>(cacheKey);
    if (entry && now - entry.ts < ttl) {
      diskCache.set(cacheKey, entry);
      memoryCache.set(cacheKey, entry);
      return entry.data as T;
    }
  }

  const data = await fetcher();
  const rec: CacheEntry = { data, ts: now };
  diskCache.set(cacheKey, rec);
  try {
    if (JSON.stringify(data).length <= MEM_CACHE_PAYLOAD_LIMIT) {
      memoryCache.set(cacheKey, rec);
    }
  } catch {}
  if (useDiskCache) {
    await safeSetItem(cacheKey, JSON.stringify(rec));
    const all = (await safeParse<string[]>(MANIFEST_KEY)) || [];
    if (!all.includes(cacheKey)) {
      all.push(cacheKey);
      if (all.length > 500) all.splice(0, all.length - 500);
      await safeSetItem(MANIFEST_KEY, JSON.stringify(all));
    }
  }
  return data;
}

async function getMemCached<T>(
  cacheKey: string,
  ttl: number,
  fetcher: () => Promise<T>
): Promise<T> {
  logDebug(`[Cache] getMemCached key=${cacheKey}`);
  const now = Date.now();
  const hit = memoryCache.get(cacheKey);
  if (hit && now - hit.ts < ttl) {
    logDebug(`[Cache] getMemCached memory hit key=${cacheKey}`);
    return hit.data as T;
  }
  logDebug(`[Cache] getMemCached miss key=${cacheKey}`);
  return fetcher();
}

/* ──────────────────────────────────────────────────────────────────────────
   PROMO-CODE MAP FETCH
────────────────────────────────────────────────────────────────────────── */
type PromoCache = { map: Record<string, number>; ts: number };
const sessionPromoCache: PromoCache = { map: {}, ts: 0 };

export async function getPromoMap(codes: (string | undefined)[]): Promise<Record<string, number>> {
  // drop any undefineds at the top
  const validCodes = codes.filter((c): c is string => typeof c === 'string');
  if (!validCodes.length) return {};

  const now = Date.now();
  const missing = validCodes.filter((c) => !(c in sessionPromoCache.map));
  if (!missing.length && now - sessionPromoCache.ts < DEFAULT_TTL) {
    return validCodes.reduce((acc, c) => {
      acc[c] = sessionPromoCache.map[c];
      return acc;
    }, {} as Record<string, number>);
  }

  // chunk up to 10 at a time
  const chunks: string[][] = [];
  missing.forEach((c, i) => {
    const idx = Math.floor(i / 10);
    (chunks[idx] ||= []).push(c);
  });

  await Promise.all(
    chunks.map((chunk) =>
      withRetry(async () => {
        const snap = await firebaseGetDocs(
          query(collection(firestore, "promoCodes"), where("slug", "in", chunk))
        );
        if (snap.empty) {
          chunk.forEach((slug) => {
            sessionPromoCache.map[slug] = 0;
          });
        } else {
          snap.docs.forEach((d) => {
            const pd = d.data() as any;
            sessionPromoCache.map[pd.slug] = pd.discountPercentage ?? 0;
          });
          chunk.forEach((slug) => {
            if (!(slug in sessionPromoCache.map)) {
              sessionPromoCache.map[slug] = 0;
            }
          });
        }
      })
    )
  );

  sessionPromoCache.ts = now;
  return validCodes.reduce((acc, c) => {
    acc[c] = sessionPromoCache.map[c] ?? 0;
    return acc;
  }, {} as Record<string, number>);
}
/* ──────────────────────────────────────────────────────────────────────────
   FIRESTORE COLLECTION REFS
────────────────────────────────────────────────────────────────────────── */
const catCol = collection(firestore, "categories");
const prodCol = collection(firestore, "products");
const artCol = collection(firestore, "articles");

/* ──────────────────────────────────────────────────────────────────────────
   FETCH ALL CATEGORIES
────────────────────────────────────────────────────────────────────────── */
let categoriesPromise: Promise<Category[]> | null = null;
export async function fetchAllCategories(): Promise<Category[]> {
  try {
    if (!categoriesPromise) {
      categoriesPromise = getMemCached(
        keyOf("allCategories"),
        CATEGORY_TTL,
        async () => {
          const snap = await withRetry(() =>
            firebaseGetDocs(query(catCol, orderBy("name")))
          );
          return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
        }
      );
    }
    return await categoriesPromise;
  } catch (e) {
    logError(e);
    return [];
  }
}

/* ──────────────────────────────────────────────────────────────────────────
   FETCH FEATURED PRODUCTS (CDN-ified)
────────────────────────────────────────────────────────────────────────── */
let featuredPromise: Promise<FirebaseProduct[]> | null = null;
export async function fetchFeaturedProducts(
  limitCount = 8
): Promise<FirebaseProduct[]> {
  try {
    if (!featuredPromise) {
      featuredPromise = getMemCached(
        keyOf("featuredProducts", String(limitCount)),
        FEATURED_TTL,
        async () => {
          const snap = await withRetry(() =>
            firebaseGetDocs(
              query(
                prodCol,
                where("featured", "==", true),
                orderBy("createdAt", "desc"),
                limit(limitCount)
              )
            )
          );
          const raws = snap.docs.map((d) => {
            const p = d.data() as any;
            return {
              id: d.id,
              ...p,
              productImageUrl: toCdn(p.productImageUrl),
              imageUrl: toCdn(p.imageUrl),
              createdAt: toDate(p.createdAt),
            } as FirebaseProduct;
          });
          const codes = Array.from(
            new Set(
              raws.map((r) => r.promoCode).filter((c): c is string => !!c)
            )
          );
          const promoMap = await getPromoMap(codes);
          return raws.map((r) => ({
            ...r,
            discountPercentage: r.promoCode ? promoMap[r.promoCode]! : 0,
          }));
        }
      );
    }
    return await featuredPromise;
  } catch (e) {
    logError(e);
    return [];
  }
}

/* ──────────────────────────────────────────────────────────────────────────
   FETCH PRODUCTS PAGINATED (CDN-ified)
────────────────────────────────────────────────────────────────────────── */
/**
 * Fetch products with server-side search + pagination.
 */
export async function fetchProductsPaginated(
  pageSize = 10,
  startAfterDoc?: any,      // Firestore DocumentSnapshot
  searchTerm = ''           // normalized, lower-cased
): Promise<{
  products: FirebaseProduct[];
  lastDoc?: any;
  hasMore: boolean;
}> {
  try {
    const term = searchTerm.trim().toLowerCase();
    const constraints: any[] = [];

    // full-collection vs. text search
    if (term) {
      constraints.push(
        where('name_lowercase', '>=', term),
        where('name_lowercase', '<=', term + '\uFFF0'),
        orderBy('name_lowercase')
      );
    } else {
      constraints.push(orderBy('name'));
    }

    // cursor & limit
    if (startAfterDoc) constraints.push(startAfter(startAfterDoc));
    constraints.push(limit(pageSize));

    const q = query(prodCol, ...constraints);
    const snap = await withRetry(() => firebaseGetDocs(q));

    if (snap.empty) {
      return { products: [], lastDoc: undefined, hasMore: false };
    }

    const raws = snap.docs.map(d => {
      const p = d.data() as any;
      return {
        id: d.id,
        ...p,
        productImageUrl: toCdn(p.productImageUrl),
        imageUrl: toCdn(p.imageUrl),
        createdAt: toDate(p.createdAt),
      } as FirebaseProduct;
    });

    const promoMap = await getPromoMap(
      Array.from(new Set(raws.map(r => r.promoCode).filter(Boolean)))
    );

    const products = raws.map(r => ({
      ...r,
      discountPercentage: r.promoCode ? promoMap[r.promoCode]! : 0,
    }));

    return {
      products,
      lastDoc: snap.docs[snap.docs.length - 1],
      hasMore: snap.docs.length === pageSize,
    };
  } catch (e) {
    logError(e);
    return { products: [], lastDoc: undefined, hasMore: false };
  }
}

/* ──────────────────────────────────────────────────────────────────────────
   FETCH PRODUCTS BY CATEGORY PAGINATED (CDN-ified)
────────────────────────────────────────────────────────────────────────── */
export async function fetchProductsPaginatedByCategory(
  categoryName: string,
  pageSize = 10,
  startAfterDoc?: FirebaseFirestoreTypes.QueryDocumentSnapshot,
  searchTerm = ''                // ← NEW parameter
): Promise<{
  products: ProductByCat[];
  lastDoc?: FirebaseFirestoreTypes.QueryDocumentSnapshot;
  hasMore: boolean;
}> {
  try {
    const term = searchTerm.trim().toLowerCase();

    // Base filter: exactly this category
    const constraints: any[] = [where('category', '==', categoryName)];

    // If searching, constrain on name_lowercase range
    if (term) {
      constraints.push(
        where('name_lowercase', '>=', term),
        where('name_lowercase', '<=', term + '\uFFF0')
      );
    }

    // Order & paginate
    constraints.push(
      term ? orderBy('name_lowercase') : orderBy('name'),
      ...(startAfterDoc ? [startAfter(startAfterDoc)] : []),
      limit(pageSize)
    );

    const snap = await firebaseGetDocs(query(prodCol, ...constraints));

    if (snap.empty) {
      return { products: [], lastDoc: undefined, hasMore: false };
    }

    const raws: ProductByCat[] = snap.docs.map(d => {
      const p = d.data() as any;
      return {
        id: d.id,
        name: p.name,
        price: p.price,
        productImageUrl: toCdn(p.productImageUrl),
        imageUrl: toCdn(p.imageUrl),
        merchantName: p.merchantName,
        discountPercentage: 0, // filled below
        ratingCount: p.ratingCount ?? 0,
        ratingTotal: p.ratingTotal ?? 0,
        promoCode: p.promoCode,
        category: categoryName,
        type: 'product',
      };
    });

    const promoMap = await getPromoMap(
      raws.map(r => r.promoCode).filter((c): c is string => !!c)
    );

    return {
      products: raws.map(r => ({
        ...r,
        discountPercentage: r.promoCode ? promoMap[r.promoCode]! : 0,
      })),
      lastDoc: snap.docs[snap.docs.length - 1],
      hasMore: snap.docs.length === pageSize,
    };
  } catch (e) {
    logError(e);
    return { products: [], lastDoc: undefined, hasMore: false };
  }
}

/**
 * Fetch merchants (users with role 'merchant') paginated.
 */
export async function fetchUsersPaginated(
  pageSize = 10,
  startAfterDoc?: FirebaseFirestoreTypes.QueryDocumentSnapshot,
  searchTerm?: string
): Promise<{
  users: { id: string; businessName: string; username: string; email: string }[];
  lastDoc?: FirebaseFirestoreTypes.QueryDocumentSnapshot;
  hasMore: boolean;
}> {
  // build query constraints
  const constraints: any[] = [
    where("role", "==", "merchant"),
    orderBy("businessName"),
    ...(startAfterDoc ? [startAfter(startAfterDoc)] : []),
    limit(pageSize),
  ];
  if (searchTerm && searchTerm.trim()) {
    const term = searchTerm.trim().toLowerCase();
    constraints.unshift(
      where("businessName_lowercase", ">=", term),
      where("businessName_lowercase", "<=", term + "\uFFF0"),
      // ensure you have set a lowercase field on user docs, or remove these two lines:
    );
    constraints.splice(1, 0, orderBy("businessName_lowercase"));
  }
  const snap = await withRetry(() => firebaseGetDocs(query(collection(firestore, "users"), ...constraints)));
  const users = snap.docs.map(d => {
    const data = d.data() as any;
    return {
      id: d.id,
      businessName: data.businessName || data.username || data.email || "",
      username: data.username || data.email || "",
      email: data.email || "",
    };
  });
  return {
    users,
    lastDoc: snap.docs[snap.docs.length - 1],
    hasMore: snap.docs.length === pageSize,
  };
}

/* ──────────────────────────────────────────────────────────────────────────
   FETCH LATEST ARTICLES PAGINATED (CDN-ified)
────────────────────────────────────────────────────────────────────────── */
export async function fetchLatestArticlesPaginated(
  limitCount = 5,
  startAfterDoc?: FirebaseFirestoreTypes.QueryDocumentSnapshot
): Promise<{
  articles: ArticleWithAuthor[];
  lastDoc?: FirebaseFirestoreTypes.QueryDocumentSnapshot;
  hasMore: boolean;
}> {
  try {
    const cursor = startAfterDoc ? startAfterDoc.id : "start";
    const cacheKey = keyOf("articlesPage", `${cursor}_${limitCount}`);
    return getMemCached(cacheKey, PAGINATION_TTL, async () => {
      const ord = orderBy("createdAt", "desc");
      const q = startAfterDoc
        ? query(artCol, ord, startAfter(startAfterDoc), limit(limitCount))
        : query(artCol, ord, limit(limitCount));
      const snap = await withRetry(() => firebaseGetDocs(q));
      if (snap.empty) {
        return { articles: [], lastDoc: undefined, hasMore: false };
      }
      const articles = snap.docs.map((d) => {
        const a = d.data() as any;
        return {
          id: d.id,
          title: a.title,
          coverImageUri: toCdn(a.coverImageUri)!,
          createdAt: toDate(a.createdAt),
          authorName: a.authorName || a.authorUsername || "Glow List",
        } as ArticleWithAuthor;
      });
      return {
        articles,
        lastDoc: snap.docs[snap.docs.length - 1],
        hasMore: snap.docs.length === limitCount,
      };
    });
  } catch (e) {
    logError(e);
    return { articles: [], lastDoc: undefined, hasMore: false };
  }
}

/* ──────────────────────────────────────────────────────────────────────────
   FETCH HOME DATA
────────────────────────────────────────────────────────────────────────── */
export async function fetchHomeData(): Promise<HomeData> {
  try {
    const [categories, featured, artPage] = await Promise.all([
      fetchAllCategories(),
      fetchFeaturedProducts(5),
      fetchLatestArticlesPaginated(5),
    ]);
    return { categories, featuredProducts: featured, latestArticles: artPage.articles };
  } catch (e) {
    logError(e);
    return { categories: [], featuredProducts: [], latestArticles: [] };
  }
}

/* ──────────────────────────────────────────────────────────────────────────
   MUTATIONS & STORAGE CLEAN-UP
────────────────────────────────────────────────────────────────────────── */
/** ──────────────────────────────────────────────────────────────────────────
 * INVALIDATE PRODUCTS CACHE (use `invalidate`, not `_invalidate`)
 *─────────────────────────────────────────────────────────────────────────── */
export async function invalidateProductsCache(
  searchTerm = ''
): Promise<void> {
  try {
    const term = searchTerm.trim().toLowerCase();
    // our cache-prefix is VERSION_productsPage_<term>_… so this clears them all
    await invalidate(`productsPage_${term}`);
  } catch (e) {
    logError(e);
  }
}

/**
 * Invalidate cached article data so updates and new articles appear immediately.
 */
export async function invalidateArticlesCache(): Promise<void> {
  try {
    // Clears article list and pagination caches
    await invalidate("articlesPage");
    // Clears home data cache if applicable
    await invalidate("allCategories"); // optionally clear categories if articles category listing
  } catch (e) {
    logError(e);
  }
}

export async function deleteProduct(id: string): Promise<void> {
  try {
    if (!id) throw new Error("Invalid product ID");
    const ref = doc(firestore, "products", id);
    const snap = await withRetry(() => firebaseGetDoc(ref));
    const data = snap.exists() ? (snap.data() as any) : null;

    await withRetry(() => firebaseDeleteDoc(ref));

    if (data?.imageUrl) {
      try {
        await storage().refFromURL(data.imageUrl).delete();
      } catch (err) {
        logError(err);
      }
    }

    if (data?.productImageUrl){
      try{
        await storage().refFromURL(data.productImageUrl).delete();
      }catch(err){
        logError(err)
      }
    }

    if (data?.category) await invalidateProductsCache(data.category);
    else await invalidateProductsCache();
  } catch (e) {
    logError(e);
  }
}

export async function deletePromoCode(id: string): Promise<void> {
  try {
    if (!id) throw new Error("Invalid promo code ID");
    const ref = doc(firestore, "promoCodes", id);
    sessionPromoCache.map = {};
    sessionPromoCache.ts = 0;
    await withRetry(() => firebaseDeleteDoc(ref));
    await invalidate("promoMap");
    featuredPromise = null;
    await invalidate("featuredProducts");
  } catch (e) {
    logError(e);
  }
}

export async function updateCategory(
  id: string,
  updates: Partial<Pick<CategoryCreateInput, "name" | "icon" | "categoryType">>
): Promise<void> {
  try {
    if (!id) throw new Error("Invalid category ID");
    await withRetry(() =>
      firebaseUpdateDoc(doc(firestore, "categories", id), {
        ...updates,
        updatedAt: serverTimestamp(),
      })
    );
    await invalidate("allCategories");
    categoriesPromise = null;
  } catch (e) {
    logError(e);
  }
}

/* ──────────────────────────────────────────────────────────────────────────
   CACHE IMAGE HELPER
────────────────────────────────────────────────────────────────────────── */
// Assumes `ensureImageDir` has been called once on startup via initFirebaseHelpers()
export async function cacheImage(url: string): Promise<string | null> {
  // Quick memory check
  if (memoryImageCache[url]) {
    return memoryImageCache[url];
  }
  try {
    // Only log cache miss in debug
    // will log later when actually missing
    const raw = USE_CDN && url.startsWith(CDN_BASE + "/")
      ? url.slice((CDN_BASE + "/").length)
      : url.split("/o/")[1]?.split("?")[0] ?? uuidv4();
    const nestedPath = decodeURIComponent(raw);
    const dest = getImageDir() + nestedPath;
    const parentDir = dest.substring(0, dest.lastIndexOf("/"));
    await withRetry(() => FileSystem.makeDirectoryAsync(parentDir, { intermediates: true }));
    const info = (await withRetry(() => FileSystem.getInfoAsync(dest, { size: true }))) as any;
    const meta = (await safeParse<{ ts?: number }>(`img_${nestedPath}`)) || {};
    if (info.exists && meta.ts && Date.now() - meta.ts < IMAGE_TTL) {
      logDebug(`[ImageCache] hit path=${dest}`);
      memoryImageCache[url] = dest;
      return dest;
    }
    logDebug(`[ImageCache] miss downloading to=${dest}`);
    const downloaded = await withRetry(() =>
      withNetwork(() => FileSystem.downloadAsync(url, dest))
    );
    await safeSetItem(`img_${nestedPath}`, JSON.stringify({ ts: Date.now() }));
    memoryImageCache[url] = downloaded.uri;
    return downloaded.uri;
  } catch (e) {
    logError(e);
    return null;
  }
}

/**
 * Returns a local file URI if cached (memory or disk), otherwise
 * downloads via CDN and caches it. Falls back to CDN URL on failure.
 */
export async function getImageUri(originalUrl: string): Promise<string> {
  if (!originalUrl) return originalUrl;
  const cdnUrl = toCdn(originalUrl)!;
  // ① check the cache under the CDN URL, not the raw URL
  const mem = memoryImageCache[cdnUrl];
  if (mem) return mem;

  try {
    // ② now call cacheImage with cdnUrl and it'll return immediately if in memory
    const local = await cacheImage(cdnUrl);
    const result = local ?? cdnUrl;
    memoryImageCache[cdnUrl] = result;
    return result;
  } catch {
    return cdnUrl;
  }
}

// NOTE: In your components, always use getImageUri(url) instead of cacheImage or toCdn
// to ensure instant in-memory cache hits and no redundant logs.

/* ──────────────────────────────────────────────────────────────────────────
   PICK & UPLOAD IMAGE
────────────────────────────────────────────────────────────────────────── */
export async function pickAndUploadImage(
  path: string,
  onProgress: (pct: number) => void,
  opts?: { allowsMultipleSelection?: boolean; quality?: number },
  abortSignal?: AbortSignal
): Promise<{ url: string; localUri: string }> {
  // 1) Permissions
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('Permission required', 'Camera roll access is needed to select images.');
    throw new Error('MEDIA_LIBRARY_PERMISSION_NOT_GRANTED');
  }

  // 2) Pick + square-crop UI
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: opts?.allowsMultipleSelection ?? false,
    allowsEditing: true,
    aspect: [1, 1],
    quality: opts?.quality ?? 0.8,
  });
  if (result.canceled) throw new Error('No Image Selected');
  const pickedUri = result.assets[0].uri;

  // 3) Fallback center-crop if needed
  const { width: origW, height: origH } = await new Promise<{ width: number; height: number }>(
    (res, rej) =>
      RNImage.getSize(
        pickedUri,
        (w, h) => res({ width: w, height: h }),
        rej
      )
  );
  const side = Math.min(origW, origH);
  const { uri: croppedUri } = await ImageManipulator.manipulateAsync(
    pickedUri,
    [
      {
        crop: {
          originX: (origW - side) / 2,
          originY: (origH - side) / 2,
          width: side,
          height: side,
        },
      },
    ],
    { compress: 1, format: ImageManipulator.SaveFormat.JPEG }
  );

  // 4) Compress to max 1080×1080
  const compressedUri = await RCImage.compress(croppedUri, {
    compressionMethod: 'auto',
    quality: opts?.quality ?? 0.8,
    maxWidth: 1080,
    maxHeight: 1080,
  });

  // ↳ 5) **Strip ALL EXIF metadata** (including GPS) by re-encoding with no actions
  const { uri: noMetaUri } = await ImageManipulator.manipulateAsync(
    compressedUri,
    [], // empty actions array = no visual change
    {
      compress: opts?.quality ?? 0.8,
      format: ImageManipulator.SaveFormat.JPEG,
    }
  );

  // 6) Compute SHA256 hash of the stripped file
  const b64 = await FileSystem.readAsStringAsync(noMetaUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    b64,
    { encoding: Crypto.CryptoEncoding.HEX }
  );

  // 7) Upload under VERSION_hash.ext with long cache header
  const ext = noMetaUri.split('.').pop()!.split('?')[0] || 'jpg';
  const filename = `${VERSION}_${hash}.${ext}`;
  const ref = storage().ref(`${path}/${filename}`);
  const task = ref.putFile(noMetaUri, {
    cacheControl: 'public,max-age=31536000,immutable',
  } as any);
  abortSignal?.addEventListener('abort', () => task.cancel());

  // 8) Report progress / await completion
  await new Promise<void>((res, rej) =>
    task.on(
      'state_changed',
      snap => onProgress((snap.bytesTransferred / snap.totalBytes) * 100),
      err =>
        err.code === 'storage/canceled'
          ? rej(new Error('Upload cancelled'))
          : rej(err),
      () => res()
    )
  );

  // 9) Return the CDN URL and local preview URI
  const rawUrl = await ref.getDownloadURL();
  // toCdn(rawUrl) is your custom CDN-rewrite helper
  const url = toCdn(rawUrl)!;
  return { url, localUri: noMetaUri };
}

/* ──────────────────────────────────────────────────────────────────────────
   PICK & UPLOAD VIDEO
────────────────────────────────────────────────────────────────────────── */
export async function pickAndUploadVideo(
  path: string,
  onProgress: (pct: number) => void,
  abortSignal?: AbortSignal
): Promise<{
  url: string;
  thumbnailUrl: string;
  localUri: string;
  localThumbnail: string;
}> {
  logDebug(`[Upload] pickAndUploadVideo path=${path}`);

  // 1) Permissions
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== "granted") {
    Alert.alert("Permission required", "Camera roll access is needed to select videos.");
    throw new Error("MEDIA_LIBRARY_PERMISSION_NOT_GRANTED");
  }

  // 2) Pick (native trim on iOS)
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    allowsEditing: Platform.OS === "ios",
    aspect: [16, 9],
    quality: 1,
  });
  if (result.canceled) throw new Error("No Video Selected");
  const pickedUri = result.assets[0].uri;

  // 3) Compress to max size 720p
  const compressedUri = await RCVideo.compress(
    pickedUri,
    { compressionMethod: "auto", maxSize: 720 },
    p => onProgress(p * 100)
  );

  // 4) Upload video file
  const vidExt = compressedUri.split(".").pop()!.split("?")[0] || "mp4";
  const vidFilename = `${path}/${uuidv4()}.${vidExt}`;
  const vidRef = storage().ref(vidFilename);
  const vidTask = vidRef.putFile(compressedUri, {
    cacheControl: "public,max-age=31536000,immutable",
  } as any);
  abortSignal?.addEventListener("abort", () => vidTask.cancel());

  await new Promise<void>((res, rej) =>
    vidTask.on(
      "state_changed",
      snap => onProgress((snap.bytesTransferred / snap.totalBytes) * 100),
      rej,
      res
    )
  );
  const rawUrl = await vidRef.getDownloadURL();
  const url = toCdn(rawUrl)!;

  // 5) Generate & upload thumbnail
  const { uri: thumbLocal } = await VideoThumbnails.getThumbnailAsync(
    compressedUri,
    { time: 0 }
  );
  const thumbExt = thumbLocal.split(".").pop() || "jpg";
  const thumbFilename = `${path}/thumbnails/${uuidv4()}.${thumbExt}`;
  const thumbRef = storage().ref(thumbFilename);
  const thumbTask = thumbRef.putFile(thumbLocal, {
    cacheControl: "public,max-age=31536000,immutable",
  } as any);
  abortSignal?.addEventListener("abort", () => thumbTask.cancel());

  await new Promise<void>((res, rej) =>
    thumbTask.on("state_changed", null, rej, res)
  );
  const thumbRawUrl = await thumbRef.getDownloadURL();
  const thumbnailUrl = toCdn(thumbRawUrl)!;

  return {
    url,
    thumbnailUrl,
    localUri: compressedUri,
    localThumbnail: thumbLocal,
  };
}
/* ──────────────────────────────────────────────────────────────────────────
   LISTEN-ONCE HELPER
────────────────────────────────────────────────────────────────────────── */
export function listenOnce<T extends FirebaseFirestoreTypes.DocumentData>(
  q: FirebaseFirestoreTypes.Query<T>
): Promise<FirebaseFirestoreTypes.QuerySnapshot<T>> {
  return new Promise((resolve, reject) => {
    const unsubscribe = onSnapshot(
      q,
      { includeMetadataChanges: false },
      (snap) => {
        resolve(snap);
        unsubscribe();
      },
      (err) => {
        logError(err);
        unsubscribe();
        reject(err);
      }
    );
  });
}

/* ──────────────────────────────────────────────────────────────────────────
   OPEN MAPS LINK
────────────────────────────────────────────────────────────────────────── */

export function openUrl(url: string) {
  if (!url) return;
  Linking.openURL(url).catch(err =>
    console.warn("Failed to open URL", err)
  );
}


export async function fetchProductsByPrefix(
  prefix: string,
  pageSize = 10,
  startAfterDoc?: FirebaseFirestoreTypes.QueryDocumentSnapshot<FirebaseFirestoreTypes.DocumentData>
): Promise<{
  products: FirebaseProduct[];
  lastDoc?: FirebaseFirestoreTypes.QueryDocumentSnapshot<FirebaseFirestoreTypes.DocumentData>;
  hasMore: boolean;
}> {
  // fallback to paginated fetch when no prefix
  if (!prefix.trim()) {
    return fetchProductsPaginated(pageSize, startAfterDoc);
  }

  const term = prefix.trim().toLowerCase();
  const cacheKey = keyOf("productsPage", `${term}__${startAfterDoc?.id || "start"}__${pageSize}`);

  return getMemCached(cacheKey, PAGINATION_TTL, async () => {
    const constraints: any[] = [
      where("name_lowercase", ">=", term),
      where("name_lowercase", "<=", term + "\uf8ff"),
      orderBy("name_lowercase"),
      ...(startAfterDoc ? [startAfter(startAfterDoc)] : []),
      limit(pageSize),
    ];

    const snap = await withRetry(() => firebaseGetDocs(query(prodCol, ...constraints)));
    if (snap.empty) {
      return { products: [], lastDoc: undefined, hasMore: false };
    }

    // map docs to FirebaseProduct
    const raws = snap.docs.map(d => {
      const p = d.data() as any;
      return {
        id: d.id,
        name: p.name,
        price: p.price,
        imageUrl: toCdn(p.imageUrl),
        productImageUrl: p.productImageUrl,
        createdAt: toDate(p.createdAt),
        promoCode: p.promoCode,
        merchantId: p.merchantId,
        ratingCount: p.ratingCount ?? 0,
        ratingTotal: p.ratingTotal ?? 0,
        category: p.category,
        discountPercentage: 0,
        merchantName: p.merchantName,
        type: "product",
        featured: p.featured,
        optionalURL: p.optionalURL,
        description: p.description,
        locationName: p.locationName,
        locationLink: p.locationLink,
      } as FirebaseProduct;
    });

    // fetch promo info
    const codes = Array.from(new Set(raws.map(r => r.promoCode).filter((c): c is string => !!c)));
    const promoMap = await getPromoMap(codes);

    const products = raws.map(r => ({
      ...r,
      discountPercentage: r.promoCode ? promoMap[r.promoCode]! : 0,
    }));

    return {
      products,
      lastDoc: snap.docs[snap.docs.length - 1],
      hasMore: snap.docs.length === pageSize,
    };
  });
}

/**
 * Fetch a single “page” of reviews, ordered descending by createdAt.
 * @param collectionName “products” | “services” | “articles”
 * @param itemId the parent document ID
 * @param pageSize how many to load
 * @param startAfterDoc optional cursor document to continue after
 */
export async function fetchReviewsPaginated(
  collectionName: string,
  itemId: string,
  pageSize = 5,
  startAfterDoc?: FirebaseFirestoreTypes.QueryDocumentSnapshot
): Promise<{
  reviews: Review[];
  lastDoc?: FirebaseFirestoreTypes.QueryDocumentSnapshot;
  hasMore: boolean;
}> {
  const reviewsCol = collection(
    firestore,
    collectionName,
    itemId,
    'reviews'
  );
  const q = startAfterDoc
    ? query(
        reviewsCol,
        orderBy('createdAt', 'desc'),
        startAfter(startAfterDoc),
        limit(pageSize)
      )
    : query(reviewsCol, orderBy('createdAt', 'desc'), limit(pageSize));

  // wrap in your retry logic if you like
  const snap = await withRetry(() => firebaseGetDocs(q));

  const reviews = snap.docs.map((d) => {
    const data = d.data() as any;
    return {
      id: d.id,
      userId: data.userId,
      username: data.username,
      rating: data.rating,
      review: data.review,
      verified: !!data.verified,
      createdAt: toDate(data.createdAt),
    } as Review;
  });

  const last = snap.docs[snap.docs.length - 1];
  return {
    reviews,
    lastDoc: last,
    hasMore: snap.docs.length === pageSize,
  };
}