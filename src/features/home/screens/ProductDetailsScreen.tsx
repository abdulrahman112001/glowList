// RN-Firebase ≥22, Expo SDK 50, RN 0.74

import React, {
  useEffect,
  useState,
  useRef,
  useMemo,
  useCallback,
  useLayoutEffect,
} from 'react';
import {
  View,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Dimensions,
  Animated,
  ActivityIndicator,
  Linking,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
  Edge,
} from 'react-native-safe-area-context';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { Ionicons } from '@expo/vector-icons';
import firestore from '@react-native-firebase/firestore';

import BackButton from '../../../common/components/BackButton';
import {
  toCdn,
  cacheImage,
} from '../../admin/utils/firebaseHelpers';
import { WishlistHeart } from '../../../common/components/WishlistButton';
import { ReviewAndRating } from '../../../common/components/ReviewAndRating';
import { useAuth } from '../../../auth/context/AuthContext';
import { ReportFlag } from '../../../common/components/ReportFlag';

const { width: SCREEN_W } = Dimensions.get('window');
const IMAGE_HEIGHT = SCREEN_W;

/* ------------------------------------------------------------------ */
/* -------------------------  Types --------------------------------- */
/* ------------------------------------------------------------------ */

type RouteParams = { product: { id: string } };

type RootStackParamList = {
  RedeemInstore: { productId: string; promoCode: string; merchantURL: string };
  RedeemOnline:  { productId: string; promoCode: string; merchantURL: string };
  ProductDetails: RouteParams;
};

type ProductType = {
  id: string;
  name: string;
  price: string;
  description?: string;
  imageUrl?: string;          // cover image
  productImageUrl?: string;   // ✅ new secondary image
  promoCode?: string;
  optionalURL?: string;
  merchantId?: string;
  discountPercentage?: number;
  ratingTotal?: number;
  ratingCount?: number;
  locationName?: string;
  locationLink?: string;
  type: 'product';
};

/* ------------------------------------------------------------------ */
/* ----------------------  Component  ------------------------------- */
/* ------------------------------------------------------------------ */

export default function ProductDetailsScreen() {
  const { user } = useAuth();
  const isGuest = user && user.role === 'guest';
  const route = useRoute<RouteProp<{ ProductDetails: RouteParams }, 'ProductDetails'>>();
  const { id }  = route.params.product;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const SAFE_EDGES: Edge[] = ['top', 'left', 'right', 'bottom'];

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false });
  }, [navigation]);

  const [product,      setProduct]      = useState<ProductType | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [discount,     setDiscount]     = useState(0);
  const [ratingTotal,  setRatingTotal]  = useState(0);
  const [ratingCount,  setRatingCount]  = useState(0);

  const [docLoading,   setDocLoading]   = useState(true);
  const [imgLoading,   setImgLoading]   = useState(true);
  const [localImage,   setLocalImage]   = useState<string | undefined>();
  const [bubbleMounted, setBubbleMounted] = useState(false);

  const contentFade = useRef(new Animated.Value(0)).current;
  const askFade     = useRef(new Animated.Value(0)).current;
  const bubbleAnim  = useRef(new Animated.Value(0)).current;

  /* ---------- Fetch product ---------- */
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const snap = await firestore().collection('products').doc(id).get();
        if (!snap.exists() || !mounted) return;

        const d    = snap.data() as any;
        const prod: ProductType = {
          id: snap.id,
          name: d.name,
          price: d.price ?? '',
          description: d.description,
          imageUrl: toCdn(d.imageUrl) ?? undefined,
          productImageUrl: toCdn(d.productImageUrl) ?? undefined, // ✅ new field
          promoCode: d.promoCode,
          optionalURL: d.optionalURL,
          merchantId: d.merchantId,
          discountPercentage: d.discountPercentage,
          ratingTotal: d.ratingTotal,
          ratingCount: d.ratingCount,
          locationName: d.locationName,
          locationLink: d.locationLink,
          type: 'product',
        };

        setProduct(prod);
        setBusinessName((d.businessName || d.merchantName || '').trim());
        setDiscount(d.discountPercentage ?? 0);
        setRatingTotal(d.ratingTotal ?? 0);
        setRatingCount(d.ratingCount ?? 0);
      } catch (e) {
        console.warn('Failed to load product:', e);
      } finally {
        mounted && setDocLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [id]);

  /* ---------- Cache hero image ---------- */
  useEffect(() => {
    if (!product?.productImageUrl) return;
    let done = false;
    cacheImage(product.productImageUrl)
      .then((uri) => !done && setLocalImage(uri ?? product.productImageUrl))
      .catch(()  => !done && setLocalImage(product.productImageUrl))
      .finally(() => !done && setImgLoading(false));
    return () => { done = true; };
  }, [product?.productImageUrl]);

  /* ---------- Live rating updates ---------- */
  useEffect(() => {
    if (!product) return;
    const unsub = firestore()
      .collection('products')
      .doc(product.id)
      .onSnapshot((snap) => {
        if (!snap.exists()) return;
        const d = snap.data() as any;
        setRatingTotal(d.ratingTotal ?? 0);
        setRatingCount(d.ratingCount ?? 0);
      });
    return unsub;
  }, [product]);

  /* ---------- Merchant name ---------- */
  useEffect(() => {
    if (businessName || !product?.merchantId) return;
    (async () => {
      try {
        const u = await firestore().collection('users').doc(product.merchantId).get();
        if (u.exists()) {
          const d = u.data() as any;
          setBusinessName(d.businessName || d.username || 'Unknown Merchant');
        } else {
          setBusinessName('Unknown Merchant');
        }
      } catch {
        setBusinessName('Unknown Merchant');
      }
    })();
  }, [product, businessName]);

  /* ---------- Promo code refresh ---------- */
  useEffect(() => {
    if (!product?.promoCode) return;
    (async () => {
      const snap = await firestore()
        .collection('promoCodes')
        .where('slug', '==', product.promoCode)
        .limit(1)
        .get();
      if (!snap.empty) {
        const d = snap.docs[0].data() as any;
        setDiscount(d.discountPercentage ?? 0);
      }
    })();
  }, [product?.promoCode]);

  /* ---------- Entry animation ---------- */
  useEffect(() => {
    if (docLoading || imgLoading) return;
    Animated.sequence([
      Animated.timing(contentFade, { toValue: 1, duration: 400, useNativeDriver: false }),
      Animated.timing(askFade,     { toValue: 1, duration: 300, useNativeDriver: false }),
    ]).start();
  }, [docLoading, imgLoading, contentFade, askFade]);

  /* ---------- Helpers ---------- */
  const showBubble = () => {
    setBubbleMounted(true);
    bubbleAnim.setValue(0);
    Animated.spring(bubbleAnim, { toValue: 1, friction: 7, tension: 40, useNativeDriver: false }).start();
  };
  const hideBubble = () =>
    Animated.timing(bubbleAnim, { toValue: 0, duration: 150, useNativeDriver: false })
      .start(() => setBubbleMounted(false));

  const baseVal    = parseFloat(product?.price ?? '');
  const hasPrice   = !isNaN(baseVal) && baseVal > 0;
  const finalPrice = hasPrice
    ? discount > 0
      ? (baseVal * (1 - discount / 100)).toFixed(2)
      : baseVal.toFixed(2)
    : '';

  const avgRating  = useMemo(
    () => (ratingCount > 0 ? (ratingTotal / ratingCount).toFixed(1) : '0.0'),
    [ratingTotal, ratingCount]
  );
  const onlineURL  = useMemo(() => (product?.optionalURL || '').trim(), [product]);

  /* ---------- Redeem buttons ---------- */
  const renderRedeem = useCallback(() => {
    if (!product) return null;
    const params = {
      productId: product.id,
      promoCode: product.promoCode ?? '',
      merchantURL: onlineURL,
    };
    if (onlineURL) {
      return (
        <View style={styles.redeemButtonsContainer}>
          <TouchableOpacity
            style={styles.redeemButton}
            onPress={() => navigation.navigate('RedeemInstore', params)}
            activeOpacity={0.7}
          >
            <Text style={styles.redeemInStoreButtonText}>Redeem In-Store</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.redeemButton, styles.redeemOnlineButton]}
            onPress={() => navigation.navigate('RedeemOnline', params)}
            activeOpacity={0.7}
          >
            <Text style={styles.redeemOnlineButtonText}>Redeem Online</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <TouchableOpacity
        style={styles.redeemOnlyButton}
        onPress={() => navigation.navigate('RedeemInstore', params)}
        activeOpacity={0.7}
      >
        <Text style={styles.redeemInStoreButtonText}>Redeem In-Store</Text>
      </TouchableOpacity>
    );
  }, [product, onlineURL, navigation]);

  /* ---------- Loading ---------- */
  if (docLoading || imgLoading || !product) {
    return (
      <SafeAreaView style={styles.centered} edges={SAFE_EDGES}>
        <ActivityIndicator size="large" />
      </SafeAreaView>
    );
  }

  const heroUri = localImage ?? product.imageUrl!;
  

  /* ---------- Render ---------- */
  return (
    <SafeAreaView style={styles.flex} edges={SAFE_EDGES}>
      {bubbleMounted && (
        <TouchableWithoutFeedback onPress={hideBubble}>
          <View style={styles.fullScreenOverlay} />
        </TouchableWithoutFeedback>
      )}

      <KeyboardAwareScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollContent}
        enableOnAndroid
        extraScrollHeight={20}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ---------- HERO IMAGE ---------- */}
        <View style={styles.imageWrapper}>
          {heroUri ? (
            <Image
              source={{ uri: product.productImageUrl }}
              style={styles.productImage}
              onLoadEnd={() => setImgLoading(false)}
            />
          ) : (
            <View style={[styles.productImage, styles.placeholder]}>
              <Ionicons name="image-outline" size={64} color="#9ca3af" />
            </View>
          )}

          <BackButton
            style={[
              styles.backButtonOverlay,
              { top: insets.top + 8 },
            ]}
          />

          <View style={styles.wishlistOverlay}>
            <WishlistHeart
              item={product}
              containerStyle={styles.wishlistButton}
              iconSize={28}
            />
          </View>
          <View style={styles.reportOverlay}>
            <ReportFlag targetId={product.id} targetType="products" />
          </View>
          <View style={styles.ratingBadgeOverlay}>
            <Ionicons name="star" size={20} color="#000" />
            <Text style={styles.ratingBadgeText}>{avgRating}</Text>
          </View>
        </View>

        {/* ---------- MAIN CONTENT ---------- */}
        <Animated.View style={[styles.contentContainer, { opacity: contentFade }]}>
          <Text style={styles.productTitle}>{product.name}</Text>

          {product.locationName && product.locationLink && (
            <View style={styles.locationRow}>
              <Ionicons name="location-outline" size={20} color="#666" />
              <TouchableOpacity onPress={() => Linking.openURL(product.locationLink!)}>
                <Text style={styles.locationText}>{product.locationName}</Text>
              </TouchableOpacity>
            </View>
          )}

          {!hasPrice && discount > 0 && (
            <Text style={styles.discountText}>{discount}% OFF</Text>
          )}

          <Text style={styles.merchantName}>{businessName}</Text>

          {/* price / ask merchant */}
          {!hasPrice ? (
            <View style={styles.askWrapper}>
              <Animated.View style={[styles.askContainer, { opacity: askFade }]}>
                <TouchableOpacity
                  style={styles.askContent}
                  onPress={() => (bubbleMounted ? hideBubble() : showBubble())}
                >
                  <Text style={styles.askText}>Ask Merchant for price</Text>
                  <Ionicons name="help-circle-outline" size={20} color="#000" />
                </TouchableOpacity>
              </Animated.View>

              {bubbleMounted && (
                <Animated.View
                  style={[
                    styles.bubble,
                    {
                      opacity: bubbleAnim,
                      transform: [
                        {
                          scale: bubbleAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.9, 1],
                          }),
                        },
                      ],
                    },
                  ]}
                >
                  <Text style={styles.bubbleText}>
                    Some items don’t have a fixed price.{'\n\n'}
                    1. Ask the merchant for the price.{'\n'}
                    2. Press “Redeem In-Store.”{'\n'}
                    3. Enter the full price the merchant gives you.{'\n'}
                    4. Generate the QR code, let the merchant scan & pay.{'\n'}
                    5. Your savings get added to your profile.
                  </Text>
                </Animated.View>
              )}
            </View>
          ) : discount > 0 ? (
            <View style={styles.priceContainer}>
              <Text style={styles.originalPrice}>
                EGP {baseVal.toFixed(2)}
              </Text>
              <Text style={styles.finalPrice}>
                EGP {finalPrice}
              </Text>
            </View>
          ) : (
            <Text style={[styles.finalPrice, styles.centeredPrice]}>
              EGP {baseVal.toFixed(2)}
            </Text>
          )}

          {/* description */}
          <Text style={styles.productDescription}>
            {product.description ?? 'No description available.'}
          </Text>

          

          {renderRedeem()}

          <View style={styles.divider} />

          <View style={styles.reviewSection}>
            <Text style={styles.reviewSectionTitle}>Customer Reviews</Text>
            <ReviewAndRating
              itemId={product.id}
              collectionName="products"
              embedded
              disableInput={!!isGuest}
              showReviews={false}
            />
          </View>
        </Animated.View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

/* ------------------------------------------------------------------ */
/* ---------------------------  Styles ------------------------------ */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#fff' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { paddingBottom: 20 },

  fullScreenOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'transparent', zIndex: 900,
  },

  imageWrapper: { width: '100%', backgroundColor: '#f2f2f2' },
  productImage: { width: '100%', height: IMAGE_HEIGHT, resizeMode: 'cover' },
  placeholder: { justifyContent: 'center', alignItems: 'center' },

  backButtonOverlay: { position: 'absolute', left: 16, zIndex: 20 },

  wishlistOverlay: { position: 'absolute', top: 24, right: 24 },
  wishlistButton: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#000',
    justifyContent: 'center', alignItems: 'center', elevation: 4,
  },
  reportOverlay: {
    position: 'absolute', top: 72, right: 24, zIndex: 10,
    backgroundColor: 'rgba(255,255,255,0.8)', borderRadius: 20, padding: 4,
  },
  ratingBadgeOverlay: {
    position: 'absolute', bottom: 16, right: 16,
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#eee', padding: 8,
  },
  ratingBadgeText: { marginLeft: 4, fontWeight: '600' },

  contentContainer: { paddingHorizontal: 16, marginTop: 16 },
  productTitle: { fontSize: 28, fontWeight: '500', textAlign: 'center', fontFamily: 'urbanist' },

  locationRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', marginVertical: 4,
  },
  locationText: { marginLeft: 4, fontSize: 16, color: 'black', fontFamily: 'urbanist' },

  discountText: {
    fontSize: 18, fontWeight: '600', textAlign: 'center', marginBottom: 8, fontFamily: 'urbanist',
  },

  merchantName: { fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 12, fontFamily: 'urbanist' },

  askWrapper: { alignItems: 'center', marginVertical: 10 },
  askContainer: {
    width: '80%', backgroundColor: '#fff', borderColor: '#000', borderWidth: 1,
    height: 32, borderRadius: 6, shadowColor: '#000', shadowOpacity: 0.1,
    shadowRadius: 4, elevation: 2, justifyContent: 'center',
  },
  askContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  askText: { fontSize: 18, fontWeight: '600', color: '#000' },

  bubble: {
    position: 'absolute', bottom: 50, alignSelf: 'center',
    backgroundColor: '#fff', borderColor: '#000', borderWidth: 1,
    borderRadius: 8, padding: 12, maxWidth: '90%',
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 6, elevation: 4,
    zIndex: 1000,
  },
  bubbleText: { fontSize: 18, lineHeight: 24, color: '#000' },

  priceContainer: { alignItems: 'center', marginBottom: 20 },
  originalPrice: { fontSize: 20, color: '#888', textDecorationLine: 'line-through' },
  finalPrice: { fontSize: 26, fontFamily: 'urbanist', fontWeight: 'bold', color: '#000' },
  centeredPrice: { textAlign: 'center', width: '100%' },

  productDescription: {
    fontSize: 18, color: '#333', lineHeight: 26, fontFamily:'urbanist',
    textAlign: 'center', marginBottom: 26,
  },

  secondaryImage: {   // ✅ new style
    width: '100%',
    height: SCREEN_W * 0.7,
    resizeMode: 'contain',
    marginBottom: 20,
  },

  redeemButtonsContainer: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  redeemButton: {
    width: '48%', alignItems: 'center', paddingVertical: 16,
    backgroundColor: '#fff', borderWidth: 2, borderColor: '#000',
  },
  redeemOnlineButton: { backgroundColor: '#000' },
  redeemInStoreButtonText: { fontSize: 18,fontFamily:'urbanist', fontWeight: '600', color: '#000' },
  redeemOnlineButtonText: { fontSize: 18, fontWeight: '600', color: '#fff' },
  redeemOnlyButton: {
    width: '100%', alignItems: 'center',
    paddingVertical: 16, backgroundColor: '#fff',
    borderWidth: 2, borderColor: '#000', marginBottom: 20,
  },

  divider: { borderBottomWidth: 1, borderBottomColor: '#ddd', marginVertical: 20 },
  reviewSection: { marginBottom: 20, paddingHorizontal: 16 },
  reviewSectionTitle: {
    fontSize: 22, fontWeight: '700', textAlign: 'center', marginBottom: 16, fontFamily: 'urbanist',
  },
});