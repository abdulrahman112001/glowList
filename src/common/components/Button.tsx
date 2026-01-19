import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

type ButtonProps = {
  title: string;
  onPress: () => void;
  loading?: boolean;
  variant?: 'primary' | 'outline' | 'success' | 'danger';
  disabled?: boolean;
};

export const Button: React.FC<ButtonProps> = ({ 
  title, 
  onPress, 
  loading, 
  variant = 'primary',
  disabled 
}) => {
  const buttonStyle = () => {
    switch (variant) {
      case 'primary': return styles.primary;
      case 'outline': return styles.outline;
      case 'success': return styles.success;
      case 'danger': return styles.danger;
      default: return styles.primary;
    }
  };

  const textStyle = () => {
    switch (variant) {
      case 'outline': return styles.outlineText;
      default: return styles.primaryText;
    }
  };

  return (
    <Animated.View entering={FadeIn} exiting={FadeOut}>
      <TouchableOpacity
        style={[styles.button, buttonStyle(), disabled && styles.disabled]}
        onPress={onPress}
        disabled={disabled || loading}
      >
        {loading ? (
          <ActivityIndicator color={variant === 'primary' || variant === 'success' || variant === 'danger' ? 'white' : '#3B82F6'} />
        ) : (
          <Text style={textStyle()}>{title}</Text>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  button: {
    borderRadius: 8,
    padding: 16,
    alignItems: 'center',
    marginVertical: 8,
  },
  primary: {
    backgroundColor: '#3B82F6',
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  success: {
    backgroundColor: '#10B981',
  },
  danger: {
    backgroundColor: '#EF4444',
  },
  primaryText: {
    color: 'white',
    fontWeight: '600',
  },
  outlineText: {
    color: '#3B82F6',
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.6,
  },
});