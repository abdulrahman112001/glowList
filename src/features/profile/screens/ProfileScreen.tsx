// File: src/features/profile/screens/ProfileScreen.tsx
/* ──────────────────────────────────────────────────────────────
 * ProfileScreen.tsx
 * – Adds NaN-proof savings + chevron cue
 * – Guest UX: hide real savings; show account prompt; remove Settings
 * ---------------------------------------------------------------- */

import React, {
  useCallback,
  useEffect,
  useState,
  ComponentProps,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  SafeAreaView,
  Edge,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import firestore from '@react-native-firebase/firestore';
import auth from '@react-native-firebase/auth';

import { useAuth } from '../../../auth/context/AuthContext';
import Loader from '../../../common/components/Loader';

/* ───────── helpers / types ─────────────────────────────────── */
type IoniconName = ComponentProps<typeof Ionicons>['name'];
type QuickAction = {
  label: string;
  icon: IoniconName;
  to?: string;
  action?: () => void;
};
const SAFE_EDGES: Edge[] = ['top', 'left', 'right', 'bottom'];

/* ───────── component ──────────────────────────────────────── */
const ProfileScreen: React.FC = () => {
  const { user, logout } = useAuth();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();

  const isGuest = auth().currentUser?.isAnonymous ?? false;

  /* ─── savings ------------------------------------------------------ */
  const [totalSaved, setTotalSaved] = useState(0);
  const [loadingSavings, setLoadingSavings] = useState(true);

  /* ─── delete account ------------------------------------------------ */
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user || isGuest) {
      setLoadingSavings(false);
      return;
    }
    (async () => {
      try {
        const snap = await firestore()
          .collection('redemptions')
          .where('userId', '==', user.uid)
          .where('confirmed', '==', true)
          .get();

        let sum = 0;
        snap.forEach((d) => {
          const data = d.data() as any;
          const op = Number(data.originalPrice) || 0;
          const fp = Number(data.finalPrice) || 0;
          const delta = op - fp;
          if (Number.isFinite(delta)) sum += delta;
        });
        if (!Number.isFinite(sum)) sum = 0;
        setTotalSaved(sum);
      } finally {
        setLoadingSavings(false);
      }
    })();
  }, [user, isGuest]);

  /* ─── merchant-status banner -------------------------------------- */
  const [merchantModalVisible, setMerchantModalVisible] = useState(false);
  const [merchantMessage, setMerchantMessage] = useState('');
  useEffect(() => {
    if (user && (user as any).merchantUpdate) {
      setMerchantMessage((user as any).merchantUpdate);
      setMerchantModalVisible(true);
    }
  }, [user]);

  /* ─── Become-Merchant form ---------------------------------------- */
  const [bmVisible, setBmVisible] = useState(false);
  const [bmName, setBmName] = useState('');
  const [bmBusinessName, setBmBusinessName] = useState('');
  const [bmMessage, setBmMessage] = useState('');
  const [bmSubmitting, setBmSubmitting] = useState(false);
  const [bmDisabled, setBmDisabled] = useState(false);

  /* pre-fill + duplicate check */
  useEffect(() => {
    if (!user || isGuest) return;

    setBmName(user.username || (user as any).displayName || '');
    if ((user as any).businessName) {
      setBmBusinessName((user as any).businessName);
    }

    (async () => {
      const pending = await firestore()
        .collection('merchantRequests')
        .where('userId', '==', user.uid)
        .where('status', '==', 'pending')
        .limit(1)
        .get();
      setBmDisabled(!pending.empty);
    })();
  }, [user, isGuest]);

  const handleSubmitMerchant = useCallback(async () => {
    if (!bmName.trim() || !bmBusinessName.trim()) {
      Alert.alert('Validation', 'Name and business name are required.');
      return;
    }
    setBmSubmitting(true);
    try {
      await firestore().collection('merchantRequests').add({
        userId: user!.uid,
        name: bmName.trim(),
        businessName: bmBusinessName.trim(),
        shopName: bmBusinessName.trim(), // legacy
        message: bmMessage.trim() || null,
        status: 'pending',
        createdAt: firestore.FieldValue.serverTimestamp(),
      });
      await firestore()
        .collection('users')
        .doc(user!.uid)
        .set({ businessName: bmBusinessName.trim() }, { merge: true });

      Alert.alert(
        'Submitted',
        'Your request is pending approval. We’ll notify you once reviewed.',
      );
      setBmVisible(false);
      setBmName('');
      setBmBusinessName('');
      setBmMessage('');
      setBmDisabled(true);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not submit request.');
    } finally {
      setBmSubmitting(false);
    }
  }, [bmName, bmBusinessName, bmMessage, user]);

  /* actions */
  const handleLogout = async () => {
    try {
      await logout();
    } catch (e: any) {
      Alert.alert('Logout Error', e.message || 'Failed to log out.');
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account?',
      'This will remove your account and anonymize your past reviews. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              const uid = user!.uid;

              /* 1️⃣ Anonymize reviews */
              const reviewsSnap = await firestore()
                .collection('reviews')
                .where('userId', '==', uid)
                .get();

              const batch = firestore().batch();
              reviewsSnap.forEach(r =>
                batch.update(r.ref, {
                  userId: null,
                  authorName: 'Anonymous',
                })
              );
              await batch.commit();

              /* 2️⃣ Delete user profile */
              await firestore().collection('users').doc(uid).delete();

              /* 3️⃣ Delete Auth account */
              await auth().currentUser?.delete();

              /* 4️⃣ Finish logout */
              await logout();
            } catch (err: any) {
              Alert.alert('Error', err.message || 'Could not delete account');
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  /* ─── quick-actions (guest vs. signed-in) -------------------------- */
  const quickActions: QuickAction[] = isGuest
    ? [
        { label: 'Wishlist', icon: 'heart-outline', to: 'Wishlist' },
        { label: 'Support',  icon: 'help-circle-outline', to: 'Support' },
        { label: 'Login',   icon: 'log-out-outline', action: handleLogout },
      ]
    : [
        { label: 'Wishlist', icon: 'heart-outline', to: 'Wishlist' },
        { label: 'Support',  icon: 'help-circle-outline', to: 'Support' },
        { label: 'Delete Account', icon: 'trash-outline', action: handleDeleteAccount },
        { label: 'Logout',   icon: 'log-out-outline',     action: handleLogout },
      ];

  /* ─── render ------------------------------------------------------- */
  const displaySaved = Number.isFinite(totalSaved) ? totalSaved : 0;

  return (
    <SafeAreaView style={styles.safe} edges={SAFE_EDGES}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: 16,
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 16,
          alignItems: 'center',
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* header */}
        <View style={styles.headerRow}>
          <Text style={styles.headerTitle}>My Profile</Text>
        </View>

        {/* savings */}
        {isGuest ? (
          <View style={styles.savingsCardGuest}>
            <View style={styles.savingsTopRow}>
              <View style={styles.savingsIcon}>
                <Ionicons name="wallet-outline" size={18} color="#111827" />
              </View>
              <Text style={styles.savingsLabel}>Total savings</Text>
            </View>
            <Text style={styles.savingsGuestText}>
              Account needed to redeem and view savings.
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.savingsCard}
            onPress={() => navigation.navigate('TransactionHistory')}
            disabled={loadingSavings}
          >
            <View style={styles.savingsTopRow}>
              <View style={styles.savingsIcon}>
                <Ionicons name="wallet-outline" size={18} color="#111827" />
              </View>
              <Text style={styles.savingsLabel}>Total savings</Text>
            </View>

            {loadingSavings ? (
              <Loader color="#000" size={24} stroke={2} duration={600} />
            ) : (
              <Text style={styles.savingsAmount}>EGP {displaySaved.toFixed(2)}</Text>
            )}
          </TouchableOpacity>
        )}

        {/* greeting */}
        {!isGuest && (
          <Text style={styles.helloText}>Hello, {user?.username}</Text>
        )}

        {/* Become-Merchant button */}
        {!isGuest && user?.role === 'user' && (
          <TouchableOpacity
            style={[
              styles.becomeMerchantButton,
              (bmSubmitting || bmDisabled) && { opacity: 0.4 },
            ]}
            onPress={() => setBmVisible(true)}
            disabled={bmSubmitting || bmDisabled}
          >
            <Ionicons
              name="briefcase-outline"
              size={20}
              color="#fff"
              style={{ marginRight: 8 }}
            />
            <Text style={styles.becomeMerchantButtonText}>
              Join as a Business
            </Text>
          </TouchableOpacity>
        )}

        {/* quick-links grid */}
        <View style={styles.iconGrid}>
          {quickActions.map(({ label, icon, to, action }) => (
            <TouchableOpacity
              key={label}
              style={styles.iconButton}
              onPress={action ?? (() => navigation.navigate(to!))}
              disabled={label === 'Delete Account' && deleting}
            >
              <View style={[
                styles.circleIcon,
                label === 'Delete Account' && deleting && styles.circleIconDisabled
              ]}>
                {label === 'Delete Account' && deleting ? (
                  <ActivityIndicator size="small" color="#D32F2F" />
                ) : (
                  <Ionicons name={icon} size={24} />
                )}
              </View>
              <Text style={styles.iconLabel}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* merchant-update banner */}
      <Modal visible={merchantModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.bannerContainer}>
            <Text style={styles.modalText}>{merchantMessage}</Text>
            <TouchableOpacity
              style={styles.bannerButton}
              onPress={() => setMerchantModalVisible(false)}
            >
              <Text style={styles.bannerButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Become-Merchant form */}
      <Modal
        visible={bmVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setBmVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={styles.formContainer}>
            <Text style={styles.modalTitle}>Become a Merchant</Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 16 }}
            >
              <Text style={styles.label}>Your Name</Text>
              <TextInput
                style={styles.input}
                value={bmName}
                onChangeText={setBmName}
                placeholder="Enter your name"
                editable={!bmSubmitting}
              />
              <Text style={styles.label}>Business Name</Text>
              <TextInput
                style={styles.input}
                value={bmBusinessName}
                onChangeText={setBmBusinessName}
                placeholder="Name of the business"
                editable={!bmSubmitting}
              />
              <Text style={styles.label}>Message (optional)</Text>
              <TextInput
                style={[styles.input, { height: 80 }]}
                value={bmMessage}
                onChangeText={setBmMessage}
                placeholder="Tell us about your business"
                multiline
                editable={!bmSubmitting}
              />
            </ScrollView>
            <View style={styles.formButtonsRow}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setBmVisible(false)}
                disabled={bmSubmitting}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.submitButton}
                onPress={handleSubmitMerchant}
                disabled={bmSubmitting}
              >
                {bmSubmitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitButtonText}>Submit</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

export default ProfileScreen;

/* ───────── styles ─────────────────────────────────────────── */
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },

  headerRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  headerTitle: { fontSize: 20, fontWeight: '600', color: '#1F2937' },

  savingsContainer: {
    width: '100%',
    backgroundColor: '#F3F4F6',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
    alignItems: 'center',
  },
  /* New savings card styles (matches provided image) */
  savingsCard: {
    width: '100%',
    backgroundColor: '#F3F4F6',
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginBottom: 16,
    alignItems: 'flex-start',
  },
  savingsCardGuest: {
    width: '100%',
    backgroundColor: '#F3F4F6',
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginBottom: 16,
    alignItems: 'flex-start',
  },
  savingsTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  savingsIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 1,
  },
  savingsAmount: {
    fontSize: 32,
    fontWeight: '700',
    color: '#111827',
    marginTop: 6,
  },
  savingsGuestText: {
    fontSize: 14,
    color: '#6B7280',
  },
  savingsLabel: { fontSize: 14, color: '#6B7280', marginBottom: 4 },

  savingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chevron: {
    fontSize: 18,
    marginLeft: 5,
    color: '#111827',
  },
  savingsValue: { fontSize: 20, fontWeight: 'bold', color: '#111827' },

  helloText: {
    fontSize: 18,
    fontWeight: '400',
    marginBottom: 16,
    color: '#111827',
  },

  becomeMerchantButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginBottom: 24,
  },
  becomeMerchantButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },

  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  iconButton: {
    width: '30%',
    margin: '1.5%',
    alignItems: 'center',
  },
  circleIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  circleIconDisabled: {
    opacity: 0.6,
  },
  iconLabel: { fontSize: 12, color: '#111827', textAlign: 'center' },

  /* overlay */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  /* banner modal */
  bannerContainer: {
    width: '90%',
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
  },
  modalText: {
    fontSize: 16,
    color: '#000',
    textAlign: 'center',
    marginBottom: 16,
  },
  bannerButton: {
    backgroundColor: '#111827',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
  },
  bannerButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },

  /* form modal */
  formContainer: {
    width: '90%',
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 12,
  },
  label: { fontSize: 14, color: '#333', marginBottom: 4, fontWeight: '500' },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 6,
    padding: 8,
    marginBottom: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  formButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  cancelButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginRight: 8,
  },
  cancelButtonText: { fontSize: 16, color: '#555' },
  submitButton: {
    backgroundColor: '#111827',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 6,
  },
  submitButtonText: { color: '#fff', fontSize: 16 },
});