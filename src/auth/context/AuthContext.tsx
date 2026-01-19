// File: src/auth/context/AuthContext.tsx

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
  useMemo,
  ReactNode,
} from 'react';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import crashlytics from '@react-native-firebase/crashlytics';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

import type { User, MerchantRequest } from '../../types';

export type AuthContextType = {
  user: User | null;
  loading: boolean;

  /**
   * @returns 'created' if brand-new account, 'resent' if existing-but-unverified
   * @throws Error('username_taken'), Error('email_taken')
   */
  register: (
    email: string,
    password: string,
    username: string,
    firstName: string,
    lastName: string,
    phoneNumber: string,
    birthday: string
  ) => Promise<'created' | 'resent'>;

  /**
   * @param usernameOrEmail  email or username
   * @param password
   * @param remember  if true and device supports biometrics, saves credentials
   * @throws Error('invalid_credentials'), Error('email_not_verified')
   */
  login: (
    usernameOrEmail: string,
    password: string,
    remember?: boolean
  ) => Promise<void>;

  /**
   * Sign in anonymously as a “guest” user.
   * Guests will have `user.role === 'guest'`.
   */
  loginAsGuest: () => Promise<void>;

  /**
   * Sign out (clears guest or registered session).
   */
  logout: () => Promise<void>;

  /**
   * Biometric auth → retrieves saved creds → signs in
   * @throws Error('biometric_not_available'), Error('biometric_failed'), Error('no_saved_credentials')
   */
  biometricLogin: () => Promise<void>;

  requestMerchantUpgrade: (
    data: Omit<MerchantRequest, 'userId' | 'status' | 'createdAt'>
  ) => Promise<void>;

  updateMerchantStatus: (
    uid: string,
    status: 'approved' | 'rejected'
  ) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | null>(null);
const CREDENTIALS_KEY = 'auth_credentials';

export const AuthProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const isRegistering = useRef(false);

  // 1) Auth listener (handles guest, unverified, registered)
  useEffect(() => {
    let mounted = true;
    const unsub = auth().onAuthStateChanged(async fbUser => {
      if (!mounted) return;
      if (isRegistering.current) return;

      setLoading(true);
      try {
        if (fbUser) {
          if (fbUser.isAnonymous) {
            // ─── GUEST FLOW ───
            crashlytics().setUserId(fbUser.uid);
            setUser(
              ({
                uid: fbUser.uid,
                role: 'guest',
                // other User fields omitted for guests
              } as unknown) as User
            );
          } else if (!fbUser.emailVerified) {
            // unverified email → force sign-out
            await auth().signOut();
            crashlytics().setUserId('');
            setUser(null);
          } else {
            // ─── REGISTERED USER FLOW ───
            crashlytics().setUserId(fbUser.uid);
            const snap = await firestore()
              .collection('users')
              .doc(fbUser.uid)
              .get();
            const data = snap.data();
            if (data) {
              setUser({
                ...(data as User),
                createdAt: data.createdAt?.toDate() ?? new Date(),
              });
            } else {
              setUser(null);
            }
          }
        } else {
          // signed-out
          setUser(null);
          crashlytics().setUserId('');
        }
      } catch (err) {
        crashlytics().recordError(err as Error);
      } finally {
        if (mounted) setLoading(false);
      }
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  // ─── Helpers for SecureStore ───────────────────────────────────
  const saveCredentials = async (email: string, password: string) => {
    try {
      await SecureStore.setItemAsync(
        CREDENTIALS_KEY,
        JSON.stringify({ email, password }),
        { keychainAccessible: SecureStore.WHEN_UNLOCKED }
      );
    } catch {
      /* ignore */
    }
  };
  const clearCredentials = async () => {
    try {
      await SecureStore.deleteItemAsync(CREDENTIALS_KEY);
    } catch {
      /* ignore */
    }
  };

  // 2) register()
  const register = useCallback(
    async (
      email: string,
      password: string,
      username: string,
      firstName: string,
      lastName: string,
      phoneNumber: string,
      birthday: string
    ): Promise<'created' | 'resent'> => {
      isRegistering.current = true;
      try {
        // a) Username unique?
        const nameQ = await firestore()
          .collection('users')
          .where('username', '==', username)
          .limit(1)
          .get();
        if (!nameQ.empty) throw new Error('username_taken');

        // b) Email exists?
        const methods = await auth().fetchSignInMethodsForEmail(email);
        if (methods.length > 0) {
          // attempt sign-in to check verification
          try {
            const signInRes = await auth().signInWithEmailAndPassword(
              email,
              password
            );
            if (signInRes.user.emailVerified) throw new Error('email_taken');
            await signInRes.user.sendEmailVerification();
            return 'resent';
          } catch {
            throw new Error('email_taken');
          }
        }

        // c) Create new
        const cred = await auth().createUserWithEmailAndPassword(
          email,
          password
        );
        await cred.user.sendEmailVerification();
        await firestore().collection('users').doc(cred.user.uid).set({
          uid: cred.user.uid,
          email,
          username,
          firstName,
          lastName,
          phoneNumber,
          birthday,
          role: 'user',
          merchantStatus: null,
          createdAt: firestore.FieldValue.serverTimestamp(),
        });
        return 'created';
      } finally {
        await auth().signOut().catch(() => {});
        isRegistering.current = false;
      }
    },
    []
  );

  // 3) login()
  const login = useCallback(
    async (usernameOrEmail: string, password: string, remember = false) => {
      try {
        let emailToUse = usernameOrEmail;
        if (!usernameOrEmail.includes('@')) {
          const snap = await firestore()
            .collection('users')
            .where('username', '==', usernameOrEmail)
            .limit(1)
            .get();
          if (snap.empty) throw new Error('invalid_credentials');
          emailToUse = snap.docs[0].data().email as string;
        }

        const cred = await auth().signInWithEmailAndPassword(
          emailToUse,
          password
        );
        if (!cred.user.emailVerified) {
          await auth().signOut();
          throw new Error('email_not_verified');
        }

        if (remember && (await LocalAuthentication.hasHardwareAsync())) {
          await saveCredentials(emailToUse, password);
        }
      } catch (err: any) {
        crashlytics().recordError(err as Error);
        if (err.message === 'email_not_verified') {
          throw new Error('email_not_verified');
        }
        throw new Error('invalid_credentials');
      }
    },
    []
  );

  // ─── NEW: guest login via Firebase anonymous auth ───────────────
  const loginAsGuest = useCallback(async () => {
    await auth().signInAnonymously();
  }, []);

  // 4) logout()
  const logout = useCallback(async () => {
    try {
      await auth().signOut();
      crashlytics().setUserId('');
      await clearCredentials();
    } catch (err) {
      crashlytics().recordError(err as Error);
    }
  }, []);

  // 5) biometricLogin()
  const biometricLogin = useCallback(async () => {
    const hasHW = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    if (!hasHW || !enrolled) throw new Error('biometric_not_available');

    const { success } = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Login with Biometrics',
      cancelLabel: 'Cancel',
    });
    if (!success) throw new Error('biometric_failed');

    const stored = await SecureStore.getItemAsync(CREDENTIALS_KEY);
    if (!stored) throw new Error('no_saved_credentials');

    const { email, password } = JSON.parse(stored);
    await auth().signInWithEmailAndPassword(email, password);
  }, []);

  // 6) Merchant methods (unchanged)
  const requestMerchantUpgrade = useCallback(
    async (
      data: Omit<MerchantRequest, 'userId' | 'status' | 'createdAt'>
    ) => {
      if (!user) throw new Error('Not authenticated');
      try {
        await firestore()
          .collection('merchantRequests')
          .doc(user.uid)
          .set({
            ...data,
            userId: user.uid,
            status: 'pending',
            createdAt: firestore.FieldValue.serverTimestamp(),
          });
      } catch (err) {
        crashlytics().recordError(err as Error);
        throw err;
      }
    },
    [user]
  );

  const updateMerchantStatus = useCallback(
    async (uid: string, status: 'approved' | 'rejected') => {
      try {
        const uRef = firestore().collection('users').doc(uid);
        const rRef = firestore()
          .collection('merchantRequests')
          .doc(uid);
        const batch = firestore().batch();
        batch.update(uRef, {
          role: status === 'approved' ? 'merchant' : 'user',
          merchantStatus: status,
        });
        batch.update(rRef, {
          status,
          reviewedAt: firestore.FieldValue.serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        crashlytics().recordError(err as Error);
        throw err;
      }
    },
    []
  );

  // ─── Context value ────────────────────────────────────────────
  const value = useMemo(
    () => ({
      user,
      loading,
      register,
      login,
      loginAsGuest,
      logout,
      biometricLogin,
      requestMerchantUpgrade,
      updateMerchantStatus,
    }),
    [
      user,
      loading,
      register,
      login,
      loginAsGuest,
      logout,
      biometricLogin,
      requestMerchantUpgrade,
      updateMerchantStatus,
    ]
  );

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
};

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}