// src/features/admin/screens/Articles/components/CategoryItem.tsx
import React, { memo, useCallback } from 'react';
import { Text, StyleSheet, Pressable, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';

import { TYPOGRAPHY, LAYOUT_CONSTANTS } from '../constants/appTheme';

const ITEM_HEIGHT = 60;

interface Props {
  name: string;
  selected: boolean;
  onSelect: (name: string) => void;
}

const CategoryItem: React.FC<Props> = memo(({ name, selected, onSelect }) => {
  // scale press feedback
  const scale = useSharedValue(1);
  const aniStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.95, { damping: 10 });
  };
  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 10 });
  };

  const handlePress = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    onSelect(name);
  }, [name, onSelect]);

  return (
    <Pressable
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      android_ripple={{ color: selected ? '#333' : '#eee' }}
      style={{ overflow: 'hidden' }}
    >
      <Animated.View
        style={[
          styles.item,
          selected && styles.selected,
          aniStyle,
          { backgroundColor: selected ? '#000' : '#fff' },
        ]}
      >
        <Text
          style={[
            TYPOGRAPHY.body,
            { color: selected ? '#fff' : '#000' },
          ]}
          numberOfLines={2}
        >
          {name}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  item: {
    height: ITEM_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: LAYOUT_CONSTANTS.mediumSpacing,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#eee',
  },
  selected: {
    borderColor: '#000',
    borderWidth: 2,
    marginVertical: -StyleSheet.hairlineWidth,
  },
});

export default CategoryItem;
