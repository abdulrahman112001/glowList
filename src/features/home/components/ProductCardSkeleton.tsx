import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import { LinearGradient } from 'expo-linear-gradient';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = (SCREEN_WIDTH - 10) / 2;
const IMAGE_H = 240;

const ProductCardSkeleton: React.FC<{ cardWidth?: number }> = ({ cardWidth }) => {
  const w = cardWidth ?? CARD_WIDTH;
  return (
    <View style={[styles.card, { width: w }]}>
      {/* wishlist circle */}
      <View style={styles.wishlistOverlay}>
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={styles.wishlistCircle}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
      </View>
      {/* image */}
      <ShimmerPlaceholder
        LinearGradient={LinearGradient}
        style={{ width: w, height: IMAGE_H }}
        shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
      />
      {/* info */}
      <View style={styles.info}>
        {/* merchant */}
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={[styles.line, { width: '30%' }]}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
        {/* product name */}
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={[styles.line, { width: '60%' }]}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
        {/* rating (star + number) */}
        <View style={styles.ratingRow}>
          <ShimmerPlaceholder
            LinearGradient={LinearGradient}
            style={styles.starCircle}
            shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
          />
          <ShimmerPlaceholder
            LinearGradient={LinearGradient}
            style={[styles.line, { width: '15%', height: 12, marginLeft: 4 }]}
            shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
          />
        </View>
        {/* original price */}
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={[styles.line, { width: '30%', marginTop: 8 }]}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
        {/* final price */}
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={[styles.line, { width: '40%' }]}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
        {/* button */}
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={styles.buttonPlaceholder}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
      </View>
    </View>
  );
};

export default ProductCardSkeleton;

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    marginRight: 16,
    overflow: 'hidden',
  },
  wishlistOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 1,
  },
  wishlistCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  info: {
    padding: 8,
  },
  line: {
    height: 12,
    borderRadius: 4,
    marginVertical: 4,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 4,
  },
  starCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  buttonPlaceholder: {
    height: 36,
    width: '50%',
    borderRadius: 4,
    marginTop: 12,
  },
});