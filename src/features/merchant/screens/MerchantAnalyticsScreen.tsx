// src/features/merchant/screens/MerchantAnalyticsScreen.tsx

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Dimensions, ScrollView } from 'react-native';
import firestore from '@react-native-firebase/firestore';
import { useAuth } from '../../../auth/context/AuthContext';

const { width } = Dimensions.get('window');

const MerchantAnalyticsScreen: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [productCount, setProductCount] = useState(0);
  const [serviceCount, setServiceCount] = useState(0);
  const [articleCount, setArticleCount] = useState(0);

  useEffect(() => {
    const fetchAnalytics = async () => {
      if (!user) return;
      try {
        const prodSnap = await firestore()
          .collection('products')
          .where('merchantId', '==', user.uid)
          .where('status', '==', 'approved')
          .get();
        const servSnap = await firestore()
          .collection('services')
          .where('merchantId', '==', user.uid)
          .where('status', '==', 'approved')
          .get();
        const artSnap = await firestore()
          .collection('articles')
          .where('merchantId', '==', user.uid)
          .where('status', '==', 'approved')
          .get();
        setProductCount(prodSnap.size);
        setServiceCount(servSnap.size);
        setArticleCount(artSnap.size);
      } catch (error: any) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchAnalytics();
  }, [user]);

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#000" />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.header}>Your Analytics</Text>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Approved Products</Text>
        <Text style={styles.cardValue}>{productCount}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Approved Services</Text>
        <Text style={styles.cardValue}>{serviceCount}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Approved Articles</Text>
        <Text style={styles.cardValue}>{articleCount}</Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 16, backgroundColor: '#fff', alignItems: 'center' },
  header: { fontSize: 24, fontWeight: '700', marginBottom: 16, color: '#000' },
  card: {
    width: width - 32,
    backgroundColor: '#F3F4F6',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  cardLabel: { fontSize: 16, color: '#333', marginBottom: 4 },
  cardValue: { fontSize: 20, fontWeight: '700', color: '#000' },
});

export default MerchantAnalyticsScreen;
