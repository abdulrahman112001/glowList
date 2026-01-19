// File: src/common/components/WishlistButton.tsx
import React, { useState } from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useWishlist } from '../../contexts/WishlistContext';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import auth from '@react-native-firebase/auth';
import { useAuth } from '../../auth/context/AuthContext';
import CustomModal from './CustomModal';
import { useNavigation, NavigationProp } from '@react-navigation/native';

export type WishlistItem = {
  id: string;
  name: string;
  price: string;
  imageUrl?: string;
  productImageUrl?: string;
  category?: string;
  type: 'product' | 'service';
};

interface WishlistHeartProps {
  item: WishlistItem;
  containerStyle?: any;
  iconSize?: number;
}

export const WishlistHeart: React.FC<WishlistHeartProps> = ({
  item,
  containerStyle,
  iconSize = 24,
}) => {
  const { isWishlisted, addToWishlist, removeFromWishlist } = useWishlist();
  const { logout } = useAuth();
  const navigation = useNavigation<NavigationProp<any>>();

  const [modalVisible, setModalVisible] = useState(false);

  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const liked = isWishlisted(item.id);

  const handleToggle = () => {
    // Block guests
    if (auth().currentUser?.isAnonymous) {
      setModalVisible(true);
      return;
    }

    // Haptic + pop animation
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    scale.value = withTiming(1.2, { duration: 150 }, () => {
      scale.value = withTiming(1, { duration: 150 });
    });

    // Actual wishlist toggle
    liked ? removeFromWishlist(item.id) : addToWishlist(item);
  };

  const handleCancel = () => {
    setModalVisible(false);
  };

  const handleConfirm = async () => {
    setModalVisible(false);
    await logout();
    // After logout, RootNavigator falls back to Auth flow
  };

  return (
    <>
      <TouchableOpacity onPress={handleToggle} style={[styles.container, containerStyle]}>
        <Animated.View style={animStyle}>
          <Ionicons
            name={liked ? 'heart' : 'heart-outline'}
            size={iconSize}
            color="#000"
          />
        </Animated.View>
      </TouchableOpacity>

      <CustomModal
        visible={modalVisible}
        title="Account Required"
        message="To add items to your wishlist, you must have an account."
        showCancel
        cancelText="Cancel"
        onClose={handleCancel}
        confirmText="Login"
        onConfirm={handleConfirm}
        type="info"
      />
    </>
  );
};

const styles = StyleSheet.create({
  // Styled to mimic the circular wishlist icon in the ProfileScreen
  container: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default WishlistHeart;