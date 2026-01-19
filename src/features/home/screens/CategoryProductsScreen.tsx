/*  Category-Products Screen
    ————————————————————————————————————————————————————————————————
    • Shows promotions in the selected category (paginated).
    • Debounced SearchBar (server + fallback client search).
    • Endless-scroll disabled while a term is active.
*/

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useLayoutEffect,
} from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Platform,
  LayoutAnimation,
  UIManager,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { FirebaseFirestoreTypes } from '@react-native-firebase/firestore';
import crashlytics from '@react-native-firebase/crashlytics';

import { RootStackParamList } from '../../../common/navigation/MainNavigator';
import {
  fetchProductsPaginatedByCategory,
  fetchProductsPaginated,
  cacheImage,
  ProductByCat as Product,
  FirebaseProduct,
} from '../../admin/utils/firebaseHelpers';
import VerticalProductCard from '../components/VerticalProductCard';
import VerticalProductCardSkeleton from '../components/VerticalProductCardSkeleton';
import { SearchBar } from '../../../common/components/SearchBar';
import BackButton from '../../../common/components/BackButton';             // ← NEW

/* ────────────────────────────────────────────────────────────── */
type Props = NativeStackScreenProps<RootStackParamList, 'CategoryProducts'>;

const PAGE_SIZE   = 10;
const ITEM_HEIGHT = 232;
const DEBUG       = __DEV__;

const CDN_PREFIX  = 'https://glowlist-1.web.app/';
const LOG_CDN_USE = __DEV__;

/* ---------- helper to log CDN hits (optional) ---------- */
function logCdn(u?: string): string | undefined {
  if (!u) return u;
  if (LOG_CDN_USE) console.log(`${u.startsWith(CDN_PREFIX) ? '[CDN-HIT ]' : '[CDN-MISS]'} ${u}`);
  return u;
}

/* ---------- local matcher (client-side fallback) ---------- */
const matchTerm = (p: FirebaseProduct | Product, term: string) => {
  const t = term.toLowerCase();
  return (
    p.name?.toLowerCase().includes(t) ||
    (p as any).merchantName?.toLowerCase?.().includes(t) ||
    (p as any).businessName?.toLowerCase?.().includes(t) ||
    p.promoCode?.toLowerCase().includes(t)
  );
};

/* ---------- enable LayoutAnimation on Android ---------- */
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

/* ---------- CachedCard ---------------------------------- */
const CachedCard = React.memo(
  ({ item, onPress }: { item: Product; onPress: () => void }) => {
    const [uri, setUri] = useState<string | undefined>(item.imageUrl);

    /* log CDN once */
    useEffect(() => { logCdn(item.imageUrl); }, [item.imageUrl]);

    useEffect(() => {
      let live = true;
      if (item.imageUrl) {
        cacheImage(item.imageUrl).then(l => { if (live && l) setUri(l); });
      }
      return () => { live = false; };
    }, [item.imageUrl]);

    return (
      <VerticalProductCard
        product={{ ...item, imageUrl: uri }}
        onPress={onPress}
      />
    );
  },
);

/* ==================================================================== */
export default function CategoryProductsScreen({ route, navigation }: Props) {
  /* guard missing category */
  const category = route.params?.category;
  if (!category?.name) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={{ color: 'red', fontSize: 16 }}>No category selected.</Text>
          <Text style={styles.retryText} onPress={() => navigation.goBack()}>
            Go back
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  /* hide native header */
  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const insets = useSafeAreaInsets();
  const extraTop = Platform.OS === 'android' ? 8 : 0; // slight visual breathe

  /* ---------------- search state ---------------- */
  const [query,     setQuery]     = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(id);
  }, [query]);

  /* ---------------- refs & state ---------------- */
  const lastDocRef = useRef<
    FirebaseFirestoreTypes.QueryDocumentSnapshot | undefined
  >(undefined);
  const seqRef = useRef(0);

  const [products,    setProducts]    = useState<Product[]>([]);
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
      setError(null);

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
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);

        /* 1️⃣ server search */
        const res = await fetchProductsPaginatedByCategory(
          category.name,
          PAGE_SIZE,
          lastDocRef.current,
          term,
        );

        let batch = res.products;
        let last  = res.lastDoc;
        let more  = res.hasMore;

        /* 2️⃣ client fallback when server returns zero on refresh */
        if (term && batch.length === 0 && isRefresh) {
          const all = await fetchProductsPaginated(PAGE_SIZE);
          batch = all.products.filter(
            p => p.category === category.name && matchTerm(p, term)
          ) as Product[];
          last  = undefined;
          more  = false;
        }

        if (seq !== seqRef.current) return;   // stale

        /* log CDN usage */
        if (DEBUG) {
          const hits = batch.filter(b => b.imageUrl?.startsWith(CDN_PREFIX)).length;
          console.log(`[CatProducts] batch ${batch.length}; CDN hits ${hits}/${batch.length}`);
        }

        lastDocRef.current = last;
        setHasMore(more && !term);            // disable endless scroll while searching
        setProducts(prev => (isRefresh ? batch : [...prev, ...batch]));
      } catch (e) {
        crashlytics().recordError(e instanceof Error ? e : new Error(String(e)));
        setError('Unable to load products.');
        Alert.alert('Oops!', 'Failed to load products.');
      } finally {
        if (seq === seqRef.current) {
          setLoadingInit(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [category.name, debounced],
  );

  /* first load & reload on term change */
  useEffect(() => { loadPage(true); }, [loadPage]);
  useEffect(() => { loadPage(true); }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------- list helpers ---------------- */
  const onRefresh    = useCallback(() => loadPage(true), [loadPage]);
  const onEndReached = useCallback(() => {
    if (hasMore && !loadingMore && !refreshing) loadPage(false);
  }, [hasMore, loadingMore, refreshing, loadPage]);

  const renderItem = useCallback(
    ({ item }: { item?: Product }) =>
      item ? (
        <CachedCard
          item={item}
          onPress={() => navigation.navigate('ProductDetails', { product: item })}
        />
      ) : (
        <VerticalProductCardSkeleton />
      ),
    [navigation],
  );

  /* ---------------- render ---------------- */
  return (
    <SafeAreaView
      style={[styles.safe, { paddingTop: extraTop }]}
      edges={['top', 'left', 'right', 'bottom']}
    >
      {/* Header row with arrow + centred category name */}
      <View style={styles.headerRow}>
        <BackButton />
        <Text style={styles.headerTitle}>{category.name}</Text>
        {/* spacer keeps title perfectly centred */}
        <View style={{ width: 44 }} />
      </View>

      {/* SearchBar */}
      <SearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search in category…"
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
        <FlatList<Product>
          data={products}
          keyExtractor={it => it.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          onEndReached={onEndReached}
          onEndReachedThreshold={0.5}
          initialNumToRender={PAGE_SIZE}
          maxToRenderPerBatch={PAGE_SIZE * 2}
          windowSize={9}
          removeClippedSubviews
          getItemLayout={(_, i) => ({
            length: ITEM_HEIGHT,
            offset: ITEM_HEIGHT * i,
            index : i,
          })}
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

/* -------------------------------------------------------------------- */
/*  Styles                                                               */
/* -------------------------------------------------------------------- */
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff', paddingHorizontal: 12 },

  /* header */
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 4,
    paddingHorizontal: 0,
    marginTop: 4,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 28,      // bigger font
    fontWeight: '700',
    color: '#111',
    fontFamily: 'urbanist'
  },

  searchContainer: { marginBottom: 8 },

  list:   { paddingBottom: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  errorText: { fontSize: 16, color: 'red', marginBottom: 8 },
  retryText: { fontSize: 16, color: '#0066cc' },
  footer:    { marginVertical: 16 },
});
