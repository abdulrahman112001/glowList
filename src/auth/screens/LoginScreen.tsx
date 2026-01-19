// File: src/auth/screens/LoginScreen.tsx

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Pressable,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  withSpring,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

import { useAuth } from '../context/AuthContext';
import { AuthStackParamList } from '../../common/navigation/AuthNavigator';
import { FancyTextInput, FancyPasswordInput } from '../../common/components/FancyFields';
import CustomModal from '../../common/components/CustomModal';
import Loader from '../../common/components/Loader';

const glowlistLogo = require('../../../assets/glowlistLogo.png');
const INPUT_HEIGHT = 48;
const CREDENTIALS_KEY = 'auth_credentials';

export const LoginScreen: React.FC = () => {
  const navigation =
    useNavigation<NativeStackNavigationProp<AuthStackParamList, 'Login'>>();
  const { login, biometricLogin, loading: authLoading } = useAuth();

  const [identifier, setIdentifier] = useState(''); // email or username
  const [password, setPassword]     = useState('');
  const [loading, setLoading]       = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType]       = useState<'info' | 'error' | 'success'>('info');
  const [modalTitle, setModalTitle]     = useState('');
  const [modalMessage, setModalMessage] = useState<string | React.ReactElement>('');
  const [onConfirm, setOnConfirm]       = useState<() => void>(() => () => setModalVisible(false));

  // Show biometrics only if hardware + enrolled + saved creds
  const [canBio, setCanBio] = useState(false);
  useEffect(() => {
    (async () => {
      const hasHW    = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      const creds    = await SecureStore.getItemAsync(CREDENTIALS_KEY);
      setCanBio(hasHW && enrolled && !!creds);
    })();
  }, []);

  // Entrance animation
  const fadeVal = useSharedValue(0);
  const slideVal = useSharedValue(20);
  useEffect(() => {
    fadeVal.value  = withTiming(1, { duration: 600, easing: Easing.out(Easing.ease) });
    slideVal.value = withTiming(0, { duration: 600, easing: Easing.out(Easing.ease) });
  }, []);
  const formAnim = useAnimatedStyle(() => ({
    opacity: fadeVal.value,
    transform: [{ translateY: slideVal.value }],
  }));

  // Header arrow animation
  const arrowScale = useSharedValue(1);
  const arrowStyle = useAnimatedStyle(() => ({ transform: [{ scale: arrowScale.value }] }));
  const arrowPressIn  = () => (arrowScale.value = withSpring(0.95));
  const arrowPressOut = () => (arrowScale.value = withSpring(1));
  const arrowPress    = () => navigation.goBack();

  const showModal = (
    type: 'info' | 'error' | 'success',
    title: string,
    message: string | React.ReactElement,
    confirmAction?: () => void
  ) => {
    setModalType(type);
    setModalTitle(title);
    setModalMessage(message);
    setOnConfirm(() => confirmAction || (() => setModalVisible(false)));
    setModalVisible(true);
  };

  const doLogin = async () => {
    if (!identifier.trim() || !password) {
      showModal('error', 'Missing Fields', 'Please enter both email/username and password.');
      return;
    }

    // normalize email
    let id = identifier.trim();
    if (id.includes('@')) {
      id = id.toLowerCase();
    }

    setLoading(true);
    try {
      // pass remember = true to save creds for biometrics
      await login(id, password, true);
      // onSuccess → your AuthContext listener will navigate you
    } catch (err: any) {
      if (err.message === 'email_not_verified') {
        showModal('info', 'Almost there', 'Please check your inbox to verify your email.');
      } else {
        showModal('error', 'Login Error', 'Incorrect email/username or password.');
      }
    } finally {
      setLoading(false);
    }
  };

  const doBiometric = async () => {
    setLoading(true);
    try {
      await biometricLogin();
    } catch (err: any) {
      // map specific biometric errors
      const msg =
        err.message === 'biometric_not_available'
          ? 'Biometric authentication is not available.'
          : err.message === 'biometric_failed'
          ? 'Biometric authentication failed.'
          : err.message === 'no_saved_credentials'
          ? 'No saved credentials. Please log in with email/username and password first.'
          : 'Could not log in with biometrics.';
      showModal('error', 'Biometric Error', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          style={styles.arrowContainer}
          onPressIn={arrowPressIn}
          onPressOut={arrowPressOut}
          onPress={arrowPress}
        >
          <Animated.View style={arrowStyle}>
            <Ionicons name="chevron-back" size={24} color="#000" />
          </Animated.View>
        </Pressable>
        <Image source={glowlistLogo} style={styles.logo} />
      </View>

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View style={[styles.form, formAnim]}>
            <Text style={styles.title}>Welcome Back!</Text>

            <FancyTextInput
              value={identifier}
              onChangeText={setIdentifier}
              placeholder="Email or Username"
              placeholderTextColor="#666"
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <FancyPasswordInput
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor="#666"
            />

            <TouchableOpacity
              style={styles.ctaButton}
              onPress={doLogin}
              disabled={loading || authLoading}
            >
              {(loading || authLoading) ? (
                <Loader color="#fff" size={24} stroke={2} duration={600} />
              ) : (
                <Text style={styles.ctaText}>LOGIN</Text>
              )}
            </TouchableOpacity>

            {canBio && (
              <TouchableOpacity
                style={styles.bioButton}
                onPress={doBiometric}
                disabled={loading || authLoading}
              >
                <Ionicons name="finger-print" size={32} color="#000" />
                <Text style={styles.bioText}>Use Biometrics</Text>
              </TouchableOpacity>
            )}

            <View style={styles.switchRow}>
              <Text style={styles.switchText}>
                Don't have an account?{' '}
                <Text
                  style={styles.switchLink}
                  onPress={() => navigation.navigate('Register')}
                >
                  Register Now
                </Text>
              </Text>
            </View>
            <View style={styles.switchRow}>
              <Text
                style={styles.switchLink}
                onPress={() => navigation.navigate('ForgotPassword')}
              >
                Forgot Password?
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      <CustomModal
        visible={modalVisible}
        type={modalType}
        title={modalTitle}
        message={modalMessage}
        onClose={() => setModalVisible(false)}
        confirmText="OK"
        onConfirm={onConfirm}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  flexOne: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  arrowContainer: { marginRight: 8 },
  logo: { width: 100, height: 100, resizeMode: 'contain'},

  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  form: { width: '100%', maxWidth: 400 },
  title: {
    fontFamily: 'tt-reg',
    fontWeight: 700,
    fontSize: 32,
    color: '#000',
    marginBottom: 24,
    textAlign: 'left',
  },

  ctaButton: {
    backgroundColor: '#000',
    height: INPUT_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  ctaText: {
    fontFamily: 'urbanist-regular',
    fontWeight: 600,
    color: '#fff',
    fontSize: 16,
  },

  bioButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  bioText: {
    fontFamily: 'tt-reg',
    fontSize: 14,
    marginLeft: 8,
  },

  switchRow: { marginTop: 16, alignItems: 'center', width: '100%' },
  switchText: { fontSize: 14, color: '#000' ,fontFamily:'urbanist',},
  switchLink: { textDecorationLine: 'underline', fontWeight: '600' , fontFamily:'urbanist',},
});

export default LoginScreen;