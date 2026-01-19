// src/features/admin/components/CategorySelectorDropdown.tsx

import React, {
  useState,
  useCallback,
  memo,
  useRef,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  FlatList,
  ActivityIndicator,
  Platform,
  Dimensions,
  Modal,
  TouchableWithoutFeedback,
  LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { TYPOGRAPHY, LAYOUT_CONSTANTS } from '../constants/appTheme';
import CategoryItem from './CategoryItem';

const SELECTOR_HEIGHT = 50;
const BORDER_WIDTH = 2;
const DROPDOWN_BORDER_RADIUS = 8;
const MAX_DROPDOWN_HEIGHT = 250;

// Must match your CategoryItem + separator height
const CATEGORY_ITEM_HEIGHT = 48;
const SEPARATOR_HEIGHT = StyleSheet.hairlineWidth;
const ITEM_TOTAL_HEIGHT = CATEGORY_ITEM_HEIGHT + SEPARATOR_HEIGHT;

interface Props {
  category: string;
  onCategoryChange: (cat: string) => void;
  categories: string[];
  categoriesLoading: boolean;
  label?: string;
  placeholder?: string;
}

const CategorySelectorDropdown: React.FC<Props> = memo(({
  category,
  onCategoryChange,
  categories,
  categoriesLoading,
  label = 'Select Option',
  placeholder = 'Choose...',
}) => {
  const [open, setOpen] = useState(false);
  const [selectorLayout, setSelectorLayout] = useState({
    x: 0,
    y: 0,
    width: 0,
    height: SELECTOR_HEIGHT,
  });
  const [contentHeight, setContentHeight] = useState(0);
  const windowHeight = Dimensions.get('window').height;

  const selectorRef = useRef<View>(null);

  // Open & measure
  const openDropdown = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    // measure on-screen position
    (selectorRef.current as any)?.measureInWindow(
      (x: number, y: number, width: number, height: number) => {
        setSelectorLayout({ x, y, width, height });
        setOpen(true);
      }
    );
  }, []);

  const closeDropdown = useCallback(() => setOpen(false), []);

  // Track full content height
  const onContentSizeChange = useCallback((_: number, h: number) => {
    setContentHeight(h);
  }, []);

  // Calculate dropdown height
  const availableBelow = windowHeight - (selectorLayout.y + selectorLayout.height) - 20;
  const dropdownHeight = Math.min(MAX_DROPDOWN_HEIGHT, contentHeight, availableBelow);

  const renderItem = useCallback(
    ({ item }: { item: string }) => (
      <CategoryItem
        name={item}
        selected={item === category}
        onSelect={(name) => {
          onCategoryChange(name);
          setOpen(false);
        }}
      />
    ),
    [category, onCategoryChange]
  );

  const renderSeparator = useCallback(() => <View style={styles.separator} />, []);
  const renderEmpty = useCallback(() => {
    if (!categoriesLoading && categories.length === 0) {
      return <Text style={styles.empty}>No options found.</Text>;
    }
    return null;
  }, [categories, categoriesLoading]);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>

      <Pressable
        ref={selectorRef}
        style={[styles.selector, open && styles.selectorOpen]}
        onPress={openDropdown}
        android_ripple={{ color: '#eee' }}
      >
        <Text
          style={[styles.text, !category && styles.placeholder]}
          numberOfLines={1}
          ellipsizeMode="tail"
        >
          {category || placeholder}
        </Text>
        <Ionicons
          name="chevron-down-outline"
          size={20}
          color="#000"
          style={{
            transform: [{ rotate: open ? '180deg' : '0deg' }],
          }}
        />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={closeDropdown}
      >
        {/* Backdrop to catch outside taps */}
        <TouchableWithoutFeedback onPress={closeDropdown}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>

        {/* Dropdown positioned by measured coords */}
        <View
          style={[
            styles.dropdown,
            {
              top: selectorLayout.y + selectorLayout.height,
              left: selectorLayout.x,
              width: selectorLayout.width,
              height: dropdownHeight,
            },
          ]}
        >
          {categoriesLoading ? (
            <ActivityIndicator style={styles.loader} color="#000" />
          ) : (
            <FlatList
              data={categories}
              keyExtractor={(item) => item}
              renderItem={renderItem}
              ItemSeparatorComponent={renderSeparator}
              ListEmptyComponent={renderEmpty}
              onContentSizeChange={onContentSizeChange}
              keyboardShouldPersistTaps="handled"
            />
          )}
        </View>
      </Modal>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    marginBottom: LAYOUT_CONSTANTS.mediumSpacing,
  },
  label: {
    ...TYPOGRAPHY.label,
    color: '#000',
    marginBottom: LAYOUT_CONSTANTS.smallSpacing / 2,
    fontWeight: '600',
  },
  selector: {
    height: SELECTOR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: LAYOUT_CONSTANTS.mediumSpacing,
    backgroundColor: '#fff',
    borderWidth: BORDER_WIDTH,
    borderColor: '#000',
    borderRadius: 0,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
      },
      android: { elevation: 4 },
    }),
  },
  selectorOpen: {
    borderBottomWidth: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
      },
      android: { elevation: 6 },
    }),
  },
  text: {
    ...TYPOGRAPHY.body,
    color: '#000',
    flexShrink: 1,
    textAlign: 'left',
  },
  placeholder: {
    color: '#666',
    fontStyle: 'italic',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  dropdown: {
    position: 'absolute',
    backgroundColor: '#fff',
    borderWidth: BORDER_WIDTH,
    borderColor: '#000',
    borderTopWidth: 0,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: DROPDOWN_BORDER_RADIUS,
    borderBottomRightRadius: DROPDOWN_BORDER_RADIUS,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
      },
      android: { elevation: 8 },
    }),
  },
  loader: {
    padding: LAYOUT_CONSTANTS.mediumSpacing,
  },
  separator: {
    height: SEPARATOR_HEIGHT,
    backgroundColor: '#eee',
    marginHorizontal: LAYOUT_CONSTANTS.mediumSpacing,
  },
  empty: {
    ...TYPOGRAPHY.body,
    color: '#000',
    textAlign: 'center',
    paddingVertical: LAYOUT_CONSTANTS.mediumSpacing,
  },
});

export default CategorySelectorDropdown;
