// File: src/features/merchant/components/MerchantNavCard.tsx

import React, { memo } from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

type MerchantNavCardProps = {
  title: string;
  iconName: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
};

export const MerchantNavCard: React.FC<MerchantNavCardProps> = memo(
  ({ title, iconName, onPress }) => {
    // ─────────────────────────────────────────────
    // Scale animation
    // ─────────────────────────────────────────────
    const scale = useSharedValue(1);

    const animatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: scale.value }],
    }));

    // ─────────────────────────────────────────────
    // Render
    // ─────────────────────────────────────────────
    return (
      <Animated.View style={[styles.card, styles.shadow, animatedStyle]}>
        <TouchableOpacity
          activeOpacity={0.9}
          onPressIn={() =>
            (scale.value = withTiming(0.95, { duration: 100 }))
          }
          onPressOut={() => (scale.value = withTiming(1, { duration: 100 }))}
          onPress={onPress}
          style={styles.touchable}
        >
          <Ionicons
            name={iconName}
            size={32}
            color="#000"
            style={{ marginBottom: 8 }}
          />
          <Text style={styles.title}>{title}</Text>
        </TouchableOpacity>
      </Animated.View>
    );
  }
);

// ─────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────
const styles = StyleSheet.create({
  card: {
    borderRadius: 0,
    margin: 8,
    padding: 16,
    width: 150,
    height: 150,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /** Static shadow/elevation kept separate so it isn’t re-sent
   *  as props during animation, preventing the RN warning. */
  shadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },

  touchable: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  title: {
    marginTop: 4,
    color: '#000',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});