// File: src/features/admin/components/AdminNavCard.tsxMore actions

import React, { memo } from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

type AdminNavCardProps = {
  title: string;
  iconName: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
};

export const AdminNavCard: React.FC<AdminNavCardProps> = memo(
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
          onPressIn={() => (scale.value = withTiming(0.85, { duration: 100 }))}
          onPressOut={() => (scale.value = withTiming(1, { duration: 100 }))}
          onPress={onPress}
          style={styles.touchable}
        >
          <Ionicons
            name={iconName}
            size={40}
            color="#000"
            style={{ marginBottom: 10 }}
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
    margin: 4,
    padding: 16,
    width: 150,
    height: 150,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#000', // black outline
    justifyContent: 'center',
    alignItems: 'center',
  },

  /** All static shadow/elevation values live here so they don’t get
   *  passed to the native view as props during the animation. */
  shadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2, // Android
  },

  touchable: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  title: {
    marginTop: 10,
    color: '#000',
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
});