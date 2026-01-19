// path: src/features/admin/screens/Products/EditProductScreen.tsx
/* ───────────────────────────────────────────────────────────────
   EditProductScreen · Update an existing product
   – Promo-code always required
   – Redemption URL must be HTTPS; if present, price is mandatory
   – Location link must be HTTPS
──────────────────────────────────────────────────────────────── */

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useLayoutEffect,
} from 'react';
import {
  SafeAreaView,
  KeyboardAvoidingView,
  ScrollView,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Keyboard,
  LayoutAnimation,
  Modal,
  FlatList,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../../../../auth/context/AuthContext';
import {
  fetchAllCategories,
  fetchUsersPaginated,
  serverTimestamp,
  invalidateProductsCache,
} from '../../utils/firebaseHelpers';
import firestore from '@react-native-firebase/firestore';
import CoverImagePicker from '../../../admin/components/CoverImagePicker';
import CategorySelectorDropdown from '../../../admin/components/CategorySelectorDropdown';
import FeaturedButton from '../../../admin/components/FeaturedButton';
import SaveButton from '../../../admin/components/submitButton';
import CustomModal, {
  CustomModalProps,
} from '../../../../common/components/CustomModal';
import {
  PromoCode,
  PromoCodeSelector,
} from '../../../common/components/PromoCodeSelector';
import { SearchBar } from '../../../../common/components/SearchBar';
import {
  APP_COLORS,
  LAYOUT_CONSTANTS,
  TYPOGRAPHY,
} from '../../../admin/constants/appTheme';

type Biz = {
  id: string;
  businessName: string;
  username: string;
  email: string;
};

/* ─── utility ───────────────────────────────────────────────── */
const isHttps = (url: string) => /^https:\/\//i.test(url.trim());
/* ───────────────────────────────────────────────────────────── */

export default function EditProductScreen({
  navigation,
  route,
}: {
  navigation: any;
  route: { params: { product: { id: string } } };
}) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const productId = route.params.product.id;

  /* ─── header ─────────────────────────────────────────────── */
  useLayoutEffect(() => navigation.setOptions({ title: 'Edit Product' }), [
    navigation,
  ]);

  /* ─── form state ─────────────────────────────────────────── */
  const [title, setTitle] = useState('');
  const [selectedBiz, setSelectedBiz] = useState<Biz | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [optionalURL, setOptionalURL] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [catsLoading, setCatsLoading] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [promoCode, setPromoCode] = useState<PromoCode | null>(null);
  const [locationName, setLocationName] = useState('');
  const [locationLink, setLocationLink] = useState('');
  const [productImageUri, setProductImageUri] = useState<string | null>(null);

  /* ─── admin merchants ────────────────────────────────────── */
  const [businesses, setBusinesses] = useState<Biz[]>([]);
  const [bizLoading, setBizLoading] = useState(true);
  const [bizModal, setBizModal] = useState(false);
  const [bizSearch, setBizSearch] = useState('');

  /* ─── ui state ───────────────────────────────────────────── */
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [
    modalConfig,
    setModalConfig,
  ] = useState<Omit<CustomModalProps, 'visible' | 'onClose'>>({});
  const [promoModal, setPromoModal] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  /* ─── load categories ────────────────────────────────────── */
  useEffect(() => {
    let alive = true;
    setCatsLoading(true);
    fetchAllCategories()
      .then(cats => {
        if (!alive) return;
        const prodCats = cats
          .filter(c => c.categoryType === 'product')
          .map(c => c.name);
        setCategories(prodCats);
        if (!category && prodCats.length) setCategory(prodCats[0]);
      })
      .catch(err => {
        console.error(err);
        setModalConfig({
          type: 'error',
          title: 'Error',
          message: 'Could not load categories.',
          confirmText: 'OK',
        });
        setModalVisible(true);
      })
      .finally(() => alive && setCatsLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  /* ─── load merchants (admin) ─────────────────────────────── */
  useEffect(() => {
    if (!isAdmin) return;
    fetchUsersPaginated(50)
      .then(({ users }) => setBusinesses(users))
      .catch(err => {
        console.error(err);
        setModalConfig({
          type: 'error',
          title: 'Error',
          message: 'Could not load merchants.',
          confirmText: 'OK',
        });
        setModalVisible(true);
      })
      .finally(() => setBizLoading(false));
  }, [isAdmin]);

  /* ─── filter merchants ───────────────────────────────────── */
  const filteredBiz = useMemo(
    () =>
      businesses.filter(b =>
        `${b.businessName} ${b.username} ${b.email}`
          .toLowerCase()
          .includes(bizSearch.trim().toLowerCase()),
      ),
    [bizSearch, businesses],
  );

  /* ─── preload product ────────────────────────────────────── */
  useEffect(() => {
    (async () => {
      try {
        const col = isAdmin ? 'products' : 'merchantSubmissions';
        const snap = await firestore().collection(col).doc(productId).get();
        if (!snap.exists) throw new Error('Product not found');
        const d = snap.data()!;
        setTitle(d.name ?? '');
        setImageUri(d.imageUrl ?? null);
        
        setPrice(d.price ? String(d.price) : '');
        setOptionalURL(d.optionalURL ?? '');
        setDescription(d.description ?? '');
        setCategory(d.category ?? '');
        setFeatured(!!d.featured);
        setLocationName(d.locationName ?? '');
        setLocationLink(d.locationLink ?? '');
        if (d.promoCode) {
          setPromoCode({
            id: d.promoCode,
            slug: d.promoCode,
            discountPercentage: typeof d.discountPercentage === 'number' ? d.discountPercentage : 0,
          });
        }
        if (d.productImageUrl) {
          setProductImageUri(d.productImageUrl);
        }
        if (isAdmin) {
          setSelectedBiz({
            id: d.merchantId,
            businessName: d.businessName,
            username: d.merchantUsername,
            email: '',
          });
        }
      } catch (e: any) {
        Alert.alert('Load Error', e.message, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } finally {
        setLoading(false);
      }
    })();
  }, [productId]);

  /* ─── submit update ──────────────────────────────────────── */
  const handleSubmit = useCallback(async () => {
    Keyboard.dismiss();
    setErrorBanner(null);

    // validations (updated rules)
    if (isAdmin && !selectedBiz) {
      setModalConfig({
        type: 'error',
        title: 'Missing Merchant',
        message: 'Please select a merchant.',
        confirmText: 'OK',
      });
      return setModalVisible(true);
    }
    if (!title.trim() || !category) {
      setModalConfig({
        type: 'error',
        title: 'Missing Fields',
        message: 'Title and category are required.',
        confirmText: 'OK',
      });
      return setModalVisible(true);
    }
    /*
    if (!promoCode) {
      setModalConfig({
        type: 'error',
        title: 'Missing Promo Code',
        message: 'Promo code is required.',
        confirmText: 'OK',
      });
      return setModalVisible(true);
    }
    */
    if (optionalURL.trim()) {
      if (!isHttps(optionalURL)) {
        setModalConfig({
          type: 'error',
          title: 'Invalid URL',
          message: 'Redemption URL must start with “https://”.',
          confirmText: 'OK',
        });
        return setModalVisible(true);
      }
      if (!price.trim()) {
        setModalConfig({
          type: 'error',
          title: 'Missing Price',
          message: 'Price is required when providing a redemption URL.',
          confirmText: 'OK',
        });
        return setModalVisible(true);
      }
    }
    if (locationLink.trim() && !isHttps(locationLink)) {
      setModalConfig({
        type: 'error',
        title: 'Invalid Location Link',
        message: 'Location link must start with “https://”.',
        confirmText: 'OK',
      });
      return setModalVisible(true);
    }
    if (price.trim() && isNaN(parseFloat(price))) {
      setModalConfig({
        type: 'error',
        title: 'Invalid Price',
        message: 'Please enter a valid numeric price.',
        confirmText: 'OK',
      });
      return setModalVisible(true);
    }

    setSubmitting(true);
    try {
      const timestamp = serverTimestamp();
      const merchantIdArg = isAdmin ? selectedBiz!.id : user!.uid;
      const businessNameArg = isAdmin
        ? selectedBiz!.businessName
        : user!.username || '';
      const merchantUsernameArg = isAdmin
        ? selectedBiz!.username
        : user!.username || '';

        let finalProductImageUrl = productImageUri;

if (productImageUri && productImageUri.startsWith('file://')) {
  finalProductImageUrl = await uploadImage(productImageUri, `products/productImages/${productId}.jpg`);
}

        

      const payload: Record<string, any> = {
        name: title.trim(),
        businessName: businessNameArg.trim(),
        merchantId: merchantIdArg,
        merchantUsername: merchantUsernameArg,
        imageUrl: imageUri,
        productImageUrl: finalProductImageUrl, // product-only image
        price: price.trim() || null,
        optionalURL: optionalURL.trim() || null,
        description: description.trim() || null,
        category,
        featured,
        promoCode: promoCode ? promoCode.slug : null,
        /*discountPercentage: promoCode ? promoCode.discountPercentage : null,*/
        discountPercentage:promoCode && typeof promoCode.discountPercentage === 'number'? promoCode.discountPercentage: null,
        locationName: locationName.trim() || null,
        locationLink: locationLink.trim() || null,
        type: 'product',
        updatedAt: timestamp,
      };

      await firestore()
        .collection(isAdmin ? 'products' : 'merchantSubmissions')
        .doc(productId)
        .update(payload);

      await invalidateProductsCache(category);

      setModalConfig({
        type: 'success',
        title: 'Updated',
        message: 'Product updated successfully.',
        confirmText: 'OK',
        onConfirm: () => {
          setModalVisible(false);
          navigation.goBack();
        },
      });
      setModalVisible(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err: any) {
      console.error(err);
      setErrorBanner(err.message || 'Update failed');
      setModalConfig({
        type: 'error',
        title: 'Error',
        message: err.message || 'Could not update product.',
        confirmText: 'OK',
      });
      setModalVisible(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSubmitting(false);
    }
  }, [
    title,
    category,
    promoCode,
    price,
    optionalURL,
    locationLink,
    description,
    featured,
    imageUri,
    locationName,
    selectedBiz,
    isAdmin,
    user,
    productId,
  ]);

  /* ─── styles (unchanged) ─────────────────────────────────── */
  const styles = useMemo(
    () =>
      StyleSheet.create({
        safe: { flex: 1, backgroundColor: APP_COLORS.background },
        loadingOverlay: {
          ...StyleSheet.absoluteFillObject,
          backgroundColor: 'rgba(0,0,0,0.2)',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 10,
        },
        errorBox: {
          backgroundColor: '#fff1f1',
          padding: LAYOUT_CONSTANTS.mediumSpacing,
          borderRadius: LAYOUT_CONSTANTS.mediumRadius,
          marginBottom: LAYOUT_CONSTANTS.mediumSpacing,
          borderWidth: 1,
          borderColor: APP_COLORS.danger,
        },
        errorText: {
          ...TYPOGRAPHY.body,
          color: APP_COLORS.danger,
          fontWeight: '600',
        },
        scroll: {
          paddingHorizontal: LAYOUT_CONSTANTS.horizontalPadding,
          paddingTop: LAYOUT_CONSTANTS.verticalPadding,
        },
        headerInput: {
          ...TYPOGRAPHY.header,
          fontSize: 24,
          color: APP_COLORS.text,
          marginBottom: LAYOUT_CONSTANTS.largeSpacing,
          borderBottomWidth: 2,
          borderColor: APP_COLORS.inputBorder,
          paddingVertical: LAYOUT_CONSTANTS.smallSpacing,
        },
        label: {
          ...TYPOGRAPHY.body,
          fontWeight: '600',
          color: APP_COLORS.text,
          marginBottom: LAYOUT_CONSTANTS.smallSpacing / 2,
        },
        input: {
          backgroundColor: APP_COLORS.white,
          borderRadius: 8,
          padding: 12,
          color: APP_COLORS.text,
          borderWidth: 1,
          borderColor: APP_COLORS.inputBorder,
          marginBottom: LAYOUT_CONSTANTS.largeSpacing,
        },
        divider: { height: 1, backgroundColor: '#eee' },
        listItem: { padding: 16 },
        listItemText: { ...TYPOGRAPHY.body, fontSize: 16 },
      }),
    [insets],
  );

  /* ─── splash while product loads ─────────────────────────── */
  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <ActivityIndicator size="large" color={APP_COLORS.accent} />
      </SafeAreaView>
    );
  }

  /* ─── render ─────────────────────────────────────────────── */
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{
            paddingBottom:
              LAYOUT_CONSTANTS.saveButtonHeight + insets.bottom + 16,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {errorBanner && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorBanner}</Text>
            </View>
          )}

          {/* Title */}
          <TextInput
            style={styles.headerInput}
            placeholder="Product Title"
            placeholderTextColor={APP_COLORS.textSecondary}
            value={title}
            onChangeText={setTitle}
          />

          {/* Merchant selector (admin) */}
          {isAdmin && (
            <>
              <Text style={styles.label}>Business Name *</Text>
              <Pressable onPress={() => setBizModal(true)}>
                <Text style={[styles.input, { paddingVertical: 14 }]}>
                  {selectedBiz
                    ? `${selectedBiz.businessName} — ${selectedBiz.email}`
                    : 'Select Merchant'}
                </Text>
              </Pressable>
            </>
          )}

          {/* Image */}
          <Text style={styles.label}>Cover Image</Text>
          <CoverImagePicker
            storagePath="products/images"
            initialUri={imageUri}
            onImagePicked={setImageUri}
          />

                  {/* Product Image */}
<Text style={styles.label}>Product Image</Text>
<CoverImagePicker
  storagePath="products/productImages"
  initialUri={productImageUri}
  onImagePicked={setProductImageUri}
/>

          {/* Category */}
          <Text style={styles.label}>Category *</Text>
          <CategorySelectorDropdown
            category={category}
            categories={categories}
            categoriesLoading={catsLoading}
            onCategoryChange={setCategory}
          />

          {/* Featured */}
          <FeaturedButton
            featured={featured}
            onFeaturedToggle={v => {
              LayoutAnimation.configureNext(
                LayoutAnimation.Presets.easeInEaseOut,
              );
              setFeatured(v);
            }}
          />

          {/* Price */}
          <Text style={styles.label}>Price (optional)</Text>
          <TextInput
            style={styles.input}
            keyboardType="numeric"
            placeholder="e.g. 150"
            value={price}
            onChangeText={setPrice}
          />

          {/* Redemption URL Redemption URL (HTTPS, requires price)*/}
          <Text style={styles.label}>
            Redemption URL
          </Text>
          <TextInput
            style={styles.input}
            placeholder="https://…"
            autoCapitalize="none"
            value={optionalURL}
            onChangeText={setOptionalURL}
          />

          {/* Description */}
          <Text style={styles.label}>Description</Text>
          <TextInput
            style={[styles.input, { height: 80 }]}
            multiline
            placeholder="Describe product…"
            value={description}
            onChangeText={setDescription}
          />

          {/* Promo Code */}
          <Text style={styles.label}>Promo Code</Text>
          <Pressable onPress={() => setPromoModal(true)}>
            <Text style={[styles.input, { paddingVertical: 14 }]}>
              {promoCode
                ? `${promoCode.slug.toUpperCase()}${
                  typeof promoCode.discountPercentage === 'number' && promoCode.discountPercentage > 0
                  ? ` — ${promoCode.discountPercentage}% OFF`
                  : ''
                }`
                : 'Select Promo Code'}
            </Text>
          </Pressable>

          {/* Location */}
          <Text style={styles.label}>Location Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Cairo"
            value={locationName}
            onChangeText={setLocationName}
          />
          <Text style={styles.label}>Location Link (HTTPS)</Text>
          <TextInput
            style={styles.input}
            placeholder="https://maps.google.com/…"
            autoCapitalize="none"
            value={locationLink}
            onChangeText={setLocationLink}
          />
        </ScrollView>

        {/* Save button */}
        <View
          style={{
            paddingHorizontal: LAYOUT_CONSTANTS.horizontalPadding,
            paddingBottom: insets.bottom + 16,
          }}
        >
          <SaveButton
            onPress={handleSubmit}
            isSubmitting={submitting}
            disabled={submitting}
          />
        </View>

        {/* Loading overlay */}
        {submitting && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={APP_COLORS.accent} />
          </View>
        )}

        {/* Feedback modal */}
        <CustomModal
          visible={modalVisible}
          onClose={() => setModalVisible(false)}
          {...modalConfig}
        />

        {/* Promo Code selector */}
        <Modal
          visible={promoModal}
          animationType="slide"
          onRequestClose={() => setPromoModal(false)}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: APP_COLORS.background }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                padding: 16,
                borderBottomWidth: 1,
                borderColor: '#eee',
              }}
            >
              <Pressable onPress={() => setPromoModal(false)}>
                <Ionicons name="chevron-back" size={24} color={APP_COLORS.text} />
              </Pressable>
              <Text style={{ flex: 1, textAlign: 'center', ...TYPOGRAPHY.body }}>
                Select Promo Code
              </Text>
            </View>
            <PromoCodeSelector
              onSelect={p => {
                setPromoCode(p);
                setPromoModal(false);
              }}
            />
          </SafeAreaView>
        </Modal>

        {/* Merchant picker (admin) */}
        {isAdmin && (
          <Modal
            visible={bizModal}
            animationType="slide"
            onRequestClose={() => setBizModal(false)}
          >
            <SafeAreaView style={{ flex: 1, backgroundColor: APP_COLORS.background }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: 16,
                  borderBottomWidth: 1,
                  borderColor: '#eee',
                }}
              >
                <Pressable onPress={() => setBizModal(false)}>
                  <Ionicons name="chevron-back" size={24} color={APP_COLORS.text} />
                </Pressable>
                <Text style={{ flex: 1, textAlign: 'center', ...TYPOGRAPHY.body }}>
                  Select Merchant
                </Text>
              </View>

              <View style={{ padding: 16 }}>
                <SearchBar
                  value={bizSearch}
                  onChangeText={setBizSearch}
                  placeholder="Search merchants…"
                />
              </View>

              {bizLoading ? (
                <ActivityIndicator style={{ marginTop: 32 }} size="large" />
              ) : (
                <FlatList
                  data={filteredBiz}
                  keyExtractor={b => b.id}
                  renderItem={({ item }) => (
                    <Pressable
                      style={styles.listItem}
                      onPress={() => {
                        setSelectedBiz(item);
                        setBizModal(false);
                      }}
                    >
                      <Text style={styles.listItemText}>
                        {item.businessName} — {item.username}
                      </Text>
                    </Pressable>
                  )}
                  ItemSeparatorComponent={() => <View style={styles.divider} />}
                />
              )}
            </SafeAreaView>
          </Modal>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
import storage from '@react-native-firebase/storage';

/**
 * رفع صورة على Firebase Storage وإرجاع الرابط النهائي (downloadURL)
 * @param localUri مسار الصورة المحلية (file://...)
 * @param storagePath مسار التخزين داخل Firebase Storage، مثال: "products/productImages/12345.jpg"
 * @returns رابط الصورة بعد رفعها على Firebase
 */
async function uploadImage(localUri: string, storagePath: string): Promise<string> {
  if (!localUri.startsWith('file://')) {
    // الصورة بالفعل URL خارجي
    return localUri;
  }

  const reference = storage().ref(storagePath);

  // رفع الصورة
  await reference.putFile(localUri.replace('file://', ''));

  // الحصول على رابط التحميل النهائي
  const downloadURL = await reference.getDownloadURL();
  return downloadURL;
}