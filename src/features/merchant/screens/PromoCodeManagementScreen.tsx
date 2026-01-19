// src/features/merchant/screens/PromoCodeManagementScreen.tsx

import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useLayoutEffect,
} from 'react';
import {
  SafeAreaView,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  UIManager,
  LayoutAnimation,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import firestore from '@react-native-firebase/firestore';
import { useAuth } from '../../../auth/context/AuthContext';
import {
  deletePromoCode,
} from '../../admin/utils/firebaseHelpers';
import CustomModal, { CustomModalProps } from '../../../common/components/CustomModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { debounce } from 'lodash';
import { TYPOGRAPHY, LAYOUT_CONSTANTS, APP_COLORS } from '../../admin/constants/appTheme';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AdminStackParamList } from '../../../common/navigation/AdminNavigator';
import { SearchBar } from '../../../common/components/SearchBar';

export type PromoCode = {
  id: string;
  slug: string;
  discountPercentage: number;
};

type NavigationProp = NativeStackNavigationProp<AdminStackParamList, 'PromoCodes'>;

const ITEM_HEIGHT =
  LAYOUT_CONSTANTS.mediumSpacing * 2 +
  (TYPOGRAPHY.body.fontSize ?? 16) +
  LAYOUT_CONSTANTS.smallSpacing;

const CACHE_TTL = 30 * 60 * 1000; // 30 minutes
const CACHE_VERSION = 'v2';

// if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
//   UIManager.setLayoutAnimationEnabledExperimental(true);
// }

const PromoCodeManagementScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState<Omit<CustomModalProps, 'visible' | 'onClose'>>({});
  const [lastDoc, setLastDoc] = useState<any>(null);
  const [hasMore, setHasMore] = useState(true);

  const cacheKey = useMemo(
    () => `${CACHE_VERSION}_promo_codes_${user?.uid || 'anonymous'}`,
    [user]
  );
  const cacheTimeKey = `${cacheKey}_time`;

  const debouncedSetSearch = useMemo(() => debounce(setSearchText, 200), []);

  const handleAdd = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    navigation.navigate('AddPromoCode');
  }, [navigation]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: 'Manage Promo Codes',
      headerRight: () => (
        <TouchableOpacity
          onPress={handleAdd}
          style={{ marginRight: LAYOUT_CONSTANTS.horizontalPadding }}
          accessible
          accessibilityLabel="Add new promo code"
        >
          <Ionicons name="add-circle-outline" size={28} color={APP_COLORS.primary} />
        </TouchableOpacity>
      ),
    });
  }, [navigation, handleAdd]);

  useEffect(() => {
    if (!user) return;

    // Try cache first
    (async () => {
      try {
        const [[, cache], [, t]] = await AsyncStorage.multiGet([cacheKey, cacheTimeKey]);
        if (cache && t && Date.now() - parseInt(t, 10) < CACHE_TTL) {
          setPromoCodes(JSON.parse(cache));
          setLoading(false);
        }
      } catch {
        // ignore
      }
    })();

    // Real-time listener (first page)
    const pageSize = 5;
    const ref = firestore()
      .collection('promoCodes')
      .where('creatorId', '==', user.uid)
      .limit(pageSize);

    const unsub = ref.onSnapshot(
      (snap) => {
        const codes = snap.docs.map((d) => ({
          id: d.id,
          slug: (d.data() as any).slug || '',
          discountPercentage: (d.data() as any).discountPercentage || 0,
        }));
        setPromoCodes(codes);
        setLastDoc(snap.docs[snap.docs.length - 1]);
        setHasMore(snap.docs.length === pageSize);
        setLoading(false);

        AsyncStorage.multiSet([
          [cacheKey, JSON.stringify(codes)],
          [cacheTimeKey, Date.now().toString()],
        ]).catch(() => {});
      },
      (err) => {
        console.error('fetchPromoCodes error:', err);
        setModalConfig({
          type: 'error',
          title: 'Error',
          message: `Failed to load more promo codes: ${(err as any).code || err.message}`,
          confirmText: 'OK',
        });
        setModalVisible(true);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [user, cacheKey, cacheTimeKey]);

  const loadMore = useCallback(async () => {
    if (!user || !hasMore || loading) return;
    setLoading(true);
    try {
      const pageSize = 5;
      const ref = firestore()
        .collection('promoCodes')
        .where('creatorId', '==', user.uid)
        .startAfter(lastDoc)
        .limit(pageSize);

      const snap = await ref.get();
      const newCodes = snap.docs.map((d) => ({
        id: d.id,
        slug: (d.data() as any).slug || '',
        discountPercentage: (d.data() as any).discountPercentage || 0,
      }));
      const updated = [...promoCodes, ...newCodes];
      setPromoCodes(updated);
      setLastDoc(snap.docs[snap.docs.length - 1]);
      setHasMore(snap.docs.length === pageSize);

      AsyncStorage.multiSet([
        [cacheKey, JSON.stringify(updated)],
        [cacheTimeKey, Date.now().toString()],
      ]).catch(() => {});
    } catch (err: any) {
      console.error('loadMore error:', err);
      setModalConfig({
        type: 'error',
        title: 'Error',
        message: `Failed to load more promo codes: ${err.code || 'unknown'}`,
        confirmText: 'OK',
      });
      setModalVisible(true);
    } finally {
      setLoading(false);
    }
  }, [user, lastDoc, hasMore, loading, promoCodes, cacheKey, cacheTimeKey]);

  const confirmDelete = useCallback(
    (id: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      setModalConfig({
        type: 'confirm',
        title: 'Delete Promo Code',
        message: 'Are you sure you want to delete this promo code?',
        confirmText: 'Delete',
        showCancel: true,
        onConfirm: async () => {
          setModalVisible(false);
          try {
            await deletePromoCode(id);
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setModalConfig({
              type: 'success',
              title: 'Deleted',
              message: 'Promo code deleted successfully.',
              confirmText: 'OK',
            });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            const updated = promoCodes.filter((c) => c.id !== id);
            AsyncStorage.multiSet([
              [cacheKey, JSON.stringify(updated)],
              [cacheTimeKey, Date.now().toString()],
            ]).catch(() => {});
            setPromoCodes(updated);
          } catch (err: any) {
            console.error('confirmDelete error:', err);
            setModalConfig({
              type: 'error',
              title: 'Error',
              message: `Failed to delete promo code: ${err.code || 'unknown'}`,
              confirmText: 'OK',
            });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          } finally {
            setModalVisible(true);
          }
        },
      });
      setModalVisible(true);
    },
    [promoCodes, cacheKey, cacheTimeKey]
  );

  const filtered = useMemo(
    () =>
      promoCodes.filter((c) =>
        c.slug.toLowerCase().includes(searchText.toLowerCase())
      ),
    [promoCodes, searchText]
  );

  const renderItem = useCallback(
    ({ item }: { item: PromoCode }) => (
      <View style={styles.itemContainer}>
        <Text style={styles.itemText}>
          {item.slug.toUpperCase()} – {item.discountPercentage}% OFF
        </Text>
        <View style={styles.actionContainer}>
          <TouchableOpacity
            onPress={() => navigation.navigate('AddPromoCode' as any, { promo: item })}
            style={styles.actionButton}
            accessible
            accessibilityLabel={`Edit promo code ${item.slug}`}
          >
            <Ionicons name="pencil" size={20} color={APP_COLORS.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => confirmDelete(item.id)}
            style={styles.actionButton}
            accessible
            accessibilityLabel={`Delete promo code ${item.slug}`}
          >
            <Ionicons name="trash" size={20} color={APP_COLORS.primary} />
          </TouchableOpacity>
        </View>
      </View>
    ),
    [navigation, confirmDelete]
  );

  return (
    <SafeAreaView style={styles.safe}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <View
          style={[
            styles.container,
            { paddingBottom: insets.bottom + LAYOUT_CONSTANTS.mediumSpacing },
          ]}
        >
          <View style={styles.searchContainer}>
            <SearchBar
              placeholder="Search promo codes..."
              value={searchText}
              onChangeText={debouncedSetSearch}
              containerStyle={styles.searchBarContainer}
              inputStyle={styles.searchInput}
            />
          </View>

          {loading && !promoCodes.length ? (
            <View style={styles.loaderContainer}>
              <ActivityIndicator size="large" color={APP_COLORS.primary} />
            </View>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(i) => i.id}
              renderItem={renderItem}
              ListEmptyComponent={() => (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyText}>No promo codes found.</Text>
                </View>
              )}
              contentContainerStyle={styles.listContent}
              style={styles.listWrapper}
              decelerationRate="fast"
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              initialNumToRender={5}
              maxToRenderPerBatch={5}
              updateCellsBatchingPeriod={50}
              windowSize={11}
              getItemLayout={(_, index) => ({
                length: ITEM_HEIGHT,
                offset: ITEM_HEIGHT * index,
                index,
              })}
              onEndReached={loadMore}
              onEndReachedThreshold={0.5}
              ListFooterComponent={
                loading && hasMore ? (
                  <ActivityIndicator
                    size="small"
                    color={APP_COLORS.primary}
                    style={styles.footerLoader}
                  />
                ) : null
              }
            />
          )}

          <CustomModal
            visible={modalVisible}
            onClose={() => setModalVisible(false)}
            {...modalConfig}
          />
        </View>
      </TouchableWithoutFeedback>
    </SafeAreaView>
  );
};

export default PromoCodeManagementScreen;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: APP_COLORS.background },
  container: {
    flex: 1,
    paddingHorizontal: LAYOUT_CONSTANTS.horizontalPadding,
    paddingTop: LAYOUT_CONSTANTS.verticalPadding,
  },
  searchContainer: { marginBottom: LAYOUT_CONSTANTS.largeSpacing + 10 },
  searchBarContainer: { padding: 0, backgroundColor: 'transparent' },
  searchInput: {
    backgroundColor: APP_COLORS.white,
    height: 40,
    borderRadius: LAYOUT_CONSTANTS.mediumRadius,
    paddingHorizontal: LAYOUT_CONSTANTS.smallSpacing,
    ...TYPOGRAPHY.body,
    color: APP_COLORS.text,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listWrapper: { flex: 1 },
  listContent: { paddingBottom: LAYOUT_CONSTANTS.largeSpacing },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: APP_COLORS.white,
    padding: LAYOUT_CONSTANTS.mediumSpacing,
    marginBottom: LAYOUT_CONSTANTS.smallSpacing,
    borderRadius: LAYOUT_CONSTANTS.mediumRadius,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: { elevation: 3 },
    }),
  },
  itemText: {
    ...TYPOGRAPHY.body,
    color: APP_COLORS.text,
    flex: 1,
  },
  actionContainer: {
    flexDirection: 'row',
    marginLeft: LAYOUT_CONSTANTS.smallSpacing,
  },
  actionButton: {
    padding: 4,
    marginLeft: LAYOUT_CONSTANTS.smallSpacing,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    height: '100%',
  },
  emptyText: {
    ...TYPOGRAPHY.body,
    color: APP_COLORS.textSecondary,
  },
  footerLoader: {
    marginVertical: LAYOUT_CONSTANTS.mediumSpacing,
  },
});
