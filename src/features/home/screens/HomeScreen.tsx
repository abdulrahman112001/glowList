/* File: src/features/home/screens/HomeScreen.tsx */

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
  memo,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  SectionList,
  FlatList,
  ActivityIndicator,
  ViewToken,
  Alert,
  Platform,
  useWindowDimensions,
  Image as RNImage,
  ImageBackground as RNImageBackground,
  InteractionManager,
} from 'react-native';
import { SafeAreaView, Edge } from 'react-native-safe-area-context';
import Reanimated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { format } from 'date-fns';
import { useNavigation } from '@react-navigation/native';

/* SVG icons */
import { CategoryIconMap } from '../../../../assets/icons';

/* ─── Firebase helpers ───────────────────────────────────────── */
import {
  fetchAllCategories,
  fetchFeaturedProducts,
  fetchLatestArticlesPaginated,
  fetchProductsPaginated,
  invalidateProductsCache,
  preloadImages,
  getImageUri,
  Category,
  FirebaseProduct,
  ArticleWithAuthor,
} from '../../admin/utils/firebaseHelpers';

/* Navigation + common UI */
import {
  MainTabParamList,
  RootStackParamList,
} from '../../../common/navigation/MainNavigator';
import { SearchBar } from '../../../common/components/SearchBar';
import { WishlistHeart } from '../../../common/components/WishlistButton';
import ProductCard, { CardItem } from '../components/ProductCard';
import ProductCardSkeleton from '../components/ProductCardSkeleton';
import ViewAllButton from '../components/ViewAllButton';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

/* ═══════════════════ CONSTANTS ══════════════════════ */
const CAT_CIRCLE_SIZE = 80;
const CAT_ICON_SCALE = 1.8;
const CAT_ICON_SHIFT_Y = 6;

const PAGE_SIZE = 10;
const FLATLIST_PERF = {
  initialNumToRender: PAGE_SIZE,
  maxToRenderPerBatch: Platform.OS === 'android' ? PAGE_SIZE : PAGE_SIZE * 1.5,
  updateCellsBatchingPeriod: 50,
  windowSize: 5,
};

/* ═══════════════════ TYPE HELPERS ══════════════════════ */
type SectionKey = 'featured' | 'categories' | 'suggested' | 'glow' | 'community';
type Row = { key: SectionKey };
interface HomeSection { key: SectionKey; title: string; data: Row[] }
type HomeNavProp = BottomTabNavigationProp<MainTabParamList, 'Home'> &
  NativeStackNavigationProp<RootStackParamList>;

/* ═══════════════════ UTILITIES ══════════════════════ */
function showFriendlyError(ctx: string) {
  Alert.alert('Oops!', `Something went wrong while loading ${ctx}.`);
}
function shuffleArray<T>(arr: T[]): T[] {
  return arr.slice().sort(() => Math.random() - 0.5);
}

/* ══════════════════ CACHED IMAGE HELPERS ══════════════════ */
function CachedImage({ uri, style, resizeMode = 'cover' }: {
  uri: string;
  style: any;
  resizeMode?: any;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let m = true;
    getImageUri(uri)
      .then(local => m && setSrc(local))
      .catch(() => m && setSrc(uri));
    return () => { m = false; };
  }, [uri]);
  if (!src) return <View style={[style, { backgroundColor: '#eee' }]} />;
  return <RNImage source={{ uri: src }} style={style} resizeMode={resizeMode} />;
}
function CachedImageBackground({ uri, style, children }: {
  uri: string;
  style: any;
  children: React.ReactNode;
}) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let m = true;
    getImageUri(uri)
      .then(local => m && setSrc(local))
      .catch(() => m && setSrc(uri));
    return () => { m = false; };
  }, [uri]);
  return (
    <RNImageBackground source={src ? { uri: src } : undefined} style={style}>
      {children}
    </RNImageBackground>
  );
}

/* ═══════════════════ PRESENTATION COMPONENTS ══════════════════════ */
const FeaturedSection = memo(({
  items, cardWidth, onPress, loading,
}: {
  items: FirebaseProduct[];
  cardWidth: number;
  onPress: (p: FirebaseProduct) => void;
  loading: boolean;
}) => {
  const [index, setIndex] = useState(0);
  const ref = useRef<FlatList<FirebaseProduct>>(null);

  useEffect(() => {
    if (loading || items.length === 0) return;
    const id = setInterval(() => {
      setIndex(prev => {
        const next = (prev + 1) % items.length;
        ref.current?.scrollToOffset({ offset: next * cardWidth, animated: true });
        return next;
      });
    }, 5000);
    return () => clearInterval(id);
  }, [items, loading, cardWidth]);
  console.log("🚀 ~ items:", items)

  const onView = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const i = viewableItems[0]?.index;
    if (i != null) setIndex(i);
  }).current;

  if (loading) {
    return (
      <FlatList
        data={Array.from({ length: PAGE_SIZE }, (_, i) => `skel-f${i}`)}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={k => k}
        renderItem={() => <ProductCardSkeleton />}
        contentContainerStyle={styles.horizontalPadding}
      />
    );
  }

  return (
    <View>
      <FlatList
        {...FLATLIST_PERF}
        ref={ref}
        data={items}
        horizontal
        pagingEnabled
        snapToAlignment="start"
        showsHorizontalScrollIndicator={false}
        keyExtractor={i => i.id}
        getItemLayout={(_, i) => ({
          length: cardWidth,
          offset: cardWidth * i,
          index: i,
        })}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={{ width: cardWidth, height: 320 }}
            activeOpacity={0.85}
            onPress={() => onPress(item)}
          >
            <CachedImage uri={item.imageUrl!} style={{ width: '100%', height: '100%' }} />
            {/* <View style={styles.wishlistOverlay}>
              <WishlistHeart item={item} containerStyle={styles.wishlistIcon} iconSize={24} />
            </View> */}
            {/* <TouchableOpacity style={styles.featuredCTA} onPress={() => onPress(item)}>
              <Text style={styles.featuredText}>REDEEM</Text>
            </TouchableOpacity> */}
          </TouchableOpacity>
        )}
        onViewableItemsChanged={onView}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
      />
      <View style={styles.pagination}>
        {items.map((_, i) => (
          <View key={i} style={[styles.dot, index === i && styles.activeDot]} />
        ))}
      </View>
    </View>
  );
});

const CategoriesSection = memo(({
  categories, onPressCategory,
}: {
  categories: Category[];
  onPressCategory: (c: Category) => void;
}) => (
  <FlatList
    {...FLATLIST_PERF}
    horizontal
    showsHorizontalScrollIndicator={false}
    contentContainerStyle={styles.categoriesList}
    data={categories}
    keyExtractor={c => c.id}
    renderItem={({ item }) => {
      const Icon = CategoryIconMap[item.icon];
      if (!Icon && __DEV__) console.warn(`No SVG icon for "${item.icon}"`);
      return (
        <TouchableOpacity
          style={styles.categoryItem}
          onPress={() => onPressCategory(item)}
          activeOpacity={0.8}
        >
          <View style={styles.categoryCircle}>
            <View
              style={[
                styles.categoryIconWrapper,
                { transform: [{ translateY: 8 }] }, // make it center
              ]}
            >
              {Icon ? (
                <Icon
                  width={CAT_CIRCLE_SIZE * 1.5}
                  height={CAT_CIRCLE_SIZE * 1.5}
                  preserveAspectRatio="xMidYMid slice"
                />
              ) : (
                <Ionicons
                  name="help-circle-outline"
                  size={CAT_CIRCLE_SIZE * 0.8}
                  color="#000"
                />
              )}
            </View>
          </View>
          <Text style={styles.categoryLabel} numberOfLines={2}>
            {item.name}
          </Text>
        </TouchableOpacity>
      );
    }}
  />
));

const ProductCarousel = memo(({
  data, loadingMore, onEndReached, onPressItem, initialLoad,
}: {
  data: FirebaseProduct[];
  loadingMore: boolean;
  onEndReached: () => void;
  onPressItem: (p: FirebaseProduct) => void;
  initialLoad: boolean;
}) => {
  if (initialLoad) {
    return (
      <FlatList
        data={Array.from({ length: PAGE_SIZE }, (_, i) => `skel-${i}`)}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={k => k}
        renderItem={() => <ProductCardSkeleton />}
        contentContainerStyle={styles.horizontalPadding}
      />
    );
  }
  return (
    <FlatList
      {...FLATLIST_PERF}
      data={data}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyExtractor={item => item.id}
      contentContainerStyle={styles.horizontalPadding}
      getItemLayout={(_, i) => ({ length: 200, offset: 200 * i, index: i })}
      renderItem={({ item }) => (
        <ProductCard product={toCardItem(item)} onPress={() => onPressItem(item)} />
      )}
      ListFooterComponent={() => (loadingMore ? <ProductCardSkeleton /> : null)}
      onEndReachedThreshold={0.3}
      onEndReached={onEndReached}
    />
  );
});

const CommunitySection = memo(({
  items, cardWidth, cardHeight, onPressArticle, loading,
}: {
  items: ArticleWithAuthor[];
  cardWidth: number;
  cardHeight: number;
  onPressArticle: (a: ArticleWithAuthor) => void;
  loading: boolean;
}) => {
  const [index, setIndex] = useState(0);
  const ref = useRef<FlatList<ArticleWithAuthor>>(null);

  useEffect(() => {
    if (loading || items.length === 0) return;
    const id = setInterval(() => {
      setIndex(prev => {
        const next = (prev + 1) % items.length;
        ref.current?.scrollToOffset({ offset: next * cardWidth, animated: true });
        return next;
      });
    }, 7000);
    return () => clearInterval(id);
  }, [items, loading, cardWidth]);

  const onView = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const i = viewableItems[0]?.index;
    if (i != null) setIndex(i);
  }).current;

  if (loading) return <ActivityIndicator style={{ margin: 16 }} />;

  return (
    <View style={{ marginBottom: 16 }}>
      <FlatList
        {...FLATLIST_PERF}
        ref={ref}
        data={items}
        horizontal
        pagingEnabled
        snapToInterval={cardWidth}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        keyExtractor={item => item.id}
        getItemLayout={(_, i) => ({
          length: cardWidth,
          offset: cardWidth * i,
          index: i,
        })}
        onViewableItemsChanged={onView}
        viewabilityConfig={{ itemVisiblePercentThreshold: 55 }}
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => onPressArticle(item)}
            style={{ width: cardWidth, height: cardHeight, overflow: 'hidden' }}
          >
            <CachedImageBackground uri={item.coverImageUri} style={{ flex: 1 }}>
              <LinearGradient
                colors={['transparent', 'rgba(0,0,0,0.6)']}
                style={styles.communityGradient}
              />
              <View style={styles.communityInfo}>
                <Text style={styles.communityTitle} numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={styles.communityMeta}>
                  By {item.authorName} • {format(item.createdAt, 'MMM d, yyyy')}
                </Text>
              </View>
            </CachedImageBackground>
          </TouchableOpacity>
        )}
      />
      <View style={styles.pagination}>
        {items.map((_, i) => (
          <View key={i} style={[styles.dot, index === i && styles.activeDot]} />
        ))}
      </View>
    </View>
  );
});

/* ═══════════════════ DATA ADAPTER ══════════════════════ */
const toCardItem = (p: FirebaseProduct): CardItem => ({
  id: p.id,
  name: p.name,
  price: p.price ?? '',
  discountPercentage: p.discountPercentage ?? 0,
  productImageUrl: p.productImageUrl,
  merchantId: p.merchantId,
  merchantName: '',
  ratingCount: p.ratingCount,
  ratingTotal: p.ratingTotal,
  promoCode: p.promoCode,
  type: p.type,
  category: p.category,
});

/* ═══════════════════ MAIN COMPONENT ══════════════════════ */
export default function HomeScreen() {
  const sectionListRef = useRef<SectionList<Row, HomeSection>>(null);
  const navigation = useNavigation<HomeNavProp>();
  const { width: winW, height: winH } = useWindowDimensions();
  const CARD_W = winW;
  const COMMUNITY_H = Math.round(winH * 0.35);

  /* State */
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoad, setInitialLoad] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [communityArts, setCommunityArts] = useState<ArticleWithAuthor[]>([]);
  const [communityLoading, setCommunityLoading] = useState(true);
  const [featured, setFeatured] = useState<FirebaseProduct[]>([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const [rawProducts, setRawProducts] = useState<FirebaseProduct[]>([]);
  const suggestedRef = useRef<FirebaseProduct[]>([]);
  const [lastDoc, setLastDoc] = useState<any>();
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchText, setSearchText] = useState('');

  /* Animation */
  const fade = useSharedValue(0);
  const slideY = useSharedValue(20);
  useEffect(() => {
    fade.value = withTiming(1, { duration: 600, easing: Easing.out(Easing.ease) });
    slideY.value = withTiming(0, { duration: 600, easing: Easing.out(Easing.ease) });
  }, []);
  const animStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: slideY.value }],
  }));

  /* ─── 1) loadProducts MUST be declared before handleLoadMore ───────── */
  const loadProducts = useCallback(
    async (reset = false) => {
      if (loadingMore) return;
      if (!reset && !hasMore) return;
      setLoadingMore(true);
      try {
        const { products, lastDoc: next, hasMore: more } =
          await fetchProductsPaginated(PAGE_SIZE, reset ? undefined : lastDoc);
        InteractionManager.runAfterInteractions(() => {
          preloadImages(products.map(p => p.productImageUrl!).filter(Boolean));
        });
        if (reset) {
          setRawProducts(products);
          suggestedRef.current = shuffleArray(products);
        } else {
          setRawProducts(prev => [
            ...prev,
            ...products.filter(p => !prev.some(x => x.id === p.id)),
          ]);
          suggestedRef.current = [
            ...suggestedRef.current,
            ...products.filter(p => !suggestedRef.current.some(x => x.id === p.id)),
          ];
        }
        setLastDoc(next);
        setHasMore(more);
      } finally {
        setLoadingMore(false);
        setInitialLoad(false);
        if (reset) {
          setRefreshing(false);
          sectionListRef.current?.scrollToLocation({
            sectionIndex: 0,
            itemIndex: 0,
            viewPosition: 0,
          });
        }
      }
    },
    [lastDoc, hasMore, loadingMore]
  );

  /* ─── 2) Debounced onEndReached ───────────────────────── */
  const loadMoreTimeout = useRef<NodeJS.Timeout | null>(null);
  const handleLoadMore = useCallback(() => {
    if (loadingMore || !hasMore) return;
    if (loadMoreTimeout.current) return;
    loadMoreTimeout.current = setTimeout(() => {
      loadMoreTimeout.current = null;
      loadProducts();
    }, 200);
  }, [loadingMore, hasMore, loadProducts]);
  useEffect(() => () => {
    if (loadMoreTimeout.current) clearTimeout(loadMoreTimeout.current);
  }, []);

  /* ─── 3) Initial home-data fetch ──────────────────────── */
  useEffect(() => {
    let alive = true;
    setFeaturedLoading(true);
    setCommunityLoading(true);
    Promise.all([
      fetchAllCategories(),
      fetchFeaturedProducts(8),
      fetchLatestArticlesPaginated(3),
    ])
      .then(([cats, fp, artPage]) => {
        if (!alive) return;
        setCategories(cats.filter(c => c.categoryType === 'product'));
        setFeatured(fp);
        setCommunityArts(artPage.articles);
        InteractionManager.runAfterInteractions(() => {
          preloadImages([
            ...fp.map(p => p.productImageUrl!).filter(Boolean),
            ...artPage.articles.map(a => a.coverImageUri).filter(Boolean),
          ]);
        });
      })
      .catch(() => showFriendlyError('home data'))
      .finally(() => {
        if (alive) {
          setFeaturedLoading(false);
          setCommunityLoading(false);
        }
      });
    return () => { alive = false; };
  }, []);

  /* ─── 4) Initial products fetch ──────────────────────── */
  useEffect(() => { loadProducts(true); }, []);

  /* ─── Pull-to-refresh ───────────────────────────────── */
  const onRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    setLastDoc(undefined);
    setHasMore(true);
    suggestedRef.current = [];
    await invalidateProductsCache();
    await loadProducts(true);
  }, [refreshing, loadProducts]);

  /* Navigation */
  const navProduct = (p: FirebaseProduct) =>
    navigation.navigate('ProductDetails', { product: { id: p.id } });
  const navCategory = (c: Category) =>
    navigation.navigate('CategoryProducts', {
      category: c,
      categoryIds: [c.id],
    } as any);
  const navArticle = (a: ArticleWithAuthor) =>
    navigation.navigate('DiscoverDetail', {
      article: { ...a, createdAt: a.createdAt.getTime() },
    });

  /* Sections */
  const sections: HomeSection[] = useMemo(() => {
    const make = (k: SectionKey, t: string) => ({ key: k, title: t, data: [{ key: k }] });
    return [
      make('featured', "What's Glowing Today"),
      make('categories', 'Popular Categories'),
      make('suggested', 'Suggested for you'),
      make('glow', 'Glow with Glowlist'),
      make('community', 'Glow Community'),
    ];
  }, []);

  const renderSectionHeader = ({ section }: { section: HomeSection }) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{section.title}</Text>
      {/* show “View All” for categories, suggested, glow, and community */}
      {['categories', 'suggested', 'glow'].includes(section.key) && (
        <ViewAllButton onPress={() => {
          if (section.key === 'categories') {
            navigation.navigate('AllCategories');
          } else if (section.key === 'suggested') {
            navigation.navigate('AllProducts', { context: 'suggested' });
          } else {
            navigation.navigate('AllProducts', { context: 'glow' });
          }
        }} />
      )}
      {section.key === 'community' && (
        <ViewAllButton onPress={() => navigation.navigate('Discover')} />
      )}
    </View>
  );

  const renderItem = ({ item }: { item: Row }) => {
    switch (item.key) {
      case 'featured': return (
        <FeaturedSection
          items={featured}
          cardWidth={CARD_W}
          onPress={navProduct}
          loading={featuredLoading}
        />
      );
      case 'categories': return (
        <CategoriesSection
          categories={categories}
          onPressCategory={navCategory}
        />
      );
      case 'suggested': return (
        <ProductCarousel
          data={suggestedRef.current}
          loadingMore={loadingMore}
          onEndReached={handleLoadMore}
          onPressItem={navProduct}
          initialLoad={initialLoad}
        />
      );
      case 'glow': return (
        <ProductCarousel
          data={rawProducts
            .slice()
            .sort((a, b) => b.discountPercentage - a.discountPercentage)}
          loadingMore={loadingMore}
          onEndReached={handleLoadMore}
          onPressItem={navProduct}
          initialLoad={initialLoad}
        />
      );
      case 'community': return (
        <CommunitySection
          items={communityArts}
          cardWidth={CARD_W}
          cardHeight={COMMUNITY_H}
          loading={communityLoading}
          onPressArticle={navArticle}
        />
      );
      default: return null;
    }
  };

  return (
    <SafeAreaView
      style={styles.container}
      edges={['top', 'left', 'right', 'bottom'] as Edge[]}
    >
      <View style={styles.header}>
        <RNImage
          source={require('../../../../assets/glowlistLogo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <TouchableOpacity onPress={() => navigation.navigate('Wishlist')}>
          <Ionicons name="heart-outline" size={24} color="#000" />
        </TouchableOpacity>
      </View>

      <Reanimated.View style={[styles.root, animStyle]}>
        <SectionList<Row, HomeSection>
          ref={sectionListRef}
          sections={sections}
          keyExtractor={(_, i) => sections[i].key}
          renderSectionHeader={renderSectionHeader}
          renderItem={renderItem}
          stickySectionHeadersEnabled={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 32 }}
          maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
          ListHeaderComponent={() => (
            <TouchableOpacity
              style={styles.searchWrapper}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('Search')}
            >
              <SearchBar
                placeholder="Search…"
                value={searchText}
                onChangeText={setSearchText}
                editable={false}
              />
            </TouchableOpacity>
          )}
        />
      </Reanimated.View>
    </SafeAreaView>
  );
}

/* ═══════════════════ STYLES ══════════════════════ */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 16,
    paddingHorizontal: 16,
    backgroundColor: '#fff',
    zIndex: 10,
  },
  logo: { width: 190, height: 48, marginLeft: -12 },
  root: { flex: 1 },
  searchWrapper: { margin: 18, marginBottom: 8 },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    color: '#000',
    fontFamily: 'tt-demibold',
    fontWeight: 700,
  },

  categoriesList: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  categoryItem: {
    width: CAT_CIRCLE_SIZE + 0,
    alignItems: 'center',
    marginRight: 19,
  },
  categoryCircle: {
    width: CAT_CIRCLE_SIZE,
    height: CAT_CIRCLE_SIZE,
    borderRadius: CAT_CIRCLE_SIZE / 2,
    backgroundColor: '#f2f2f2',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e5e5',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  categoryIconWrapper: { alignItems: 'center', justifyContent: 'center' },
  categoryLabel: {
    marginTop: 6,
    fontSize: 13,
    textAlign: 'center',
    fontFamily: 'tt-reg',
    fontWeight: '600',
  },

  wishlistOverlay: { position: 'absolute', top: 8, right: 8, zIndex: 1 },
  wishlistIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },

  featuredCTA: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    backgroundColor: '#000',
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  featuredText: { color: '#fff', fontFamily: 'urbanist', fontWeight: 600},

  pagination: { flexDirection: 'row', justifyContent: 'center', marginVertical: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#ccc', margin: 4 },
  activeDot: { backgroundColor: '#000', width: 9, height: 9, borderRadius: 5 },

  horizontalPadding: { paddingLeft: 16, paddingVertical: 12 },

  communityGradient: { position: 'absolute', bottom: 0, width: '100%', height: '55%' },
  communityInfo: { position: 'absolute', bottom: 12, left: 12, right: 12 },
  communityTitle: {
    color: '#fff',
    fontSize: 22,
    marginBottom: 6,
    fontFamily: 'tt-bold',
  },
  communityMeta: { color: '#fff', fontSize: 14 },
});