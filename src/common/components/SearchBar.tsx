//path: GlowList/src/common/components/SearchBar.tsx
import React, { useRef, useState } from 'react';
import {
  View,
  TextInput,
  StyleSheet,
  LayoutChangeEvent,
  Animated,
  Easing,
  StyleProp,
  ViewStyle,
  TextStyle,
  TextInputProps,
  NativeSyntheticEvent,
  TextInputFocusEventData,
} from 'react-native';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export interface SearchBarProps extends TextInputProps {
  placeholder?: string;
  value: string;
  onChangeText: (text: string) => void;
  onSubmitEditing?: () => void;
  onFocus?: () => void;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  placeholder = 'Search…',
  value,
  onChangeText,
  onSubmitEditing,
  onFocus,
  containerStyle,
  inputStyle,
  editable = true,
  ...rest
}) => {
  const [containerW, setContainerW] = useState(0);
  const anim = useRef(new Animated.Value(0)).current;

  const animateFocus = () => {
    Animated.timing(anim, {
      toValue: containerW,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  };

  const animateBlur = () => {
    Animated.timing(anim, {
      toValue: 0,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  };

  const handleLayout = (e: LayoutChangeEvent) => {
    setContainerW(e.nativeEvent.layout.width);
  };

  return (
    <View style={[styles.outer, containerStyle]}>
      <View style={styles.inner} onLayout={handleLayout}>
        <Ionicons
          name="search"
          size={20}
          color="#666"
          style={styles.icon}
        />

        <TextInput
          style={[styles.input, inputStyle]}
          placeholder={placeholder}
          placeholderTextColor="#aaa"
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmitEditing}
          returnKeyType="search"
          editable={editable}
          onFocus={(e: NativeSyntheticEvent<TextInputFocusEventData>) => {
            animateFocus();
            onFocus?.();
          }}
          onBlur={animateBlur}
          {...rest}
        />
      </View>

      <View style={styles.underlineWrapper}>
        <Animated.View
          style={[
            styles.underlineActive,
            { width: anim },
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outer: {
    width: '100%',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
    borderRadius: 8,
  },
  icon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontFamily: 'urbanist',
    color: '#000',
    padding: 0,
    // On iOS the placeholder text can appear vertically misaligned in some fonts.
    // Add a small vertical padding specifically for iOS to better center it.
    paddingVertical: Platform.OS === 'ios' ? 6 : 0,
    includeFontPadding: false,
  },
  underlineWrapper: {
    height: 2,
    backgroundColor: '#ddd',
    overflow: 'hidden',
    marginTop: 2,
    borderRadius: 1,
  },
  underlineActive: {
    height: 2,
    backgroundColor: '#000',
  },
});