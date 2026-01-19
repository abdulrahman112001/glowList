// src/features/profile/screens/BookingsScreen.tsx

import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import firestore from '@react-native-firebase/firestore';
import { useAuth } from '../../../auth/context/AuthContext';
import type { RootStackParamList } from '../../../common/navigation/MainNavigator';

export type ServiceBooking = {
  id: string;
  userId: string;
  serviceId: string;
  serviceName: string;
  date: string;
  time: string;
  endTime?: string;
  note?: string;
  status?: 'active' | 'canceled';
  cancellationMessage?: string;
};

const BookingsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [bookings, setBookings] = useState<ServiceBooking[]>([]);

  useEffect(() => {
    if (!user) return;
    const subscriber = firestore()
      .collection('serviceBookings')
      .where('userId', '==', user.uid)
      .onSnapshot(
        (snapshot) => {
          const data = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Omit<ServiceBooking, 'id'>),
          }));
          setBookings(data);
          setLoading(false);
        },
        (error) => {
          Alert.alert('Error', error.message);
          setLoading(false);
        }
      );
    return () => subscriber();
  }, [user]);

  const handleDelete = async (bookingId: string) => {
    try {
      await firestore().collection('serviceBookings').doc(bookingId).delete();
      Alert.alert('Booking Deleted', 'Your booking has been deleted.');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to delete booking.');
    }
  };

  const renderBookingItem = ({ item }: { item: ServiceBooking }) => (
    <View style={styles.bookingCard}>
      <Text style={styles.serviceName}>{item.serviceName || 'Untitled Service'}</Text>
      <View style={styles.row}>
        <Ionicons name="calendar-outline" size={16} color="#000" style={{ marginRight: 6 }} />
        <Text style={styles.bookingInfo}>Date: {item.date}</Text>
      </View>
      <Text style={styles.bookingInfo}>Start Time: {item.time}</Text>
      <Text style={styles.bookingInfo}>End Time: {item.endTime || 'N/A'}</Text>
      {item.note && (
        <Text style={[styles.bookingInfo, { marginTop: 6 }]}>Note: {item.note}</Text>
      )}
      {item.status === 'canceled' && (
        <Text style={[styles.bookingInfo, { color: '#EF4444', marginTop: 4 }]}>
          Canceled: {item.cancellationMessage || ''}
        </Text>
      )}
      <TouchableOpacity style={styles.deleteButton} onPress={() => handleDelete(item.id)}>
        <Ionicons name="trash-outline" size={20} color="#fff" />
      </TouchableOpacity>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loaderContainer}>
          <ActivityIndicator size="large" color="#000" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Bookings</Text>
        <View style={{ width: 24 }} />
      </View>
      {bookings.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="heart-dislike-outline" size={56} color="#ccc" />
          <Text style={styles.emptyText}>No Bookings</Text>
        </View>
      ) : (
        <FlatList
          data={bookings}
          keyExtractor={(item) => item.id}
          renderItem={renderBookingItem}
          contentContainerStyle={styles.listContainer}
        />
      )}
    </SafeAreaView>
  );
};

export default BookingsScreen;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    color: '#000',
    textAlign: 'center',
    marginLeft: -24,
  },
  loaderContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 16, color: '#666', marginTop: 16 },
  listContainer: { padding: 16 },
  bookingCard: {
    backgroundColor: '#f9f9f9',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#eee',
  },
  serviceName: { fontSize: 16, fontWeight: 'bold', color: '#000', marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center' },
  bookingInfo: { fontSize: 14, color: '#333' },
  deleteButton: {
    backgroundColor: '#EF4444',
    padding: 8,
    borderRadius: 6,
    marginTop: 8,
    alignSelf: 'flex-end',
  },
});
