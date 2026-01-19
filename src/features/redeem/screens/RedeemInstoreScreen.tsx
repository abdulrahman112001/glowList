/* ──────────────────────────────────────────────────────────────
 * RedeemInstoreScreen.tsx · In-store redemption flow
 * – FIX ❷: send `originalPrice` when the user typed it in
 *   so backend persists the custom price and calculates
 *   commission correctly.
 * ────────────────────────────────────────────────────────────── */

import React, { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Dimensions,
  Alert,
  Image,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BackButton from '../../../common/components/BackButton';
import QRCodeSVG from 'react-native-qrcode-svg';
import firestore from '@react-native-firebase/firestore';
import auth from '@react-native-firebase/auth';
import { useRoute, useNavigation } from '@react-navigation/native';
import {
  createRedemption,
  RedemptionCreatePayload,
} from '../../../services/redeemAPI';
import { GuestLoginGuard } from '../../../common/navigation/MainNavigator';

const { width } = Dimensions.get('window');

export default function RedeemInstoreScreen() {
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

  /* ── local state ─────────────────────────────────────────── */

  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [product, setProduct] = useState<{
    name: string;
    price: number;
    imageUrl?: string;
  } | null>(null);
  const [discountPct, setDiscountPct] = useState(0);
  const [finalPrice, setFinalPrice] = useState(0);
  const [token, setToken] = useState<string | null>(null);

  /* NEW: track whether user had to type a price */
  const [isCustomPrice, setIsCustomPrice] = useState(false);

  /* Modal */
  const [showPriceModal, setShowPriceModal] = useState(false);
  const [enteredPrice, setEnteredPrice] = useState('');

  /* Animations */
  const productFade = useRef(new Animated.Value(0)).current;
  const qrFade = useRef(new Animated.Value(0)).current;

  /* ── fetch product + promo info ───────────────────────────── */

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

        const hasPrice = data.price != null && Number(data.price) > 0;
        let pct = 0;

        /* promo lookup */
        if (promoCode) {
          const ps = await firestore()
            .collection('promoCodes')
            .where('slug', '==', promoCode)
            .limit(1)
            .get();
          if (!ps.empty) {
            const d = ps.docs[0].data() as any;
            if (typeof d.discountPercentage === 'number') {
              pct = d.discountPercentage;
            }
          } else {
            Alert.alert('Promo invalid', 'No discount applied');
          }
        }

        if (mounted) {
          if (hasPrice) {
            const p = Number(data.price);
            setProduct({ name: data.name, price: p, imageUrl: data.imageUrl });
            setFinalPrice(+((p * (1 - pct / 100)).toFixed(2)));
          } else {
            /* No fixed price → ask the user */
            setIsCustomPrice(true);
            setShowPriceModal(true);
            setProduct({ name: data.name, price: 0, imageUrl: data.imageUrl });
          }
          setDiscountPct(pct);
        }
      } catch (e: any) {
        Alert.alert('Error', e.message);
        navigation.goBack();
      } finally {
        mounted && setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [productId, promoCode, navigation]);

  /* ── UI fades ─────────────────────────────────────────────── */

  useEffect(() => {
    if (!loading && product && !showPriceModal) {
      Animated.timing(productFade, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }).start();
    }
  }, [loading, product, showPriceModal]);

  useEffect(() => {
    if (token) {
      Animated.timing(qrFade, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }).start();
    }
  }, [token]);

  /* ── generate redemption ─────────────────────────────────── */

  const onGenerate = useCallback(async () => {
    if (!product) return;
    setProcessing(true);
    try {
      const payload: RedemptionCreatePayload = {
        productId,
        promoCode: promoCode || null,
        redemptionType: 'instore',
      };
      if (isCustomPrice) payload.originalPrice = product.price; // ★ FIX ❷

      const t = await createRedemption(payload);
      setToken(t);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setProcessing(false);
    }
  }, [product, productId, promoCode, isCustomPrice]);

  /* ── price modal handlers ────────────────────────────────── */

  const confirmPrice = () => {
    const val = parseFloat(enteredPrice);
    if (isNaN(val) || val <= 0) {
      Alert.alert('Invalid Price', 'Please enter a valid price.');
      return;
    }
    setProduct((p) => p && { ...p, price: val });
    setFinalPrice(+((val * (1 - discountPct / 100)).toFixed(2)));
    setShowPriceModal(false);
  };
  const cancelPrice = () => navigation.goBack();

  /* ── loaders ─────────────────────────────────────────────── */

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  /* ── render ──────────────────────────────────────────────── */

  return (
    <SafeAreaView style={styles.safe}>
      <BackButton
        style={[styles.backButtonOverlay, { top: insets.top + 8 }]}
        onPress={() => {
          if (token) {
            // Go to root stack, then Home tab, as fast as possible
            navigation.reset({
              index: 0,
              routes: [{ name: 'MainApp', params: { screen: 'Home' } }],
            });
            // Try to jump to Home tab immediately if possible
            const parentTab = navigation.getParent && navigation.getParent();
            if (parentTab && parentTab.jumpTo) {
              parentTab.jumpTo('Home');
            }
          } else {
            navigation.goBack();
          }
        }}
      />
      {/* price entry modal */}
      <Modal
        visible={showPriceModal}
        transparent
        animationType="slide"
        onRequestClose={cancelPrice}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Enter the Original Price</Text>
            <Text style={styles.modalSubtitle}>
              Please enter the product’s full, pre-discount price.
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. 150.00"
              keyboardType="numeric"
              value={enteredPrice}
              onChangeText={setEnteredPrice}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalCancel]}
                onPress={cancelPrice}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalConfirm]}
                onPress={confirmPrice}
              >
                <Text style={styles.modalConfirmText}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* main */}
      <ScrollView contentContainerStyle={styles.container}>
        {/* product card */}
        <Animated.View
          style={{ opacity: productFade, width: '100%', alignItems: 'center' }}
        >
          {product?.imageUrl && (
            <Image source={{ uri: product.imageUrl }} style={styles.image} />
          )}
          <Text style={styles.name}>{product?.name}</Text>

          <View style={styles.priceRow}>
            {discountPct > 0 && (
              <Text style={styles.original}>
                EGP {product?.price.toFixed(2)}
              </Text>
            )}
            <Text style={styles.final}>EGP {finalPrice.toFixed(2)}</Text>
          </View>

          {discountPct > 0 && (
            <Text style={styles.promo}>
              Promo: {promoCode} – {discountPct}% OFF
            </Text>
          )}
        </Animated.View>

        {/* QR / generate button */}
        {token ? (
          <Animated.View
            style={{ opacity: qrFade, width: '100%', alignItems: 'center' }}
          >
            <Text style={styles.info}>Show this QR to the merchant:</Text>
            {isCustomPrice && (
              <Text style={styles.priceLabel}>
                Original Price: EGP {product?.price.toFixed(2)}
              </Text>
            )}
            <View style={styles.qrWrapper}>
              <QRCodeSVG value={JSON.stringify({ token })} size={width * 0.7} />
            </View>
          </Animated.View>
        ) : (
          <TouchableOpacity
            style={[styles.button, processing && styles.disabled]}
            onPress={onGenerate}
            disabled={processing}
            activeOpacity={0.7}
          >
            {processing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>Generate QR Code</Text>
            )}
          </TouchableOpacity>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/* ── styles (unchanged other than comment headings) ────────── */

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
  info: { fontSize: 16, marginBottom: 12, textAlign: 'center' },
  priceLabel: { fontSize: 18, fontWeight: '600', marginBottom: 16 },
  qrWrapper: { padding: 16, backgroundColor: '#f3f3f3', marginBottom: 16 },
  button: {
    backgroundColor: '#000',
    paddingVertical: 16,
    width: '90%',
    alignItems: 'center',
    marginTop: 20,
  },
  disabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 18 },

  /* modal */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    padding: 24,
    borderRadius: 12,
    width: '85%',
  },
  modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  modalSubtitle: { fontSize: 14, color: '#555', marginBottom: 16 },
  modalInput: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 6,
    padding: 12,
    fontSize: 16,
    marginBottom: 20,
  },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between' },
  modalBtn: { flex: 1, paddingVertical: 12, borderRadius: 6, alignItems: 'center' },
  modalCancel: { backgroundColor: '#eee', marginRight: 8 },
  modalCancelText: { fontSize: 16, color: '#333' },
  modalConfirm: { backgroundColor: '#000' },
  modalConfirmText: { fontSize: 16, color: '#fff' },

  backButtonOverlay: {
    position: 'absolute',
    left: 16,
    zIndex: 20,
  },
});