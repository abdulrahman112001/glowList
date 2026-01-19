// src/features/admin/screens/Articles/components/AddContentGrid.tsx
import React, { memo, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  Platform,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';

import { SegmentType, SEGMENT_TYPE_CONFIGS } from '../types/articleTypes';
import { TYPOGRAPHY, LAYOUT_CONSTANTS } from '../constants/appTheme';

const NUM_COLUMNS = 3;                            // 3x2 grid
const H_PAD = LAYOUT_CONSTANTS.horizontalPadding;
const MARGIN_H = LAYOUT_CONSTANTS.segmentTypeButtonMarginH;
const MARGIN_V = LAYOUT_CONSTANTS.segmentTypeButtonMarginV;
const ICON_SIZE = 40;

interface AddContentGridProps {
  onAddSegment: (type: SegmentType) => void;
}

const AddContentGrid: React.FC<AddContentGridProps> = ({ onAddSegment }) => {
  const { width: SCREEN_WIDTH } = useWindowDimensions();

  // memoize tile size
  const TILE_SIZE = useMemo(() => {
    return (
      (SCREEN_WIDTH - H_PAD * 3 - MARGIN_H * (NUM_COLUMNS - 1)) /
      NUM_COLUMNS
    );
  }, [SCREEN_WIDTH]);

  // per‑tile wrapper style
  const wrapperStyle = useMemo<Partial<ViewStyle>>(
    () => ({
      width: TILE_SIZE,
      height: TILE_SIZE,
      marginHorizontal: MARGIN_H / 5,
      marginVertical: MARGIN_V / 2,
    }),
    [TILE_SIZE]
  );

  // stable press handler
  const handlePress = useCallback(
    (type: SegmentType) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onAddSegment(type);
    },
    [onAddSegment]
  );

  // pre‑render all tiles
  const tiles = useMemo(
    () =>
      SEGMENT_TYPE_CONFIGS.map((cfg) => (
        <GridTile
          key={cfg.type}
          config={cfg}
          wrapperStyle={wrapperStyle}
          onPress={handlePress}
        />
      )),
    [wrapperStyle, handlePress]
  );

  return (
    <View style={styles.container}>
      <View style={styles.grid}>{tiles}</View>
    </View>
  );
};

export default memo(AddContentGrid);

interface GridTileProps {
  config: typeof SEGMENT_TYPE_CONFIGS[0];
  wrapperStyle: Partial<ViewStyle>;
  onPress: (type: SegmentType) => void;
}

const GridTile: React.FC<GridTileProps> = memo(
  ({ config, wrapperStyle, onPress }) => {
    const scale = useSharedValue(1);

    const animatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }));

    const handlePressIn = () => {
      scale.value = withSpring(0.95, { damping: 10, stiffness: 300 });
    };
    const handlePressOut = () => {
      scale.value = withSpring(1, { damping: 10, stiffness: 300 });
    };
    const handlePress = () => {
      onPress(config.type);
    };

    return (
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        android_ripple={{ color: 'rgba(0,0,0,0.1)', borderless: false }}
        style={[styles.pressable, wrapperStyle]}
      >
        <Animated.View style={[styles.tile, animatedStyle]}>
          <Ionicons name={config.icon} size={ICON_SIZE} color="#000" />
          <Text style={styles.label} numberOfLines={2}>
            {config.label}
          </Text>
        </Animated.View>
      </Pressable>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    marginBottom: LAYOUT_CONSTANTS.largeSpacing,
    backgroundColor: '#fff',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center', // always centered
  },
  pressable: {
    borderRadius: 4,
    overflow: 'hidden', // clip ripple
  },
  tile: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#ddd',
    justifyContent: 'center',
    alignItems: 'center',
    padding: LAYOUT_CONSTANTS.smallSpacing,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 5,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  label: {
    ...TYPOGRAPHY.bodySecondary,
    color: '#333',
    textAlign: 'center',
    marginTop: LAYOUT_CONSTANTS.smallSpacing / 1,
  },
});
