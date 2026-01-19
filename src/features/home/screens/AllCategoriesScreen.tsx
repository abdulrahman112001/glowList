/* ──────────────────────────────────────────────────────────────────────────
   File:    src/features/home/screens/AllCategoriesScreen.tsx
   Purpose: Safe-area compliance • SVG icons centred • tuned sizes/offset
   ------------------------------------------------------------------------ */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useLayoutEffect,
  memo,
} from 'react';
import {
  View,
  Text,
  TextInput,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';

import { RootStackParamList } from '../../../common/navigation/MainNavigator';
import {
  fetchAllCategories,
  invalidate as invalidateCache,
} from '../../admin/utils/firebaseHelpers';
import BackButton from '../../../common/components/BackButton';

/* ---------------- SVG icons ---------------- */
import { CategoryIconMap } from '../../../../assets/icons';
import { SvgProps } from 'react-native-svg';
/* ------------------------------------------- */

const DEBUG = __DEV__;
const logDebug = (...a: any[]) => DEBUG && console.log('[AllCats]', ...a);

/* ---------------------------------------------------------------- types */

type Category = {
  id:           string;
  name:         string;
  icon:         string;
  categoryType: 'product' | 'service' | string;
  itemsCount?:  number;
};

type NavProp = NativeStackNavigationProp<
  RootStackParamList,
  'CategoryProducts'
>;

/* --------------------------------------------------------------- constants */

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_MARGIN_H   = 10;
const CARD_WIDTH      = (SCREEN_WIDTH - 16 * 2 - CARD_MARGIN_H * 2) / 3;

/** ⬇ tweak these three to taste — they’re the *only* magic numbers */
const CIRCLE_SIZE   = 80;     // smaller grey circle                ⬅
const ICON_SCALE    = 1.8;    // SVG is this × circle diameter      ⬅
const ICON_SHIFT_Y  = 8;      // positive = move icon downward      ⬅

/* ─────────────────────────── helpers ──────────────────────────── */

const normaliseCategories = (raw: Category[]): Category[] => {
  const relevant = raw.filter(
    c =>
      (c.categoryType === 'product' || c.categoryType === 'service') &&
      (c.itemsCount === undefined || c.itemsCount > 0)
  );

  const seen  = new Set<string>();
  const uniq: Category[] = [];
  for (const c of relevant) {
    if (!seen.has(c.name)) {
      seen.add(c.name);
      uniq.push(c);
    }
  }
  return uniq;
};

/* ───────────────────── main component ────────────────────────── */

const AllCategoriesScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const insets     = useSafeAreaInsets();

  /* hide native header – we’re drawing a custom one */
  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState('');

  /* entry fade-in animation */
  const fadeVal   = useSharedValue(0);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fadeVal.value }));
  useEffect(() => { fadeVal.value = withTiming(1, { duration: 300 }); }, []);

  /* fetch wrapper */
  const loadCategories = useCallback(async () => {
    const t0  = Date.now();
    const raw = await fetchAllCategories();
    const norm = normaliseCategories(raw);
    setCategories(norm);
    logDebug(`fetched ${raw.length} → kept ${norm.length} (${Date.now()-t0} ms)`);
  }, []);

  /* initial fetch */
  useEffect(() => {
    let mounted = true;
    (async () => {
      try   { await loadCategories(); }
      catch (err) { console.error('[AllCategoriesScreen] initial fetch failed', err); }
      finally { mounted && setLoading(false); }
    })();
    return () => { mounted = false; };
  }, [loadCategories]);

  /* pull-to-refresh */
  const onRefresh = useCallback(async () => {
    try {
      setRefreshing(true);
      await invalidateCache('allCategories');
      await loadCategories();
    } catch (err) {
      console.error('[AllCategoriesScreen] refresh failed', err);
    } finally {
      setRefreshing(false);
    }
  }, [loadCategories]);

  /* search */
  const filtered = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return q ? categories.filter(c => c.name.toLowerCase().includes(q)) : categories;
  }, [categories, searchText]);

  /* navigation */
  const handlePress = useCallback(
    (item: Category) =>
      navigation.navigate('CategoryProducts', { category: item }),
    [navigation]
  );

  /* flatlist helpers */
  const getItemLayout = useCallback(
    (_: unknown, index: number) => ({
      length: CARD_WIDTH + 16,
      offset: (CARD_WIDTH + 16) * Math.floor(index / 3),
      index,
    }),
    []
  );

  /* ─── render each tile ─── */
  const renderItem = useCallback(
    ({ item }: { item: Category }) => {
      const Icon = CategoryIconMap[item.icon] as React.FC<SvgProps> | undefined;

      /** we wrap the icon so we can shove it downward a hair ❯❯ */
      return (
        <TouchableOpacity style={styles.card} onPress={() => handlePress(item)}>
          <View style={styles.iconCircle}>
            <View style={[styles.iconWrapper, { transform:[{ translateY: ICON_SHIFT_Y }] }]}>
              {Icon ? (
                <Icon
                  width={CIRCLE_SIZE * 1.4}
                  height={CIRCLE_SIZE * 1.4}
                  preserveAspectRatio="xMidYMid slice"
                />
              ) : (
                <Ionicons
                  name="help-circle-outline"
                  size={CIRCLE_SIZE * 0.8}
                  color="#000"
                />
              )}
            </View>
          </View>
          <Text style={styles.catName}>{item.name}</Text>
        </TouchableOpacity>
      );
    },
    [handlePress]
  );

  /* conditional loader */
  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top','left','right','bottom']}>
        <View style={styles.loader}>
          <ActivityIndicator size="large" />
        </View>
      </SafeAreaView>
    );
  }

  /* ───────────────────── render ───────────────────── */
  return (
    <SafeAreaView style={styles.safe} edges={['top','left','right','bottom']}>
      <Animated.View style={[styles.container, fadeStyle]}>
        {/* Header */}
        <View style={[styles.headerRow, { paddingTop: insets.top }]}>
          <BackButton />
          <Text style={styles.headerTitle}>All Categories</Text>
          <View style={{ width: 44 }} />
        </View>

        {/* Search */}
        <View style={styles.searchRow}>
          <Ionicons name="search" size={20} color="#666" style={{ marginRight: 6 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search categories…"
            placeholderTextColor="#aaa"
            value={searchText}
            onChangeText={setSearchText}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>

        {/* Grid */}
        <FlatList
          data={filtered}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          numColumns={3}
          columnWrapperStyle={{ justifyContent: 'flex-start' }}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          initialNumToRender={12}
          windowSize={9}
          removeClippedSubviews
          getItemLayout={getItemLayout}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        />
      </Animated.View>
    </SafeAreaView>
  );
};

export default memo(AllCategoriesScreen);

/* ───────────────────────── styles ───────────────────────── */

const styles = StyleSheet.create({
  safe:   { flex: 1, backgroundColor: '#fff' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  container: { flex: 1 },

  /* header */
  headerRow: {
    flexDirection:   'row',
    alignItems:      'center',
    justifyContent:  'space-between',
    paddingHorizontal: 16,
    paddingBottom:   4,
    backgroundColor: '#fff',
  },
  headerTitle: {
    flex: 1,
    textAlign:  'center',
    fontSize:   28,
    fontWeight: '700',
    color:      '#000',
  },

  /* search */
  searchRow: {
    flexDirection:   'row',
    alignItems:      'center',
    marginHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor:    '#ccc',
    paddingBottom:  8,
    marginBottom:   12,
  },
  searchInput: { fontSize: 15, color: '#000', flex: 1 },

  listContainer: { paddingBottom: 16, paddingHorizontal: 16 },

  /* grid card */
  card: {
    width: CARD_WIDTH,
    alignItems:   'center',
    marginBottom: 16,
    marginRight:  CARD_MARGIN_H,
  },

  /* outer circle */
  iconCircle: {
    width:        CIRCLE_SIZE,
    height:       CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    backgroundColor: '#f2f2f2',
    borderWidth:     StyleSheet.hairlineWidth,
    borderColor:     '#e5e5e5',
    alignItems:      'center',
    justifyContent:  'center',
    overflow:        'hidden',  // clips the over-scaled SVG
    marginBottom:    8,
  },

  /* wrapper around the SVG so we can shove it down a tad */
  iconWrapper: {
    alignItems:     'center',
    justifyContent: 'center',
  },

  catName: {
    fontSize:   13,
    fontWeight: '600',
    color:      '#000',
    textAlign:  'center',
  },
});
