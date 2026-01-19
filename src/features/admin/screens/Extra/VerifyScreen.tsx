import React, { ReactNode, useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  SafeAreaView,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useAuth } from '../../../../auth/context/AuthContext';
import firestore from '@react-native-firebase/firestore';
import { Ionicons } from '@expo/vector-icons';

type MerchantRequest = {
  id: string;
  userId: string;
  name: string;
  shopName: string;
  message?: string;
  status: 'pending' | 'approved' | 'denied';
};

const AdminOnly = ({ children }: { children: ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }
  if (!user || user.role !== 'admin') {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>
          You don’t have permission to view this page.
        </Text>
      </View>
    );
  }
  return <>{children}</>;
};

export default function VerifyScreen() {
  const [requests, setRequests] = useState<MerchantRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [current, setCurrent] = useState<MerchantRequest | null>(null);
  const [decision, setDecision] = useState<'approved' | 'denied'>('approved');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Subscribe to pending merchantRequests
  useEffect(() => {
    const unsubscribe = firestore()
      .collection('merchantRequests')
      .where('status', '==', 'pending')
      .onSnapshot(
        (snapshot) => {
          const docs = snapshot.docs.map((d) => {
            const data = d.data() as Omit<MerchantRequest, 'id'>;
            return { id: d.id, ...data } as MerchantRequest;
          });
          setRequests(docs);
          setLoading(false);
        },
        (err) => {
          console.error(err);
          Alert.alert('Error', 'Could not load requests');
          setLoading(false);
        }
      );
    return () => unsubscribe();
  }, []);

  // Filtered list based on search
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return requests;
    return requests.filter(
      (r) =>
        r.name.toLowerCase().includes(term) ||
        r.shopName.toLowerCase().includes(term)
    );
  }, [search, requests]);

  const openModal = useCallback(
    (req: MerchantRequest, type: 'approved' | 'denied') => {
      setCurrent(req);
      setDecision(type);
      setReason('');
      setModalVisible(true);
    },
    []
  );

  const submitDecision = useCallback(async () => {
    if (!current) return;
    setSubmitting(true);
    try {
      // Update merchant request status
      await firestore()
        .collection('merchantRequests')
        .doc(current.id)
        .update({
          status: decision,
          adminReason: reason.trim() || null,
          decisionAt: firestore.FieldValue.serverTimestamp(),
        });

      // If approved, set user.role = 'merchant'
      if (decision === 'approved') {
        await firestore().collection('users').doc(current.userId).update({
          role: 'merchant',
        });
      }

      Alert.alert('Success', `Request ${decision}.`);
      setModalVisible(false);
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', e.message || 'Could not process request.');
    } finally {
      setSubmitting(false);
    }
  }, [current, decision, reason]);

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" />
      </SafeAreaView>
    );
  }

  return (
    <AdminOnly>
      <SafeAreaView style={styles.safe}>
        {/* Header + Search */}
        <View style={styles.headerContainer}>
          <Text style={styles.headerTitle}>Merchant Requests</Text>
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name or shop"
            placeholderTextColor="#888"
            value={search}
            onChangeText={setSearch}
          />
        </View>

        {/* List / Empty State */}
        {filtered.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>
              {search
                ? `No requests matching “${search}”.`
                : 'No pending merchant requests.'}
            </Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(i) => i.id}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <Ionicons name="person-circle-outline" size={32} color="#333" />
                  <View style={{ marginLeft: 12 }}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.shop}>{item.shopName}</Text>
                  </View>
                </View>

                {item.message ? (
                  <Text style={styles.msg}>{item.message}</Text>
                ) : null}

                <View style={styles.actions}>
                  <TouchableOpacity
                    style={[styles.btn, styles.approve]}
                    onPress={() => openModal(item, 'approved')}
                  >
                    <Ionicons name="checkmark-outline" size={18} color="#fff" />
                    <Text style={styles.btnText}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.btn, styles.deny]}
                    onPress={() => openModal(item, 'denied')}
                  >
                    <Ionicons name="close-outline" size={18} color="#fff" />
                    <Text style={styles.btnText}>Deny</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          />
        )}

        {/* Decision Modal */}
        <Modal
          visible={modalVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setModalVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.modalOverlay}
          >
            <View style={styles.modalContainer}>
              <Text style={styles.modalTitle}>
                {decision === 'approved' ? 'Approve' : 'Deny'} Request
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Optional reason"
                placeholderTextColor="#888"
                value={reason}
                onChangeText={setReason}
                editable={!submitting}
                multiline
              />
              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setModalVisible(false)}
                  disabled={submitting}
                >
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={submitDecision}
                  disabled={submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.submitText}>
                      {decision === 'approved' ? 'Approve' : 'Deny'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </SafeAreaView>
    </AdminOnly>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F5F5F5' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorText: { color: '#EF4444', fontSize: 16, textAlign: 'center' },

  headerContainer: {
    backgroundColor: '#fff',
    padding: 16,
    borderBottomWidth: 1,
    borderColor: '#ddd',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111',
    marginBottom: 12,
  },
  searchInput: {
    backgroundColor: '#EFEFEF',
    borderRadius: 8,
    height: 40,
    paddingHorizontal: 12,
    fontSize: 16,
  },

  list: { padding: 16 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: '#666', fontSize: 16 },

  card: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  name: { fontSize: 18, fontWeight: '600', color: '#333' },
  shop: { fontSize: 14, color: '#666' },
  msg: { fontSize: 14, color: '#444', marginVertical: 8 },

  actions: { flexDirection: 'row', justifyContent: 'flex-end' },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 6,
    marginLeft: 8,
  },
  approve: { backgroundColor: '#34D399' },
  deny: { backgroundColor: '#F87171' },
  btnText: { color: '#fff', marginLeft: 6, fontWeight: '600' },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    width: '85%',
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 20,
  },
  modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 10,
    marginBottom: 16,
    fontSize: 16,
    backgroundColor: '#FFF',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cancelBtn: {
    flex: 1,
    padding: 12,
    alignItems: 'center',
  },
  cancelText: { fontSize: 16, color: '#555' },
  submitBtn: {
    flex: 1,
    backgroundColor: '#111',
    padding: 12,
    alignItems: 'center',
    borderRadius: 6,
    marginLeft: 8,
  },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
