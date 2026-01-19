import React from 'react';
import { SafeAreaView, ScrollView, Text, StyleSheet } from 'react-native';

const PrivacyPolicyScreen: React.FC = () => (
  <SafeAreaView style={styles.safe}>
    <ScrollView contentContainerStyle={styles.content}>
      {/* You can replace the Text below with a WebView to load a remote policy */}
      <Text style={styles.text}>
        {/* Paste your privacy policy here, or load with WebView */}
        Lorem ipsum dolor sit amet, consectetur adipiscing elit. …
      </Text>
    </ScrollView>
  </SafeAreaView>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  content: { padding: 16 },
  text: { fontSize: 14, lineHeight: 20, color: '#333' },
});

export default PrivacyPolicyScreen;
