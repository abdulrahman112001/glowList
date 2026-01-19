/* ────────────────────────────────────────────────────────────────────────────
   RedemptionHistoryScreen.tsx  ⟡  clean layout · fixed chips · cheap Firebase
   Updated: 15 Jun 2025 (handle deleted products; TS fix)
   ────────────────────────────────────────────────────────────────────────── */

import React, {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import firestore, {
  FirebaseFirestoreTypes,
  Timestamp,
} from '@react-native-firebase/firestore';
import crashlytics from '@react-native-firebase/crashlytics';

import { SearchBar } from '../../../common/components/SearchBar';
import { cacheImage } from '../../admin/utils/firebaseHelpers';
import { useAuth } from '../../../auth/context/AuthContext';

/* ── constants ──────────────────────────────────────────────────────────── */

const PAGE_SIZE   = 20;
const IN_CHUNK    = 10;             // Firestore “in” limit
const DEBOUNCE_MS = 300;

const TIME_OPTS = [
  { key: '10d', label: '10 d' },
  { key: '15d', label: '15 d' },
  { key: '30d', label: '30 d' },
  { key: 'all', label: 'All'   },
] as const;
type TimeKey = (typeof TIME_OPTS)[number]['key'];

const CHIP_W   = 88;   // fixed width → no jitter
const GAP      = 16;   // base spacing
const RADIUS   = 12;

const COLORS = {
  bg:       '#FFFFFF',
  fg:       '#121212',
  sub:      '#555555',
  border:   '#E0E0E0',
  active:   '#222222',
  disabled: '#BDBDBD',
};

/* ── utilities ──────────────────────────────────────────────────────────── */

const chunk = <T,>(a: T[], n: number) =>
  a.reduce<T[][]>((r, _, i) => (i % n ? r : [...r, a.slice(i, i + n)]), []);

const useDebounce = <T,>(v: T, ms = DEBOUNCE_MS) => {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
};

const fadeIn = (loading: boolean) => {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, {
      toValue: loading ? 0 : 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [loading, a]);
  return a;
};

/* ── Firestore data types ───────────────────────────────────────────────── */

interface Redemption {
  id: string;
  merchantId: string;
  userId?: string;
  productId?: string;
  redemptionType: 'instore' | 'online';
  confirmed: boolean;
  createdAt: FirebaseFirestoreTypes.Timestamp;
  originalPrice?: number;
  finalPrice?: number;
}

interface MerchantSummary {
  id: string;
  name: string;
  count: number;
  totalCommission: number;
}

interface RedemptionDetail {
  id: string;
  productId?: string;
  productName: string;
  imageUrl?: string;
  productExists: boolean;
  redemptionType: 'instore' | 'online';
  originalPrice: number;
  finalPrice: number;
  commission: number;
  userEmail: string;
  timestamp: Date;
}

/* ── fixed-width chip ──────────────────────────────────────────────────── */

const Chip: React.FC<{ label: string; active: boolean; on: () => void }> = ({
  label,
  active,
  on,
}) => (
  <Pressable onPress={on} style={[styles.chip, active && styles.chipActive]}>
    <Text style={active ? styles.chipTxtAct : styles.chipTxt}>{label}</Text>
  </Pressable>
);

/* ── list rows ─────────────────────────────────────────────────────────── */

const MerchantRow: React.FC<{
  m: MerchantSummary;
  on: (id: string) => void;
}> = memo(({ m, on }) => (
  <Pressable style={styles.row} onPress={() => on(m.id)}>
    <View style={{ flex: 1 }}>
      <Text style={styles.rowTitle}>{m.name}</Text>
      <Text style={styles.rowSub}>
        {m.count} redeem{m.count === 1 ? '' : 's'} · EGP {m.totalCommission.toFixed(2)}
      </Text>
    </View>
    <Ionicons name="chevron-forward" size={20} color={COLORS.sub} />
  </Pressable>
));

const RedemptionRow: React.FC<{
  d: RedemptionDetail;
  on: (id?: string) => void;
}> = memo(({ d, on }) => (
  <Pressable
    style={[styles.row, !d.productExists && styles.rowDisabled]}
    disabled={!d.productExists}
    onPress={() => d.productExists && on(d.productId)}
  >
    {d.imageUrl ? (
      <Image source={{ uri: d.imageUrl }} style={styles.thumb} />
    ) : (
      <View style={[styles.thumb, styles.thumbPh]}>
        <Ionicons name="image-outline" size={24} color={COLORS.disabled} />
      </View>
    )}
    <View style={{ flex: 1, marginLeft: 12 }}>
      <Text style={styles.rowTitle} numberOfLines={1}>
        {d.productName}
      </Text>
      <Text style={styles.rowSub}>
        Paid EGP {d.finalPrice.toFixed(2)} · Saved EGP{' '}
        {(d.originalPrice - d.finalPrice).toFixed(2)}
      </Text>
      <Text style={[styles.rowSub, { marginTop: 1 }]} numberOfLines={1}>
        {d.userEmail}
      </Text>
      <Text style={styles.date}>{d.timestamp.toLocaleString()}</Text>
    </View>
  </Pressable>
));

/* ── placeholders ─────────────────────────────────────────────────────── */

const Empty: React.FC<{ msg: string }> = ({ msg }) => (
  <View style={styles.empty}>
    <Text style={styles.emptyTxt}>{msg}</Text>
  </View>
);

const Skeleton: React.FC<{ rows: number; h: number }> = ({ rows, h }) => {
  const o = fadeIn(false);
  return (
    <Animated.View style={{ opacity: o }}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={[styles.skel, { height: h }]} />
      ))}
    </Animated.View>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   Main screen
   ────────────────────────────────────────────────────────────────────────── */

export default function RedemptionHistoryScreen() {
  const { top, bottom } = useSafeAreaInsets();
  const nav = useNavigation<NativeStackNavigationProp<any>>();
  const { user, loading: authLoad } = useAuth();
  const isAdmin = user?.role === 'admin';
  const uid = user?.uid ?? '';

  /* filters */
  const [time, setTime] = useState<TimeKey>('30d');
  const [rtype, setRtype] = useState<'all' | 'instore' | 'online'>('all');

  /* data state */
  const [records, setRecords] = useState<Redemption[]>([]);
  const [last, setLast] =
    useState<FirebaseFirestoreTypes.QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(true);

  const [merchants, setMerchants] = useState<MerchantSummary[]>([]);
  const [sel, setSel] = useState<string | undefined>(
    isAdmin ? undefined : uid,
  );
  const [details, setDetails] = useState<RedemptionDetail[]>([]);

  const [loadingRec, setLoadRec] = useState(true);
  const [loadingSum, setLoadSum] = useState(false);
  const [loadingDet, setLoadDet] = useState(false);
  const [refreshing, setRefresh] = useState(false);

  const [search, setSearch] = useState('');
  const debSearch = useDebounce(search);

  /* caches */
  const prodCache = useRef<
    Record<string, { name: string; imageUrl?: string; exists: boolean }>
  >({});
  const userCache = useRef<Record<string, string>>({});
  const nameCache = useRef<Record<string, string>>({});

  /* ───────────── fetch redemptions ───────────── */

  const fetchRecs = useCallback(
    async (after?: FirebaseFirestoreTypes.QueryDocumentSnapshot) => {
      if (authLoad || !user) return;
      try {
        let q = firestore()
          .collection('redemptions')
          .where('confirmed', '==', true);

        if (!isAdmin) q = q.where('merchantId', '==', uid);

        if (time !== 'all') {
          const d = parseInt(time.replace('d', ''), 10);
          q = q.where(
            'createdAt',
            '>=',
            Timestamp.fromDate(new Date(Date.now() - d * 86_400_000)),
          );
        }

        q = q.orderBy('createdAt', 'desc').limit(PAGE_SIZE);
        if (after) q = q.startAfter(after);

        const snap = await q.get();
        const recs: Redemption[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as any),
        }));
        setRecords((p) => (after ? [...p, ...recs] : recs));
        setLast(snap.docs[snap.docs.length - 1] ?? null);
        setHasMore(snap.docs.length === PAGE_SIZE);
      } catch (e: any) {
        crashlytics().recordError(e);
      } finally {
        setLoadRec(false);
        setRefresh(false);
      }
    },
    [authLoad, user, isAdmin, uid, time],
  );

  useEffect(() => {
    setLoadRec(true);
    fetchRecs();
  }, [time, isAdmin, uid]);

  const onRefresh = () => {
    setRefresh(true);
    setLast(null);
    fetchRecs();
  };

  /* ───────────── merchant summary (ADMIN) ───────────── */

  useEffect(() => {
    if (!isAdmin) return;
    setLoadSum(true);

    const count: Record<string, number> = {};
    const comm: Record<string, number> = {};

    records.forEach((r) => {
      count[r.merchantId] = (count[r.merchantId] || 0) + 1;
      comm[r.merchantId] =
        (comm[r.merchantId] || 0) + (r.finalPrice || 0) * 0.1;
    });

    const ids = Object.keys(count);
    const miss = ids.filter((id) => !(id in nameCache.current));

    (async () => {
      for (const part of chunk(miss, IN_CHUNK)) {
        if (!part.length) continue;
        try {
          const s = await firestore()
            .collection('users')
            .where('__name__', 'in', part)
            .get();
          s.docs.forEach((d) => {
            nameCache.current[d.id] = (d.data() as any).username || 'Unknown';
          });
        } catch {
          /* ignore */
        }
      }
      const list: MerchantSummary[] = ids
        .map((id) => ({
          id,
          name: nameCache.current[id] ?? 'Unknown',
          count: count[id],
          totalCommission: +(comm[id] || 0).toFixed(2),
        }))
        .sort((a, b) => b.count - a.count);
      setMerchants(list);
      setLoadSum(false);
    })();
  }, [records, isAdmin]);

  /* ───────────── build detail list ───────────── */

  useEffect(() => {
    if (!sel) {
      setDetails([]);
      return;
    }
    setLoadDet(true);

    (async () => {
      const recs = records.filter((r) => r.merchantId === sel);

      /* product docs */
      for (const part of chunk(
        recs
          .map((r) => r.productId)
          .filter((id): id is string => !!id && !(id in prodCache.current)),
        IN_CHUNK,
      )) {
        if (!part.length) continue;
        try {
          const s = await firestore()
            .collection('products')
            .where('__name__', 'in', part)
            .get();

          const found = new Set(s.docs.map((d) => d.id));

          await Promise.all(
            s.docs.map(async (d) => {
              const p = d.data() as any;
              let uri: string | undefined;
              if (p.imageUrl) {
                const cached = await cacheImage(p.imageUrl);
                if (cached) {
                  uri = cached;
                }
              }
              prodCache.current[d.id] = {
                name: p.name ?? 'Deleted',
                ...(uri
                  ? { imageUrl: uri }
                  : p.imageUrl
                  ? { imageUrl: p.imageUrl }
                  : {}),
                exists: true,
              };
            }),
          );

          part.forEach((id) => {
            if (!found.has(id)) {
              prodCache.current[id] = { name: 'Deleted', exists: false };
            }
          });
        } catch {
          /* ignore */
        }
      }

      /* user docs */
      for (const part of chunk(
        recs
          .map((r) => r.userId)
          .filter((id): id is string => !!id && !(id in userCache.current)),
        IN_CHUNK,
      )) {
        if (!part.length) continue;
        try {
          const s = await firestore()
            .collection('users')
            .where('__name__', 'in', part)
            .get();
          s.docs.forEach((d) => {
            userCache.current[d.id] = (d.data() as any).email || '';
          });
        } catch {
          /* ignore */
        }
      }

      let det: RedemptionDetail[] = recs.map((r) => {
        const o = r.originalPrice || 0;
        const f = r.finalPrice || 0;
        const exists = r.productId
          ? prodCache.current[r.productId]?.exists === true
          : false;
        return {
          id: r.id,
          productId: r.productId,
          productName: r.productId
            ? prodCache.current[r.productId]?.name ?? 'Deleted'
            : '—',
          imageUrl: r.productId
            ? prodCache.current[r.productId]?.imageUrl
            : undefined,
          productExists: exists,
          redemptionType: r.redemptionType,
          originalPrice: o,
          finalPrice: f,
          commission: +(f * 0.1).toFixed(2),
          userEmail: r.userId ? userCache.current[r.userId] || '' : '',
          timestamp: r.createdAt.toDate(),
        };
      });

      if (rtype !== 'all') det = det.filter((d) => d.redemptionType === rtype);
      det.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
      setDetails(det);
      setLoadDet(false);
    })();
  }, [sel, records, rtype]);

  /* ───────────── totals ───────────── */

  const totalAll = useMemo(
    () =>
      merchants.reduce((sum, m) => sum + m.totalCommission, 0).toFixed(2),
    [merchants],
  );

  const totalSel = useMemo(
    () => details.reduce((s, d) => s + d.commission, 0).toFixed(2),
    [details],
  );

  /* ───────────── navigation helpers ───────────── */

  const gotoProduct = useCallback(
    (id?: string) => {
      if (id) {
        nav.navigate('ProductDetails', { product: { id } });
      }
    },
    [nav],
  );

  /* ───────────── refs for scroll reset ───────────── */

  const listRef = useRef<FlatList>(null);
  const resetScroll = () => listRef.current?.scrollToOffset({ offset: 0, animated: false });

  /* ───────────── initial loader ───────────── */

  if (authLoad || loadingRec) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  /* ───────────── UI ───────────── */

  const merchantName = sel ? nameCache.current[sel] : '';

  return (
    <SafeAreaView
      style={[styles.root, { paddingTop: top, paddingBottom: bottom }]}
      edges={['left', 'right', 'bottom']}
    >
      <StatusBar barStyle="dark-content" />

      {isAdmin && sel && (
        <View style={[styles.topRow, { paddingHorizontal: GAP }]}>
          <Pressable
            hitSlop={10}
            onPress={() => {
              setSel(undefined);
              resetScroll();
            }}
          >
            <Ionicons name="chevron-back" size={24} color={COLORS.fg} />
          </Pressable>
          <Text
            style={[styles.rowTitle, { marginLeft: 4 }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {merchantName}
          </Text>
        </View>
      )}

      {isAdmin && !sel && (
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search merchants"
          containerStyle={{ marginHorizontal: GAP, marginBottom: 8 }}
        />
      )}

      <View style={{ paddingHorizontal: GAP, marginBottom: 6, marginTop: 6 }}>
        <Text style={styles.filterLabel}>Filter by time</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 0 }}
        >
          {TIME_OPTS.map((t) => (
            <Chip
              key={t.key}
              label={t.label}
              active={t.key === time}
              on={() => {
                setTime(t.key);
                setLast(null);
                resetScroll();
              }}
            />
          ))}
        </ScrollView>
      </View>

      {sel && (
        <View style={{ paddingHorizontal: GAP, marginBottom: 4 }}>
          <Text style={[styles.filterLabel, { marginTop: 4 }]}>
            Filter by redemption type
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 0 }}
          >
            {(['all', 'instore', 'online'] as const).map((k) => (
              <Chip
                key={k}
                label={k === 'all' ? 'All' : k === 'instore' ? 'In-Store' : 'Online'}
                active={k === rtype}
                on={() => {
                  setRtype(k);
                  resetScroll();
                }}
              />
            ))}
          </ScrollView>
        </View>
      )}

      {isAdmin && !sel ? (
        <FlatList
          ref={listRef}
          data={merchants.filter((m) =>
            m.name.toLowerCase().includes(debSearch.toLowerCase()),
          )}
          keyExtractor={(m) => m.id}
          renderItem={({ item }) => (
            <MerchantRow
              m={item}
              on={(id) => {
                setSel(id);
                setRtype('all');
                resetScroll();
              }}
            />
          )}
          initialNumToRender={12}
          removeClippedSubviews
          ListHeaderComponent={
            <>
              <Text style={styles.total}>Total owed: EGP {totalAll}</Text>
              {loadingSum ? (
                <Skeleton rows={3} h={60} />
              ) : merchants.filter((m) =>
                  m.name.toLowerCase().includes(debSearch.toLowerCase()),
                ).length === 0 ? (
                <Empty msg="No merchants found." />
              ) : null}
            </>
          }
          contentContainerStyle={{ paddingBottom: bottom + 24 }}
          onEndReached={() => hasMore && fetchRecs(last!)}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            hasMore ? <ActivityIndicator style={{ margin: 24 }} /> : null
          }
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        />
      ) : (
        <FlatList
          ref={listRef}
          data={details}
          keyExtractor={(d) => d.id}
          renderItem={({ item }) => <RedemptionRow d={item} on={gotoProduct} />}
          initialNumToRender={10}
          removeClippedSubviews
          ListHeaderComponent={
            <>
              {/* Commission owed removed for admin */}
              {loadingDet ? (
                <Skeleton rows={3} h={96} />
              ) : details.length === 0 ? (
                <Empty msg="No redemptions yet." />
              ) : null}
            </>
          }
          contentContainerStyle={{ paddingBottom: bottom + 24 }}
          onEndReached={() => hasMore && fetchRecs(last!)}
          onEndReachedThreshold={0.4}
          ListFooterComponent={
            hasMore ? <ActivityIndicator style={{ margin: 24 }} /> : null
          }
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        />
      )}
    </SafeAreaView>
  );
}

/* ── styles ────────────────────────────────────────────────────────────── */

const SHADOW = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowRadius: 4,
  shadowOpacity: 0.08,
  elevation: 3,
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
  },

  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },

  /* chips */
  chip: {
    width: CHIP_W,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: COLORS.active,
    borderColor: COLORS.active,
  },
  chipTxt: { fontSize: 14, color: COLORS.sub },
  chipTxtAct: { fontSize: 14, color: COLORS.bg, fontWeight: '600' },

  /* filter labels */
  filterLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.fg,
    marginBottom: 4,
  },

  /* rows */
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginHorizontal: GAP,
    marginVertical: 6,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS,
    ...SHADOW,
  },
  rowDisabled: {
    opacity: 0.5,
  },
  rowTitle: { fontSize: 16, fontWeight: '500', color: COLORS.fg },
  rowSub: { fontSize: 14, color: COLORS.sub },
  date: { fontSize: 12, color: COLORS.sub, marginTop: 2 },

  thumb: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#F2F2F2',
  },
  thumbPh: { justifyContent: 'center', alignItems: 'center' },

  total: {
    fontSize: 15,
    fontWeight: '600',
    marginHorizontal: GAP,
    marginBottom: 4,
    color: COLORS.fg,
  },

  empty: { padding: 32, alignItems: 'center' },
  emptyTxt: { fontSize: 15, color: COLORS.sub, textAlign: 'center' },

  skel: {
    marginHorizontal: GAP,
    marginVertical: 6,
    borderRadius: RADIUS,
    backgroundColor: '#EAEAEA',
  },
});