// File: src/features/home/screens/components/HorizontalProductsList.tsx

import React from 'react';
import { FlatList, TouchableOpacity, Image, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

type Product = {
  id: string;
  name: string;
  price: string;
  imageUrl?: string;
};

export const HorizontalProductsList: React.FC<{
  products: Product[];
  onPressItem: (product: Product) => void;
}> = ({ products, onPressItem }) => {
  if (!products || products.length === 0) {
    return <Text style={{ color: '#444', marginBottom: 8 }}>No items.</Text>;
  }

  const renderItem = ({ item }: { item: Product }) => (
    <TouchableOpacity style={styles.card} onPress={() => onPressItem(item)}>
      {item.imageUrl ? (
        <Image source={{ uri: item.imageUrl }} style={styles.image} />
      ) : (
        <View style={styles.placeholder}>
          <Ionicons name="image-outline" size={40} color="#9ca3af" />
        </View>
      )}
      <Text style={styles.name}>{item.name}</Text>
      <Text style={styles.price}>EGP {item.price}</Text>
    </TouchableOpacity>
  );

  return (
    <FlatList
      data={products}
      keyExtractor={(it) => it.id}
      renderItem={renderItem}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.listContainer}
    />
  );
};

const styles = StyleSheet.create({
  listContainer: {
    paddingBottom: 12,
  },
  // ***** Updated card: bigger, no outline/shadow *****
  card: {
    width: 200,
    borderRadius: 8,
    backgroundColor: '#fff',
    marginRight: 16,
    overflow: 'hidden',
    // Removed borderWidth, borderColor, and elevation
  },
  // Make the image taller
  image: {
    width: '100%',
    height: 150,
    resizeMode: 'cover',
  },
  placeholder: {
    width: '100%',
    height: 150,
    backgroundColor: '#eee',
    justifyContent: 'center',
    alignItems: 'center',
  },
  name: {
    fontSize: 14,
    color: '#111827',
    fontWeight: '600',
    margin: 6,
  },
  price: {
    fontSize: 12,
    color: '#6B7280',
    marginLeft: 6,
    marginBottom: 6,
  },
});
