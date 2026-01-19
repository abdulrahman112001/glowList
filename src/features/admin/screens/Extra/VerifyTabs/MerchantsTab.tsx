import React, { useState, useEffect } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
  Text,
  TextInput,
} from 'react-native';
import firestore from '@react-native-firebase/firestore';
import { Ionicons } from '@expo/vector-icons';

export interface VendorRequest {
  id: string;
  businessName: string;
  address: string;
  taxId: string;
  documents: string[];
  storeDescription: string;
  status: 'pending' | 'approved' | 'rejected';
  responseMessage?: string;
  createdAt: any;
}

const VendorsTab: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [vendors, setVendors] = useState<VendorRequest[]>([]);
  const [rejectReason, setRejectReason] = useState('');
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = firestore()
      .collection('vendorRequests')
      .onSnapshot(
        (snapshot) => {
          const data = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Omit<VendorRequest, 'id'>),
          })) as VendorRequest[];
          // Filter to pending requests only
          setVendors(data.filter((v) => v.status === 'pending'));
          setLoading(false);
        },
        (error) => {
          Alert.alert('Error', error.message);
          setLoading(false);
        }
      );
    return () => unsubscribe();
  }, []);

  const handleApprove = async (vendor: VendorRequest) => {
    try {
      await firestore()
        .collection('vendorRequests')
        .doc(vendor.id)
        .update({
          status: 'approved',
          reviewedAt: firestore.FieldValue.serverTimestamp(),
        });
      Alert.alert('Approved', `${vendor.businessName} has been approved.`);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to approve vendor.');
    }
  };

  const handleReject = async (vendor: VendorRequest) => {
    try {
      await firestore()
        .collection('vendorRequests')
        .doc(vendor.id)
        .update({
          status: 'rejected',
          responseMessage: rejectReason,
          reviewedAt: firestore.FieldValue.serverTimestamp(),
        });
      Alert.alert('Rejected', `${vendor.businessName} has been rejected.`);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to reject vendor.');
    } finally {
      setRejectReason('');
      setSelectedVendorId(null);
    }
  };

  const renderItem = ({ item }: { item: VendorRequest }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Ionicons name="business-outline" size={28} color="#000" />
        <View style={styles.info}>
          <Text style={styles.title}>{item.businessName}</Text>
          <Text style={styles.subTitle}>Vendor Request</Text>
        </View>
      </View>
      <View style={styles.cardFooter}>
        <TouchableOpacity
          style={styles.approveButton}
          onPress={() => handleApprove(item)}
        >
          <Text style={styles.buttonText}>Approve</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.rejectButton}
          onPress={() => setSelectedVendorId(item.id)}
        >
          <Text style={styles.buttonText}>Reject</Text>
        </TouchableOpacity>
      </View>
      {selectedVendorId === item.id && (
        <View style={styles.rejectContainer}>
          <TextInput
            style={styles.rejectInput}
            placeholder="Enter rejection reason (optional)"
            placeholderTextColor="#999"
            value={rejectReason}
            onChangeText={setRejectReason}
          />
          <TouchableOpacity
            style={styles.rejectSubmitButton}
            onPress={() => handleReject(item)}
          >
            <Text style={styles.buttonText}>Submit Rejection</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  if (loading) {
    return <ActivityIndicator style={styles.loader} size="large" color="#000" />;
  }

  if (vendors.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Ionicons name="checkmark-done-outline" size={64} color="#ccc" />
        <Text style={styles.emptyText}>No pending vendor requests</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={vendors}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      contentContainerStyle={styles.listContainer}
    />
  );
};

const styles = StyleSheet.create({
  loader: { marginTop: 20 },
  listContainer: { padding: 16 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  info: { marginLeft: 12, flex: 1 },
  title: { fontSize: 18, fontWeight: '700', color: '#000' },
  subTitle: { fontSize: 14, color: '#555' },
  cardFooter: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 },
  approveButton: {
    backgroundColor: '#10B981',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginRight: 8,
  },
  rejectButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  buttonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  rejectContainer: { marginTop: 12 },
  rejectInput: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    color: '#000',
    marginBottom: 8,
  },
  rejectSubmitButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  emptyText: { marginTop: 16, fontSize: 16, color: '#666', textAlign: 'center' },
});

export default VendorsTab;
