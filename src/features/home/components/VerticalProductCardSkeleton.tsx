// File: src/features/home/components/VerticalProductCardSkeleton.tsx
import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';

const { width } = Dimensions.get('window');
const IMAGE_W = width * 0.4;
const IMAGE_H = 150;
const ITEM_HEIGHT = 120;

const VerticalProductCardSkeleton: React.FC = () => (
  <View style={styles.card}>
    <View style={styles.row}>
      {/* Image Placeholder */}
      <ShimmerPlaceholder
        LinearGradient={LinearGradient}
        style={styles.imgPlaceholder}
        shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
      />
      <View style={styles.info}>
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={styles.namePlaceholder}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={styles.merchantPlaceholder}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={styles.ratingPlaceholder}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={styles.pricePlaceholder}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
        <ShimmerPlaceholder
          LinearGradient={LinearGradient}
          style={styles.btnPlaceholder}
          shimmerColors={['#ebebeb', '#d9d9d9', '#ebebeb']}
        />
      </View>
    </View>
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#ccc',
    padding: 8,
    marginVertical: 4,
    height: ITEM_HEIGHT,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  imgPlaceholder: {
    width: IMAGE_W,
    height: IMAGE_H,
    borderRadius: 0,
    marginRight: 12,
  },
  info: {
    flex: 1,
  },
  namePlaceholder: {
    height: 18,
    width: '80%',
    borderRadius: 0,
  },
  merchantPlaceholder: {
    height: 14,
    width: '50%',
    marginTop: 4,
    borderRadius: 0,
  },
  ratingPlaceholder: {
    height: 14,
    width: '30%',
    marginTop: 6,
    borderRadius: 0,
  },
  pricePlaceholder: {
    height: 16,
    width: '40%',
    marginTop: 6,
    borderRadius: 0,
  },
  btnPlaceholder: {
    height: 38,
    width: '100%',
    marginTop: 8,
    borderRadius: 0,
  },
});

export default VerticalProductCardSkeleton;