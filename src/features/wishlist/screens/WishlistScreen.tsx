// File: src/features/wishlist/screens/WishlistScreen.tsx
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useLayoutEffect,
} from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import firestore, {
  FirebaseFirestoreTypes,
} from '@react-native-firebase/firestore';
import { toCdn, getPromoMap } from '../../admin/utils/firebaseHelpers';
import { SearchBar } from '../../../common/components/SearchBar';
import ProductCard, { CardItem } from '../../home/components/ProductCard';
import { useWishlist } from '../../../contexts/WishlistContext';
import auth from '@react-native-firebase/auth';
import { useAuth } from '../../../auth/context/AuthContext';
import BackButton from '../../../common/components/BackButton';

import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

/* ──────────────────────────────────────────────────────────────────── */
/* Constants                                                            */
/* ──────────────────────────────────────────────────────────────────── */

type RootStackParamList = { ProductDetails: { product: CardItem } };

const BG = '#fff';

const { width } = Dimensions.get('window');
const NUM_COLUMNS = 2;
const PAD_H  = 32;
const GAP    = 16;
const CARD_W = (width - PAD_H - GAP * (NUM_COLUMNS - 1)) / NUM_COLUMNS;

/* ──────────────────────────────────────────────────────────────────── */
/* Component                                                            */
/* ──────────────────────────────────────────────────────────────────── */

const WishlistScreen: React.FC = () => {
  const { wishlist, removeFromWishlist, bulkRemoveFromWishlist } = useWishlist();
  const { logout } = useAuth();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  /* Hide the native header – we render a custom one */
  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const insets = useSafeAreaInsets();

  const [items, setItems]               = useState<CardItem[]>([]);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState<string | null>(null);
  const [searchText, setSearchText]     = useState('');

  const merchantNameCache = useRef<Record<string, string>>({});

  const isGuest = auth().currentUser?.isAnonymous ?? false;

  /* ──────────────────────────────────────────────────────────────── */
  /* 1) Fetch wishlist items & promos                                */
  /* ──────────────────────────────────────────────────────────────── */

  useEffect(() => {
    let cancelled = false;

    const fetchWishlist = async () => {
      setLoading(true);
      setError(null);

      if (wishlist.length === 0) {
        setItems([]);
        setLoading(false);
        return;
      }

      try {
        /* Firestore batching (≤10 IDs) */
        const idChunks: string[][] = [];
        wishlist.forEach((w, i) => {
          const idx = Math.floor(i / 10);
          (idChunks[idx] ||= []).push(w.id);
        });

        const allDocs: FirebaseFirestoreTypes.DocumentSnapshot[] = [];
        await Promise.all(
          idChunks.map(async (ids) => {
            const snap = await firestore()
              .collection('products')
              .where(firestore.FieldPath.documentId(), 'in', ids)
              .get();
            snap.forEach((d) => allDocs.push(d));
          })
        );

        /* Remove products that no longer exist */
        const foundIds = new Set(allDocs.map((d) => d.id));
        const missing  = wishlist
          .map((w) => w.id)
          .filter((id) => !foundIds.has(id));
        if (missing.length) bulkRemoveFromWishlist(missing);

        /* Build discount map */
        const codes    = Array.from(
          new Set(
            allDocs
              .map((d) => d.data()?.promoCode)
              .filter((c): c is string => !!c)
          )
        );
        const promoMap = await getPromoMap(codes);

        /* Build <CardItem>[] */
        const built = await Promise.all(
          allDocs.map(async (docSnap) => {
            const data      = docSnap.data() as any;
            const priceNum  = Number(data.price) || 0;
            const discount  = data.promoCode ? promoMap[data.promoCode] || 0 : 0;

            let merchantName =
              (data.businessName || data.merchantName || '').toString().trim() || '';
            if (!merchantName && data.merchantId) {
              const mid = data.merchantId as string;
              if (merchantNameCache.current[mid]) {
                merchantName = merchantNameCache.current[mid];
              } else {
                try {
                  const usnap = await firestore().collection('users').doc(mid).get();
                  merchantName = usnap.data()?.username?.toString().trim() || '';
                } catch {
                  merchantName = '';
                }
                merchantNameCache.current[mid] = merchantName;
              }
            }

            return {
              id:                 docSnap.id,
              name:               data.name,
              price:              priceNum.toFixed(2),
              productImageUrl:    toCdn(data.productImageUrl),
              merchantId:         data.merchantId ?? '',
              merchantName,
              discountPercentage: discount,
              promoCode:          data.promoCode ?? '',
              ratingTotal:        data.ratingTotal ?? 0,
              ratingCount:        data.ratingCount ?? 0,
              type:              (data.type as 'product' | 'service') ?? 'product',
              category:           data.category ?? '',
            } as CardItem;
          })
        );

        if (!cancelled) setItems(built.reverse());
      } catch {
        if (!cancelled) setError('Failed to load wishlist. Please try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchWishlist();
    return () => { cancelled = true; };
  }, [wishlist, bulkRemoveFromWishlist]);

  /* ──────────────────────────────────────────────────────────────── */
  /* 2) Real-time removals                                           */
  /* ──────────────────────────────────────────────────────────────── */

  useEffect(() => {
    const subs = wishlist.map((w) =>
      firestore()
        .collection('products')
        .doc(w.id)
        .onSnapshot((snap) => {
          if (!snap.exists) removeFromWishlist(w.id);
        })
    );
    return () => subs.forEach((unsub) => unsub());
  }, [wishlist, removeFromWishlist]);

  /* ──────────────────────────────────────────────────────────────── */
  /* 3) Search/filter                                                */
  /* ──────────────────────────────────────────────────────────────── */

  const filtered = useMemo(() => {
    if (!searchText.trim()) return items;
    const term = searchText.trim().toLowerCase();
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(term) ||
        (i.merchantName ?? '').toLowerCase().includes(term)
    );
  }, [items, searchText]);

  /* ──────────────────────────────────────────────────────────────── */
  /* 4) Render each card                                             */
  /* ──────────────────────────────────────────────────────────────── */

  const renderItem = useCallback(
    ({ item }: { item: CardItem }) => (
      <View style={{ width: CARD_W, marginBottom: GAP }}>
        <ProductCard
          product={item}
          cardWidth={CARD_W}
          onPress={() =>
            navigation.navigate('ProductDetails', { product: item })
          }
        />
      </View>
    ),
    [navigation]
  );

  /* ──────────────────────────────────────────────────────────────── */
  /* 5) Main render                                                  */
  /* ──────────────────────────────────────────────────────────────── */

  return (
    <SafeAreaView
      style={styles.safe}
      edges={['left', 'right', 'bottom']}
    >
      {/* ───────── Header ───────── */}
      <View
        style={[
          styles.headerRow,
          {
            paddingTop: insets.top,
            height: 56 + insets.top,     // ⬅ same vertical height as original design
          },
        ]}
      >
        <BackButton />
        <Text
          style={styles.headerTitle}
          numberOfLines={1}
          accessibilityRole="header"
        >
          Wishlist
        </Text>
        {/* Spacer keeps title centred horizontally */}
        <View style={{ width: 44 }} />
      </View>

      {/* ───────── Search Bar ───────── */}
      <View style={styles.searchWrap}>
        <SearchBar
          placeholder="Search wishlist…"
          value={searchText}
          onChangeText={setSearchText}
          inputStyle={{ backgroundColor: '#fff' }}
        />
      </View>

      {/* ───────── Content ───────── */}
      {loading ? (
        <ActivityIndicator style={styles.loader} size="large" />
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={80} color="#f00" />
          <Text style={styles.msgError}>{error}</Text>
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="heart-dislike-outline" size={80} color="#ccc" />
          {isGuest ? (
            <>
              <Text style={styles.msgEmpty}>
                To start adding items to your wishlist, you need to log in to
                your existing account or create a new one.
              </Text>
              <TouchableOpacity
                style={styles.loginButton}
                onPress={logout}
              >
                <Text style={styles.loginButtonText}>
                  Login / Sign Up
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <Text style={styles.msgEmpty}>Nothing to show.</Text>
          )}
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          numColumns={NUM_COLUMNS}
          columnWrapperStyle={{
            justifyContent: 'space-between',
            marginBottom: GAP,
          }}
          contentContainerStyle={{
            paddingHorizontal: PAD_H / 2,
            paddingBottom: GAP + insets.bottom,
          }}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
};

/* ──────────────────────────────────────────────────────────────────── */
/* Styles                                                               */
/* ──────────────────────────────────────────────────────────────────── */

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: BG,
  },

  /* Header row – same pattern as AllCategoriesScreen but with original height */
  headerRow: {
    flexDirection:   'row',
    alignItems:      'center',          // centres title vertically inside 56-px bar
    justifyContent:  'space-between',
    paddingHorizontal: PAD_H / 2,       // 16
    backgroundColor: BG,
  },
  headerTitle: {
    flex: 1,
    textAlign:  'center',
    fontSize:   24,                     // ⬅ restored original size & weight
    fontWeight: Platform.OS === 'ios' ? '600' as const : '700' as const,
    color:      '#000',
    maxWidth:   '80%',
  },

  /* Search */
  searchWrap: {
    backgroundColor: BG,
    paddingHorizontal: PAD_H / 2,
    paddingVertical: 8,
  },

  /* Misc */
  loader: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: BG,
  },
  list: { flex: 1, backgroundColor: BG },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  msgEmpty: {
    marginTop: 16,
    fontSize: 18,
    color: '#999',
    textAlign: 'center',
  },
  msgError: {
    marginTop: 16,
    fontSize: 18,
    color: '#f00',
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  loginButton: {
    marginTop: 16,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#000',
    borderRadius: 6,
  },
  loginButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default WishlistScreen;
