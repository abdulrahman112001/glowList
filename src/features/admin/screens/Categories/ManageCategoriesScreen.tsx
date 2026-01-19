/* ──────────────────────────────────────────────────────────────────────────
   File:  src/features/admin/screens/ManageCategoriesScreen.tsx
   Purp:  Admin → Manage Categories  —  uses SVG icons, centred in a small
          grey circle, bigger icon, slight downward shift.
   ------------------------------------------------------------------------ */

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  SafeAreaView,
  View,
  FlatList,
  Text,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import firestore from '@react-native-firebase/firestore';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { fetchAllCategories, invalidate } from '../../utils/firebaseHelpers';
import { CustomModal } from '../../../../common/components/CustomModal';
import type { AdminStackParamList } from '../../../../common/navigation/AdminNavigator';

/* -------- SVG icons -------- */
import { CategoryIconMap } from '../../../../../assets/icons';
import { SvgProps } from 'react-native-svg';
/* --------------------------- */

/* ═════════════════════════ ICON CONSTANTS ═════════════════════════ */

const CAT_CIRCLE_SIZE  = 40;  // diameter of grey circle
const CAT_ICON_SCALE   = 1.5; // SVG drawn this × circle size
const CAT_ICON_SHIFT_Y = 2;   // downward nudge (dp)

/* ═════════════════════════════ TYPES ═════════════════════════════ */

export type Category = {
  id: string;
  name: string;
  icon: string;
  categoryType?: string;
};

type NavProp = NativeStackNavigationProp<AdminStackParamList>;

/* ═══════════════════════════ CONSTANTS ═══════════════════════════ */

const PRIMARY_COLOR      = '#000';
const CATEGORY_FILTERS   = ['All', 'Product', 'Service', 'Article'] as const;

/* ════════════════════ MAIN COMPONENT ═════════════════════════════ */

const ManageCategoriesScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();
  const [loading, setLoading]               = useState(true);
  const [categories, setCategories]         = useState<Category[]>([]);
  const [searchText, setSearchText]         = useState('');
  const [selectedFilter, setSelectedFilter] = useState<(typeof CATEGORY_FILTERS)[number]>('All');
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [selectedId, setSelectedId]         = useState<string | null>(null);

  /* entry fade-in */
  const fadeAnim      = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: fadeAnim.value }));
  useEffect(() => { fadeAnim.value = withTiming(1, { duration: 500 }); }, [fadeAnim]);

  /* initial data fetch */
  useEffect(() => {
    let mounted = true;
    fetchAllCategories()
      .then(all => { if (mounted) { setCategories(all); setLoading(false); } })
      .catch(err => { console.error(err); setLoading(false); });
    return () => { mounted = false; };
  }, []);

  /* delete flow */
  const handleDeleteRequest  = useCallback((id: string) => { setSelectedId(id); setConfirmVisible(true); }, []);
  const handleDeleteConfirm  = async () => {
    if (!selectedId) return;
    try {
      await firestore().collection('categories').doc(selectedId).delete();
      await invalidate('allCategories');
      setCategories(prev => prev.filter(c => c.id !== selectedId));
    } finally {
      setConfirmVisible(false);
      setSelectedId(null);
    }
  };

  /* edit handler */
  const handleEdit = useCallback((item: Category) => {
    navigation.navigate('EditCategory', { category: item });
  }, [navigation]);

  /* filtering */
  const filteredCategories = useMemo(() => {
    return categories.filter(c => {
      const matchesSearch  = c.name.toLowerCase().includes(searchText.toLowerCase());
      const matchesFilter  =
        selectedFilter === 'All' ||
        (c.categoryType && c.categoryType.toLowerCase() === selectedFilter.toLowerCase());
      return matchesSearch && matchesFilter;
    });
  }, [categories, searchText, selectedFilter]);

  /* skeleton / loader */
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loader}>
          <ActivityIndicator size="large" color={PRIMARY_COLOR} />
        </View>
      </SafeAreaView>
    );
  }

  /* ───────────────────────── ROW RENDER ───────────────────────── */
  const renderItem = ({ item }: { item: Category }) => {
    const Icon = CategoryIconMap[item.icon] as React.FC<SvgProps> | undefined;

    return (
      <TouchableOpacity style={styles.card} onPress={() => handleEdit(item)}>
        <View style={styles.cardContent}>
          <View style={styles.iconCircle}>
            <View
              style={[
                styles.iconWrapper,
                { transform: [{ translateY: CAT_ICON_SHIFT_Y }] },
              ]}
            >
              {Icon ? (
                <Icon
                  width={CAT_CIRCLE_SIZE * CAT_ICON_SCALE}
                  height={CAT_CIRCLE_SIZE * CAT_ICON_SCALE}
                  preserveAspectRatio="xMidYMid slice"
                />
              ) : (
                <Ionicons
                  name="help-circle-outline"
                  size={CAT_CIRCLE_SIZE * 0.6}
                  color={PRIMARY_COLOR}
                />
              )}
            </View>
          </View>

          <Text style={styles.categoryName}>{item.name}</Text>
          {item.categoryType && (
            <Text style={styles.categoryTypeLabel}>{item.categoryType.toUpperCase()}</Text>
          )}
        </View>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.editButton}   onPress={() => handleEdit(item)}>
            <Ionicons name="pencil-outline" size={20} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.deleteButton} onPress={() => handleDeleteRequest(item.id)}>
            <Ionicons name="trash-outline"  size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  /* ─────────────────────────── UI ──────────────────────────── */
  return (
    <SafeAreaView style={styles.safeArea}>
      <Animated.View style={[styles.container, animatedStyle]}>
        <FlatList
          data={filteredCategories}
          keyExtractor={item => item.id}
          renderItem={renderItem}
          ListHeaderComponent={
            <>
              <TextInput
                style={styles.searchInput}
                placeholder="Search categories…"
                placeholderTextColor="#aaa"
                value={searchText}
                onChangeText={setSearchText}
              />
              <View style={styles.filterContainer}>
                {CATEGORY_FILTERS.map(filter => (
                  <TouchableOpacity
                    key={filter}
                    style={[
                      styles.filterButton,
                      selectedFilter === filter && styles.filterButtonActive,
                    ]}
                    onPress={() => setSelectedFilter(filter)}
                  >
                    <Text
                      style={[
                        styles.filterButtonText,
                        selectedFilter === filter && styles.filterButtonTextActive,
                      ]}
                    >
                      {filter}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          }
          contentContainerStyle={styles.listContainer}
          ListEmptyComponent={<Text style={styles.emptyText}>No categories found.</Text>}
        />
      </Animated.View>

      {/* confirmation dialog */}
      <CustomModal
        visible={confirmVisible}
        title="Delete Category"
        message="Are you sure you want to delete this category?"
        type="confirm"
        showCancel
        confirmText="Yes, Delete"
        onClose={() => setConfirmVisible(false)}
        onConfirm={handleDeleteConfirm}
      />
    </SafeAreaView>
  );
};

export default ManageCategoriesScreen;

/* ═══════════════════════ STYLES ═══════════════════════ */

const styles = StyleSheet.create({
  safeArea:  { flex: 1, backgroundColor: '#fff' },
  container: { flex: 1, padding: 16 },
  loader:    { flex: 1, justifyContent: 'center', alignItems: 'center' },

  /* search + filters */
  searchInput: {
    borderWidth: 1, borderColor: '#ccc', borderRadius: 8,
    padding: 12, fontSize: 16, color: PRIMARY_COLOR, marginBottom: 16,
  },
  filterContainer:    { flexDirection: 'row', justifyContent: 'center', marginBottom: 16 },
  filterButton:       { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, backgroundColor: '#F5F5F5', marginHorizontal: 4 },
  filterButtonActive: { backgroundColor: PRIMARY_COLOR },
  filterButtonText:   { fontSize: 14, color: PRIMARY_COLOR },
  filterButtonTextActive: { color: '#fff' },

  /* list + card */
  listContainer: { paddingBottom: 16 },
  card: {
    flexDirection: 'row',
    borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 8,
    padding: 12, marginBottom: 12, backgroundColor: '#fff',
    justifyContent: 'space-between', alignItems: 'center',
  },
  cardContent: { flexDirection: 'row', alignItems: 'center', flex: 1 },

  /* new circle icon */
  iconCircle: {
    width: CAT_CIRCLE_SIZE,
    height: CAT_CIRCLE_SIZE,
    borderRadius: CAT_CIRCLE_SIZE / 2,
    backgroundColor: '#f2f2f2',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e5e5',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 12,
  },
  iconWrapper: { alignItems: 'center', justifyContent: 'center' },

  categoryName:       { fontSize: 16, fontWeight: '600', color: PRIMARY_COLOR },
  categoryTypeLabel:  { fontSize: 12, color: '#666', marginLeft: 8 },

  /* row actions */
  actions: { flexDirection: 'row' },
  editButton:   { backgroundColor: PRIMARY_COLOR, padding: 10, borderRadius: 6, marginRight: 8 },
  deleteButton: { backgroundColor: '#EF4444',    padding: 10, borderRadius: 6 },

  /* empty state */
  emptyText: { textAlign: 'center', color: '#666', fontSize: 16, marginTop: 20 },
});
