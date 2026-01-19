// File: src/features/home/components/VerticalProductCard.tsx

import React, { memo, useState, useEffect } from 'react';
import {
  Dimensions,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import firestore from '@react-native-firebase/firestore';
import VerticalProductCardSkeleton from './VerticalProductCardSkeleton';

export interface Product {
  id: string;
  name: string;
  price: string;
  imageUrl?: string;
  productImageUrl?: string,
  merchantId?: string;
  merchantName?: string;
  ratingCount?: number;
  ratingTotal?: number;
  promoCode?: string;
  discountPercentage?: number;
  type: 'product' | 'service';
  category: string;
  address?: string | null;
  location?: string | null;
}

interface Props {
  product?: Product;
  loading?: boolean;
  onPress: () => void;
}

/* ──────────────────────────────────────────────────────────────
 * CONSTANTS
 * ------------------------------------------------------------------ */
const { width } = Dimensions.get('window');
const IMAGE_W = width * 0.4;
const IMAGE_H = 150;

// Cache fetched stats so we only ever read each product once
const statsCache = new Map<string, { count: number; total: number }>();

const VerticalProductCard: React.FC<Props> = ({
  product,
  loading = false,
  onPress,
}) => {
  if (loading || !product) return <VerticalProductCardSkeleton />;

  // ── Merchant name lookup ─────────────────────────────
  const [businessName, setBusinessName] = useState(
    product.merchantName?.trim() || ''
  );
  useEffect(() => {
    let mounted = true;
    if (product.merchantId && !product.merchantName) {
      firestore()
        .collection('users')
        .doc(product.merchantId)
        .get()
        .then(doc => {
          if (!mounted || !doc.exists) return;
          const d = doc.data() as any;
          setBusinessName(
            d.businessName?.trim() ||
              d.username?.trim() ||
              'Unknown Merchant'
          );
        })
        .catch(() => {
          if (mounted) setBusinessName('Unknown Merchant');
        });
    }
    return () => {
      mounted = false;
    };
  }, [product.merchantId, product.merchantName]);

  // ── Price formatting ───────────────────────────────────
  const priceRaw = (product.price || '').trim();
  const pct = product.discountPercentage || 0;
  const isPctOnly = priceRaw.toUpperCase().endsWith('OFF');
  const parsed = parseFloat(priceRaw.replace(/[^\d.]/g, '')) || 0;
  const hasPct = pct > 0;
  const hasNumeric = !isPctOnly && parsed > 0;

  let displayOriginal = '';
  let displayFinal = '';
  if (!priceRaw && hasPct) {
    displayFinal = `${pct}% OFF`;
  } else if (isPctOnly) {
    displayFinal = priceRaw;
  } else if (hasNumeric && hasPct) {
    displayOriginal = `EGP ${parsed.toFixed(2)}`;
    displayFinal = `EGP ${(parsed * (1 - pct / 100)).toFixed(2)}`;
  } else if (hasNumeric) {
    displayFinal = `EGP ${parsed.toFixed(2)}`;
  } else {
    displayFinal = priceRaw;
  }

  // ── Ratings: default from props or fetch once if missing ──
  const [ratingCount, setRatingCount] = useState(() => product.ratingCount ?? 0);
  const [ratingTotal, setRatingTotal] = useState(() => product.ratingTotal ?? 0);

  useEffect(() => {
    let mounted = true;
    const id = product.id;

    // If props gave us a count, or we’ve cached it, skip fetch
    if ((product.ratingCount ?? 0) > 0) {
      return;
    }
    const cached = statsCache.get(id);
    if (cached) {
      setRatingCount(cached.count);
      setRatingTotal(cached.total);
      return;
    }

    // Otherwise read once
    firestore()
      .collection('products')
      .doc(id)
      .get()
      .then(doc => {
        if (!mounted || !doc.exists) return;
        const d = doc.data() as any;
        const c = typeof d.ratingCount === 'number' ? d.ratingCount : 0;
        const t = typeof d.ratingTotal === 'number' ? d.ratingTotal : 0;
        statsCache.set(id, { count: c, total: t });
        setRatingCount(c);
        setRatingTotal(t);
      })
      .catch(() => { /* silent */ });

    return () => {
      mounted = false;
    };
  }, [product.id, product.ratingCount]);

  const avgRating =
    ratingCount > 0 ? (ratingTotal / ratingCount).toFixed(1) : '0.0';

  // ── Render ─────────────────────────────────────────────
  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.9}
    >
      <View style={styles.row}>
        {product.productImageUrl ? (
          <Image source={{ uri: product.productImageUrl }} style={styles.img} />
        ) : (
          <View style={styles.placeholder}>
            <Ionicons name="image-outline" size={24} color="#ccc" />
          </View>
        )}

        <View style={styles.info}>
          <Text style={styles.productName} numberOfLines={2}>
            {product.name}
          </Text>

          <Text style={styles.merchant} numberOfLines={1}>
            {businessName}
          </Text>

          <View style={styles.ratingContainer}>
            <Ionicons name="star" size={16} color="#000" />
            <Text style={styles.ratingText}>{avgRating}</Text>
          </View>

          <View style={styles.priceStack}>
            {displayOriginal.length > 0 && (
              <Text style={styles.originalLine}>{displayOriginal}</Text>
            )}
            <Text style={styles.finalLine}>{displayFinal}</Text>
          </View>

          <TouchableOpacity style={styles.btn} onPress={onPress}>
            <Text style={styles.btnTxt}>REDEEM</Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export default memo(VerticalProductCard);

/* ───────────────────────────────────────── styles ────────────────── */
const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderBottomWidth: 0,
    borderBottomColor: '#ccc',
    padding: 8,
    marginVertical: 4,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  img: {
    width: IMAGE_W ,
    height: IMAGE_H + 14,
    borderRadius: 0,
    resizeMode: 'cover',
    marginRight: 12,
  },
  placeholder: {
    width: IMAGE_W,
    height: IMAGE_H,
    borderRadius: 0,
    backgroundColor: '#eee',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  info: { flex: 1 },
  productName: {
    fontSize: 18,
    fontFamily: 'urbanist',
    fontWeight: '700',
    color: '#111',
    marginBottom: 0,
  },
  merchant: {
    fontSize: 13,
    fontWeight: '500',
    color: 'grey',
    marginBottom: 0,
    fontFamily: 'urbanist',
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  ratingText: {
    fontSize: 14,
    fontFamily: 'urbanist',
    fontWeight: '500',
    color: 'grey',
    marginLeft: 4,
  },
  priceStack: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    marginBottom: 0,
  },
  originalLine: {
    fontSize: 14,
    fontFamily: 'urbanist',
    color: '#888',
    textDecorationLine: 'line-through',
    height: 16,
  },
  finalLine: {
    fontSize: 16,
    fontFamily: 'urbanist',
    fontWeight: '700',
    color: '#000',
  },
  btn: {
    backgroundColor: '#000',
    paddingVertical: 10,
    marginTop:15,
    alignItems: 'center',
  },
  btnTxt: {
    fontSize: 16,
    color: '#fff',
    fontFamily: 'urbanist',
    fontWeight: '600',
  },
});