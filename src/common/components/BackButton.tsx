//path: GlowList/src/common/components/BackButton.tsx
import React, { memo } from 'react';
import {
  TouchableOpacity,
  StyleSheet,
  ViewStyle,
  StyleProp,               // ← NEW
  Platform,
  GestureResponderEvent,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { APP_COLORS, LAYOUT_CONSTANTS } from '../../features/admin/constants/appTheme';

export interface BackButtonProps {
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;        // ← ACCEPTS single object **or** array
  backgroundColor?: string;
  onPress?: (e: GestureResponderEvent) => void;
}

const BackButtonComponent: React.FC<BackButtonProps> = ({
  size = 28,
  color = APP_COLORS.text,
  style,
  backgroundColor = APP_COLORS.white,
  onPress,
}) => {
  const navigation = useNavigation();

  const handlePress = (e: GestureResponderEvent) => {
    if (onPress) {
      onPress(e);
    } else if (navigation.canGoBack()) {
      navigation.goBack();
    }
  };

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel="Go back"
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
      activeOpacity={0.7}
      onPress={handlePress}
      style={[
        styles.container,
        { backgroundColor },
        style,                        // ← arrays now type-safe
      ]}
    >
      <Ionicons
        name={Platform.OS === 'ios' ? 'chevron-back' : 'arrow-back'}
        size={size}
        color={color}
      />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 24,
    padding: LAYOUT_CONSTANTS.smallSpacing,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export const BackButton = memo(BackButtonComponent);
export default BackButton;
