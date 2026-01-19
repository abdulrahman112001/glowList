// File: src/features/admin/screens/MerchantSubmissionsScreen.tsx

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import firestore from '@react-native-firebase/firestore';
import { Ionicons } from '@expo/vector-icons';

export type MerchantSubmission = {
  id: string;
  type: 'product' | 'service' | 'article';
  merchantId: string;
  title: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: any;
};

const MerchantSubmissionsScreen: React.FC = () => {
  const [submissions, setSubmissions] = useState<MerchantSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectReason, setRejectReason] = useState('');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = firestore()
      .collection('merchantSubmissions')
      .where('status', '==', 'pending')
      .onSnapshot(
        (snapshot) => {
          const data = snapshot.docs.map((docSnap) => ({
            id: docSnap.id,
            ...(docSnap.data() as Omit<MerchantSubmission, 'id'>),
          })) as MerchantSubmission[];
          setSubmissions(data);
          setLoading(false);
        },
        (error) => {
          Alert.alert('Error', error.message);
          setLoading(false);
        }
      );
    return () => unsubscribe();
  }, []);

  const handleApprove = async (submission: MerchantSubmission) => {
    try {
      await firestore()
        .collection('merchantSubmissions')
        .doc(submission.id)
        .update({
          status: 'approved',
          reviewedAt: firestore.FieldValue.serverTimestamp(),
        });
      Alert.alert('Approved', `${submission.title} has been approved.`);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to approve submission.');
    }
  };

  const handleReject = async (submission: MerchantSubmission) => {
    try {
      await firestore()
        .collection('merchantSubmissions')
        .doc(submission.id)
        .update({
          status: 'rejected',
          rejectionReason: rejectReason,
          reviewedAt: firestore.FieldValue.serverTimestamp(),
        });
      Alert.alert('Rejected', `${submission.title} has been rejected.`);
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to reject submission.');
    } finally {
      setRejectReason('');
      setSelectedSubmissionId(null);
    }
  };

  const renderItem = ({ item }: { item: MerchantSubmission }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Ionicons name="person-circle-outline" size={24} color="#000" />
        <View style={styles.info}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.type}>{item.type.toUpperCase()}</Text>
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
          onPress={() => setSelectedSubmissionId(item.id)}
        >
          <Text style={styles.buttonText}>Reject</Text>
        </TouchableOpacity>
      </View>
      {selectedSubmissionId === item.id && (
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
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color="#000" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={submissions}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No pending submissions.</Text>
        }
      />
    </View>
  );
};

export default MerchantSubmissionsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#fff' },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: {
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 16,
    marginBottom: 12,
    backgroundColor: '#fff',
    borderRadius: 8,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  info: { marginLeft: 8, flex: 1 },
  title: { fontSize: 16, fontWeight: 'bold', color: '#000' },
  type: { fontSize: 14, color: '#555' },
  cardFooter: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 },
  approveButton: {
    backgroundColor: '#10B981',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginRight: 8,
  },
  rejectButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  buttonText: { color: '#fff', fontWeight: '600' },
  rejectContainer: { marginTop: 12 },
  rejectInput: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 8,
    fontSize: 14,
    color: '#000',
    marginBottom: 8,
  },
  rejectSubmitButton: {
    backgroundColor: '#EF4444',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  emptyText: { textAlign: 'center', marginTop: 20, fontSize: 16, color: '#666' },
});
