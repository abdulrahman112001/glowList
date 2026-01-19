// File: src/features/common/components/PromoCodeSelector.tsx

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import firestore from '@react-native-firebase/firestore';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../../auth/context/AuthContext';

export type PromoCode = {
  id: string;
  slug: string;
  discountPercentage: number;
};

type PromoCodeSelectorProps = {
  onSelect: (promo: PromoCode) => void;
};

export const PromoCodeSelector: React.FC<PromoCodeSelectorProps> = ({ onSelect }) => {
  const { user } = useAuth();
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    if (!user) return;
    const unsubscribe = firestore()
      .collection('promoCodes')
      .where('creatorId', '==', user.uid)
      .onSnapshot(
        (snap) => {
          const codes = snap.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Omit<PromoCode, 'id'>),
          })) as PromoCode[];
          setPromoCodes(codes);
          setLoading(false);
        },
        (error) => {
          // you might choose to handle this differently
          setLoading(false);
        }
      );
    return () => unsubscribe();
  }, [user]);

  const filtered = promoCodes.filter((code) =>
    code.slug.toLowerCase().includes(searchText.toLowerCase())
  );

  if (loading) {
    return <ActivityIndicator style={{ marginTop: 20 }} size="large" color="#000" />;
  }

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.searchInput}
        placeholder="Search promo codes..."
        value={searchText}
        onChangeText={setSearchText}
        placeholderTextColor="#aaa"
      />
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.promoItem} onPress={() => onSelect(item)}>
            <Text style={styles.promoText}>
              {item.slug.toUpperCase()} – {item.discountPercentage}% OFF
            </Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.emptyText}>No promo codes found.</Text>}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: '#fff', flex: 1 },
  searchInput: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    fontSize: 16,
    color: '#000',
  },
  promoItem: { padding: 12, borderBottomWidth: 1, borderBottomColor: '#eee' },
  promoText: { fontSize: 16, color: '#000' },
  emptyText: { textAlign: 'center', marginTop: 20, fontSize: 16, color: '#666' },
});
