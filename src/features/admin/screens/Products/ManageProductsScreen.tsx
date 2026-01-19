// src/features/admin/screens/Products/ManageProductsScreen.tsx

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
  Platform,
  Alert,
  LayoutAnimation,
  ActivityIndicator,
  TouchableOpacity,
  Image,
  Animated,
  useWindowDimensions,
} from 'react-native';
import {
  RecyclerListView,
  DataProvider,
  LayoutProvider,
} from 'recyclerlistview';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../../../../auth/context/AuthContext';
import { AdminStackParamList } from '../../../../common/navigation/AdminNavigator';
import { SearchBar } from '../../../../common/components/SearchBar';
import { CustomModal } from '../../../../common/components/CustomModal';
import VerticalProductCardSkeleton from '../../../home/components/VerticalProductCardSkeleton';
import {
  cacheImage,
  deleteProduct,
  FirebaseProduct,
} from '../../utils/firebaseHelpers';
import {
  getFirestore,
  collection,
  query,
  where,
  limit,
  startAfter,
  getDocs,
  type FirebaseFirestoreTypes,
} from '@react-native-firebase/firestore';
import firestore from '@react-native-firebase/firestore';

const PAGE_SIZE = 10;
const EXTRA_PADDING = 12; // space below last card

type Nav = NativeStackNavigationProp<AdminStackParamList, 'ManageProducts'>;
type UserItem = {
  id: string;
  businessName: string;
  username: string;
  email: string;
};

/* ───────────── utility: debounce ───────────── */
function useDebounce<T>(value: T, delay = 400): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/* ───────────── currency helper ─────────────── */
const egp = new Intl.NumberFormat('en-EG', {
  style: 'currency',
  currency: 'EGP',
  minimumFractionDigits: 2,
});

/* ───────────── main screen ─────────────────── */
export default function ManageProductsScreen() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const footerHeight = useMemo(
    () => tabBarHeight + insets.bottom + EXTRA_PADDING,
    [tabBarHeight, insets.bottom]
  );

  const { user, loading: authLoading } = useAuth();
  const navigation = useNavigation<Nav>();
  const isAdmin = user?.role === 'admin';
  const merchantId = user?.uid ?? '';

  /* ───── merchant picker vs list ───── */
  const [selectedUser, setSelectedUser] = useState<UserItem | null>(null);
  useEffect(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  }, [selectedUser]);

  /* ───── USERS state ───── */
  type Snap =
    FirebaseFirestoreTypes.QueryDocumentSnapshot<FirebaseFirestoreTypes.DocumentData>;

  const [users, setUsers] = useState<UserItem[]>([]);
  const [userCursor, setUserCursor] = useState<Snap | null>(null);
  const [usersHasMore, setUsersHasMore] = useState(true);
  const [usersLoading, setUsersLoading] = useState(true);
  const [moreUsers, setMoreUsers] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const debouncedUserSearch = useDebounce(userSearch);

  /* ───── PRODUCTS state ───── */
  const [products, setProducts] = useState<FirebaseProduct[]>([]);
  const [prodCursor, setProdCursor] = useState<Snap | null>(null);
  const [prodsHasMore, setProdsHasMore] = useState(true);
  const [prodsLoading, setProdsLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const debouncedSearch = useDebounce(searchText);
  const [sortKey, setSortKey] = useState<'createdAt' | 'name'>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  /* ───── skeleton fade-in ───── */
  const fadeAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!prodsLoading) {
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }).start();
    } else {
      fadeAnim.setValue(0);
    }
  }, [prodsLoading]);

  /* ───── fetch USERS ───── */
  const fetchUsers = useCallback(
    async (reset = false) => {
      try {
        reset ? setUsersLoading(true) : setMoreUsers(true);
        const constraints = [
          where('role', '==', 'merchant'),
          limit(PAGE_SIZE + 1),
          !reset && userCursor ? startAfter(userCursor) : undefined,
        ].filter(Boolean) as any[];
        const snap = await getDocs(
          query(collection(getFirestore(), 'users'), ...constraints)
        );
        const map = new Map<string, UserItem>();
        snap.docs.forEach(d => {
          const data = d.data() as any;
          map.set(d.id, {
            id: d.id,
            businessName: data.businessName ?? '',
            username: data.username ?? '',
            email: data.email ?? '',
          });
        });
        let batch = Array.from(map.values());
        if (debouncedUserSearch.trim()) {
          const term = debouncedUserSearch.trim().toLowerCase();
          batch = batch.filter(u =>
            u.businessName.toLowerCase().includes(term)
          );
        }
        batch.sort((a, b) =>
          (a.businessName || a.username).localeCompare(
            b.businessName || b.username
          )
        );
        setUsers(reset ? batch.slice(0, PAGE_SIZE) : prev => [...prev, ...batch.slice(0, PAGE_SIZE)]);
        setUserCursor(batch.length > PAGE_SIZE ? snap.docs[PAGE_SIZE - 1] : null);
        setUsersHasMore(batch.length > PAGE_SIZE);
      } catch (e: any) {
        Alert.alert('Error', e.message);
      } finally {
        setUsersLoading(false);
        setMoreUsers(false);
      }
    },
    [debouncedUserSearch, userCursor]
  );

  useEffect(() => {
    if (isAdmin && !selectedUser) fetchUsers(true);
  }, [debouncedUserSearch]);

  /* ───── fetch PRODUCTS ───── */
  const fetchProducts = useCallback(
    async (reset = false) => {
      try {
        if (reset) setProdsLoading(true);
        const owner = isAdmin ? selectedUser?.id : merchantId;
        if (!owner) return;
        const constraints = [
          where('merchantId', '==', owner),
          limit(PAGE_SIZE),
          !reset && prodCursor ? startAfter(prodCursor) : undefined,
        ].filter(Boolean) as any[];
        const snap = await getDocs(
          query(collection(getFirestore(), 'products'), ...constraints)
        );
        const batch = snap.docs.map(d => {
          const data = d.data() as any;
          return {
            ...data,
            id: d.id,
            discountPercentage: Number(data.discountPercentage) || 0,
            createdAt: data.createdAt?.toDate?.() ?? new Date(),
          } as FirebaseProduct;
        });
        setProducts(reset ? batch : prev => [...prev, ...batch]);
        setProdCursor(batch.length ? snap.docs.at(-1)! : null);
        setProdsHasMore(batch.length === PAGE_SIZE);
      } catch (e: any) {
        Alert.alert('Error', e.message);
      } finally {
        setProdsLoading(false);
      }
    },
    [isAdmin, selectedUser?.id, merchantId, prodCursor]
  );

  useEffect(() => {
    if (!user) return;
    if (isAdmin && !selectedUser) return;
    fetchProducts(true);
  }, [selectedUser?.id, user?.uid]);

  /* ───── delete flow ───── */
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [idToDel, setIdToDel] = useState<string | null>(null);
  const confirmDelete = async () => {
    if (!idToDel) return;
    try {
      await deleteProduct(idToDel);
      setProducts(p => p.filter(pr => pr.id !== idToDel));
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setConfirmVisible(false);
      setIdToDel(null);
    }
  };

  /* ───── data providers ───── */
  const usersProvider = useMemo(
    () => new DataProvider((a, b) => a !== b).cloneWithRows(users),
    [users]
  );
  const userLayout = useMemo(
    () =>
      new LayoutProvider(() => 0, (_type, dim) => {
        dim.width = width;
        dim.height = 70;
      }),
    [width]
  );

  const shown = useMemo(() => {
    const filtered = products.filter(p =>
      p.name.toLowerCase().includes(debouncedSearch.toLowerCase())
    );
    return filtered.sort((a, b) => {
      if (sortKey === 'createdAt') {
        const da = (a.createdAt as Date).getTime();
        const db = (b.createdAt as Date).getTime();
        return sortDir === 'desc' ? db - da : da - db;
      }
      return sortDir === 'asc'
        ? a.name.localeCompare(b.name)
        : b.name.localeCompare(a.name);
    });
  }, [products, debouncedSearch, sortKey, sortDir]);

  const prodsProvider = useMemo(
    () => new DataProvider((a, b) => a.id !== b.id).cloneWithRows(shown),
    [shown]
  );
  const prodLayout = useMemo(
    () =>
      new LayoutProvider(() => 0, (_type, dim) => {
        dim.width = width;
        dim.height = 200;
      }),
    [width]
  );

  /* ───── renderers ───── */
  const renderUser = (_: any, u: UserItem) => (
    <TouchableOpacity style={styles.userItem} onPress={() => setSelectedUser(u)}>
      <View style={{ flex: 1 }}>
        <Text style={styles.bizName} numberOfLines={1}>
          {u.businessName || '—'}
        </Text>
        <Text style={styles.subTxt} numberOfLines={1}>
          {u.email} • {u.username}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#888" />
    </TouchableOpacity>
  );

  const renderProduct = (_: any, p: FirebaseProduct) => (
    <ProductCard
      product={p}
      isAdmin={isAdmin}
      onPressImage={() =>
        navigation.navigate('ProductDetails', { product: { id: p.id } })
      }
      onEdit={() =>
        navigation.navigate('EditProduct', { product: { id: p.id } })
      }
      onDelete={() => {
        setIdToDel(p.id);
        setConfirmVisible(true);
      }}
    />
  );

  /* ───── loading gate ───── */
  if (authLoading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  /* ───── merchant picker ───── */
  if (isAdmin && !selectedUser) {
    return (
      <View style={styles.container}>
        <SearchBar
          placeholder="Search merchants…"
          value={userSearch}
          onChangeText={setUserSearch}
          containerStyle={styles.searchContainer}
        />
        {usersLoading ? (
          <VerticalProductCardSkeleton />
        ) : (
          <RecyclerListView
            dataProvider={usersProvider}
            layoutProvider={userLayout}
            rowRenderer={renderUser}
            onEndReached={() =>
              usersHasMore && !moreUsers && fetchUsers(false)
            }
            onEndReachedThreshold={0.5}
          />
        )}
        {moreUsers && <ActivityIndicator style={{ marginVertical: 8 }} />}
      </View>
    );
  }

  /* ───── initial skeleton ───── */
  if (prodsLoading && !products.length) {
    return (
      <View style={styles.container}>
        {[...Array(3)].map((_, i) => (
          <View key={i} style={{ marginBottom: 14 }}>
            <VerticalProductCardSkeleton />
          </View>
        ))}
      </View>
    );
  }

  /* ───── product list ───── */
  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      {isAdmin && selectedUser && (
        <TouchableOpacity
          style={styles.backRow}
          onPress={() => setSelectedUser(null)}
        >
          <Ionicons name="arrow-back" size={22} />
          <Text style={styles.backTxt}>{selectedUser.businessName}</Text>
        </TouchableOpacity>
      )}

      <SearchBar
        placeholder="Search products…"
        value={searchText}
        onChangeText={setSearchText}
        containerStyle={styles.searchContainer}
      />

      <View style={styles.sortRow}>
        <Text style={styles.sortLabel}>Sort:</Text>
        <TouchableOpacity
          onPress={() => {
            setSortKey('createdAt');
            setSortDir(d => (d === 'desc' ? 'asc' : 'desc'));
          }}
        >
          <Text style={styles.sortBtn}>
            Recent {sortKey === 'createdAt' ? (sortDir === 'desc' ? '↓' : '↑') : ''}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setSortKey('name');
            setSortDir(d => (d === 'asc' ? 'desc' : 'asc'));
          }}
        >
          <Text style={styles.sortBtn}>
            A–Z {sortKey === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {shown.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTxt}>No products found.</Text>
        </View>
      ) : (
        <RecyclerListView
          dataProvider={prodsProvider}
          layoutProvider={prodLayout}
          rowRenderer={renderProduct}
          onEndReached={() =>
            prodsHasMore && !prodsLoading && fetchProducts(false)
          }
          onEndReachedThreshold={0.5}
          /* ↓↓↓ SAFE-AREA/TAB-BAR FOOTER ↓↓↓ */
          renderFooter={() => <View style={{ height: footerHeight }} />}
        />
      )}

      {prodsHasMore && prodsLoading && (
        <ActivityIndicator style={{ marginVertical: 8 }} />
      )}

      <CustomModal
        visible={confirmVisible}
        title="Delete product"
        message="Are you sure you want to delete this product?"
        type="confirm"
        showCancel
        confirmText="Yes, delete"
        onClose={() => setConfirmVisible(false)}
        onConfirm={confirmDelete}
      />
    </Animated.View>
  );
}

/* ───────────── product card ───────────── */
interface CardProps {
  product: FirebaseProduct;
  isAdmin: boolean;
  onPressImage: () => void;
  onEdit: () => void;
  onDelete: () => void;
}
const ProductCard: React.FC<CardProps> = memo(
  ({ product, isAdmin, onPressImage, onEdit, onDelete }) => {
    const [uri, setUri] = useState<string | null>(null);
    const [discount, setDiscount] = useState<number>(
      Number(product.discountPercentage) || 0
    );
    const base = Number(product.price) || 0;
    const finalPrice =
      discount > 0 ? +(base * (1 - discount / 100)).toFixed(2) : base;

    useEffect(() => {
      let cancelled = false;
      if (product.productImageUrl) {
        cacheImage(product.productImageUrl).then(u => {
          if (!cancelled) setUri(u);
        });
      }
      return () => {
        cancelled = true;
      };
    }, [product.productImageUrl]);

    useEffect(() => {
      if (!product.promoCode) return;
      let mounted = true;
      (async () => {
        try {
          const snap = await firestore()
            .collection('promoCodes')
            .where('slug', '==', product.promoCode!)
            .limit(1)
            .get();
          if (!snap.empty && mounted) {
            const data = snap.docs[0].data() as any;
            setDiscount(Number(data.discountPercentage) || 0);
          }
        } catch (e) {
          console.warn('Promo code lookup failed:', e);
        }
      })();
      return () => {
        mounted = false;
      };
    }, [product.promoCode]);

    return (
      <View style={styles.card}>
        {uri ? (
          <TouchableOpacity activeOpacity={0.85} onPress={onPressImage}>
            <Image source={{ uri }} style={styles.cardImg} />
          </TouchableOpacity>
        ) : (
          <View style={styles.imgPlaceholder}>
            <Ionicons name="image-outline" size={42} color="#999" />
          </View>
        )}

        <View style={styles.cardInfo}>
          <Text style={styles.lbl}>Title:</Text>
          <Text style={styles.title} numberOfLines={1}>
            {product.name}
          </Text>

          {product.locationName ? (
            <>
              <Text style={styles.lbl}>Location:</Text>
              <Text style={styles.location} numberOfLines={1}>
                {product.locationName}
              </Text>
            </>
          ) : null}

          <Text style={styles.lbl}>Initial:</Text>
          <Text style={[styles.initial, discount > 0 && styles.initialLine]}>
            {egp.format(base)}
          </Text>

          <Text style={styles.lbl}>Discounted:</Text>
          <Text style={styles.disc}>{egp.format(finalPrice)}</Text>

          <Text style={styles.lbl}>Percentage:</Text>
          <Text style={styles.perc}>
            {discount > 0 ? `-${discount}%` : '—'}
          </Text>
        </View>

        {isAdmin && (
          <View style={styles.actions}>
            <TouchableOpacity style={styles.editBtn} onPress={onEdit}>
              <Ionicons name="pencil" size={16} color="#222" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.delBtn} onPress={onDelete}>
              <Ionicons name="trash" size={16} color="#fff" />
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }
);

/* ───────────── styles ───────────── */
const CARD_R = 0;
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    paddingTop: Platform.OS === 'ios' ? 18 : 10,
    paddingHorizontal: 12,
  },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  searchContainer: { marginBottom: 10 },

  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 70,
    paddingHorizontal: 4,
    borderBottomWidth: 0.4,
    borderBottomColor: '#ddd',
  },
  bizName: { fontSize: 15, fontWeight: '600', color: '#111' },
  subTxt: { fontSize: 13, color: '#555', marginTop: 2 },

  backRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  backTxt: { marginLeft: 6, fontSize: 16, fontWeight: '600' },

  sortRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  sortLabel: { fontSize: 14, color: '#000', marginRight: 6 },
  sortBtn: { fontSize: 14, color: '#000', marginRight: 16 },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyTxt: { fontSize: 18, color: '#888' },

  card: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: CARD_R,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    padding: 16,
    marginBottom: 18,
    minHeight: 200,
  },
  cardImg: {
    width: 160,
    height: 180,
    borderRadius: CARD_R,
    backgroundColor: '#eee',
    marginRight: 16,
  },
  imgPlaceholder: {
    width: 140,
    height: 140,
    borderRadius: CARD_R,
    backgroundColor: '#eee',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  cardInfo: { flex: 1 },
  lbl: { fontSize: 12, color: '#777' },
  title: { fontSize: 17, fontWeight: '600', color: '#111', marginBottom: 6 },
  location: { fontSize: 14, color: '#555', marginBottom: 8 },
  initial: { fontSize: 14, color: '#666' },
  initialLine: { textDecorationLine: 'line-through' },
  disc: { fontSize: 15, fontWeight: '600', color: '#111', marginBottom: 6 },
  perc: { fontSize: 14, color: '#333' },

  actions: { justifyContent: 'center', marginLeft: 10 },
  editBtn: {
    backgroundColor: '#ededed',
    padding: 12,
    borderRadius: 6,
    marginBottom: 8,
  },
  delBtn: { backgroundColor: '#c81d1d', padding: 12, borderRadius: 6 },
});
