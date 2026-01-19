// File: src/features/discover/screens/DiscoverScreen.tsx

import React, {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  Dimensions,
  FlatList,
  ListRenderItemInfo,
  Animated,
} from 'react-native';
import Loader from '../../../common/components/Loader';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import firestore, {
  FirebaseFirestoreTypes,
} from '@react-native-firebase/firestore';
import auth from '@react-native-firebase/auth';
import {
  fetchAllCategories,
  cacheImage,
} from '../../../features/admin/utils/firebaseHelpers';
import { SearchBar } from '../../../common/components/SearchBar';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../../common/navigation/MainNavigator';
import {
  APP_COLORS,
  TYPOGRAPHY,
  LAYOUT_CONSTANTS,
} from '../../../features/admin/constants/appTheme';
import {
  SafeAreaView,
  useSafeAreaInsets,
  Edge,
} from 'react-native-safe-area-context';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.95;
const COVER_HEIGHT = Math.round(CARD_WIDTH * 0.8);
const CHIP_SPACING = LAYOUT_CONSTANTS.smallSpacing;
const CHIP_HEIGHT = 44;
const PAGE_SIZE = 5;


const formatDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

type Article = {
  id: string;
  title: string;
  coverImageUri: string;
  category: string;
  featured?: boolean;
  author: string;
  createdAtMs: number;
};
type Category = { id: string; name: string };

type DiscoverNavProp = NativeStackNavigationProp<
  RootStackParamList,
  'DiscoverDetail'
>;

const SAFE_AREA_EDGES: Edge[] = ['top', 'left', 'right', 'bottom'];

// Placeholder shimmer card
const PlaceholderCard = React.memo(() => {
  const opacity = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.3,
          duration: 600,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [opacity]);
  return (
    <Animated.View style={[styles.cardContainer, { opacity }]}>
      <View style={[styles.image, styles.placeholder]} />
      <View style={[styles.placeholderLine, { width: '60%' }]} />
      <View style={[styles.placeholderLine, { width: '40%' }]} />
    </Animated.View>
  );
});

// Category chip
const CategoryChip = React.memo(
  ({
    name,
    active,
    onPress,
  }: {
    name: string;
    active: boolean;
    onPress: () => void;
  }) => (
    <TouchableOpacity
      style={[styles.chip, active && styles.chipActive]}
      activeOpacity={0.6}
      onPress={onPress}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>
        {name}
      </Text>
    </TouchableOpacity>
  )
);

// Featured carousel item
const FeaturedItem = React.memo(
  ({
    item,
    onPress,
  }: {
    item: Article;
    onPress: (a: Article) => void;
  }) => {
    const [uri, setUri] = useState(item.coverImageUri);
    useEffect(() => {
      let mounted = true;
      cacheImage(item.coverImageUri).then(cached => {
        if (mounted && cached) setUri(cached);
      });
      return () => {
        mounted = false;
      };
    }, [item.coverImageUri]);

    return (
      <View style={styles.cardContainer}>
        <TouchableOpacity activeOpacity={0.8} onPress={() => onPress(item)}>
          <Image source={{ uri }} style={styles.image} />
          <View style={styles.imageCategory}>
            <Text style={styles.imageCategoryText}>{item.category}</Text>
          </View>
          {item.featured && (
            <View style={styles.hotBadge}>
              <Text style={styles.hotBadgeText}>HOT</Text>
            </View>
          )}
          <Text style={styles.author}>{formatDate(item.createdAtMs)}</Text>
          <Text style={styles.headline} numberOfLines={2}>
            {item.title}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }
);

// Header with search, category chips, and sort menu
const DiscoverHeader = React.memo(({
  insets,
  searchTerm,
  onSearchTermChange,
  categories,
  selectedCategory,
  onSelectCategory,
  featured,
  onPressArticle,
  sortOrder,
  sortMenuVisible,
  onToggleSortMenu,
  onSelectSortOrder,
  onRequestSortAnchor,
}: {
  insets: ReturnType<typeof useSafeAreaInsets>;
  searchTerm: string;
  onSearchTermChange: (t: string) => void;
  categories: Category[];
  selectedCategory: string | null;
  onSelectCategory: (name: string) => void;
  featured: Article[];
  onPressArticle: (a: Article) => void;
  sortOrder: 'newest' | 'oldest';
  sortMenuVisible: boolean;
  onToggleSortMenu: () => void;
  onSelectSortOrder: (o: 'newest' | 'oldest') => void;
  onRequestSortAnchor?: (p: { x: number; y: number }) => void;
}) => (
  <>
    <View style={{ paddingTop: insets.top }} />
    <View style={styles.titleContainer}>
      <Text style={styles.titleLine}>The Glow</Text>
      <Text style={styles.titleLine}>Community</Text>
    </View>

    <View style={styles.searchSection}>
      <View style={styles.searchBarWrapper}>
        <SearchBar
          placeholder="Search..."
          value={searchTerm}
          onChangeText={onSearchTermChange}
        />
        <TouchableOpacity
          style={styles.searchOption}
          activeOpacity={0.6}
          onPress={onToggleSortMenu}
          onPressIn={(e) => onRequestSortAnchor?.({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
        >
          <Ionicons name="options-outline" size={24} color={APP_COLORS.text} />
        </TouchableOpacity>
      </View>
    </View>

    <FlatList
      horizontal
      data={categories}
      keyExtractor={c => c.id}
      renderItem={({ item }) => (
        <CategoryChip
          name={item.name}
          active={item.name === selectedCategory}
          onPress={() => onSelectCategory(item.name)}
        />
      )}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.categoryRow}
    />

    {featured.length > 0 && (
      <FlatList
        horizontal
        data={featured}
        keyExtractor={a => a.id}
        renderItem={({ item }) => (
          <FeaturedItem item={item} onPress={onPressArticle} />
        )}
        ItemSeparatorComponent={() => <View style={{ width: CHIP_SPACING }} />}
        pagingEnabled
        snapToInterval={CARD_WIDTH + CHIP_SPACING}
        snapToAlignment="start"
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{
          paddingHorizontal: (width - CARD_WIDTH) / 2,
          alignItems: 'flex-start',
        }}
      />
    )}
  </>
));

export default function DiscoverScreen() {
  const navigation = useNavigation<DiscoverNavProp>();
  const insets = useSafeAreaInsets();

  const [articles, setArticles] = useState<Article[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [firstLoad, setFirstLoad] = useState(true);
  const [
    lastDoc,
    setLastDoc,
  ] = useState<FirebaseFirestoreTypes.QueryDocumentSnapshot<any> | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [sortMenuVisible, setSortMenuVisible] = useState(false);
  const [sortAnchor, setSortAnchor] = useState<{ x: number; y: number } | null>(null);

  const toggleSortMenu = () => setSortMenuVisible(v => !v);
  const debugToggleSortMenu = () => {
    // eslint-disable-next-line no-console
    console.log('toggleSortMenu called, currently:', sortMenuVisible);
    setSortMenuVisible(v => !v);
  };

  // Compute bubble position when an anchor is available
  const BUBBLE_WIDTH = 150; // approximate width of the bubble
  const bubblePosition = sortAnchor
    ? {
        left: Math.min(width - BUBBLE_WIDTH - 8, Math.max(8, Math.round(sortAnchor.x - BUBBLE_WIDTH / 2))),
        top: Math.max(insets.top + 8, Math.round(sortAnchor.y + 8)),
      }
    : null;

  useFocusEffect(
    useCallback(() => {
      return () => {
        setSortMenuVisible(false);
      };
    }, [])
  );

  // Fetch categories once
  useEffect(() => {
    fetchAllCategories()
      .then(raw =>
        setCategories(
          raw
            .filter((c: any) => c.categoryType === 'article')
            .map((c: any) => ({ id: c.id, name: c.name }))
        )
      )
      .catch(console.warn);
  }, []);

  // Debounce text input
  useEffect(() => {
    const h = setTimeout(() => setDebounced(searchTerm.trim()), 200);
    return () => clearTimeout(h);
  }, [searchTerm]);

  // --- MOVE loadInitial ABOVE its useEffect ---

  // Load initial & on-filter/sort change
  const loadInitial = useCallback(async (order?: 'newest' | 'oldest') => {
    setLoading(true);
    setHasMore(true);
    setLastDoc(null);

    const effectiveOrder = order ?? sortOrder;
    const dir = effectiveOrder === 'newest' ? 'desc' : 'asc';
    let baseQuery: FirebaseFirestoreTypes.Query<FirebaseFirestoreTypes.DocumentData> =
      firestore().collection('articles');
    if (selectedCategory) {
      baseQuery = baseQuery.where('category', '==', selectedCategory);
    }

    try {
  const snap = await baseQuery.orderBy('createdAt', dir).limit(PAGE_SIZE).get();
      const fetched: Article[] = snap.docs.map(d => {
        const raw = d.data() as any;
        const ts = raw.createdAt?.seconds
          ? raw.createdAt.seconds * 1000
          : Date.now();
        return {
          id: d.id,
          title: raw.title,
          coverImageUri: raw.coverImageUri,
          category: raw.category,
          featured: raw.featured,
          author: raw.author || auth().currentUser?.displayName || 'Anonymous',
          createdAtMs: ts,
        };
      });
      setArticles(fetched);
      setLastDoc(snap.docs[snap.docs.length - 1] || null);
      setHasMore(snap.docs.length === PAGE_SIZE);
    } catch (e: any) {
      if (e.code === 'failed-precondition' && e.message.includes('requires an index')) {
        console.warn('Missing composite index, falling back to client query', e);
        const fullSnap = await firestore().collection('articles').get();
        let all: Article[] = fullSnap.docs.map(d => {
          const raw = d.data() as any;
          const ts = raw.createdAt?.seconds
            ? raw.createdAt.seconds * 1000
            : Date.now();
          return {
            id: d.id,
            title: raw.title,
            coverImageUri: raw.coverImageUri,
            category: raw.category,
            featured: raw.featured,
            author: raw.author || auth().currentUser?.displayName || 'Anonymous',
            createdAtMs: ts,
          };
        });
        if (selectedCategory) {
          all = all.filter(a => a.category === selectedCategory);
        }
        all.sort((a, b) =>
          effectiveOrder === 'newest'
            ? b.createdAtMs - a.createdAtMs
            : a.createdAtMs - b.createdAtMs
        );
        setArticles(all.slice(0, PAGE_SIZE));
        setHasMore(all.length > PAGE_SIZE);
      } else {
        console.warn('DiscoverScreen loadInitial error', e);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
      setFirstLoad(false);
    }
  }, [selectedCategory, sortOrder]);

  // Kick off initial load when component mounts or filters change
  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  // Ensure header can call this to change sort order and close menu.
  const selectSortOrder = useCallback((o: 'newest' | 'oldest') => {
    setSortOrder(o);
    setSortMenuVisible(false);
    // Immediately reload using the chosen order to avoid waiting for state update
    void loadInitial(o);
  }, [loadInitial]);

  // Load more pages
  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore || loading || !lastDoc) return;
    setLoadingMore(true);

    const dir = sortOrder === 'newest' ? 'desc' : 'asc';
    let baseQuery: FirebaseFirestoreTypes.Query<FirebaseFirestoreTypes.DocumentData> =
      firestore().collection('articles');
    if (selectedCategory) {
      baseQuery = baseQuery.where('category', '==', selectedCategory);
    }

    try {
      const snap = await baseQuery
        .orderBy('createdAt', dir)
        .startAfter(lastDoc)
        .limit(PAGE_SIZE)
        .get();
      const more = snap.docs.map(d => {
        const raw = d.data() as any;
        const ts = raw.createdAt?.seconds
          ? raw.createdAt.seconds * 1000
          : Date.now();
        return {
          id: d.id,
          title: raw.title,
          coverImageUri: raw.coverImageUri,
          category: raw.category,
          featured: raw.featured,
          author: raw.author || auth().currentUser?.displayName || 'Anonymous',
          createdAtMs: ts,
        };
      });
      setArticles(prev => [...prev, ...more]);
      setLastDoc(snap.docs[snap.docs.length - 1] || null);
      setHasMore(snap.docs.length === PAGE_SIZE);
    } catch (e) {
      console.warn('DiscoverScreen loadMore error', e);
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, lastDoc, loadingMore, selectedCategory, sortOrder, loading]);

  // Client-side filtering + search
  const filtered = useMemo<Article[]>(() => {
    let list = articles;
    if (selectedCategory) {
      list = list.filter(a => a.category === selectedCategory);
    }
    if (debounced) {
      const low = debounced.toLowerCase();
      list = list.filter(a => {
        const dateStr = new Date(a.createdAtMs)
          .toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          })
          .toLowerCase();
        return (
          a.title.toLowerCase().includes(low) ||
          a.author.toLowerCase().includes(low) ||
          dateStr.includes(low)
        );
      });
    }
    return list;
  }, [articles, selectedCategory, debounced]);

  // Pull-to-refresh
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadInitial();
  }, [loadInitial]);

  // Navigate to detail
  const goDetail = useCallback(
    (a: Article) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setTimeout(() => navigation.navigate('DiscoverDetail', { article: a }), 100);
    },
    [navigation]
  );

  // Prepare data + placeholders
  const featuredList = filtered.filter(a => a.featured);
  const baseRegular = filtered.filter(a => !a.featured);
  const placeholderData = useMemo(
    () =>
      Array.from({ length: PAGE_SIZE }, (_, i) => ({
        placeholder: true,
        id: `ph${i}`,
      })),
    []
  );
  const showSkeleton = loading && !firstLoad;
  const dataList = showSkeleton
    ? placeholderData
    : loadingMore
    ? [...baseRegular, ...placeholderData]
    : baseRegular;

  // “No articles” only if *both* lists empty
  const EmptyComponent = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyText}>No articles, stay tuned!</Text>
    </View>
  );

  // Loader screen while loading
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={SAFE_AREA_EDGES}>
        <View style={styles.loaderWrapper}>
          <Loader color={APP_COLORS.text} size={48} stroke={4} duration={800} />
        </View>
      </SafeAreaView>
    );
  }

  const topPadding = featuredList.length
    ? LAYOUT_CONSTANTS.largeSpacing
    : LAYOUT_CONSTANTS.mediumSpacing;

  return (
    <SafeAreaView style={styles.safeArea} edges={SAFE_AREA_EDGES}>
      {sortMenuVisible && (
        <TouchableOpacity
          style={styles.overlay}
          onPress={() => {
            setSortMenuVisible(false);
            setSortAnchor(null);
          }}
          activeOpacity={1}
        />
      )}
      {sortMenuVisible && (
        <View style={[styles.sortBubble, bubblePosition ? bubblePosition : null]} pointerEvents="box-none">
          <TouchableOpacity
            style={[styles.sortOption, sortOrder === 'newest' && styles.sortOptionActive]}
            onPress={() => selectSortOrder('newest')}
          >
            <Text style={[styles.sortText, sortOrder === 'newest' && styles.sortTextActive]}>Newest</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.sortOption, sortOrder === 'oldest' && styles.sortOptionActive]}
            onPress={() => selectSortOrder('oldest')}
          >
            <Text style={[styles.sortText, sortOrder === 'oldest' && styles.sortTextActive]}>Oldest</Text>
          </TouchableOpacity>
        </View>
      )}
      <FlatList
        data={dataList}
        keyExtractor={item => item.id}
        renderItem={({ item }: ListRenderItemInfo<any>) =>
          item.placeholder ? (
            <PlaceholderCard />
          ) : (
            <View style={styles.regularContainer}>
              <TouchableOpacity activeOpacity={0.8} onPress={() => goDetail(item)}>
                <Image source={{ uri: item.coverImageUri }} style={styles.image} />
                <View style={styles.imageCategory}>
                  <Text style={styles.imageCategoryText}>{item.category}</Text>
                </View>
                {item.featured && (
                  <View style={styles.hotBadge}>
                    <Text style={styles.hotBadgeText}>HOT</Text>
                  </View>
                )}
                <Text style={styles.author}>{formatDate(item.createdAtMs)}</Text>
                <Text style={styles.headline} numberOfLines={2}>
                  {item.title}
                </Text>
              </TouchableOpacity>
            </View>
          )
        }
        ListHeaderComponent={
          <DiscoverHeader
            insets={insets}
            searchTerm={searchTerm}
            onSearchTermChange={setSearchTerm}
            categories={categories}
            selectedCategory={selectedCategory}
            onSelectCategory={name =>
              setSelectedCategory(prev => (prev === name ? null : name))
            }
            featured={featuredList}
            onPressArticle={goDetail}
            sortOrder={sortOrder}
            sortMenuVisible={sortMenuVisible}
            onToggleSortMenu={debugToggleSortMenu}
            onSelectSortOrder={selectSortOrder}
            onRequestSortAnchor={setSortAnchor}
          />
        }
        refreshing={refreshing}
        onRefresh={onRefresh}
        onEndReached={!showSkeleton ? loadMore : undefined}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          !loading && featuredList.length === 0 && baseRegular.length === 0
            ? EmptyComponent
            : undefined
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingTop: topPadding,
          paddingBottom: LAYOUT_CONSTANTS.largeSpacing,
        }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={5}
        windowSize={10}
        removeClippedSubviews
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: APP_COLORS.background },
  loaderWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  titleContainer: {
    alignItems: 'center',
    marginBottom: LAYOUT_CONSTANTS.mediumSpacing,
  },
  titleLine: {
    fontFamily: 'urbanist-Extra-Bold',
    fontSize: 44,
    color: APP_COLORS.text,
  },
  searchSection: {
    marginHorizontal: LAYOUT_CONSTANTS.largeSpacing,
    marginBottom: LAYOUT_CONSTANTS.smallSpacing,
  },
  searchBarWrapper: {
    position: 'relative',
    width: '100%',
  },
  searchOption: {
    position: 'absolute',
    top: -10,
    right: 10,
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sortBubble: {
    position: 'absolute',
    width: 150,
    paddingVertical: LAYOUT_CONSTANTS.smallSpacing / 2,
    backgroundColor: APP_COLORS.white,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: APP_COLORS.textSecondary,
    overflow: 'hidden',
    zIndex: 20,
    // shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 6,
  },
  sortOption: {
    paddingVertical: LAYOUT_CONSTANTS.smallSpacing,
    paddingHorizontal: LAYOUT_CONSTANTS.smallSpacing * 2,
  },
  sortOptionActive: {
    backgroundColor: APP_COLORS.text,
  },
  sortText: {
    fontFamily: 'urbanist',
    fontSize: 16,
    color: APP_COLORS.text,
  },
  sortTextActive: {
    color: APP_COLORS.white,
  },
  categoryRow: {
    paddingHorizontal: LAYOUT_CONSTANTS.horizontalPadding,
    paddingBottom: LAYOUT_CONSTANTS.smallSpacing,
  },
  chip: {
    height: CHIP_HEIGHT,
    paddingHorizontal: LAYOUT_CONSTANTS.smallSpacing * 2,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 0.6,
    borderColor: APP_COLORS.text,
    borderRadius: 28,
    marginRight: CHIP_SPACING,
  },
  chipActive: {
    backgroundColor: APP_COLORS.text,
  },
  chipText: {
    fontFamily: 'urbanist',
    fontWeight: '600',
    fontSize: 18,
    color: APP_COLORS.text,
  },
  chipTextActive: {
    color: APP_COLORS.white,
  },
  regularContainer: {
    width: CARD_WIDTH,
    alignSelf: 'center',
    marginBottom: LAYOUT_CONSTANTS.largeSpacing,
  },
  cardContainer: {
    width: CARD_WIDTH,
    alignSelf: 'center',
    marginBottom: LAYOUT_CONSTANTS.largeSpacing,
  },
  image: {
    width: CARD_WIDTH,
    height: COVER_HEIGHT,
  },
  imageCategory: {
    position: 'absolute',
    top: LAYOUT_CONSTANTS.smallSpacing * 1.9,
    left: 0,
    backgroundColor: APP_COLORS.white,
    paddingHorizontal: LAYOUT_CONSTANTS.smallSpacing,
    paddingVertical: LAYOUT_CONSTANTS.smallSpacing / 2,
  },
  imageCategoryText: {
    fontFamily: 'urbanist',
    fontWeight: '500',
    fontSize: 18,
    color: APP_COLORS.text,
  },
  hotBadge: {
    marginTop: LAYOUT_CONSTANTS.smallSpacing / 2,
    alignSelf: 'flex-start',
    backgroundColor: APP_COLORS.text,
    paddingHorizontal: LAYOUT_CONSTANTS.smallSpacing * 1.2,
    paddingVertical: LAYOUT_CONSTANTS.smallSpacing,
  },
  hotBadgeText: {
    fontFamily: 'urbanist',
    fontWeight: '700',
    fontSize: 16,
    color: APP_COLORS.white,
  },
  author: {
    marginTop: LAYOUT_CONSTANTS.smallSpacing,
    fontFamily: 'urbanist',
    fontWeight: '400',
    fontSize: 16,
    color: APP_COLORS.textSecondary,
  },
  headline: {
    marginTop: LAYOUT_CONSTANTS.smallSpacing / 2,
    fontFamily: 'urbanist',
    fontWeight: '700',
    fontSize: 22,
    color: APP_COLORS.text,
    lineHeight: TYPOGRAPHY.body.lineHeight,
  },
  placeholder: {
    backgroundColor: '#e0e0e0',
  },
  placeholderLine: {
    height: 16,
    backgroundColor: '#e0e0e0',
    borderRadius: 4,
    marginTop: LAYOUT_CONSTANTS.smallSpacing,
  },
  emptyContainer: {
    marginTop: LAYOUT_CONSTANTS.largeSpacing,
    alignItems: 'center',
    justifyContent: 'center',
    padding: LAYOUT_CONSTANTS.largeSpacing,
  },
  emptyText: {
    fontFamily: 'urbanist',
    fontSize: 18,
    color: APP_COLORS.textSecondary,
    textAlign: 'center',
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
    zIndex: 10,
  },
});