// File: src/features/merchant/screens/ManageBookingsScreen.tsx

import React, { useEffect, useState, useMemo } from 'react';
import {
  View,
  SectionList,
  StyleSheet,
  ActivityIndicator,
  Text,
  TouchableOpacity,
  Alert,
} from 'react-native';
import type { SectionListData } from 'react-native';
import firestore from '@react-native-firebase/firestore';
import { useAuth } from '../../../auth/context/AuthContext';
import { useNavigation } from '@react-navigation/native';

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

export type ServiceItem = {
  id: string;
  serviceName: string;
};

const PRIMARY_COLOR = '#000';

const ManageBookingsScreen: React.FC = () => {
  const { user } = useAuth();
  const navigation = useNavigation();
  const [loading, setLoading] = useState(true);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [allBookings, setAllBookings] = useState<ServiceBooking[]>([]);

  // Subscribe to merchant's services
  useEffect(() => {
    if (!user) return;
    const svcUnsub = firestore()
      .collection('services')
      .onSnapshot(
        (snapshot) => {
          const svc = snapshot.docs
            .map((d) => ({ id: d.id, ...(d.data() as any) }))
            .filter((s) => s.merchantId === user.uid)
            .map((s) => ({
              id: s.id,
              serviceName: s.serviceName || 'Unnamed Service',
            }));
          setServices(svc);
        },
        (error) => {
          Alert.alert('Error fetching services', error.message);
        }
      );
    return () => svcUnsub();
  }, [user]);

  // Subscribe to all bookings
  useEffect(() => {
    if (!user) return;
    const bookingsUnsub = firestore()
      .collection('serviceBookings')
      .onSnapshot(
        (snapshot) => {
          const bks = snapshot.docs.map((d) => ({
            id: d.id,
            ...(d.data() as any),
          })) as ServiceBooking[];
          setAllBookings(bks);
          setLoading(false);
        },
        (error) => {
          Alert.alert('Error fetching bookings', error.message);
          setLoading(false);
        }
      );
    return () => bookingsUnsub();
  }, [user]);

  // Get merchant service IDs
  const merchantServiceIds = useMemo(
    () => services.map((svc) => svc.id),
    [services]
  );

  // Filter bookings for the merchant's services
  const filteredBookings = useMemo(() => {
    return allBookings.filter((bk) =>
      merchantServiceIds.includes(bk.serviceId)
    );
  }, [allBookings, merchantServiceIds]);

  // Group bookings by service for SectionList
  const sections = useMemo(() => {
    return services.map((svc) => {
      const svcBookings = filteredBookings.filter(
        (bk) => bk.serviceId === svc.id
      );
      return {
        title: svc.serviceName,
        serviceId: svc.id,
        data: svcBookings,
      };
    });
  }, [services, filteredBookings]);

  // Action handlers
  const handleCancelBooking = async (booking: ServiceBooking) => {
    try {
      await firestore()
        .collection('serviceBookings')
        .doc(booking.id)
        .update({
          status: 'canceled',
          cancellationMessage: `Your booking for "${booking.serviceName}" on ${booking.date} at ${booking.time} has been canceled.`,
        });
      Alert.alert(
        'Booking Canceled',
        `Booking for "${booking.serviceName}" was canceled.`
      );
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to cancel booking.');
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    try {
      await firestore().collection('serviceBookings').doc(bookingId).delete();
      Alert.alert('Booking Deleted', 'The booking has been deleted.');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to delete booking.');
    }
  };

  const renderBookingItem = ({ item }: { item: ServiceBooking }) => (
    <View style={styles.bookingCard}>
      <Text style={styles.bookingServiceName}>
        {item.serviceName || 'Untitled Service'}
      </Text>
      <Text style={styles.bookingInfo}>
        {item.date} at {item.time}
      </Text>
      {item.note && <Text style={styles.bookingInfo}>Note: {item.note}</Text>}
      {item.status === 'canceled' && (
        <Text style={[styles.bookingInfo, styles.canceledText]}>
          Canceled: {item.cancellationMessage || ''}
        </Text>
      )}
      <View style={styles.bookingActions}>
        {item.status !== 'canceled' && (
          <TouchableOpacity
            style={styles.actionTextButton}
            onPress={() => handleCancelBooking(item)}
          >
            <Text style={styles.actionText}>Cancel</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.actionTextButton}
          onPress={() => handleDeleteBooking(item.id)}
        >
          <Text style={styles.actionText}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderSectionHeader = ({
    section: { title, data },
  }: {
    section: { title: string; data: ServiceBooking[] };
  }) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {data.length === 0 && (
        <Text style={styles.noBookingsText}>
          No bookings for this service.
        </Text>
      )}
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={PRIMARY_COLOR} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.header}>My Services & Bookings</Text>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => renderBookingItem({ item })}
        renderSectionHeader={renderSectionHeader}
        contentContainerStyle={{ paddingBottom: 16 }}
      />
    </View>
  );
};

export default ManageBookingsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', padding: 16 },
  header: {
    fontSize: 20,
    fontWeight: '600',
    color: PRIMARY_COLOR,
    textAlign: 'center',
    marginBottom: 16,
  },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  sectionHeader: {
    backgroundColor: '#f2f2f2',
    padding: 8,
    borderRadius: 6,
    marginTop: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: PRIMARY_COLOR,
  },
  noBookingsText: {
    fontSize: 14,
    color: '#666',
    marginTop: 4,
    fontStyle: 'italic',
  },
  bookingCard: {
    backgroundColor: '#f9f9f9',
    borderRadius: 8,
    padding: 12,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: '#eee',
  },
  bookingServiceName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: PRIMARY_COLOR,
    marginBottom: 4,
  },
  bookingInfo: { fontSize: 14, color: '#333' },
  canceledText: { color: '#EF4444', marginTop: 4 },
  bookingActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  actionTextButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    marginLeft: 8,
  },
  actionText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
