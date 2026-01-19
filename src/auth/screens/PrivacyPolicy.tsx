// src/features/profile/screens/PrivacyPolicy.tsx

import React from 'react';
import BackButton from '../../common/components/BackButton';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  Linking,
  GestureResponderEvent,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
  Edge,
} from 'react-native-safe-area-context';
import { TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';

const openURL = (url: string) => (e: GestureResponderEvent) => {
  Linking.canOpenURL(url).then((supported) => {
    if (supported) {
      Linking.openURL(url);
    } else {
      console.warn(`Don't know how to open URI: ${url}`);
    }
  });
};

const PrivacyPolicy: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View
        style={{

          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 44,
        }}
      >
        <BackButton />
      </View>
      <ScrollView
        contentContainerStyle={[
          styles.container,
         
        ]}
      >
      <Text style={styles.h1}>Privacy Policy</Text>
      <Text style={styles.paragraph}>Last updated: May 21, 2025</Text>

      <Text style={styles.paragraph}>
        This Privacy Policy describes our policies and procedures on the collection, use, and disclosure of your information when you use the Service. By creating an account, you agree to our Terms & Conditions and this Privacy Policy in accordance with Egyptian data protection laws (including Law No. 151/2020).
      </Text>

      <Text style={styles.h2}>1. Interpretation and Definitions</Text>
      <Text style={styles.h3}>1.1 Interpretation</Text>
      <Text style={styles.paragraph}>
        Words with initial capitals are defined below. Definitions apply equally in singular and plural.
      </Text>
      <Text style={styles.h3}>1.2 Definitions</Text>
      <Text style={styles.paragraph}>For this Privacy Policy:</Text>
      {[
        ['Account', 'a unique account created for you to access our Service.'],
        ['Application', 'Glow List, the software provided by the Company.'],
        ['Company', 'Glow List GEEX Technology Solutions LLC, Dokki, Cairo, Egypt.'],
        ['Country', 'Egypt'],
        ['Device', 'any device that can access the Service (e.g. phone, tablet).'],
        ['Merchant', 'a business user who can add products, articles, and redeem promotions.'],
        ['Personal Data', 'any information relating to an identifiable individual.'],
        ['Service', 'the Application and related services provided by Glow List.'],
        ['Service Provider', 'third parties (e.g. Firebase) processing data on our behalf.'],
        ['Usage Data', 'data generated automatically by use of the Service (e.g. click events, OS).'],
        ['User', 'an individual accessing the Service to find and redeem promotions.'],
      ].map(([term, def]) => (
        <View key={term} style={styles.listItem}>
          <Text style={styles.listBullet}>{'\u2022'}</Text>
          <Text style={styles.listText}>
            <Text style={styles.bold}>{term}</Text> – {def}
          </Text>
        </View>
      ))}

      <Text style={styles.h2}>2. Collecting and Using Your Personal Data</Text>

      <Text style={styles.h3}>2.1 Personal Data We Collect</Text>
      <Text style={styles.paragraph}>
        When you register for an Account we collect:
      </Text>
      {[
        'First name and Last name',
        'Phone number (Egyptian)*',
        'Date of Birth (DOB)',
        'Username',
        'Email address',
        'Password',
      ].map(item => (
        <View key={item} style={styles.listItem}>
          <Text style={styles.listBullet}>{'\u2022'}</Text>
          <Text style={styles.listText}>{item}</Text>
        </View>
      ))}
      <Text style={styles.paragraph}>
        *We use your phone number to send security alerts, and may contact you by SMS or phone call in the event of a data breach.
      </Text>
      <Text style={styles.paragraph}>
        Users may also submit text reviews. Merchants may upload images/videos of their products or articles.
      </Text>

      <Text style={styles.h3}>2.2 Usage Data</Text>
      <Text style={styles.paragraph}>
        We collect Usage Data automatically (device OS, click events, timestamps, IP address via Firebase logs, etc.).
      </Text>

      <Text style={styles.h3}>2.3 Device Permissions</Text>
      <Text style={styles.paragraph}>
        <Text style={styles.bold}>Merchants:</Text> Camera & Gallery access to upload product/article media and scan user QR codes.
      </Text>
      <Text style={styles.paragraph}>
        <Text style={styles.bold}>Users:</Text> No camera required for core consumer flows (users generate QR codes only).
      </Text>
      <Text style={styles.paragraph}>
        <Text style={styles.bold}>Location:</Text> When you tap “View in Maps” on a product, we briefly access your location to open your native Maps app with directions for in-store redemption.
      </Text>

      <Text style={styles.h3}>2.4 Automated Decisions</Text>
      <Text style={styles.paragraph}>
        We do not use your data for profiling or any automated decision-making.
      </Text>

      <Text style={styles.h3}>2.5 Lawful Basis & User Rights</Text>
      <Text style={styles.paragraph}>
        We process your Personal Data (including phone number) based on your explicit consent under Egyptian PDPL Article 6. You may request access, correction, or deletion of your data by emailing our Data Protection Officer at{' '}
        <Text style={styles.link} onPress={openURL('mailto:support@glow-list.com')}>
          support@glow-list.com
        </Text>
        . We will comply within 30 days.
      </Text>

      <Text style={styles.h3}>2.6 Account Deletion & UGC</Text>
      <Text style={styles.paragraph}>
        When you delete your account, we will anonymize any reviews you submitted by removing your personal identifiers and replacing your name with “Anonymous” within 30 days.
      </Text>

      <Text style={styles.h2}>3. How We Use Your Data</Text>
      {[
        ['To provide & maintain the Service', 'account management, promotion redemptions.'],
        ['To contact You', 'by email, SMS, or phone call for support, security updates, or in the event of a data breach.'],
        ['For analytics', 'to improve functionality and user experience via our in-app analytics (e.g., button presses, redemption events).'],
        ['To enable Merchant flows', 'posting products, articles, managing promotions.'],
        ['To facilitate transactions', 'recording online/in-store redemptions.'],
        ['For business transfers', 'merger, sale, or reorganization (if it occurs).'],
        ['For other legitimate purposes', 'data analysis, trends, marketing improvements.'],
      ].map(([title, desc]) => (
        <View key={title} style={styles.listItem}>
          <Text style={styles.listBullet}>{'\u2022'}</Text>
          <Text style={styles.listText}>
            <Text style={styles.bold}>{title}:</Text> {desc}
          </Text>
        </View>
      ))}

      <Text style={styles.h2}>4. Retention of Your Personal Data</Text>
      <Text style={styles.paragraph}>
        We retain your Personal Data for up to two years after your last activity, unless a longer period is required by law.
      </Text>

      <Text style={styles.h2}>5. Data Transfers</Text>
      <Text style={styles.paragraph}>Your data is stored and processed on:</Text>
      {[
        ['Firestore database', 'Dammam, Saudi Arabia'],
        ['Cloud Storage bucket', 'Belgium'],
      ].map(([service, location]) => (
        <View key={service} style={styles.listItem}>
          <Text style={styles.listBullet}>{'\u2022'}</Text>
          <Text style={styles.listText}>
            <Text style={styles.bold}>{service}:</Text> {location}
          </Text>
        </View>
      ))}
      <Text style={styles.paragraph}>
        By using the Service, you consent to these cross-border transfers. We have implemented standard contractual clauses and other safeguards to ensure an adequate level of protection in compliance with PDPL Articles 30–31.
      </Text>

      <Text style={styles.h2}>6. Security of Your Personal Data</Text>
      <Text style={styles.paragraph}>
        We use Firebase Auth (secured by Google) to store passwords and follow industry-standard security practices, including encryption in transit and at rest.
      </Text>

      <Text style={styles.h2}>7. Children’s Privacy</Text>
      <Text style={styles.paragraph}>
        We do not knowingly collect data from children under 13. If discovered, we will delete it.
      </Text>
      <Text style={styles.h3}>7.1 Breach Notification</Text>
      <Text style={styles.paragraph}>
        In the unlikely event of a data breach, we will notify the Personal Data Protection Center and affected users within 240 hours, detailing the nature of the breach and our remedial measures. We may also contact you directly via SMS or phone call if your phone number is affected.
      </Text>

      <Text style={styles.h2}>8. Your Rights</Text>
      <Text style={styles.paragraph}>
        You may request access, correction, or deletion of your data by emailing{' '}
        <Text style={styles.link} onPress={openURL('mailto:support@glow-list.com')}>
          support@glow-list.com
        </Text>
        {' '}or{' '}
        <Text style={styles.link} onPress={openURL('mailto:admin@glow-list.com')}>
          admin@glow-list.com
        </Text>
        . We will respond within 30 days.
      </Text>

      <Text style={styles.h2}>9. Changes to This Privacy Policy</Text>
      <Text style={styles.paragraph}>
        We will notify you of material changes via email or in-app notification.
      </Text>

      <Text style={styles.h2}>10. Contact Us</Text>
      <Text style={styles.paragraph}>
        If you have any questions, email us at{' '}
        <Text style={styles.link} onPress={openURL('mailto:admin@glow-list.com')}>
          admin@glow-list.com
        </Text>
        {' '}or our DPO at{' '}
        <Text style={styles.link} onPress={openURL('mailto:support@glow-list.com')}>
          support@glow-list.com
        </Text>
        .
      </Text>
      </ScrollView>
    </SafeAreaView>
  );
};
export default PrivacyPolicy;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  container: { padding: 20 },
  h1: { fontSize: 28, fontFamily: 'tt-xbold', color: '#000', marginBottom: 10 },
  h2: { fontSize: 22, fontFamily: 'tt-xbold', color: '#000', marginTop: 20, marginBottom: 6 },
  h3: { fontSize: 18, fontFamily: 'tt-bold', color: '#000', marginTop: 16, marginBottom: 4 },
  paragraph: { fontSize: 14, fontFamily: 'tt-reg', color: '#000', marginBottom: 10, lineHeight: 20 },
  listItem: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 6, paddingLeft: 10 },
  listBullet: { fontSize: 14, lineHeight: 20, color: '#000', marginRight: 6 },
  listText: { flex: 1, fontSize: 14, fontFamily: 'tt-reg', color: '#000', lineHeight: 20 },
  bold: { fontFamily: 'tt-xbold', color: '#000' },
  link: { fontFamily: 'tt-reg', textDecorationLine: 'underline', color: '#000' },
  closeText: {
    fontSize: 16,
    fontFamily: 'tt-bold',
    color: '#000',
  },
});
