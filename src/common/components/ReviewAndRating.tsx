// src/common/components/ReviewAndRating.tsx
// Expo SDK 50 · @react-native-firebase/firestore v22+ modular API
// 2025-06-26 — full, keyed, embedded‐friendly, no nested VirtualizedList warnings

import React, {
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Switch,
  Platform,
  Animated,
  Easing,
  Keyboard,
  Alert,
  KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import auth from '@react-native-firebase/auth';
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  startAfter,
  runTransaction,
} from '@react-native-firebase/firestore';
import type { FirebaseFirestoreTypes } from '@react-native-firebase/firestore';
import { KeyboardAwareFlatList } from 'react-native-keyboard-aware-scroll-view';

import { checkProfanity } from '../utils/profanityFilter';
import { ReportFlag } from './ReportFlag';
import { CustomModal } from './CustomModal';
import { getStatusBarHeight, getBottomSpace } from 'react-native-iphone-x-helper';

export interface Review {
  id: string;
  userId: string;
  username: string;
  rating: number;
  review: string;
  verified: boolean;
  createdAt: Date;
}

export interface ReviewAndRatingProps {
  collectionName: 'products' | 'services' | 'articles';
  itemId: string;
  onReviewSubmitted?: (rating: number, review: string) => void;
  embedded?: boolean;
  disableInput?: boolean;
  /** When false, do not render the existing reviews list (useful for product details header) */
  showReviews?: boolean;
}

const PAGE_SIZE = 5;
const db = getFirestore();

export const ReviewAndRating: React.FC<ReviewAndRatingProps> = React.memo(
  ({ collectionName, itemId, onReviewSubmitted, embedded = false, disableInput = false, showReviews = true }) => {
    // ─ pagination state ──────────────────────────
    const [reviews, setReviews] = useState<Review[]>([]);
    const [lastDoc, setLastDoc] = useState<
      FirebaseFirestoreTypes.QueryDocumentSnapshot | undefined
    >();
    const [hasMore, setHasMore] = useState(true);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);

    // ─ compose state ─────────────────────────────
    const [myRating, setMyRating] = useState(0);
    const [myReview, setMyReview] = useState('');
    const [anonymous, setAnonymous] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [showProfaneModal, setShowProfaneModal] = useState(false);

    // ─ current user & displayName ───────────────
    const user = auth().currentUser;
    const displayName = useMemo(
      () =>
        !anonymous && user
          ? user.displayName?.trim() ??
            user.email?.split('@')[0] ??
            'User'
          : 'Anonymous',
      [anonymous, user],
    );

    // ─ star animations ──────────────────────────
    const starScales = useRef(
      Array.from({ length: 5 }, () => new Animated.Value(1)),
    ).current;
    const animateStar = useCallback(
      (i: number) => {
        Animated.sequence([
          Animated.timing(starScales[i], {
            toValue: 1.4,
            duration: 150,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(starScales[i], {
            toValue: 1,
            duration: 100,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
        ]).start();
      },
      [starScales],
    );

    // ─ load paginated reviews ────────────────────
    const loadPage = useCallback(
      async (reset = false) => {
        if (loadingMore || (!reset && !hasMore)) return;
        reset ? setLoading(true) : setLoadingMore(true);

        try {
          const col = collection(db, collectionName, itemId, 'reviews');
          let q = query(col, orderBy('createdAt', 'desc'), limit(PAGE_SIZE));
          if (!reset && lastDoc) q = query(q, startAfter(lastDoc));

          const snap = await getDocs(q);
          const docs = snap.docs.map((d: FirebaseFirestoreTypes.QueryDocumentSnapshot) => {
            const data = d.data() as any;
            return {
              id: d.id,
              userId: data.userId ?? '',
              username: data.username ?? 'Anonymous',
              rating: typeof data.rating === 'number' ? data.rating : 0,
              review: typeof data.review === 'string' ? data.review : '',
              verified: Boolean(data.verified),
              createdAt:
                data.createdAt instanceof Date
                  ? data.createdAt
                  : data.createdAt?.toDate?.() ?? new Date(),
            } as Review;
          });

          setReviews((prev) => (reset ? docs : [...prev, ...docs]));
          setLastDoc(docs.length ? snap.docs[snap.docs.length - 1] : undefined);
          setHasMore(docs.length === PAGE_SIZE);
        } catch (e) {
          console.error(e);
          Alert.alert('Error', 'Could not load reviews.');
        } finally {
          reset ? setLoading(false) : setLoadingMore(false);
        }
      },
      [collectionName, itemId, lastDoc, hasMore, loadingMore],
    );

    useEffect(() => {
      loadPage(true);
    }, [itemId]); // eslint-disable-line react-hooks/exhaustive-deps

    // ─ load existing user review ─────────────────
    useEffect(() => {
      if (!user) return;
      const ref = doc(db, collectionName, itemId, 'reviews', user.uid);
      getDoc(ref)
        .then((snap) => {
          if (!snap.exists()) return;
          const d = snap.data() as any;
          if (typeof d.rating === 'number') setMyRating(d.rating);
          if (typeof d.review === 'string') setMyReview(d.review);
        })
        .catch(console.error);
    }, [collectionName, itemId, user]);

    // ─ star tap handler ─────────────────────────
    const onPressStar = useCallback(
      (val: number, idx: number) => {
        if (!user) {
          Alert.alert('Not logged in', 'Please log in to submit a review.');
          return;
        }
        setMyRating(val);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        animateStar(idx);
      },
      [user, animateStar],
    );

    // ─ submit review ────────────────────────────
    const onSubmitReview = useCallback(async () => {
      if (!user) {
        Alert.alert('Not logged in', 'Please log in to submit a review.');
        return;
      }
      if (myRating === 0 || myReview.trim() === '') {
        Alert.alert('Incomplete', 'Please provide both a rating and a review.');
        return;
      }
      if (checkProfanity(myReview)) {
        setShowProfaneModal(true);
        return;
      }

      setSubmitting(true);
      try {
        const parentRef = doc(db, collectionName, itemId);
        const reviewRef = doc(db, collectionName, itemId, 'reviews', user.uid);

        await runTransaction(db, async (tx) => {
          const pSnap = await tx.get(parentRef);
          if (!pSnap.exists()) throw new Error('Item not found');
          const pd = pSnap.data() as any;
          const total = pd.ratingTotal ?? 0;
          const count = pd.ratingCount ?? 0;

          let newTotal = total;
          let newCount = count;
          const ex = await tx.get(reviewRef);

          if (ex.exists()) {
            const old = (ex.data() as any).rating ?? 0;
            newTotal = total - old + myRating;
            tx.update(reviewRef, {
              rating: myRating,
              review: myReview,
              username: displayName,
              updatedAt: new Date(),
            });
          } else {
            newTotal = total + myRating;
            newCount = count + 1;
            tx.set(reviewRef, {
              userId: user.uid,
              username: displayName,
              rating: myRating,
              review: myReview,
              verified: false,
              createdAt: new Date(),
            });
          }
          tx.update(parentRef, {
            ratingTotal: newTotal,
            ratingCount: newCount,
            lastUpdated: new Date(),
          });
        });

        Alert.alert('Thank you!', 'Review submitted.');
        onReviewSubmitted?.(myRating, myReview);

        // optimistic UI update
        setReviews((prev) => {
          const filtered = prev.filter((r) => r.userId !== user.uid);
          const me: Review = {
            id: user.uid,
            userId: user.uid,
            username: displayName,
            rating: myRating,
            review: myReview,
            verified: false,
            createdAt: new Date(),
          };
          return [me, ...filtered];
        });

        setMyRating(0);
        setMyReview('');
        setAnonymous(false);
        Keyboard.dismiss();
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (err: any) {
        console.error(err);
        Alert.alert('Error', err.message || 'Submission failed');
      } finally {
        setSubmitting(false);
      }
    }, [
      user,
      collectionName,
      itemId,
      myRating,
      myReview,
      displayName,
      onReviewSubmitted,
    ]);

    // ─ single review renderer ──────────────────
    const renderItem = useCallback(
      ({ item }: { item: Review }) => (
        <View key={item.id} style={styles.card}>
          <View style={styles.headerRow}>
            <Text style={styles.username}>{item.username}</Text>
            <View style={styles.headerRight}>
              {item.verified && (
                <View style={styles.verified}>
                  <Ionicons name="checkmark-circle" size={14} color="#34D399" />
                  <Text style={styles.verifiedText}>Verified</Text>
                </View>
              )}
              <ReportFlag
                targetId={item.id}
                targetType="reviews"
                parentCollection={collectionName}
                parentId={itemId}
              />
            </View>
          </View>
          <View style={styles.starRowSmall}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Ionicons
                key={i}
                name={item.rating > i ? 'star' : 'star-outline'}
                size={18}
              />
            ))}
          </View>
          {/* Review text removed as requested */}
          <Text style={styles.createdAt}>{item.createdAt.toLocaleDateString()}</Text>
        </View>
      ),
      [collectionName, itemId],
    );

    // ─ footer ──────────────────────────────────
    const ListFooter = () =>
      loadingMore ? (
        <ActivityIndicator style={{ marginVertical: 16 }} />
      ) : hasMore ? (
        <TouchableOpacity style={styles.showMoreButton} onPress={() => loadPage(false)}>
          <Text style={styles.showMoreText}>More Reviews</Text>
        </TouchableOpacity>
      ) : null;

    // ─ header input ────────────────────────────
    const Header = disableInput ? null : (
      <View style={styles.headerContainer}>
        <View style={styles.card}>
          <Text style={styles.title}>Your Rating</Text>
          <View style={styles.starRow}>
            {starScales.map((scale, i) => (
              <TouchableOpacity key={i} onPress={() => onPressStar(i + 1, i)} disabled={!user}>
                <Animated.View style={{ transform: [{ scale }] }}>
                  <Ionicons
                    name={myRating >= i + 1 ? 'star' : 'star-outline'}
                    size={32}
                    style={styles.starIcon}
                  />
                </Animated.View>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Post as Anonymous</Text>
            <Switch
              value={anonymous}
              onValueChange={setAnonymous}
              trackColor={{ false: '#D1D5DB', true: '#1F2937' }}
              thumbColor={Platform.OS === 'android' ? '#F3F4F6' : undefined}
            />
          </View>
          <TouchableOpacity
            style={[styles.button, submitting && styles.disabled]}
            onPress={async () => {
              if (!user) {
                Alert.alert('Not logged in', 'Please log in to submit a rating.');
                return;
              }
              if (myRating === 0) {
                Alert.alert('Incomplete', 'Please provide a rating.');
                return;
              }
              setSubmitting(true);
              try {
                const parentRef = doc(db, collectionName, itemId);
                const reviewRef = doc(db, collectionName, itemId, 'reviews', user.uid);
                await runTransaction(db, async (tx) => {
                  const pSnap = await tx.get(parentRef);
                  if (!pSnap.exists()) throw new Error('Item not found');
                  const pd = pSnap.data() as any;
                  const total = pd.ratingTotal ?? 0;
                  const count = pd.ratingCount ?? 0;
                  let newTotal = total;
                  let newCount = count;
                  const ex = await tx.get(reviewRef);
                  if (ex.exists()) {
                    const old = (ex.data() as any).rating ?? 0;
                    newTotal = total - old + myRating;
                    tx.update(reviewRef, {
                      rating: myRating,
                      username: displayName,
                      updatedAt: new Date(),
                      anonymous,
                    });
                  } else {
                    newTotal = total + myRating;
                    newCount = count + 1;
                    tx.set(reviewRef, {
                      userId: user.uid,
                      username: displayName,
                      rating: myRating,
                      verified: false,
                      createdAt: new Date(),
                      anonymous,
                    });
                  }
                  tx.update(parentRef, {
                    ratingTotal: newTotal,
                    ratingCount: newCount,
                    lastUpdated: new Date(),
                  });
                });
                Alert.alert('Thank you!', 'Rating submitted.');
                onReviewSubmitted?.(myRating, '');
                setReviews((prev) => {
                  const filtered = prev.filter((r) => r.userId !== user.uid);
                  const me: Review = {
                    id: user.uid,
                    userId: user.uid,
                    username: displayName,
                    rating: myRating,
                    review: '',
                    verified: false,
                    createdAt: new Date(),
                  };
                  return [me, ...filtered];
                });
                setMyRating(0);
                setAnonymous(false);
                Keyboard.dismiss();
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              } catch (err: any) {
                console.error(err);
                Alert.alert('Error', err.message || 'Submission failed');
              } finally {
                setSubmitting(false);
              }
            }}
            disabled={submitting}
          >
            {submitting ? <ActivityIndicator color="#F3F4F6" /> : <Text style={styles.buttonText}>Submit Rating</Text>}
          </TouchableOpacity>
        </View>
      </View>
    );

    const keyboardOffset = Platform.OS === 'ios'
      ? getStatusBarHeight() + getBottomSpace() + 20
      : 80;

    // ─ embedded mode: no VirtualizedList ─────────────────────────
    if (embedded) {
      return (
        <View style={styles.embeddedContainer}>
          {Header}
          {showReviews ? (
            loading ? (
              <ActivityIndicator style={styles.loadingOverlay} size="large" />
            ) : (
              <>
                {reviews.map((r) => renderItem({ item: r }))}
                <ListFooter />
              </>
            )
          ) : null}
          <CustomModal
            visible={showProfaneModal}
            title="Inappropriate Content"
            message="Please remove any offensive language."
            onClose={() => setShowProfaneModal(false)}
            confirmText="OK"
            type="error"
          />
        </View>
      );
    }

    // ─ standalone mode: keyboard-aware FlatList ─────────────────
    return (
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={keyboardOffset}
      >
        <KeyboardAwareFlatList
          data={reviews}
          keyExtractor={(r) => r.id}
          renderItem={renderItem}
          ListHeaderComponent={Header}
          ListFooterComponent={ListFooter}
          keyboardShouldPersistTaps="handled"
          extraScrollHeight={20}
          contentContainerStyle={styles.listContent}
        />
        <CustomModal
          visible={showProfaneModal}
          title="Inappropriate Content"
          message="Please remove any offensive language."
          onClose={() => setShowProfaneModal(false)}
          confirmText="OK"
          type="error"
        />
      </KeyboardAvoidingView>
    );
  },
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  embeddedContainer: { paddingHorizontal: 16 },
  headerContainer: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  listContent: { paddingHorizontal: 16, paddingBottom: 80 },
  loadingOverlay: { marginTop: 20 },
  card: {
    backgroundColor: '#FFF',
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center' },
  username: { fontSize: 16, fontWeight: '600', color: '#1F2937' },
  verified: { flexDirection: 'row', alignItems: 'center', marginRight: 8 },
  verifiedText: { fontSize: 12, color: '#34D399', marginLeft: 4 },
  starRowSmall: { flexDirection: 'row', marginVertical: 4 },
  starRow: { flexDirection: 'row', marginVertical: 12 },
  starIcon: { marginHorizontal: 6 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  switchLabel: { fontSize: 14, color: '#1F2937' },
  input: {
    backgroundColor: '#F9FAFB',
    padding: 12,
    minHeight: 120,
    marginBottom: 16,
    fontSize: 16,
    color: '#1F2937',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  reviewText: {
    fontSize: 14,
    color: '#4B5563',
    lineHeight: 22,
    marginBottom: 10,
  },
  createdAt: { fontSize: 14, color: '#6B7280', textAlign: 'right' },
  button: { backgroundColor: '#000', paddingVertical: 14, alignItems: 'center' },
  buttonText: { color: '#F3F4F6', fontSize: 18, fontWeight: '600' },
  disabled: { opacity: 0.6 },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 8, color: '#1F2937' },
  showMoreButton: { alignItems: 'center', paddingVertical: 12 },
  showMoreText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
    textDecorationLine: 'underline',
  },
});