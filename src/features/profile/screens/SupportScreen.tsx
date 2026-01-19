import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Pressable,
  Platform,
  Dimensions,
  Alert,
  Linking,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import BackButton from '../../../common/components/BackButton';
import type { RootStackParamList } from '../../../common/navigation/MainNavigator';

const SUPPORT_EMAIL = 'admin@glow-list.com';
const CARD_MAX_WIDTH = 400;
const { width: SCREEN_WIDTH } = Dimensions.get('window');

// navigation prop tied to your root stack
type SupportNavProp = NativeStackNavigationProp<RootStackParamList, 'Support'>;

const SupportScreen: React.FC = () => {
  const navigation = useNavigation<SupportNavProp>();
  const insets = useSafeAreaInsets();

  const handleEmailPress = () => Linking.openURL(`mailto:${SUPPORT_EMAIL}`);
  const handleCopyPress = async () => {
    await Clipboard.setStringAsync(SUPPORT_EMAIL);
    Alert.alert('Copied', 'Email address copied to clipboard');
  };

  return (
    <>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={[styles.headerRow, { paddingTop: insets.top }]}>
          <BackButton />
          <Text style={styles.headerTitle}>Support</Text>
          <View style={{ width: 44 }} />
        </View>

        {/* Card */}
        <View style={styles.container}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Glow List Support</Text>
            <Text style={styles.message}>Need help? Send us an email at:</Text>

            <Pressable
              onPress={handleEmailPress}
              android_ripple={{ color: '#00000020' }}
              style={({ pressed }) => [styles.linkContainer, pressed && styles.pressed]}
              hitSlop={8}
            >       
              <Text style={styles.linkText}>{SUPPORT_EMAIL}</Text>
            </Pressable>

            <View style={styles.buttonRow}>
              <Pressable
                onPress={handleEmailPress}
                android_ripple={{ color: '#00000020' }}
                style={({ pressed }) => [styles.primaryButton, pressed && styles.buttonPressed]}
                hitSlop={8}
              >
                <Text style={styles.primaryButtonText}>Send Email</Text>
              </Pressable>
              <Pressable
                onPress={handleCopyPress}
                android_ripple={{ color: '#00000020' }}
                style={({ pressed }) => [styles.secondaryButton, pressed && styles.buttonPressed]}
                hitSlop={8}
              >
                <Text style={styles.secondaryButtonText}>Copy</Text>
              </Pressable>
            </View>

            <View style={styles.linkSection}>
              <Pressable
                onPress={() => navigation.navigate('PrivacyPolicy')}
                style={({ pressed }) => [styles.outlineButton, pressed && styles.buttonPressed]}
                hitSlop={8}
              >
                <Text style={styles.outlineButtonText}>Privacy Policy</Text>
              </Pressable>
              {/* <Pressable
                onPress={() => navigation.navigate('MerchantRequest')}
                style={({ pressed }) => [styles.outlineButton, pressed && styles.buttonPressed]}
                hitSlop={8}
              >
                <Text style={styles.outlineButtonText}>For Merchants</Text>
              </Pressable> */}
            </View>
          </View>
        </View>
      </SafeAreaView>
    </>
  );
};

export default SupportScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },

  /* header */
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 4,
    backgroundColor: '#fff',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '700',
    color: '#000',
  },

  /* card area */
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: SCREEN_WIDTH - 32,
    maxWidth: CARD_MAX_WIDTH,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    borderWidth: 1,
    borderColor: '#000',
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: { elevation: 3 },
    }),
  },
  cardTitle: { fontSize: 26, fontWeight: '700', color: '#000', marginBottom: 8 },

  message: { fontSize: 16, color: '#333', textAlign: 'center', marginBottom: 16 },
  linkContainer: { marginBottom: 20 },
  linkText: { fontSize: 18, color: '#000', textDecorationLine: 'underline' },

  buttonRow: { flexDirection: 'row', marginBottom: 24 },
  primaryButton: {
    backgroundColor: '#000',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 6,
    marginRight: 12,
  },
  primaryButtonText: { fontSize: 16, fontWeight: '600', color: '#fff' },
  secondaryButton: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#000',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 6,
  },
  secondaryButtonText: { fontSize: 16, fontWeight: '600', color: '#000' },

  linkSection: { width: '100%' },
  outlineButton: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#000',
    paddingVertical: 12,
    borderRadius: 6,
    marginBottom: 12,
    alignItems: 'center',
  },
  outlineButtonText: { fontSize: 16, fontWeight: '600', color: '#000' },

  buttonPressed: { transform: [{ scale: 0.97 }] },
  pressed:       { opacity: 0.7 },
});