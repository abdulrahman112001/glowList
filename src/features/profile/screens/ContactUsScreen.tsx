import React from 'react';
import { SafeAreaView, View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';

const SUPPORT_EMAIL = 'support@yourapp.com';

const ContactUsScreen: React.FC = () => {
  const handleEmail = () => {
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=App%20Support`);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.content}>
        <Text style={styles.heading}>Need help?</Text>
        <Text style={styles.text}>
          You can reach our support team at:
        </Text>
        <TouchableOpacity onPress={handleEmail}>
          <Text style={styles.email}>{SUPPORT_EMAIL}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 16, alignItems: 'center' },
  heading: { fontSize: 18, fontWeight: '600', marginBottom: 12 },
  text: { fontSize: 14, color: '#555', textAlign: 'center' },
  email: { fontSize: 16, color: '#0066CC', marginTop: 8 },
});

export default ContactUsScreen;
