// src/features/admin/screens/Articles/ManageArticle.tsx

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
  UIManager,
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

import { useAuth } from '../../../../auth/context/AuthContext';
import type { AdminStackParamList } from '../../../../common/navigation/AdminNavigator';
import { SearchBar } from '../../../../common/components/SearchBar';
import { CustomModal } from '../../../../common/components/CustomModal';
import firestore, {
  FirebaseFirestoreTypes,
} from '@react-native-firebase/firestore';

const PAGE_SIZE = 10;
const DEBOUNCE_MS = 400;
const db = firestore();
const usersCol = db.collection('users');
const articlesCol = db.collection('articles');

type Nav = NativeStackNavigationProp<AdminStackParamList, 'ManageArticles'>;
type UserItem = { id: string; username: string };

// Unified article type
interface ArticleItem {
  id: string;
  title: string;
  coverImageUri?: string;
  category?: string;
  createdAt: Date;
  [key: string]: any;
}

// Debounce hook
function useDebounce<T>(value: T, delay = DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

// Fade-in hook
function useFadeIn(loading: boolean) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!loading) {
      Animated.timing(anim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
    } else {
      anim.setValue(0);
    }
  }, [loading, anim]);
  return anim;
}

export default function ManageArticleScreen() {
  // Android LayoutAnimation
//   useEffect(() => {
//     if (Platform.OS === 'android')
//       UIManager.setLayoutAnimationEnabledExperimental?.(true);
//   }, []);

  const { width } = useWindowDimensions();
  const { user, loading: authLoading } = useAuth();
  const navigation = useNavigation<Nav>();
  const isAdmin = user?.role === 'admin';
  const myId = user?.uid ?? '';

  // Fade tied to articles loading
  const [artsLoading, setArtsLoading] = useState(true);
  const fadeValue = useFadeIn(artsLoading);

  // ─── User picker ─────────────────────────────────────────────────
  const [selectedUser, setSelectedUser] = useState<UserItem | null>(null);
  useEffect(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  }, [selectedUser]);

  // ─── USERS pagination & search ──────────────────────────────────
  type Snap = FirebaseFirestoreTypes.QueryDocumentSnapshot<FirebaseFirestoreTypes.DocumentData>;
  const [users, setUsers] = useState<UserItem[]>([]);
  const [userCursor, setUserCursor] = useState<Snap | null>(null);
  const [usersHasMore, setUsersHasMore] = useState(true);
  const [usersLoading, setUsersLoading] = useState(true);
  const [moreUsers, setMoreUsers] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const debouncedUserSearch = useDebounce(userSearch);

  const fetchUsers = useCallback(
    async (reset = false) => {
      try {
        reset ? setUsersLoading(true) : setMoreUsers(true);
        let q = usersCol
          .where('role', 'in', ['merchant', 'admin'])
          .orderBy('username')
          .limit(PAGE_SIZE + 1);
        if (!reset && userCursor) q = q.startAfter(userCursor);
        const snap = await q.get();

        let batch = snap.docs.map((d) => ({
          id: d.id,
          username: (d.data() as any).username ?? 'Unnamed',
        }));
        if (debouncedUserSearch) {
          const term = debouncedUserSearch.toLowerCase();
          batch = batch.filter((u) =>
            u.username.toLowerCase().startsWith(term)
          );
        }
        const slice = batch.slice(0, PAGE_SIZE);
        setUsers(reset ? slice : [...users, ...slice]);
        setUserCursor(snap.docs[slice.length - 1] ?? null);
        setUsersHasMore(batch.length > PAGE_SIZE);
      } catch (e: any) {
        Alert.alert('Error loading users', e.message);
      } finally {
        setUsersLoading(false);
        setMoreUsers(false);
      }
    },
    [debouncedUserSearch, userCursor, users]
  );

  useEffect(() => {
    if (isAdmin && !selectedUser) fetchUsers(true);
  }, [debouncedUserSearch]); // eslint-disable-line

  // ─── ARTICLES pagination & search ────────────────────────────────
  const [articles, setArticles] = useState<ArticleItem[]>([]);
  const [artCursor, setArtCursor] = useState<Snap | null>(null);
  const [artsHasMore, setArtsHasMore] = useState(true);
  const [searchText, setSearchText] = useState('');
  const debouncedSearch = useDebounce(searchText);

  const fetchArticles = useCallback(
    async (reset = false) => {
      try {
        if (reset) setArtsLoading(true);
        const owner = isAdmin ? selectedUser?.id : myId;
        if (!owner) return;

        let q = articlesCol
          .where('merchantId', '==', owner)
          .orderBy('createdAt', 'desc')
          .limit(PAGE_SIZE + 1);
        if (!reset && artCursor) q = q.startAfter(artCursor);
        const snap = await q.get();

        const batch = snap.docs.map((d) => {
          const data = d.data() as any;
          return {
            id: d.id,
            ...data,
            createdAt: data.createdAt?.toDate?.() ?? new Date(),
          } as ArticleItem;
        });
        const slice = batch.slice(0, PAGE_SIZE);
        setArticles(reset ? slice : [...articles, ...slice]);
        setArtCursor(snap.docs[slice.length - 1] ?? null);
        setArtsHasMore(batch.length > PAGE_SIZE);
      } catch (e: any) {
        Alert.alert('Error loading articles', e.message);
      } finally {
        setArtsLoading(false);
      }
    },
    [isAdmin, selectedUser, myId, artCursor, articles]
  );

  useEffect(() => {
    if (!user) return;
    if (isAdmin && !selectedUser) return;
    fetchArticles(true);
  }, [selectedUser, user]); // eslint-disable-line

  // ─── Delete flow ────────────────────────────────────────────────
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [toDeleteId, setToDeleteId] = useState<string | null>(null);
  // ─── Delete flow ────────────────────────────────────────────────

const confirmDelete = useCallback(async () => {
  if (!toDeleteId) return;
  try {
    /* 1️⃣ grab the doc so we know the cover URL */
    const snap = await articlesCol.doc(toDeleteId).get();
    const cover = (snap.data() as any)?.coverImageUri as string | undefined;

    /* 2️⃣ delete the Firestore document */
    await articlesCol.doc(toDeleteId).delete();

    /* 3️⃣ delete the image file if it exists */
    if (cover) {
      await firestore()
        .app
        .storage()
        .refFromURL(cover)
        .delete()
        .catch(() => {});        // non-fatal if already missing
    }

    /* 4️⃣ update local state so the item disappears immediately */
    setArticles(a => a.filter(x => x.id !== toDeleteId));
  } catch (e: any) {
    Alert.alert('Delete failed', e.message);
  } finally {
    setConfirmVisible(false);
    setToDeleteId(null);
  }
}, [toDeleteId]);

  // ─── RecyclerListView providers ────────────────────────────────
  const usersProvider = useMemo(
    () =>
      new DataProvider((a: UserItem, b: UserItem) => a.id !== b.id).cloneWithRows(
        users
      ),
    [users]
  );
  const userLayout = useMemo(
    () =>
      new LayoutProvider(() => 0, (_type, dim) => {
        dim.width = width;
        dim.height = 56;
      }),
    [width]
  );

  const shown = useMemo(
    () =>
      articles.filter((a) =>
        a.title.toLowerCase().includes(debouncedSearch.toLowerCase())
      ),
    [articles, debouncedSearch]
  );
  const artsProvider = useMemo(
    () =>
      new DataProvider(
        (a: ArticleItem, b: ArticleItem) => a.id !== b.id
      ).cloneWithRows(shown),
    [shown]
  );
  const artLayout = useMemo(
    () =>
      new LayoutProvider(() => 0, (_type, dim) => {
        dim.width = width;
        dim.height = 100;
      }),
    [width]
  );

  // ─── Renderers ────────────────────────────────────────────────────
  const renderUser = (_: any, u: UserItem) => (
    <TouchableOpacity
      style={styles.userItem}
      onPress={() => setSelectedUser(u)}
    >
      <Text style={styles.userName}>{u.username}</Text>
      <Ionicons name="chevron-forward" size={18} color="#888" />
    </TouchableOpacity>
  );

  const renderArticle = (_: any, a: ArticleItem) => {
    // Omit createdAt from navigation params to avoid non-serializables
    const { createdAt, ...rest } = a;
    return (
      <ArticleCard
        article={a}
        onEdit={() =>
          navigation.navigate('EditArticle', {
            article: rest,
          })
        }
        onDelete={() => {
          setToDeleteId(a.id);
          setConfirmVisible(true);
        }}
      />
    );
  };

  // ─── UI branches ───────────────────────────────────────────────────
  if (authLoading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  // 1) Admin picks user
  if (isAdmin && !selectedUser) {
    return (
      <View style={styles.container}>
        <SearchBar
          placeholder="Search users…"
          value={userSearch}
          onChangeText={setUserSearch}
          containerStyle={styles.searchContainer}
        />
        {usersLoading ? (
          <ActivityIndicator />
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
      </View>
    );
  }

  // 2) Articles list
  return (
    <Animated.View style={[styles.container, { opacity: fadeValue }]}>
      {isAdmin && selectedUser && (
        <TouchableOpacity
          style={styles.backRow}
          onPress={() => setSelectedUser(null)}
        >
          <Ionicons name="arrow-back" size={22} />
          <Text style={styles.backTxt}>{selectedUser.username}</Text>
        </TouchableOpacity>
      )}

      <SearchBar
        placeholder="Search articles…"
        value={searchText}
        onChangeText={setSearchText}
        containerStyle={styles.searchContainer}
      />

      {artsLoading && !articles.length ? (
        <ActivityIndicator style={{ marginTop: 20 }} />
      ) : shown.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTxt}>No articles found.</Text>
        </View>
      ) : (
        <RecyclerListView
          dataProvider={artsProvider}
          layoutProvider={artLayout}
          rowRenderer={renderArticle}
          onEndReached={() =>
            artsHasMore && !artsLoading && fetchArticles(false)
          }
          onEndReachedThreshold={0.5}
        />
      )}

      <CustomModal
        visible={confirmVisible}
        title="Delete article"
        message="Are you sure you want to delete this article?"
        type="confirm"
        showCancel
        confirmText="Yes, delete"
        onClose={() => setConfirmVisible(false)}
        onConfirm={confirmDelete}
      />
    </Animated.View>
  );
}

// ─── ArticleCard ─────────────────────────────────────────────────────
interface ArticleCardProps {
  article: ArticleItem;
  onEdit: () => void;
  onDelete: () => void;
}

const ArticleCard = memo<ArticleCardProps>(({ article, onEdit, onDelete }) => {
  const [uri, setUri] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (article.coverImageUri) {
      Image.prefetch(article.coverImageUri!).then(() => {
        if (!cancelled) setUri(article.coverImageUri!);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [article.coverImageUri]);

  const dateStr = article.createdAt.toLocaleDateString();

  return (
    <View style={styles.card}>
      {uri ? (
        <Image source={{ uri }} style={styles.thumb} />
      ) : (
        <View style={styles.thumbPlaceholder}>
          <Ionicons name="image-outline" size={28} color="#ccc" />
        </View>
      )}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>
          {article.title}
        </Text>
        <Text style={styles.date}>{dateStr}</Text>
      </View>
      <View style={styles.actions}>
        <TouchableOpacity style={styles.editBtn} onPress={onEdit}>
          <Ionicons name="pencil" size={18} color="#000" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.delBtn} onPress={onDelete}>
          <Ionicons name="trash" size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
});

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
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    height: 56, paddingHorizontal: 4, borderBottomWidth: 0.4, borderBottomColor: '#ddd'
  },
  userName: { fontSize: 15, color: '#111' },

  backRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6},
  backTxt: { marginLeft: 6, fontSize: 16, fontWeight: '600' },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyTxt: { fontSize: 18, color: '#888' },

  card: {
    flexDirection: 'row', alignItems: 'center', padding: 12, marginBottom: 12,
    backgroundColor: '#fff', borderRadius: 6, elevation: 2,
    shadowColor: '#000', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 1 }, shadowRadius: 3,
  },
  thumb: { width: 80, height: 80, borderRadius: 4, marginRight: 12 },
  thumbPlaceholder: {
    width: 80, height: 80, borderRadius: 4, backgroundColor: '#eee',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },

  info: { flex: 1 },
  title: { fontSize: 16, fontWeight: '600', marginBottom: 8, color: '#111' },
  date: { fontSize: 12, color: '#666' },

  actions: { flexDirection: 'row', marginLeft: 8 },
  editBtn: {
    backgroundColor: '#eeeeee', borderWidth: 0, borderColor: '#000',
    padding: 12, borderRadius: 6, marginRight: 6,
  },
  delBtn: { backgroundColor: '#e53935', padding: 12, borderRadius: 6 },
});