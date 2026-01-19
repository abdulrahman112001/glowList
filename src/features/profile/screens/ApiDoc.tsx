/* ──────────────────────────────────────────────────────────────
 * ApiDoc.tsx – Merchant-facing API reference screen
 * Updated: 2025-06-24
 * ----------------------------------------------------------------
 * • Covers key retrieval/rotation, token capture, webhook confirm
 * • Documents error codes, rate-limit, and best practices
 * • Maintains original design, styles, and libraries
 * ---------------------------------------------------------------- */

import React, { ReactNode, useCallback } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  ToastAndroid,
  Alert,
  Share,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
  Edge,
} from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import BackButton from '../../../common/components/BackButton';
import { useNavigation } from '@react-navigation/native';

const API_BASE = 'https://api-dx77xghrpq-ew.a.run.app/v1';

/* ───────── helpers ─────────────────────────────────────────── */

interface SectionProps {
  title: string;
  children: ReactNode;
}
const Section: React.FC<SectionProps> = ({ title, children }) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {children}
  </View>
);

export default function ApiDoc() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  /* copy small snippets */
  const copyToClipboard = useCallback((text: string) => async () => {
    await Clipboard.setStringAsync(text);
    Platform.OS === 'android'
      ? ToastAndroid.show('Copied', ToastAndroid.SHORT)
      : Alert.alert('Copied to clipboard');
  }, []);

  /* share full markdown */
  const shareDocs = useCallback(async () => {
    const docsText = `
# Glowlist Merchant API

---

## 1 · Obtain / Rotate your **API Key**

**POST** \`${API_BASE}/merchant/login\`

| field    | req | notes                         |
|----------|-----|------------------------------|
| email    | ✓   | merchant account e-mail       |
| password | ✓   | Firebase credential          |
| action   | ✓   | \`1\` → get key • \`2\` → rotate |

**200 OK**

\`\`\`json
{ "apiKey": "<64-hex>", "message": "..." }
\`\`\`

\`\`\`js
// get current key
await fetch("${API_BASE}/merchant/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, password, action: 1 })
});
\`\`\`

---

## 2 · Capture the **token**

User lands on:

\`\`\`
https://your-site.com/checkout/complete?token=<uuid>
\`\`\`

\`\`\`js
const t = new URLSearchParams(location.search).get("token");
if (t) queueTokenForWebhook(t);
\`\`\`

---

## 3 · Confirm redemption (server-side)

**POST** \`${API_BASE}/redeem/online/webhook\`

\`\`\`json
{ "apiKey": "<64-hex>", "token": "<uuid>" }
\`\`\`

**Success**

\`\`\`json
{ "status": "ok" }
\`\`\`

---

## 4 · Error codes

| code | meaning                           |
|------|-----------------------------------|
| 400  | token expired / not online        |
| 401  | malformed \`apiKey\`              |
| 403  | wrong key for token               |
| 404  | token not found                   |
| 409  | token already redeemed            |
| 422  | bad JSON body                     |
| 429  | >60 webhook calls / min           |

---

## 5 · Best practices

* HTTPS only (TLS 1.2+).  
* Store the key **server-side** – never in JS bundles.  
* Rotate keys with \`action 2\` when staff change.  
* Single-use tokens (second hit ⇒ 409).  
* Tokens expire after 36 h.  
* Exponential back-off on ≥ 500 responses.  
* Alert on 4XX / 5XX spikes.
`.trim();

    try {
      await Share.share({ title: 'Glowlist API Docs', message: docsText });
    } catch (err: any) {
      Alert.alert('Share failed', err.message);
    }
  }, []);

  /* ───────── render ────────────────────────────────────────── */

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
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
      <ScrollView contentContainerStyle={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Text style={styles.title}>Glowlist API Docs</Text>

        {/* share button */}
        <TouchableOpacity style={styles.shareBtn} onPress={shareDocs}>
          <Ionicons name="share-social-outline" size={20} color="#fff" />
          <Text style={styles.shareBtnText}>Share Docs</Text>
        </TouchableOpacity>

        {/* 1 – key retrieval / rotation */}
        <Section title="1. Obtain or Rotate Your API Key">
          <Text style={styles.text}>
            Send a <Text style={styles.bold}>POST</Text> request to:
          </Text>
          <Text
            style={styles.codeInline}
            onLongPress={copyToClipboard(`POST ${API_BASE}/merchant/login`)}
          >
            POST {API_BASE}/merchant/login
          </Text>
          <Text style={styles.text}>• <Text style={styles.bold}>action 1</Text> to retrieve</Text>
          <Text style={styles.text}>• <Text style={styles.bold}>action 2</Text> to rotate</Text>
          <Text style={styles.text}>
            Response: <Text style={styles.codeInline}>{"{ apiKey, message }"}</Text>
          </Text>

          <Text style={styles.subHeading}>JavaScript</Text>
          <View style={styles.codeBlock}>
            <Text style={styles.codeText}>
{`fetch("${API_BASE}/merchant/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, password, action: 1 })
})
  .then(r => r.json())
  .then(d => console.log(d.apiKey));`}
            </Text>
          </View>
        </Section>

        {/* 2 – token capture */}
        <Section title="2. Capture the Token">
          <Text style={styles.text}>
            After checkout the user is redirected to your page with{' '}
            <Text style={styles.bold}>?token=&lt;uuid&gt;</Text>.
          </Text>
          <Text style={styles.codeInline}>
            https://your-site.com/thank-you?token=&lt;uuid&gt;
          </Text>
          <View style={styles.codeBlock}>
            <Text style={styles.codeText}>
{`const params = new URLSearchParams(window.location.search);
const token  = params.get("token");
if (token) navigator.clipboard.writeText(token);`}
            </Text>
          </View>
        </Section>

        {/* 3 – webhook confirm */}
        <Section title="3. Confirm Redemption">
          <Text style={styles.text}>From <Text style={styles.bold}>your server</Text>, POST:</Text>
          <Text
            style={styles.codeInline}
            onLongPress={copyToClipboard(`POST ${API_BASE}/redeem/online/webhook`)}
          >
            POST {API_BASE}/redeem/online/webhook
          </Text>
          <Text style={styles.text}>
            Body: <Text style={styles.codeInline}>{"{ apiKey, token }"}</Text>
          </Text>

          <Text style={styles.subHeading}>Node / fetch</Text>
          <View style={styles.codeBlock}>
            <Text style={styles.codeText}>
{`await fetch("${API_BASE}/redeem/online/webhook", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ apiKey, token })
});`}
            </Text>
          </View>
          <Text style={styles.text}>
            Success ⇒ <Text style={styles.codeInline}>{"{ status: \"ok\" }"}</Text>
          </Text>
        </Section>

        {/* 4 – errors */}
        <Section title="4. Error Codes">
          <View style={styles.list}>
            {[
              ['400', 'expired / not online'],
              ['401', 'malformed apiKey'],
              ['403', 'wrong key for token'],
              ['404', 'token not found'],
              ['409', 'already redeemed'],
              ['422', 'invalid JSON body'],
              ['429', 'max 60 webhook calls / min'],
            ].map(([c, m]) => (
              <Text key={c} style={styles.listItem}>
                • <Text style={styles.bold}>{c}</Text> – {m}
              </Text>
            ))}
          </View>
        </Section>

        {/* 5 – best practices */}
        <Section title="5. Best Practices">
          <View style={styles.list}>
            <Text style={styles.listItem}>
              • <Text style={styles.bold}>HTTPS:</Text> enforce TLS 1.2+
            </Text>
            <Text style={styles.listItem}>
              • <Text style={styles.bold}>Store key server-side</Text>
            </Text>
            <Text style={styles.listItem}>
              • <Text style={styles.bold}>Rotate</Text> with action 2
            </Text>
            <Text style={styles.listItem}>
              • <Text style={styles.bold}>Single-use token</Text> → 409
            </Text>
            <Text style={styles.listItem}>
              • <Text style={styles.bold}>36 h expiry</Text> → 400
            </Text>
            <Text style={styles.listItem}>
              • <Text style={styles.bold}>Exponential back-off</Text> on ≥ 500
            </Text>
            <Text style={styles.listItem}>
              • Alert on 4XX / 5XX spikes
            </Text>
          </View>
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

/* ───────── styles (unchanged) ─────────────────────────────── */

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  container: { padding: 16, paddingBottom: 32 },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#222',
    textAlign: 'center',
    marginBottom: 16,
  },
  shareBtn: {
    flexDirection: 'row',
    backgroundColor: '#000',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  shareBtnText: {
    color: '#fff',
    marginLeft: 8,
    fontSize: 16,
    fontWeight: '600',
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
    marginBottom: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 3 },
    }),
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 12,
    color: '#333',
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
    color: '#333',
    marginBottom: 8,
  },
  bold: { fontWeight: '600' },
  subHeading: {
    fontSize: 16,
    fontWeight: '500',
    marginTop: 12,
    marginBottom: 6,
    color: '#444',
  },
  codeInline: {
    fontFamily: Platform.select({ ios: 'Courier', android: 'monospace' }),
    backgroundColor: '#eef0f2',
    borderRadius: 4,
    padding: 4,
    fontSize: 13,
    marginVertical: 4,
  },
  codeBlock: {
    backgroundColor: '#f6f6f6',
    borderRadius: 6,
    padding: 8,
    marginVertical: 8,
  },
  codeText: {
    fontFamily: Platform.select({ ios: 'Courier', android: 'monospace' }),
    fontSize: 12,
    color: '#000',
  },
  list: { marginTop: 4 },
  listItem: {
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 4,
    color: '#333',
  },
});