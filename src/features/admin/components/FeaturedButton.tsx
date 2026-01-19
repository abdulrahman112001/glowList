// src/features/admin/screens/Articles/components/FeaturedButton.tsx
import React, { memo, useCallback, useEffect } from 'react';
import {
  Pressable,
  Platform,
  StyleSheet,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  interpolateColor,
  Easing,
  runOnUI,
  withSequence,
} from 'react-native-reanimated';

import { TYPOGRAPHY, LAYOUT_CONSTANTS } from '../constants/appTheme';

interface FeaturedButtonProps {
  featured: boolean;
  onFeaturedToggle: (val: boolean) => void;
}

const FeaturedButton: React.FC<FeaturedButtonProps> = memo(
  ({ featured, onFeaturedToggle }) => {
    // progress drives color/border
    const progress = useSharedValue(featured ? 1 : 0);
    // scale drives press & toggle pop
    const scale = useSharedValue(1);

    // animate progress on featured toggle
    useEffect(() => {
      progress.value = withTiming(featured ? 1 : 0, {
        duration: 350,
        easing: Easing.inOut(Easing.cubic),
      });
    }, [featured, progress]);

    // container animated styles
    const containerStyle = useAnimatedStyle(() => ({
      backgroundColor: interpolateColor(
        progress.value,
        [0, 1],
        ['#FFFFFF', '#000000']
      ) as string,
      borderColor: interpolateColor(
        progress.value,
        [0, 1],
        ['#000000', '#FFFFFF']
      ) as string,
      transform: [{ scale: scale.value }],
      // slight lift shadow on “on”
      shadowOpacity: progress.value * 0.3 + 0.1,
      shadowRadius: progress.value * 2 + 2,
      elevation: progress.value * 2 + 2,
    }));

    // text color
    const textStyle = useAnimatedStyle(() => ({
      color: interpolateColor(
        progress.value,
        [0, 1],
        ['#000000', '#FFFFFF']
      ) as string,
    }));

    // handle tap: haptics + toggle + pop
    const handlePress = useCallback(() => {
      if (Platform.OS !== 'web') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
      onFeaturedToggle(!featured);

      // bounce sequence on UI thread
      runOnUI(() => {
        'worklet';
        scale.value = withSequence(
          withSpring(1.12, { damping: 8, stiffness: 250 }),
          withSpring(1, { damping: 10, stiffness: 200 })
        );
      })();
    }, [featured, onFeaturedToggle, scale]);

    // subtle shrink on press-in
    const onPressIn = () => {
      scale.value = withTiming(0.97, {
        duration: 100,
        easing: Easing.out(Easing.quad),
      });
    };
    const onPressOut = () => {
      scale.value = withTiming(1, {
        duration: 100,
        easing: Easing.out(Easing.quad),
      });
    };

    const rippleColor = featured ? '#222222' : '#DDDDDD';

    return (
      <Pressable
        onPress={handlePress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        android_ripple={{ color: rippleColor, borderless: false }}
        style={styles.wrapper}
      >
        <Animated.View style={[styles.button, containerStyle]}>
          <Animated.Text style={[TYPOGRAPHY.label, styles.text, textStyle]}>
            {featured ? 'Featured Article' : 'Mark as Featured'}
          </Animated.Text>
        </Animated.View>
      </Pressable>
    );
  }
);

const BORDER_RADIUS = 0;
const BUTTON_MIN_HEIGHT = 50;

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: BORDER_RADIUS,
    overflow: 'hidden', // clip the ripple
    marginVertical: LAYOUT_CONSTANTS.mediumSpacing,
  },
  button: {
    minHeight: BUTTON_MIN_HEIGHT,
    paddingVertical: LAYOUT_CONSTANTS.smallSpacing * 1.3,
    paddingHorizontal: LAYOUT_CONSTANTS.largeSpacing * 1.2,
    borderWidth: 1,
    borderRadius: BORDER_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
      },
      android: {},
    }),
  },
  text: {
    fontWeight: '600',
  },
});

export default FeaturedButton;
