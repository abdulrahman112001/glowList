// src/features/home/components/ProductCard.tsx
import React, { memo, useState, useEffect } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import firestore from '@react-native-firebase/firestore';
import { WishlistHeart } from '../../../common/components/WishlistButton';
import { cacheImage } from '../../admin/utils/firebaseHelpers';

/* ──────────────────────────────────────────────────────────────
 * TYPES
 * ------------------------------------------------------------------ */
export interface CardItem {
  id: string;
  name: string;
  price: string;
  imageUrl?: string;
  productImageUrl?: string;
  businessName?: string;
  merchantName?: string;
  merchantId?: string;
  ratingCount?: number;
  ratingTotal?: number;
  promoCode?: string;
  discountPercentage?: number;
  type: 'product' | 'service';
  category: string;
  address?: string | null;
  location?: string | null;
}

interface ProductCardProps {
  product: CardItem;
  onPress: () => void;
  cardWidth?: number;
}

/* ──────────────────────────────────────────────────────────────
 * CONSTANTS
 * ------------------------------------------------------------------ */
const SCREEN_WIDTH = Dimensions.get('window').width;
const COLORS = {
  grey: '#6B6B6B',
  black: '#000000',
  white: '#FFFFFF',
};
const SPACING = 8;

/* ──────────────────────────────────────────────────────────────
 * COMPONENT
 * ------------------------------------------------------------------ */
const ProductCard: React.FC<ProductCardProps> = memo(
  ({ product, onPress, cardWidth }) => {
    /* ——————————————————— image caching ——————————————————— */
    const [uri, setUri] = useState<string | undefined>(product.productImageUrl);
    const [loadingImage, setLoadingImage] = useState<boolean>(!!product.productImageUrl);

    useEffect(() => {
      let mounted = true;
      if (product.productImageUrl) {
        cacheImage(product.productImageUrl)
          .then(local => mounted && local && setUri(local))
          .catch(() => {})
          .finally(() => mounted && setLoadingImage(false));
      } else {
        setLoadingImage(false);
      }
      return () => { mounted = false; };
    }, [product.productImageUrl]);

    /* ── business name logic ─────────────────────────────────── */
    const [businessName, setBusinessName] = useState<string>(
      product.merchantName?.trim() || '',
    );

    useEffect(() => {
      let mounted = true;
      if (!businessName && product.merchantId) {
        firestore()
          .collection('users')
          .doc(product.merchantId)
          .get()
          .then(uSnap => {
            if (!mounted) return;
            if (uSnap.exists()) {
              const d = uSnap.data() as any;
              setBusinessName(
                d.businessName?.trim() || d.username?.trim() || 'Unknown Merchant',
              );
            } else {
              setBusinessName('Unknown Merchant');
            }
          })
          .catch(() => mounted && setBusinessName('Unknown Merchant'));
      }
      return () => { mounted = false; };
    }, [product.merchantId, businessName]);

    /* ── price logic ─────────────────────────────────────────── */
    const priceRaw = product.price ?? '';
    const priceTrim = priceRaw.trim();

    const pct = product.discountPercentage ?? 0;
    const hasPct = pct > 0;
    const isPctOnly = priceTrim.toUpperCase().endsWith('OFF');
    const parsed = parseFloat(priceTrim.replace(/[^\d.]/g, ''));
    const hasNumeric = !isPctOnly && !isNaN(parsed) && parsed > 0;

    let displayOriginal = '';
    let displayFinal = '';
    if (!priceTrim && hasPct) {
      displayFinal = `${pct}% OFF`;
    } else if (isPctOnly) {
      displayFinal = priceTrim;
    } else if (hasNumeric && hasPct) {
      displayOriginal = `EGP ${parsed.toFixed(2)}`;
      displayFinal = `EGP ${(parsed * (1 - pct / 100)).toFixed(2)}`;
    } else if (hasNumeric) {
      displayFinal = `EGP ${parsed.toFixed(2)}`;
    } else {
      displayFinal = priceTrim;
    }

    /* ── rating logic ────────────────────────────────────────── */
    const avgRating =
      product.ratingCount && product.ratingCount > 0
        ? (product.ratingTotal! / product.ratingCount!).toFixed(1)
        : '0.0';

    const width = cardWidth ?? (SCREEN_WIDTH - 10) / 2;

    /* ——————————————————— render ——————————————————— */
    return (
      <View style={[styles.card, { width }]}>
        <View style={styles.wishlistOverlay}>
          <WishlistHeart
            item={{
              id: product.id,
              name: product.name,
              price: product.price,
              productImageUrl: product.productImageUrl,
              //imageUrl: product.imageUrl,
              category: product.category,
              type: product.type,
            }}
            containerStyle={styles.wishlistIconContainer}
            iconSize={24}
          />
        </View>

        <TouchableOpacity
          style={styles.touchable}
          onPress={onPress}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`View ${product.name}`}
        >
          {/* image */}
          {loadingImage ? (
            <View style={styles.cardPlaceholder}>
              <ActivityIndicator size="large" />
            </View>
          ) : uri ? (
            <Image source={{ uri }} style={styles.cardImage} />
          ) : (
            <View style={styles.cardPlaceholder}>
              <Ionicons name="image-outline" size={36} color="#ccc" />
            </View>
          )}

          {/* info */}
          <View style={styles.cardInfo}>
            <Text style={styles.merchant} numberOfLines={1}>
              {businessName}
            </Text>

            <Text style={styles.productName} numberOfLines={1}>
              {product.name}
            </Text>

            <View style={styles.ratingContainer}>
              <Ionicons name="star" size={16} color={COLORS.black} />
              <Text style={styles.ratingText}>{avgRating}</Text>
            </View>

            <View style={styles.priceStack}>
              <Text style={styles.originalLine}>{displayOriginal}</Text>
              <Text style={styles.finalLine}>{displayFinal}</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.productButton}
            onPress={onPress}
            activeOpacity={0.8}
          >
            <Text style={styles.productButtonText}>REDEEM</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </View>
    );
  },
);

export default ProductCard;

/* ──────────────────────────────────────────────────────────────
 * STYLES
 * ------------------------------------------------------------------ */
const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    marginRight: 16,
    overflow: 'hidden',
    shadowColor: COLORS.black,
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 1 },
    shadowRadius: 10,
    borderRadius: 0,
  },
  wishlistOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
    zIndex: 1,
  },
  wishlistIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10000,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.black,
    justifyContent: 'center',
    alignItems: 'center',
  },
  touchable: { flex: 1 },
  cardImage: {
    width: '100%',
    height: 240,
    resizeMode: 'cover',
    borderRadius: 0,
  },
  cardPlaceholder: {
    width: '100%',
    height: 240,
    backgroundColor: '#EEE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardInfo: {
    paddingHorizontal: SPACING * 1.5,
    paddingTop: SPACING * 1.5,
    paddingBottom: SPACING * 2,
  },
  merchant: {
    fontFamily: 'urbanist',
    fontSize: 14,
    color: COLORS.grey,
    marginBottom: SPACING,
  },
  productName: {
    fontFamily: 'urbanist',
    fontWeight: '500',
    fontSize: 16,
    color: COLORS.black,
    marginBottom: SPACING,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING,
  },
  ratingText: {
    fontFamily: 'tt-reg',
    fontSize: 14,
    color: COLORS.black, // ← now black
    marginLeft: 4,
  },
  priceStack: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    marginBottom: SPACING,
  },
  originalLine: {
    fontFamily: 'urbanist',
    fontSize: 14,
    color: '#888',
    textDecorationLine: 'line-through',
    height: 16,
  },
  finalLine: {
    fontFamily: 'urbanist',
    fontWeight: '700',
    fontSize: 16,
    color: COLORS.black,
  },
  productButton: {
    width: '100%',
    backgroundColor: COLORS.black,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 0,
  },
  productButtonText: {
    fontFamily: 'urbanist',
    fontSize: 16  ,
    color: COLORS.white,
    fontWeight: '700',
  },
});
