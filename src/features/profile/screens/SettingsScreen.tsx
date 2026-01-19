// src/features/profile/screens/SettingsScreen.tsx
import React, { useState, useLayoutEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Alert,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import firestore from '@react-native-firebase/firestore';
import auth from '@react-native-firebase/auth';
import { useAuth } from '../../../auth/context/AuthContext';
import BackButton from '../../../common/components/BackButton';          // ← NEW

type RootStackParamList = { Settings: undefined }; // update if needed
type NavProp = NativeStackNavigationProp<RootStackParamList>;

const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<NavProp>();

  /* hide default header */
  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const [deleting, setDeleting] = useState(false);

  /* ---------- account deletion flow ---------- */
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

  /* ---------------- render ---------------- */
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      {/* header row */}
      <View style={[styles.headerRow, { paddingTop: insets.top }]}>
        <BackButton />
        <Text style={styles.title}>Settings</Text>
        {/* spacer keeps title centred */}
        <View style={{ width: 44 }} />
      </View>

      {/* main content */}
      <View style={styles.container}>
        <TouchableOpacity
          style={[styles.button, deleting && styles.buttonDisabled]}
          onPress={handleDeleteAccount}
          disabled={deleting}
        >
          {deleting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Delete My Account</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default SettingsScreen;

/* ------------------------------------------------------------------ */
/* Styles                                                              */
/* ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },

  /* header */
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 4,
    backgroundColor: '#fff',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 28,          // larger font
    fontWeight: '700',
    color: '#111',
  },

  /* body */
  container: { flex: 1, padding: 16, justifyContent: 'center' },

  /* delete button */
  button: {
    backgroundColor: '#D32F2F',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
