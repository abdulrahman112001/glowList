// ──────────────────────────────────────────────────────────────────────────────
// File: src/features/search/screens/SearchScreen.tsx
// Desc: Search page – identical to the previous version except the header now
//       shows the Glowlist logo (like HomeScreen) instead of the “Search” text.
// ──────────────────────────────────────────────────────────────────────────────

/* eslint-disable react-native/no-inline-styles */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Alert,
  Dimensions,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Loader from '../../../common/components/Loader';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { FirebaseFirestoreTypes } from '@react-native-firebase/firestore';

import {
  fetchProductsPaginated,
  fetchProductsByPrefix,
  fetchLatestArticlesPaginated,
  FirebaseProduct,
} from '../../admin/utils/firebaseHelpers';
import { SearchBar } from '../../../common/components/SearchBar';
import ProductCard, { CardItem } from '../../home/components/ProductCard';

/* -------------------------------------------------------------------------- */
/*  CONSTANTS                                                                 */
/* -------------------------------------------------------------------------- */
const { width: SCREEN_W } = Dimensions.get('window');
const NUM_COLUMNS = 2;
const HORIZONTAL_PADDING = 32;
const CARD_SPACING = 16;
const CARD_WIDTH =
  (SCREEN_W - HORIZONTAL_PADDING - CARD_SPACING * (NUM_COLUMNS - 1)) /
  NUM_COLUMNS;

const LOCAL_FALLBACK_LIMIT = 200;

/* -------------------------------------------------------------------------- */
/*  ASSETS                                                                    */
/* -------------------------------------------------------------------------- */
const LOGO_SRC = require('../../../../assets/glowlistLogo.png');

/* -------------------------------------------------------------------------- */
/*  TYPES & TAB SET                                                           */
/* -------------------------------------------------------------------------- */
export type ProductCardItem = CardItem & { merchantId?: string };

interface ArticleNav {
  id: string;
  title: string;
  coverImageUri?: string;
  authorName: string;
}

type RootStackParamList = {
  ProductDetails: { product: ProductCardItem };
  DiscoverDetail: { article: ArticleNav };
};

type NavProp = NativeStackNavigationProp<RootStackParamList>;

const TABS = ['All', 'Promotions', 'Articles'] as const;
export type Tab = (typeof TABS)[number];

/* -------------------------------------------------------------------------- */
/*  LOCAL MATCHER – product / merchant / business / promo                     */
/* -------------------------------------------------------------------------- */
const matchTerm = (p: FirebaseProduct, term: string) => {
  const t = term.toLowerCase();
  return (
    p.name?.toLowerCase().includes(t) ||
    p.merchantName?.toLowerCase().includes(t) ||
    // @ts-expect-error – businessName only exists on card-item form
    p.businessName?.toLowerCase?.().includes(t) ||
    p.promoCode?.toLowerCase().includes(t)
  );
};

/* ========================================================================== */
/*  MAIN COMPONENT                                                            */
/* ========================================================================== */
const SearchScreen: React.FC = () => {
  /* ─────────────── hooks ─────────────── */
  const nav = useNavigation<NavProp>();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const bottomPadding = insets.bottom + tabBarHeight + 16;

  /* ─────────────── state ─────────────── */
  const [tab, setTab] = useState<Tab>('All');
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');

  const [products, setProducts] = useState<ProductCardItem[]>([]);
  const [prodLastDoc, setProdLastDoc] =
    useState<FirebaseFirestoreTypes.QueryDocumentSnapshot>();
  const [prodHasMore, setProdHasMore] = useState(true);
  const [loadingProducts, setLoadingProducts] = useState(false);

  const [articles, setArticles] = useState<ArticleNav[]>([]);
  const [artLastDoc, setArtLastDoc] =
    useState<FirebaseFirestoreTypes.QueryDocumentSnapshot>();
  const [artHasMore, setArtHasMore] = useState(true);
  const [loadingArticles, setLoadingArticles] = useState(false);

  /* ─────────────── debounce ─────────────── */
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(id);
  }, [query]);

  /* ========================================================================= */
  /*  PRODUCTS – INITIAL LOAD                                                  */
  /* ========================================================================= */
  const fetchInitialProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      /* 1️⃣ fast server-side prefix search */
      if (debounced) {
        const fast = await fetchProductsByPrefix(debounced, 20);
        if (fast.products.length) {
          setProducts(fast.products.map(toCardItem));
          setProdLastDoc(fast.lastDoc);
          setProdHasMore(fast.hasMore);
          return;
        }
      }

      /* 2️⃣ fallback: large batch + local filter */
      const res = await fetchProductsPaginated(LOCAL_FALLBACK_LIMIT);
      const filtered = debounced
        ? res.products.filter(p => matchTerm(p, debounced))
        : res.products;

      setProducts(filtered.map(toCardItem));
      setProdLastDoc(res.lastDoc);
      setProdHasMore(res.hasMore && !debounced);
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Could not load promotions');
    } finally {
      setLoadingProducts(false);
    }
  }, [debounced]);

  /* ========================================================================= */
  /*  PRODUCTS – ENDLESS SCROLL                                                */
  /* ========================================================================= */
  const fetchMoreProducts = useCallback(async () => {
    if (!prodHasMore || loadingProducts || debounced) return;
    setLoadingProducts(true);
    try {
      const res = await fetchProductsPaginated(20, prodLastDoc);
      setProducts(prev => [...prev, ...res.products.map(toCardItem)]);
      setProdLastDoc(res.lastDoc);
      setProdHasMore(res.hasMore);
    } finally {
      setLoadingProducts(false);
    }
  }, [debounced, prodHasMore, prodLastDoc, loadingProducts]);

  /* ========================================================================= */
  /*  ARTICLES                                                                 */
  /* ========================================================================= */
  const fetchInitialArticles = useCallback(async () => {
    setLoadingArticles(true);
    try {
      const res = await fetchLatestArticlesPaginated(10);
      setArticles(
        res.articles.map(a => ({
          id: a.id,
          title: a.title,
          coverImageUri: a.coverImageUri,
          authorName: a.authorName,
        })),
      );
      setArtLastDoc(res.lastDoc);
      setArtHasMore(res.hasMore);
    } catch (e) {
      Alert.alert('Error', 'Could not load articles');
    } finally {
      setLoadingArticles(false);
    }
  }, []);

  const fetchMoreArticles = useCallback(async () => {
    if (!artHasMore || loadingArticles) return;
    setLoadingArticles(true);
    try {
      const res = await fetchLatestArticlesPaginated(10, artLastDoc);
      setArticles(prev => [
        ...prev,
        ...res.articles.map(a => ({
          id: a.id,
          title: a.title,
          coverImageUri: a.coverImageUri,
          authorName: a.authorName,
        })),
      ]);
      setArtLastDoc(res.lastDoc);
      setArtHasMore(res.hasMore);
    } finally {
      setLoadingArticles(false);
    }
  }, [artLastDoc, artHasMore, loadingArticles]);

  /* ─────────────── first load & re-search ─────────────── */
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      fetchInitialProducts();
      fetchInitialArticles();
    } else {
      fetchInitialProducts();
    }
  }, [debounced]);

  /* ─────────────── local article filter ─────────────── */
  const filteredArticles = useMemo(() => {
    if (!debounced) return articles;
    const t = debounced.toLowerCase();
    return articles.filter(a => a.title.toLowerCase().includes(t));
  }, [articles, debounced]);

  /* ========================================================================= */
  /*  NAVIGATION HELPERS                                                       */
  /* ========================================================================= */
  const goProduct = (p: ProductCardItem) =>
    nav.navigate('ProductDetails', { product: p });
  const goArticle = (a: ArticleNav) =>
    nav.navigate('DiscoverDetail', { article: a });

  /* ========================================================================= */
  /*  EARLY BLANK STATE (DURING FIRST LOAD)                                    */
  /* ========================================================================= */
  if (loadingProducts && products.length === 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Loader color="#000" size={48} stroke={4} duration={800} />
        </View>
      </SafeAreaView>
    );
  }

  /* ========================================================================= */
  /*  HEADER (Glowlist logo + SearchBar + Tabs)                                */
  /* ========================================================================= */
  const Header = (
    <View style={styles.headerContainer}>
      {/* ▸ NEW: Glowlist logo replaces the old <Text> title */}
      <Image
        source={LOGO_SRC}
        style={styles.logo}
        resizeMode="contain"
        accessible
        accessibilityLabel="Glowlist logo"
      />

      <SearchBar
        placeholder="Search promotions or articles…"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View style={styles.tabRow}>
        {TABS.map(t => {
          const active = t === tab;
          return (
            <TouchableOpacity
              key={t}
              onPress={() => setTab(curr => (curr === t ? 'All' : t))}
              style={[styles.tab, active && styles.tabActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {t}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  /* ========================================================================= */
  /*  RENDERERS                                                                */
  /* ========================================================================= */
  const renderCard = ({ item }: { item: ProductCardItem }) => (
    <Animated.View entering={FadeIn.duration(200)} style={styles.cardWrapper}>
      <ProductCard
        product={item}
        onPress={() => goProduct(item)}
        cardWidth={CARD_WIDTH}
      />
    </Animated.View>
  );

  const renderArticle = ({ item }: { item: ArticleNav }) => (
    <Animated.View entering={FadeIn.duration(200)} style={styles.articleCard}>
      <TouchableOpacity
        onPress={() => goArticle(item)}
        style={styles.articleInner}
      >
        {item.coverImageUri ? (
          <Image source={{ uri: item.coverImageUri }} style={styles.articleImg} />
        ) : (
          <View style={styles.articlePlaceholder}>
            <Ionicons name="newspaper-outline" size={36} color="#ccc" />
          </View>
        )}
        <View style={{ flex: 1, padding: 12 }}>
          <Text style={styles.articleTitle}>{item.title}</Text>
          <Text style={styles.articleAuthor}>{item.authorName}</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );

  /* ========================================================================= */
  /*  “ALL” TAB                                                                */
  /* ========================================================================= */
  if (tab === 'All') {
    return (
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={80}
        >
          {Header}
          <ScrollView
            contentContainerStyle={{ paddingBottom: bottomPadding }}
            showsVerticalScrollIndicator={false}
          >
            {products.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Promotions</Text>
                <FlatList
                  data={products}
                  numColumns={NUM_COLUMNS}
                  keyExtractor={i => i.id}
                  renderItem={renderCard}
                  columnWrapperStyle={styles.row}
                  scrollEnabled={false}
                />
              </View>
            )}
            {filteredArticles.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Articles</Text>
                <FlatList
                  data={filteredArticles}
                  keyExtractor={i => i.id}
                  renderItem={renderArticle}
                  scrollEnabled={false}
                />
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  /* ========================================================================= */
  /*  SINGLE-TYPE TABS                                                         */
  /* ========================================================================= */
  const isPromos = tab === 'Promotions';
  const Empty = (
    <View style={styles.empty}>
      <Ionicons name="search-outline" size={64} color="#ccc" />
      <Text style={styles.emptyText}>
        {isPromos ? 'No promotions found' : 'No articles found'}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={80}
      >
        {Header}
        <Animated.View
          key={tab}
          entering={FadeIn.duration(300)}
          exiting={FadeOut.duration(200)}
          style={styles.flex}
        >
          {isPromos ? (
            <FlatList<ProductCardItem>
              data={products}
              keyExtractor={i => i.id}
              renderItem={renderCard}
              numColumns={NUM_COLUMNS}
              columnWrapperStyle={styles.row}
              ListEmptyComponent={Empty}
              onEndReachedThreshold={0.4}
              onEndReached={fetchMoreProducts}
              ListFooterComponent={
                loadingProducts ? (
                  <View style={{ marginVertical: 16 }}>
                    <Loader color="#000" size={24} stroke={2} duration={600} />
                  </View>
                ) : null
              }
              contentContainerStyle={[
                { paddingBottom: bottomPadding },
                styles.gridContent,
              ]}
              showsVerticalScrollIndicator={false}
            />
          ) : (
            <FlatList<ArticleNav>
              data={filteredArticles}
              keyExtractor={i => i.id}
              renderItem={renderArticle}
              ListEmptyComponent={Empty}
              onEndReachedThreshold={0.4}
              onEndReached={fetchMoreArticles}
              ListFooterComponent={
                loadingArticles ? (
                  <View style={{ marginVertical: 16 }}>
                    <Loader color="#000" size={24} stroke={2} duration={600} />
                  </View>
                ) : null
              }
              contentContainerStyle={{ paddingBottom: bottomPadding }}
              showsVerticalScrollIndicator={false}
            />
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default SearchScreen;

/* -------------------------------------------------------------------------- */
/*  UTIL: FirebaseProduct → ProductCardItem                                   */
/* -------------------------------------------------------------------------- */
function toCardItem(fp: FirebaseProduct): ProductCardItem {
  const {
    id,
    name,
    price: priceRaw,
    productImageUrl,
    discountPercentage,
    ratingCount,
    ratingTotal,
    promoCode,
    category,
    merchantId,
    merchantName,
  } = fp;

  const raw = (priceRaw ?? '').trim();
  const price = /^\d+(\.\d+)?$/.test(raw) ? Number(raw).toFixed(2) : raw;

  return {
    id,
    name,
    price,
    discountPercentage,
    productImageUrl,
    ratingTotal: ratingTotal ?? 0,
    ratingCount: ratingCount ?? 0,
    promoCode: promoCode ?? '',
    type: 'product',
    category: category ?? '',
    merchantId: merchantId ?? '',
    businessName: merchantName?.trim() ?? '',
  };
}

/* -------------------------------------------------------------------------- */
/*  STYLES                                                                    */
/* -------------------------------------------------------------------------- */
const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  /* Header & logo */
  headerContainer: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderBottomWidth: 1,
    borderColor: '#eee',
  },
  logo: { width: 190, height: 48, marginLeft: -12 },

  /* Tabs */
  tabRow: { flexDirection: 'row', marginVertical: 12 },
  tab: {
    flex: 1,
    paddingVertical: 8,
    marginHorizontal: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#888',
    alignItems: 'center',
  },
  tabActive: { backgroundColor: '#000', borderColor: '#000' },
  tabText: { fontSize: 14, color: '#444', fontWeight: '600' },
  tabTextActive: { color: '#fff' },

  /* Sections */
  section: { marginTop: 16, paddingHorizontal: 16 },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    color: '#000',
  },

  /* Product grid */
  gridContent: { paddingHorizontal: HORIZONTAL_PADDING / 2 },
  row: { justifyContent: 'space-between', marginBottom: CARD_SPACING },
  cardWrapper: { width: CARD_WIDTH },

  /* Articles */
  articleCard: {
    marginHorizontal: 16,
    marginVertical: 8,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#fafafa',
    elevation: 2,
  },
  articleInner: { flexDirection: 'row', alignItems: 'center' },
  articleImg: { width: 100, height: 100, resizeMode: 'cover' },
  articlePlaceholder: {
    width: 100,
    height: 100,
    backgroundColor: '#eee',
    justifyContent: 'center',
    alignItems: 'center',
  },
  articleTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000',
    marginBottom: 4,
  },
  articleAuthor: { fontSize: 14, color: '#666' },

  /* Empty state */
  empty: { marginTop: 40, alignItems: 'center' },
  emptyText: { marginTop: 12, fontSize: 18, color: '#ccc' },
});
