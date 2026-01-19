import React, { useState, useCallback, useMemo } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Keyboard,
  FlatList,
  ListRenderItemInfo,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'react-native'; // only used inside CustomModal
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import firestore from '@react-native-firebase/firestore';
import { CustomModal } from '../../../../common/components/CustomModal';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  interpolateColor,
  runOnJS,
} from 'react-native-reanimated';
import { SvgProps } from 'react-native-svg';

/* ────────────────  SVG icons  ──────────────── */
import { CategoryIconMap } from '../../../../../assets/icons';
/* ───────────────────────────────────────────── */

////////////////////////////////////////////////////////////////////////////////
// Constants & helpers
////////////////////////////////////////////////////////////////////////////////
const ICON_ORDER = [
  'Beauty',
  'Fitness',
  'GlowEssentials',
  'Hair',
  'Jewelry',
  'Nails',
  'Wellness',
] as const;

type IconName = typeof ICON_ORDER[number];
type IconType = { name: IconName; Component: React.FC<SvgProps> };

const customIcons: IconType[] = ICON_ORDER.map((name) => ({
  name,
  Component: CategoryIconMap[name],
}));

const CATEGORY_TYPES = ['Product', 'Service', 'Article'] as const;
type CategoryType = typeof CATEGORY_TYPES[number];

/** How much bigger than the circle the SVG should render (1 = exactly fits) */
const ICON_SCALE = 1.25;

////////////////////////////////////////////////////////////////////////////////
// FloatingLabelInput
////////////////////////////////////////////////////////////////////////////////
const FloatingLabelInput: React.FC<{
  label: string;
  value: string;
  onChange: (t: string) => void;
}> = ({ label, value, onChange }) => {
  const focused = useSharedValue(0);

  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: withTiming(focused.value || !!value ? -24 : 0, { duration: 200 }),
      },
    ],
    color: interpolateColor(focused.value, [0, 1], ['#666', '#000']),
  }));

  const underlineStyle = useAnimatedStyle(() => ({
    height: withTiming(focused.value || !!value ? 3 : 1, { duration: 200 }),
    backgroundColor: interpolateColor(focused.value, [0, 1], ['#AAA', '#000']),
  }));

  return (
    <View style={styles.fieldContainer}>
      <Animated.Text style={[styles.fieldLabel, labelStyle]}>{label}</Animated.Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChange}
        onFocus={() => (focused.value = 1)}
        onBlur={() => (focused.value = 0)}
        placeholder=""
        returnKeyType="done"
      />
      <Animated.View style={[styles.fieldUnderline, underlineStyle]} />
    </View>
  );
};

////////////////////////////////////////////////////////////////////////////////
// IconItem
////////////////////////////////////////////////////////////////////////////////
const IconItem = React.memo<{
  item: IconType;
  selected: boolean;
  onPress: (icon: IconName) => void;
  iconSize: number;
}>(({ item, selected, onPress, iconSize }) => {
  const scale = useSharedValue(1);

  const wrapperStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    borderColor: selected ? '#000' : '#CCC',
    borderWidth: selected ? 3 : 2,
  }));

  return (
    <Animated.View
      style={[
        styles.iconWrapper,
        { width: iconSize, height: iconSize, borderRadius: iconSize / 2 },
        wrapperStyle,
      ]}
    >
      <TouchableOpacity
        onPressIn={() => {
          scale.value = withSpring(0.9);
          runOnJS(Haptics.selectionAsync)();
        }}
        onPressOut={() => {
          scale.value = withSpring(1);
        }}
        onPress={() => runOnJS(onPress)(item.name)}
        activeOpacity={1}
        style={[styles.iconHitArea, { width: iconSize, height: iconSize }]}
      >
        <item.Component
          width={iconSize * ICON_SCALE}
          height={iconSize * ICON_SCALE}
          preserveAspectRatio="xMidYMid slice"
        />
      </TouchableOpacity>
      {selected && (
        <View style={styles.checkOverlay}>
          <Text style={styles.checkMark}>✓</Text>
        </View>
      )}
    </Animated.View>
  );
});

////////////////////////////////////////////////////////////////////////////////
// Screen
////////////////////////////////////////////////////////////////////////////////
export default function AddCategoryScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { width } = useWindowDimensions();

  // form state
  const [name, setName] = useState('');
  const [search, setSearch] = useState('');
  const [selIcon, setSelIcon] = useState<IconName | ''>('');
  const [catType, setCatType] = useState<CategoryType>('Product');
  const [loading, setLoading] = useState(false);
  const [modalVis, setModalVis] = useState(false);
  const [modalMsg, setModalMsg] = useState('');

  // filter icons
  const filtered = useMemo(
    () =>
      search
        ? customIcons.filter((ic) =>
            ic.name.toLowerCase().includes(search.toLowerCase()),
          )
        : customIcons,
    [search],
  );

  // underline animation for types
  const [rowW, setRowW] = useState(0);
  const typeIndex = useSharedValue(0);
  const underline = useAnimatedStyle(() => {
    const w = rowW / CATEGORY_TYPES.length;
    return {
      width: w,
      transform: [{ translateX: withTiming(typeIndex.value * w, { duration: 200 }) }],
      backgroundColor: '#000',
    };
  });

  // submit button spring
  const btnScale = useSharedValue(1);
  const btnStyle = useAnimatedStyle(() => ({
    transform: [{ scale: btnScale.value }],
  }));

  // grid math
  const NUM_COLUMNS = 4;
  const ITEM_MARGIN = 16;
  const ICON_SIZE = (width - ITEM_MARGIN * (NUM_COLUMNS + 1)) / NUM_COLUMNS;

  // render icon
  const renderIcon = useCallback(
    ({ item }: ListRenderItemInfo<IconType>) => (
      <View
        style={{
          marginHorizontal: ITEM_MARGIN / 2,
          marginVertical: ITEM_MARGIN / 2,
        }}
      >
        <IconItem
          item={item}
          selected={selIcon === item.name}
          onPress={setSelIcon}
          iconSize={ICON_SIZE}
        />
      </View>
    ),
    [selIcon, ICON_SIZE],
  );

  const getItemLayout = useCallback(
    (_: ArrayLike<IconType> | null | undefined, index: number) => ({
      length: ICON_SIZE + ITEM_MARGIN,
      offset: (ICON_SIZE + ITEM_MARGIN) * index,
      index,
    }),
    [ICON_SIZE, ITEM_MARGIN],
  );

  // add handler
  const onAdd = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (!name.trim() || !selIcon) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setModalMsg('Please fill title & select icon.');
      return setModalVis(true);
    }
    setLoading(true);
    Keyboard.dismiss();
    try {
      await firestore().collection('categories').add({
        name: name.trim(),
        icon: selIcon,
        categoryType: catType.toLowerCase(),
        createdAt: firestore.FieldValue.serverTimestamp(),
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setModalMsg('Category added!');
      // reset form
      setName('');
      setSearch('');
      setSelIcon('');
      setCatType('Product');
      typeIndex.value = 0;
    } catch (e: any) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setModalMsg(e.message || 'Error occurred');
    } finally {
      setLoading(false);
      setModalVis(true);
      btnScale.value = 0.9;
      setTimeout(() => (btnScale.value = withSpring(1, { damping: 8 })), 100);
    }
  };

  // header for FlatList
  const ListHeader = (
    <>
      <FloatingLabelInput label="Category Title" value={name} onChange={setName} />
      <FloatingLabelInput label="Filter Icons" value={search} onChange={setSearch} />

      <View
        style={styles.typesRow}
        onLayout={(e) => setRowW(e.nativeEvent.layout.width)}
      >
        {CATEGORY_TYPES.map((t, i) => (
          <TouchableOpacity
            key={t}
            style={styles.typeButton}
            activeOpacity={0.7}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setCatType(t);
              typeIndex.value = i;
            }}
          >
            <Text style={[styles.typeText, catType === t && styles.typeTextActive]}>
              {t}
            </Text>
          </TouchableOpacity>
        ))}
        {rowW > 0 && <Animated.View style={[styles.underline, underline]} />}
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={filtered}
        renderItem={renderIcon}
        keyExtractor={(item) => item.name}
        numColumns={NUM_COLUMNS}
        ListHeaderComponent={ListHeader}
        contentContainerStyle={{ padding: ITEM_MARGIN / 2 }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        windowSize={5}
        removeClippedSubviews
        getItemLayout={getItemLayout}
      />

      <Animated.View
        style={[
          styles.buttonWrap,
          { bottom: insets.bottom + tabBarHeight + 8 },
          btnStyle,
        ]}
      >
        <TouchableOpacity
          style={[styles.submitButton, loading && styles.submitDisabled]}
          onPressIn={() => (btnScale.value = withSpring(0.9))}
          onPressOut={() => (btnScale.value = withSpring(1))}
          onPress={onAdd}
          disabled={loading}
          activeOpacity={1}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitText}>Add Category</Text>
          )}
        </TouchableOpacity>
      </Animated.View>

      <CustomModal
        visible={modalVis}
        title="Category"
        message={modalMsg}
        type={modalMsg.includes('added') ? 'success' : 'error'}
        confirmText="OK"
        onClose={() => setModalVis(false)}
      />
    </SafeAreaView>
  );
}

// /////////////////////////////////////////////////////////////////////////////
// Styles
// /////////////////////////////////////////////////////////////////////////////
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },

  /* Floating-label inputs */
  fieldContainer: {
    alignSelf: 'center',
    width: '90%',
    marginTop: 40,
    paddingTop: 18,             // space for label when unfocused
  },
  fieldLabel: {
    position: 'absolute',
    left: 0,
    top: 2,
    fontSize: 16,
    fontWeight: '500',
  },
  fieldInput: {
    height: 26,
    paddingTop: 2,
    fontSize: 16,
    color: '#000',
    textAlignVertical: 'bottom',
    paddingBottom: 1,
  },
  fieldUnderline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },

  /* Category-type selector */
  typesRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: '#000',
    marginTop: 20,
  },
  typeButton: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  typeText: { fontSize: 16, color: '#000', fontWeight: '500' },
  typeTextActive: { fontWeight: '600' },
  underline: { position: 'absolute', bottom: 0, height: 3 },

  /* Icon grid */
  iconWrapper: {
    backgroundColor: '#FFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden', // circle crop for zoom-in SVG
  },
  iconHitArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOverlay: {
    position: 'absolute',
    bottom: 0,
    right: 4,
    backgroundColor: '#000',
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { color: '#fff', fontSize: 12, fontWeight: '700' },

  /* Submit button */
  buttonWrap: { position: 'absolute', left: 16, right: 16 },
  submitButton: {
    backgroundColor: '#000',
    paddingVertical: 16,
    alignItems: 'center',
    borderRadius: 0,
  },
  submitText: { color: '#fff', fontSize: 18, fontWeight: '600' },
  submitDisabled: { opacity: 0.6 },
});
