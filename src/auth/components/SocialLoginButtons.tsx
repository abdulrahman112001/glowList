import React from 'react';
import { View, TouchableOpacity, Text, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

type SocialLoginButtonsProps = {
  onBiometricPress: () => void;
};

export const SocialLoginButtons: React.FC<SocialLoginButtonsProps> = ({ onBiometricPress }) => {
  const handleSocialLogin = (provider: string) => {
    Alert.alert('Coming Soon', `${provider} login will be implemented later`);
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={[styles.button, styles.facebook]}
        onPress={() => handleSocialLogin('Facebook')}
      >
        <Ionicons name="logo-facebook" size={20} color="white" />
        <Text style={styles.buttonText}>Continue with Facebook</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, styles.google]}
        onPress={() => handleSocialLogin('Google')}
      >
        <Ionicons name="logo-google" size={20} color="white" />
        <Text style={styles.buttonText}>Continue with Google</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, styles.apple]}
        onPress={() => handleSocialLogin('Apple')}
      >
        <Ionicons name="logo-apple" size={20} color="white" />
        <Text style={styles.buttonText}>Continue with Apple</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.button, styles.biometric]}
        onPress={onBiometricPress}
      >
        <Ionicons name="finger-print" size={20} color="white" />
        <Text style={styles.buttonText}>Use Biometrics</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 8,
  },
  buttonText: {
    color: 'white',
    marginLeft: 8,
    fontWeight: '600',
  },
  facebook: {
    backgroundColor: '#1877F2',
  },
  google: {
    backgroundColor: '#DB4437',
  },
  apple: {
    backgroundColor: '#000000',
  },
  biometric: {
    backgroundColor: '#3B82F6',
  },
});