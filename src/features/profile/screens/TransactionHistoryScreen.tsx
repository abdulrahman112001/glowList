/* ──────────────────────────────────────────────────────────────
 * TransactionHistoryScreen.tsx
 * – Shows user-approved redemptions (in-store & online)
 * – 2025-06-24 a: NaN guard, batched product fetch, caching
 * – 2025-06-24 b: TS fixes (#2339 FieldPath, #2322 nullable string)
 * – 2025-07-02 c: add BackButton + centred header title
 * – 2025-07-02 d: fix import path + remove accessibilityLevel
 * ---------------------------------------------------------------- */

import React, { useState, useEffect, useCallback, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  LayoutAnimation,
  UIManager,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import firestore, {
  FirebaseFirestoreTypes,
} from '@react-native-firebase/firestore';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../../../auth/context/AuthContext';
import { cacheImage } from '../../admin/utils/firebaseHelpers';
import BackButton from '../../../common/components/BackButton';  // ✅ CORRECT PATH

/* ───────── types ─────────────────────────────────────────── */

type RedemptionRecord = {
  originalPrice?: number;
  finalPrice?: number;
  redemptionType: 'instore' | 'online';
  confirmed: boolean;
  confirmedAt: { seconds: number; nanoseconds: number };
  productId?: string;
};

type Item = {
  id: string;
  date: Date;
  originalPrice: number;
  finalPrice: number;
  saved: number;
  productName: string;
  imageUrl?: string;
  type: 'instore' | 'online';
  productId?: string;
};

/* ───────── component ─────────────────────────────────────── */

function TransactionHistoryScreen() {
  /* enable smooth LayoutAnimation on Android */
  useEffect(() => {
    if (Platform.OS === 'android') {
      UIManager.setLayoutAnimationEnabledExperimental?.(true);
    }
  }, []);

  const { user, loading: authLoading } = useAuth();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  /* local state */
  const PAGE_SIZE = 12;
  const [data, setData] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastDoc, setLastDoc] =
    useState<FirebaseFirestoreTypes.QueryDocumentSnapshot>();
  const [hasMore, setHasMore] = useState(true);
  const [filterType, setFilterType] = useState<'all' | 'instore' | 'online'>(
    'all',
  );
  const [error, setError] = useState<string | null>(null);

  /* ───────── helpers ─────────────────────────────────────── */

  /** Normalize any numeric field, fallback → 0 */
  const num = (v: unknown): number =>
    typeof v === 'number' && !Number.isNaN(v) ? v : 0;

  /** Fetch one “page” of redemptions, plus products in batched queries */
  const fetchPage = useCallback(
    async (after?: FirebaseFirestoreTypes.QueryDocumentSnapshot) => {
      if (!user) return;

      try {
        /* 1) redemption query */
        let q = firestore()
          .collection('redemptions')
          .where('userId', '==', user.uid)
          .where('confirmed', '==', true)
          .orderBy('confirmedAt', 'desc')
          .limit(PAGE_SIZE);

        if (after) q = q.startAfter(after);

        const snap = await q.get();
        if (snap.empty) {
          setHasMore(false);
          setLoading(false);
          setRefreshing(false);
          return;
        }

        /* 2) gather product IDs */
        const redemptions = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as RedemptionRecord),
        }));
        const prodIds = Array.from(
          new Set(
            redemptions
              .map((r) => r.productId)
              .filter((p): p is string => !!p),
          ),
        );

        /* 3) batch-fetch product docs (≤10 per query) */
        const productMap = new Map<
          string,
          { name: string; imageUrl?: string }
        >();
        for (let i = 0; i < prodIds.length; i += 10) {
          const chunk = prodIds.slice(i, i + 10);
          const prodSnap = await firestore()
            .collection('products')
            .where(firestore.FieldPath.documentId(), 'in', chunk)
            .get();

          await Promise.all(
            prodSnap.docs.map(async (d) => {
              const pd = d.data() as any;
              const cached =
                pd.imageUrl ? await cacheImage(pd.imageUrl) : undefined;
              productMap.set(d.id, {
                name: pd.name ?? 'Deleted Product',
                imageUrl: cached ?? pd.imageUrl ?? undefined,
              });
            }),
          );
        }

        /* 4) map to UI items */
        const pageItems: Item[] = redemptions.map((r) => {
          const prod = r.productId ? productMap.get(r.productId) : undefined;

          const orig = num(r.originalPrice);
          const fin = num(r.finalPrice);
          const saved = Math.max(0, orig - fin);

          return {
            id: r.id,
            date: new Date(r.confirmedAt.seconds * 1000),
            originalPrice: orig,
            finalPrice: fin,
            saved,
            productName: prod?.name ?? 'Deleted Product',
            imageUrl: prod?.imageUrl,
            type: r.redemptionType,
            productId: r.productId,
          };
        });

        /* keep master list sorted */
        pageItems.sort((a, b) => b.date.getTime() - a.date.getTime());

        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setData((prev) => (after ? [...prev, ...pageItems] : pageItems));
        setLastDoc(snap.docs[snap.docs.length - 1]);
        setHasMore(snap.docs.length === PAGE_SIZE);
        setError(null);
      } catch (e: any) {
        console.error('Error fetching transactions', e);
        setError(e.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user],
  );

  /* pull-to-refresh */
  const reload = useCallback(async () => {
    setRefreshing(true);
    await fetchPage();
  }, [fetchPage]);

  /* initial load */
  useEffect(() => {
    fetchPage().catch(console.error);
  }, [fetchPage]);

  /* infinite scroll */
  const loadMore = () => {
    if (!hasMore) return;
    fetchPage(lastDoc).catch(console.error);
  };

  /* filter in memory */
  const filteredData =
    filterType === 'all' ? data : data.filter((i) => i.type === filterType);

  /* navigate to product */
  const goToProduct = useCallback(
    async (productId?: string) => {
      if (!productId) return;
      const ps = await firestore().collection('products').doc(productId).get();
      if (!ps.exists) return;
      const d = ps.data() as any;
      navigation.navigate('ProductDetails', {
        product: {
          id: ps.id,
          name: d.name,
          price: d.price,
          description: d.description,
          imageUrl: d.imageUrl,
          promoCode: d.promoCode,
          merchantURL: d.merchantURL,
          optionalURL: d.optionalURL,
          merchantName: d.merchantName,
          discountPercentage: d.discountPercentage,
          ratingCount: d.ratingCount,
          ratingTotal: d.ratingTotal,
          type: 'product' as const,
        },
      });
    },
    [navigation],
  );

  /* ───────── conditional renders ─────────────────────────── */

  if ((loading && !refreshing) || authLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Error: {error}</Text>
      </View>
    );
  }

  /* ───────── main render ─────────────────────────────────── */

  return (
    <SafeAreaView
      style={styles.safe}
      edges={['top', 'left', 'right', 'bottom']}
    >
      {/* header */}
      <View style={{ paddingTop: insets.top }}>
        <View style={styles.headerRow}>
          <BackButton style={styles.backBtn} />
          <Text accessibilityRole="header" style={styles.screenTitle}>
            Approved Transactions
          </Text>
        </View>

        {/* filter bar */}
        <View style={styles.filterBar}>
          {(['all', 'instore', 'online'] as const).map((type) => (
            <Pressable
              key={type}
              onPress={() => setFilterType(type)}
              android_ripple={{ color: '#f0f0f0' }}
              style={[
                styles.filterBtn,
                filterType === type && styles.filterBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  filterType === type && styles.filterTextActive,
                ]}
              >
                {type === 'all'
                  ? 'All'
                  : type === 'instore'
                  ? 'In-Store'
                  : 'Online'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* list */}
      <FlatList
        data={filteredData}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={reload} />
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          <View style={styles.center}>
            <Text style={styles.emptyText}>No transactions found.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => goToProduct(item.productId)}
            android_ripple={{ color: '#f0f0f0' }}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            {item.imageUrl ? (
              <Image source={{ uri: item.imageUrl }} style={styles.image} />
            ) : (
              <View style={styles.noImage}>
                <Ionicons name="image-outline" size={32} color="#ccc" />
              </View>
            )}
            <View style={styles.info}>
              <View style={styles.topRow}>
                <Text
                  style={[
                    styles.title,
                    item.productName === 'Deleted Product' &&
                      styles.deletedTitle,
                  ]}
                >
                  {item.productName}
                </Text>
                <View
                  style={[
                    styles.tag,
                    item.type === 'instore'
                      ? styles.tagInstore
                      : styles.tagOnline,
                  ]}
                >
                  <Text
                    style={[
                      styles.tagText,
                      item.type === 'instore'
                        ? styles.tagTextInstore
                        : styles.tagTextOnline,
                    ]}
                  >
                    {item.type === 'instore' ? 'In-Store' : 'Online'}
                  </Text>
                </View>
              </View>
              <View style={styles.rowInfo}>
                <Text style={styles.label}>Initial:</Text>
                <Text style={styles.value}>
                  EGP {item.originalPrice.toFixed(2)}
                </Text>
              </View>
              <View style={styles.rowInfo}>
                <Text style={styles.label}>Final:</Text>
                <Text style={styles.value}>
                  EGP {item.finalPrice.toFixed(2)}
                </Text>
              </View>
              <View style={styles.rowInfo}>
                <Text style={styles.label}>Saved:</Text>
                <Text style={styles.savedValue}>
                  EGP {item.saved.toFixed(2)}
                </Text>
              </View>
              <Text style={styles.date}>
                {item.date.toLocaleDateString()}{' '}
                {item.date.toLocaleTimeString()}
              </Text>
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

/* ───────── styles ─────────────────────────────────────────── */

const styles = StyleSheet.create({
  /* top-level containers */
  safe: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContainer: { paddingBottom: 24 },
  separator: { height: 12 },

  /* ─── header ─── */
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',          // keeps title perfectly centred
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  backBtn: {
    position: 'absolute',              // pinned left, doesn’t affect centring
    left: 16,
  },
  screenTitle: {
    fontSize: 24,
    fontFamily: 'TT-Regular',
    color: '#111827',
  },

  /* ─── filters ─── */
  filterBar: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'center',          // centres All / In-Store / Online row
    alignItems: 'center',
    marginTop: 8,
    paddingHorizontal: 16,
  },
  filterBtn: {
    marginHorizontal: 4,               // equal spacing left & right
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#ccc',
  },
  filterBtnActive: { backgroundColor: '#111827', borderColor: '#111827' },
  filterText: { fontFamily: 'TT-Thin', color: '#333' },
  filterTextActive: { fontFamily: 'TT-Thin', color: '#fff' },

  /* ─── cards & list items ─── */
  card: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    marginHorizontal: 16,
    paddingVertical: 16,
    paddingHorizontal: 12,
    ...Platform.select({
      android: { elevation: 1 },
      ios: {
        shadowColor: '#ccc',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.2,
        shadowRadius: 2,
      },
    }),
  },
  pressed: { opacity: 0.8 },

  image: { width: 100, height: 100, marginRight: 12, backgroundColor: '#eee' },
  noImage: {
    width: 100,
    height: 100,
    backgroundColor: '#eee',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },

  info: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  title: { flex: 1, fontSize: 16, fontFamily: 'TT-Regular', color: '#111827' },
  deletedTitle: { fontStyle: 'italic', color: '#999' },

  tag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  tagInstore: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#111827',
  },
  tagOnline: { backgroundColor: '#111827' },
  tagText: { fontSize: 12, fontFamily: 'TT-Thin' },
  tagTextInstore: { color: '#111827' },
  tagTextOnline: { color: '#fff' },

  rowInfo: { flexDirection: 'row', marginBottom: 4 },
  label: {
    width: 70,
    fontSize: 14,
    fontFamily: 'TT-Thin',
    color: '#374151',
  },
  value: { fontSize: 14, fontFamily: 'TT-Thin', color: '#111827' },
  savedValue: { fontSize: 14, fontFamily: 'TT-Regular', color: '#10B981' },

  date: {
    fontSize: 12,
    fontFamily: 'TT-Thin',
    color: '#6b7280',
    marginTop: 4,
  },
  emptyText: { fontSize: 16, fontFamily: 'TT-Thin', color: '#666' },
  errorText: { color: 'red', fontSize: 16 },
});


/* --- export with memo for perf --- */
export default memo(TransactionHistoryScreen);
