// File: src/common/components/FancyFields.tsx

import React, { useState } from 'react';
import {
  View,
  TextInput,
  TextInputProps,
  StyleSheet,
  TouchableOpacity,
  Platform,
  GestureResponderEvent,
  TextStyle,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

/** Avoid TS errors on native by applying onMouseEnter only on web. */
function applyWebHoverProps(
  onMouseEnter: (event: GestureResponderEvent) => void,
  onMouseLeave: (event: GestureResponderEvent) => void
) {
  if (Platform.OS === 'web') {
    return { onMouseEnter, onMouseLeave };
  }
  return {};
}

/** Expand an underline from 0 -> 100% on focus. */
function useFocusUnderline() {
  const underlineWidth = useSharedValue(0);

  const onFocus = () => {
    underlineWidth.value = withTiming(1, {
      duration: 200,
      easing: Easing.out(Easing.ease),
    });
  };
  const onBlur = () => {
    underlineWidth.value = withTiming(0, {
      duration: 200,
      easing: Easing.out(Easing.ease),
    });
  };

  const animatedLineStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: underlineWidth.value }],
  }));

  return { animatedLineStyle, onFocus, onBlur };
}

/** Remove default web focus ring via a separate style object. */
const webNoOutline: TextStyle = Platform.select({
  web: {
    outlineStyle: 'none',
    outlineWidth: 0,
  } as unknown as TextStyle,
  default: {},
}) as TextStyle;

/** FancyTextInput (single line) */
export interface FancyTextInputProps extends TextInputProps {
  /** Optional hover/press handlers */
  onPressIn?: (e: GestureResponderEvent) => void;
  onPressOut?: (e: GestureResponderEvent) => void;
  style?: any;
}
export function FancyTextInput({
  onPressIn,
  onPressOut,
  style,
  ...textInputProps
}: FancyTextInputProps) {
  const { animatedLineStyle, onFocus, onBlur } = useFocusUnderline();

  // Hover scale on web
  const [isHover, setIsHover] = useState(false);
  const hoverScale = useSharedValue(1);
  const hoverAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: hoverScale.value }],
  }));

  const handleMouseEnter = () => {
    if (Platform.OS === 'web') {
      setIsHover(true);
      hoverScale.value = withTiming(1.02, { duration: 100 });
    }
  };
  const handleMouseLeave = () => {
    if (Platform.OS === 'web') {
      setIsHover(false);
      hoverScale.value = withTiming(1, { duration: 100 });
    }
  };

  return (
    <Animated.View
      style={[styles.container, hoverAnimStyle, style]}
      {...applyWebHoverProps(handleMouseEnter, handleMouseLeave)}
    >
      <TextInput
        {...textInputProps}
        style={[styles.input, webNoOutline]}
        onFocus={onFocus}
        onBlur={onBlur}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
      />
      <View style={styles.baseLine} />
      <Animated.View style={[styles.animatedLine, animatedLineStyle]} />
    </Animated.View>
  );
}

/** FancyPasswordInput (with eye toggle) */
export interface FancyPasswordInputProps extends FancyTextInputProps {}
export function FancyPasswordInput({
  onPressIn,
  onPressOut,
  style,
  ...props
}: FancyPasswordInputProps) {
  const [isSecure, setIsSecure] = useState(true);
  const { animatedLineStyle, onFocus, onBlur } = useFocusUnderline();

  // Hover scale on web
  const [isHover, setIsHover] = useState(false);
  const hoverScale = useSharedValue(1);
  const hoverAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: hoverScale.value }],
  }));

  const handleMouseEnter = () => {
    if (Platform.OS === 'web') {
      setIsHover(true);
      hoverScale.value = withTiming(1.02, { duration: 100 });
    }
  };
  const handleMouseLeave = () => {
    if (Platform.OS === 'web') {
      setIsHover(false);
      hoverScale.value = withTiming(1, { duration: 100 });
    }
  };

  return (
    <Animated.View
      style={[styles.container, hoverAnimStyle, style]}
      {...applyWebHoverProps(handleMouseEnter, handleMouseLeave)}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
        <TextInput
          {...props}
          style={[styles.input, { flex: 1 }, webNoOutline]}
          secureTextEntry={isSecure}
          onFocus={onFocus}
          onBlur={onBlur}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
        />
        <TouchableOpacity
          style={{ paddingHorizontal: 8, paddingVertical: 2 }}
          onPress={() => setIsSecure(!isSecure)}
        >
          <Ionicons
            name={isSecure ? 'eye-off-outline' : 'eye-outline'}
            size={20}
            color="#555"
          />
        </TouchableOpacity>
      </View>
      <View style={styles.baseLine} />
      <Animated.View style={[styles.animatedLine, animatedLineStyle]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 25,
    position: 'relative',
  },
  input: {
    fontSize: 16,
    color: '#000',
    paddingVertical: 8,
    fontFamily: 'urbanist'
  },
  baseLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 1,
    backgroundColor: '#ccc',
  },
  animatedLine: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    height: 2,
    backgroundColor: '#000',
    width: '100%',
    transform: [{ scaleX: 0 }],
    transformOrigin: 'left center',
  },
});
