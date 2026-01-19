// src/features/home/components/ProductCarousel.tsx
import React, { memo } from 'react';
import {
  FlatList,
  Platform,
  View,
} from 'react-native';
import ProductCard from './ProductCard';
import ProductCardSkeleton from '../components/ProductCardSkeleton';
import type { FirebaseProduct } from '../../admin/utils/firebaseHelpers';

const FLATLIST_PERF = {
  initialNumToRender: 5,
  maxToRenderPerBatch: Platform.OS === 'android' ? 5 : 10,
  windowSize: 5,
  updateCellsBatchingPeriod: 50,
};

type Props = {
  data: FirebaseProduct[];
  initialLoad: boolean;
  loadingMore: boolean;
  onEndReached: () => void;
  onPressItem: (p: FirebaseProduct) => void;
  cardWidth?: number;
};

const ProductCarousel: React.FC<Props> = memo(
  ({ data, initialLoad, loadingMore, onEndReached, onPressItem, cardWidth }) => {
    if (initialLoad) {
      return (
        <FlatList
          data={Array.from({ length: 6 }, (_, i) => `skel-${i}`)}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(_, i) => `skeleton-${i}`}
          renderItem={() => <ProductCardSkeleton />}
          contentContainerStyle={{ paddingHorizontal: 16 }}
        />
      );
    }

    return (
      <FlatList
        {...FLATLIST_PERF}
        horizontal
        showsHorizontalScrollIndicator={false}
        data={data}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <ProductCard
            product={item}
            onPress={() => onPressItem(item)}
            cardWidth={cardWidth}
          />
        )}
        contentContainerStyle={{ paddingHorizontal: 16 }}
        ListFooterComponent={loadingMore ? <ProductCardSkeleton /> : null}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.2}
        {...(cardWidth
          ? {
              getItemLayout: (_d, index) => ({
                length: cardWidth,
                offset: cardWidth * index,
                index,
              }),
            }
          : {})}
      />
    );
  }
);

export default ProductCarousel;