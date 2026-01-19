/* ──────────────────────────────────────────────────────────────────────────
   File:  src/features/admin/screens/EditCategoryScreen.tsx
   Fix:   Debounced search input + FlatList layout fix
   ------------------------------------------------------------------------ */

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { CustomModal } from '../../../../common/components/CustomModal';
import { AdminStackParamList } from '../../../../common/navigation/AdminNavigator';
import { updateCategory, CategoryCreateInput } from '../../utils/firebaseHelpers';

import { Ionicons } from '@expo/vector-icons';

/* -------- SVG icon pack -------- */
import { CategoryIconMap } from '../../../../../assets/icons';
import { SvgProps } from 'react-native-svg';
/* -------------------------------- */

const CIRCLE_SIZE   = 40;
const ICON_SCALE    = 1.6;
const ICON_SHIFT_Y  = 3;

type Props = NativeStackScreenProps<AdminStackParamList, 'EditCategory'>;

interface Category {
  id: string;
  name: string;
  icon: string;
  categoryType: 'product' | 'service';
}

const ICON_NAMES = Object.keys(CategoryIconMap) as string[];
const ITEM_HEIGHT = 76;

/* ═════════ HEADER (title + filter inputs) ═════════ */

const Header = React.memo<{
  name: string; setName: (t: string) => void;
  rawSearch: string; setRawSearch: (t: string) => void;
}>(({ name, setName, rawSearch, setRawSearch }) => {
  return (
    <View style={styles.headerContainer}>
      <Text style={styles.headerLabel}>Category Title</Text>
      <TextInput
        style={styles.input}
        placeholder="Enter category title"
        placeholderTextColor="#888"
        value={name}
        onChangeText={setName}
        returnKeyType="done"
      />

      <Text style={styles.headerLabel}>Filter Icons</Text>
      <TextInput
        style={styles.input}
        placeholder="Type to filter icons…"
        placeholderTextColor="#888"
        value={rawSearch}
        onChangeText={setRawSearch}
        returnKeyType="done"
      />
    </View>
  );
});

/* ═════════ ICON TILE COMPONENT ═════════ */

const IconItem = React.memo<{
  iconName: string;
  selected: boolean;
  onSelect: (name: string) => void;
}>(({ iconName, selected, onSelect }) => {
  const Icon = CategoryIconMap[iconName] as React.FC<SvgProps> | undefined;

  const scale = useSharedValue(1);
  const anim  = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <TouchableOpacity
      style={[styles.iconItem, selected && styles.iconSelected]}
      onPressIn={() => {
        scale.value = withSpring(0.9);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }}
      onPressOut={() => {
        scale.value = withSpring(1);
        onSelect(iconName);
      }}
      accessibilityRole="button"
      accessibilityLabel={`Select ${iconName} icon`}
    >
      <Animated.View style={anim}>
        <View style={styles.iconCircle}>
          <View style={[styles.iconWrapper, { transform: [{ translateY: ICON_SHIFT_Y }] }]}>
            {Icon ? (
              <Icon
                width={CIRCLE_SIZE * ICON_SCALE}
                height={CIRCLE_SIZE * ICON_SCALE}
                preserveAspectRatio="xMidYMid slice"
              />
            ) : (
              <Ionicons name="help-circle-outline" size={CIRCLE_SIZE * 0.6} color="#000" />
            )}
          </View>
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
});

/* ═══════════ MAIN SCREEN ═══════════ */

const EditCategoryScreen: React.FC<Props> = ({ route, navigation }) => {
  const { category } = route.params as { category: Category };

  const [name, setName]         = useState(category.name);
  const [selectedIcon, setSelectedIcon] = useState(category.icon);
  const [rawSearch, setRawSearch]       = useState('');
  const [searchText, setSearchText]     = useState('');
  const [uploading, setUploading]       = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalMessage, setModalMessage] = useState('');

  // debounce manually
  useEffect(() => {
    const handler = setTimeout(() => setSearchText(rawSearch), 300);
    return () => clearTimeout(handler);
  }, [rawSearch]);

  const filteredIcons = useMemo(() => {
    if (!searchText.trim()) return ICON_NAMES;
    const q = searchText.toLowerCase();
    return ICON_NAMES.filter(n => n.toLowerCase().includes(q));
  }, [searchText]);

  const handleIconSelect = useCallback((icon: string) => {
    setSelectedIcon(icon);
    Haptics.selectionAsync();
  }, []);

  const onModifyCategory = async () => {
    const trimmed = name.trim();
    if (!trimmed || !selectedIcon) {
      setModalMessage('Please provide a category title and select an icon.');
      setModalVisible(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setUploading(true);
    Keyboard.dismiss();
    try {
      await updateCategory(category.id, {
        name: trimmed,
        icon: selectedIcon,
        categoryType: category.categoryType,
      } as CategoryCreateInput);
      setModalMessage('Category updated successfully!');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error: any) {
      console.error('[EditCategory] update error:', error);
      setModalMessage(error.message || 'Failed to update category. Please try again.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setUploading(false);
      setModalVisible(true);
    }
  };

  useEffect(() => () => Keyboard.dismiss(), []);

  return (
    <KeyboardAvoidingView
      style={styles.wrapper}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      <SafeAreaView style={styles.safeArea}>
        <FlatList
          data={filteredIcons}
          keyExtractor={i => i}
          renderItem={({ item }) => (
            <IconItem
              iconName={item}
              selected={selectedIcon === item}
              onSelect={handleIconSelect}
            />
          )}
          numColumns={5}
          ListHeaderComponent={
            <Header
              name={name} setName={setName}
              rawSearch={rawSearch} setRawSearch={setRawSearch}
            />
          }
          ListFooterComponent={
            <View style={styles.footer}>
              <TouchableOpacity
                style={[styles.submitButton, uploading && styles.disabledButton]}
                onPress={onModifyCategory}
                disabled={uploading}
              >
                {uploading
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={styles.submitText}>Modify Category</Text>}
              </TouchableOpacity>
            </View>
          }
          contentContainerStyle={styles.listContainer}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          initialNumToRender={15}
          getItemLayout={(_, idx) => ({
            length: ITEM_HEIGHT,
            offset: ITEM_HEIGHT * idx,
            index: idx,
          })}
        />

        <CustomModal
          visible={modalVisible}
          title="Edit Category"
          message={modalMessage}
          type={modalMessage.includes('successfully') ? 'success' : 'error'}
          confirmText="OK"
          onClose={() => {
            setModalVisible(false);
            if (modalMessage.includes('successfully')) navigation.goBack();
          }}
        />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
};

export default EditCategoryScreen;

/* ═════════════ STYLES ═════════════ */

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#fff' },
  safeArea: { flex: 1 },
  listContainer: {
    padding: 16,
    paddingBottom: 60,
    alignItems: 'center',
  },

  headerContainer: { width: '100%', marginBottom: 20 },
  headerLabel: {
    fontSize: 18, fontWeight: '600', color: '#333', marginBottom: 6,
  },
  input: {
    borderWidth: 1, borderColor: '#aaa', borderRadius: 10,
    padding: 12, marginBottom: 16, fontSize: 16,
    color: '#000', backgroundColor: '#f9f9f9',
  },

  iconItem: {
    width: 68, height: 68, justifyContent: 'center', alignItems: 'center',
    margin: 6, borderRadius: 34, backgroundColor: '#fff',
  },
  iconSelected: { backgroundColor: '#000' },

  iconCircle: {
    width: CIRCLE_SIZE, height: CIRCLE_SIZE, borderRadius: CIRCLE_SIZE / 2,
    backgroundColor: '#f2f2f2', borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#e5e5e5', alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
  },
  iconWrapper: { alignItems: 'center', justifyContent: 'center' },

  footer: { marginTop: 20, paddingHorizontal: 16, paddingBottom: 32 },
  submitButton: {
    backgroundColor: '#000',
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    width: '100%',
  },
  disabledButton: { opacity: 0.6 },
  submitText: { color: '#fff', fontSize: 18, fontWeight: '600' },
});