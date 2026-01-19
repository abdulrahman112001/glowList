// File: src/auth/screens/ForgotPasswordScreen.tsx

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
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

import { FancyTextInput } from '../../common/components/FancyFields';
import { AuthStackParamList } from '../../common/navigation/AuthNavigator';

// --- Native Firebase imports ---
import auth from '@react-native-firebase/auth';
import crashlytics from '@react-native-firebase/crashlytics';

export const ForgotPasswordScreen: React.FC = () => {
  const navigation =
    useNavigation<NativeStackNavigationProp<AuthStackParamList, 'ForgotPassword'>>();

  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // fade/slide anim
  const fadeVal = useSharedValue(0);
  const slideVal = useSharedValue(20);

  useEffect(() => {
    fadeVal.value = withTiming(1, { duration: 600, easing: Easing.inOut(Easing.ease) });
    slideVal.value = withTiming(0, { duration: 600, easing: Easing.inOut(Easing.ease) });
  }, [fadeVal, slideVal]);

  const containerAnim = useAnimatedStyle(() => ({
    opacity: fadeVal.value,
    transform: [{ translateY: slideVal.value }],
  }));

  // Back arrow scale
  const arrowScale = useSharedValue(1);
  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: arrowScale.value }],
  }));
  const arrowPressIn = () => {
    arrowScale.value = withSpring(0.95);
  };
  const arrowPressOut = () => {
    arrowScale.value = withSpring(1);
  };
  const arrowPress = () => navigation.goBack();

  const handleSubmit = async () => {
    if (!email) {
      Alert.alert('Missing Email', 'Please provide your email address.');
      return;
    }

    try {
      setIsSubmitting(true);
      await auth().sendPasswordResetEmail(email.trim());
      crashlytics().log('Password reset email sent to ' + email.trim());
      Alert.alert(
        'Check your email',
        `If an account with ${email.trim()} exists, a reset link has been sent.`
      );
      navigation.goBack();
    } catch (error) {
      // Record error in Crashlytics
      crashlytics().recordError(error as Error);
      Alert.alert('Error', (error as any).message || 'Failed to send reset email');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.arrowContainer}>
          <TouchableOpacity
            onPressIn={arrowPressIn}
            onPressOut={arrowPressOut}
            onPress={arrowPress}
          >
            <Animated.View style={arrowStyle}>
              <Ionicons name="chevron-back" size={24} color="#000" />
            </Animated.View>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Animated.View style={[styles.container, containerAnim]}>
            <Text style={styles.title}>Reset Password</Text>
            <Text style={styles.subtitle}>Enter your email to receive a reset link</Text>

            <FancyTextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email"
              keyboardType="email-address"
            />

            <TouchableOpacity
              style={styles.resetButton}
              onPress={handleSubmit}
              disabled={isSubmitting}
            >
              <Text style={styles.resetButtonText}>
                {isSubmitting ? 'Sending...' : 'Send Reset Email'}
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#fff',
  },
  flexOne: { flex: 1 },
  arrowContainer: {
    position: 'absolute',
    top: 15,
    left: 20,
    zIndex: 99,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 50,
  },
  container: {
    width: '90%',
    maxWidth: 400,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    color: '#000',
    marginBottom: 12,
    textAlign: 'left',
    marginTop: 40,
  },
  subtitle: {
    fontSize: 14,
    color: '#000',
    marginBottom: 20,
  },
  resetButton: {
    backgroundColor: '#000',
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  resetButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    paddingHorizontal: 40,
  },
});
