/* ──────────────────────────────────────────────────────────────
 * RedeemOnlineScreen.tsx · Online redemption flow
 * – FIX: uses new single-payload createRedemption()
 * – Auto-redirects to Cloud Run URL after copying token
 * – BLOCKS guests with the same GuestLoginGuard
 * ---------------------------------------------------------------- */

import React, { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Dimensions,
  Alert,
  Image,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BackButton from '../../../common/components/BackButton';
import firestore from '@react-native-firebase/firestore';
import auth from '@react-native-firebase/auth';
import { useRoute, useNavigation } from '@react-navigation/native';
import {
  createRedemption,
  BASE as API_BASE,
} from '../../../services/redeemAPI';
import { GuestLoginGuard } from '../../../common/navigation/MainNavigator';

const { width } = Dimensions.get('window');

const RedeemOnlineScreen: React.FC = () => {
  // ── Block guests ────────────────────────────────────────────
  const isGuest = auth().currentUser?.isAnonymous ?? false;
  if (isGuest) {
    return <GuestLoginGuard />;
  }

  const navigation = useNavigation<any>();

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const insets = useSafeAreaInsets();

  const { productId, promoCode } = useRoute<any>().params as {
    productId: string;
    promoCode?: string;
  };

  /* ── state ─────────────────────────────────────────────── */

  const [product, setProduct] = useState<{
    name: string;
    price: number;
    productImageUrl?: string;
  } | null>(null);
  const [originalPrice, setOriginalPrice] = useState(0);
  const [discountPct, setDiscountPct] = useState(0);
  const [finalPrice, setFinalPrice] = useState(0);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const productFade = useRef(new Animated.Value(0)).current;

  /* ── fetch product & promo ─────────────────────────────── */

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const snap = await firestore()
          .collection('products')
          .doc(productId)
          .get();
        if (!snap.exists) throw new Error('Product not found');
        const data = snap.data()!;
        const priceNum = Number(data.price);
        if (!priceNum || priceNum <= 0) {
          throw new Error('Invalid product price');
        }

        let pct = 0;
        if (promoCode) {
          const promos = await firestore()
            .collection('promoCodes')
            .where('slug', '==', promoCode)
            .limit(1)
            .get();

          if (!promos.empty) {
            const promoData = promos.docs[0].data();
            const rawPct = promoData.discountPercentage;
            pct = typeof rawPct === 'number' ? rawPct : 0;
            /*pct = promos.docs[0].data().discountPercentage ?? 0;*/
          } else {
            Alert.alert('Promo invalid', 'No discount applied.');
          }
        }

        if (mounted) {
          setProduct({ name: data.name, price: priceNum, productImageUrl: data.productImageUrl });
          setOriginalPrice(priceNum);
          setDiscountPct(pct);
          setFinalPrice(+((priceNum * (1 - pct / 100)).toFixed(2)));
        }
      } catch (e: any) {
        Alert.alert('Error', e.message);
        navigation.goBack();
      } finally {
        mounted && setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [productId, promoCode, navigation]);

  /* ── fade-in animation ─────────────────────────────────── */

  useEffect(() => {
    if (!loading && product) {
      Animated.timing(productFade, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }).start();
    }
  }, [loading, product]);

  /* ── redeem action ─────────────────────────────────────── */

  const onRedeem = useCallback(async () => {
  if (!product) return;
  setProcessing(true);
  try {
    const token = await createRedemption({
      productId,
      promoCode: promoCode ?? null,
      redemptionType: 'online',
    });

    if (promoCode) {
      await Clipboard.setStringAsync(promoCode);

      // ✅ Alert with OK button that triggers redirect
      Alert.alert(

        'Copied',
        `Promo code "${promoCode}" copied${
          discountPct > 0 ? ` — ${discountPct}% OFF` : ''
        }. Please paste it on our partner's website at checkout.`,
        [
          {
            text: 'OK',
            onPress: () => {
              const url = `${API_BASE}/redeem/online/${encodeURIComponent(token)}`;
              Linking.openURL(url).catch((err) => {
                Alert.alert('Unable to open URL', err.message);
              });
            },
          },
        ]
      );
    } else {
      // fallback: redirect immediately if no promoCode
      const url = `${API_BASE}/redeem/online/${encodeURIComponent(token)}`;
      Linking.openURL(url).catch((err) => {
        Alert.alert('Unable to open URL', err.message);
      });
    }
  } catch (e: any) {
    Alert.alert('Error', e.message);
  } finally {
    setProcessing(false);
  }
}, [product, productId, promoCode]);
  /*
  const onRedeem = useCallback(async () => {
    if (!product) return;
    setProcessing(true);
    try {
      const token = await createRedemption({
        productId,
        promoCode: promoCode ?? null,
        redemptionType: 'online',
      });

      // Copy for merchant fallback
      //await Clipboard.setStringAsync(token);
       // Copy promoCode instead of token
       if (promoCode) {
        await Clipboard.setStringAsync(promoCode);
        Alert.alert('Copied', `Promo code "${promoCode}" copied to clipboard.`);
      }

      // Immediate redirect – Cloud Run handles further routing
      const url = `${API_BASE}/redeem/online/${encodeURIComponent(token)}`;
      Linking.openURL(url).catch((err) => {
        Alert.alert('Unable to open URL', err.message);
      });
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setProcessing(false);
    }
  }, [product, productId, promoCode]);
  */

  /* ── loaders ───────────────────────────────────────────── */

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  /* ── render ────────────────────────────────────────────── */

  return (
    <SafeAreaView style={styles.safe}>
      <BackButton
        style={[styles.backButtonOverlay, { top: insets.top + 8 }]}
        onPress={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.container}>
        <Animated.View
          style={{ opacity: productFade, width: '100%', alignItems: 'center' }}
        >
          {product?.productImageUrl && (
            <Image source={{ uri: product.productImageUrl }} style={styles.image} />
          )}
          <Text style={styles.name}>{product?.name}</Text>

          <View style={styles.priceRow}>
            {discountPct > 0 && (
              <Text style={styles.original}>EGP {originalPrice.toFixed(2)}</Text>
            )}
            <Text style={styles.final}>EGP {finalPrice.toFixed(2)}</Text>
          </View>

          {discountPct > 0 && (
            <Text style={styles.promo}>
              Promo: {promoCode} – {discountPct}% OFF
            </Text>
          )}
        </Animated.View>

        <TouchableOpacity
          style={[styles.button, processing && styles.disabled]}
          onPress={onRedeem}
          disabled={processing}
          activeOpacity={0.7}
        >
          {processing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Redeem Online</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

/* ── styles (unchanged) ───────────────────────────────────── */

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 16, alignItems: 'center', width: '100%' },
  image: { width: '100%', height: width, marginBottom: 16 },
  name: { fontSize: 26, fontWeight: '700', marginBottom: 12, textAlign: 'center' },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  original: {
    fontSize: 20,
    color: '#888',
    textDecorationLine: 'line-through',
    marginRight: 8,
  },
  final: { fontSize: 24, fontWeight: '700' },
  promo: { fontSize: 16, color: '#555', marginBottom: 20, textAlign: 'center' },
  button: {
    backgroundColor: '#000',
    paddingVertical: 16,
    width: '90%',
    alignItems: 'center',
    marginTop: 20,
  },
  disabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 18 },
  backButtonOverlay: {
    position: 'absolute',
    left: 16,
    zIndex: 20,
  },
});

export default RedeemOnlineScreen;