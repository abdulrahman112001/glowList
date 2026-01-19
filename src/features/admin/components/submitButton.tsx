// src/common/components/SaveButton.tsx
import React from 'react';
import {
  Pressable,
  Text,
  ActivityIndicator,
  StyleSheet,
  PressableStateCallbackType,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { APP_COLORS, TYPOGRAPHY, LAYOUT_CONSTANTS } from '../constants/appTheme';

interface SaveButtonProps {
  onPress: () => void;
  isSubmitting: boolean;
  disabled?: boolean;
}

const SaveButton: React.FC<SaveButtonProps> = ({
  onPress,
  isSubmitting,
  disabled = false,
}) => {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const isDisabled = isSubmitting || disabled;

  // spring value for tactile animation
  const btnScale = useSharedValue(1);
  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: btnScale.value }],
  }));

  // place even lower: add extra spacing above the tab bar
  const bottomOffset =

    tabBarHeight ; // bumped from smallSpacing to mediumSpacing

  const pressableStyle = ({ pressed }: PressableStateCallbackType) => ({
    backgroundColor: '#000',
    opacity: 1,
    borderRadius: 0,
    paddingVertical: LAYOUT_CONSTANTS.mediumSpacing,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    minHeight: LAYOUT_CONSTANTS.saveButtonHeight,
  });

  return (
    <Animated.View
      style={[
        styles.buttonWrap,
        { bottom: bottomOffset },
        scaleStyle,
      ]}
    >
      <Pressable
        onPressIn={() => {
          btnScale.value = withSpring(0.95, { damping: 10 });
          runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Medium);
        }}
        onPressOut={() => {
          btnScale.value = withSpring(1, { damping: 10 });
        }}
        onPress={onPress}
        disabled={isDisabled}
        style={pressableStyle}
        accessibilityLabel="Publish"
      >
        {isSubmitting ? (
          <ActivityIndicator color={APP_COLORS.primaryContrast} size="small" />
        ) : (
          <Text style={[TYPOGRAPHY.buttonText, styles.text]}>
            Publish
          </Text>
        )}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  buttonWrap: {
    position: 'absolute',
    left: LAYOUT_CONSTANTS.horizontalPadding,
    right: LAYOUT_CONSTANTS.horizontalPadding,
  },
  text: {
    color: APP_COLORS.primaryContrast,
    textAlign: 'center',
  },
});

export default SaveButton;
