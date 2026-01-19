/*  All-Products Screen
    ————————————————————————————————————————————————————————————————
    • Infinite list of EVERY promotion.
    • Robust SearchBar (debounced, case-insensitive).
*/

import React, {
  useState,
  useCallback,
  useRef,
  useEffect,
  useLayoutEffect,
} from 'react';
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  Alert,
  ActivityIndicator,
  StyleSheet,
  Platform,
  ListRenderItemInfo,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  useNavigation,
  useFocusEffect,
  useRoute,
} from '@react-navigation/native';
import type {
  NativeStackNavigationProp,
} from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import type {
  FirebaseFirestoreTypes,
} from '@react-native-firebase/firestore';
import crashlytics from '@react-native-firebase/crashlytics';

import { RootStackParamList } from '../../../common/navigation/MainNavigator';
import {
  fetchProductsByPrefix,
  fetchProductsPaginated,
  FirebaseProduct,
} from '../../admin/utils/firebaseHelpers';
import VerticalProductCard from '../components/VerticalProductCard';
import VerticalProductCardSkeleton from '../components/VerticalProductCardSkeleton';
import { SearchBar } from '../../../common/components/SearchBar';
import BackButton from '../../../common/components/BackButton';

/* ──────────────────────────────────────────────────────────── */
type NavProp = NativeStackNavigationProp<RootStackParamList, 'AllProducts'>;
type RouteP  = RouteProp<RootStackParamList, 'AllProducts'>;

/* ──────────────────────────────────────────────────────────── */
const PAGE_SIZE   = 8;
const ITEM_HEIGHT = 232;

/* ---------------- local matcher (fallback) ------------------ */
const matchTerm = (p: FirebaseProduct, term: string) => {
  const t = term.toLowerCase();
  return (
    p.name?.toLowerCase().includes(t) ||
    p.merchantName?.toLowerCase().includes(t) ||
    (p as any).businessName?.toLowerCase?.().includes(t) ||
    p.promoCode?.toLowerCase().includes(t)
  );
};

/* ===================================================================== */
export default function AllProductsScreen() {
  const navigation = useNavigation<NavProp>();
  const route      = useRoute<RouteP>();
  const insets     = useSafeAreaInsets();

  /* ---------- hide native header ---------- */
  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  /* ---------- heading text ---------- */
  const headerTxt =
    route.params?.context === 'suggested'
      ? 'Suggested Promotions'
      : 'All Promotions';

  /* ---------- search term ---------- */
  const [query, setQuery]         = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(id);
  }, [query]);

  /* ---------- refs ---------- */
  const lastDocRef = useRef<
    FirebaseFirestoreTypes.QueryDocumentSnapshot | undefined
  >(undefined);

  const seqRef = useRef(0);

  /* ---------- UI state ---------- */
  const [products,    setProducts]    = useState<FirebaseProduct[]>([]);
  const [hasMore,     setHasMore]     = useState(true);
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing,  setRefreshing]  = useState(false);
  const [error,       setError]       = useState<string | null>(null);

  /* ---------------- loader ---------------- */
  const loadPage = useCallback(
    async (isRefresh: boolean) => {
      const term = debounced;
      const seq  = ++seqRef.current;

      if (isRefresh) {
        setRefreshing(true);
        setLoadingInit(true);
        lastDocRef.current = undefined;
        setHasMore(true);
        setProducts([]);
      } else {
        setLoadingMore(true);
      }

      try {
        /* 1️⃣ server-side prefix search */
        const res = await fetchProductsByPrefix(
          term,
          PAGE_SIZE,
          lastDocRef.current,
        );

        let out  = res.products;
        let last = res.lastDoc;
        let more = res.hasMore;

        /* 2️⃣ client-side fallback (server miss) */
        if (term && out.length === 0 && isRefresh) {
          const raw = await fetchProductsPaginated(PAGE_SIZE);
          out  = raw.products.filter(p => matchTerm(p, term));
          last = undefined;
          more = false;
        }

        if (seq !== seqRef.current) return; // stale

        lastDocRef.current = last;
        setHasMore(more && !term);
        setProducts(prev => (isRefresh ? out : [...prev, ...out]));
      } catch (e) {
        crashlytics().recordError(e instanceof Error ? e : new Error(String(e)));
        setError('Unable to load promotions.');
        Alert.alert('Oops!', 'Failed to load promotions.');
      } finally {
        if (seq === seqRef.current) {
          setLoadingInit(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [debounced],
  );

  /* first load + refresh on focus */
  useFocusEffect(
    useCallback(() => { loadPage(true); }, [loadPage]),
  );

  /* reload on term change */
  useEffect(() => { loadPage(true); }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------- list helpers ---------------- */
  const onRefresh = useCallback(() => loadPage(true), [loadPage]);
  const onEndReached = useCallback(() => {
    if (hasMore && !loadingMore && !refreshing) loadPage(false);
  }, [hasMore, loadingMore, refreshing, loadPage]);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<FirebaseProduct>) => (
      <VerticalProductCard
        product={item}
        onPress={() =>
          navigation.navigate('ProductDetails', {
            product: { ...item, createdAt: item.createdAt.toISOString() },
          })
        }
      />
    ),
    [navigation],
  );

  const keyExtractor  = useCallback((p: FirebaseProduct) => p.id, []);
  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: ITEM_HEIGHT,
      offset: ITEM_HEIGHT * index,
      index,
    }),
    [],
  );

  /* ---------------- render ---------------- */
  const topPad = insets.top + (Platform.OS === 'android' ? 8 : 0);

  return (
    <SafeAreaView
      edges={['left', 'right', 'bottom']}
      style={[styles.safe, { paddingTop: topPad }]}
    >
      {/* ─── Header row with arrow & title ─── */}
      <View style={styles.headerRow}>
        <BackButton />
        <Text style={styles.headerTxt}>{headerTxt}</Text>
        {/* Spacer for symmetrical layout */}
        <View style={{ width: 44 }} />
      </View>

      {/* SearchBar */}
      <SearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search promotions…"
        autoCapitalize="none"
        autoCorrect={false}
        containerStyle={styles.searchContainer}
      />

      {error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <Text style={styles.retryText} onPress={() => loadPage(true)}>
            Tap to retry
          </Text>
        </View>
      ) : loadingInit ? (
        <FlatList
          data={Array.from({ length: PAGE_SIZE })}
          keyExtractor={(_, i) => `sk-${i}`}
          renderItem={() => <VerticalProductCardSkeleton />}
          scrollEnabled={false}
          contentContainerStyle={styles.list}
        />
      ) : (
        <FlatList
          data={products}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          onEndReached={onEndReached}
          onEndReachedThreshold={0.25}
          getItemLayout={getItemLayout}
          initialNumToRender={PAGE_SIZE}
          maxToRenderPerBatch={PAGE_SIZE * 2}
          windowSize={9}
          removeClippedSubviews
          ListFooterComponent={
            loadingMore ? <ActivityIndicator style={styles.footer} /> : null
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <Text>No promotions found.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

/* ------------------------------------------------------------------ */
/*  Styles                                                            */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 12 },

  /* arrow + centred title on same line */
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  headerTxt: {
    flex: 1,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '700',
    color: '#111',
  },

  searchContainer: { marginBottom: 8 },
  list          : { paddingBottom: 16 },
  center        : { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText     : { fontSize: 16, color: 'red', marginBottom: 8 },
  retryText     : { fontSize: 16, color: '#0066cc' },
  footer        : { marginVertical: 16 },
});
