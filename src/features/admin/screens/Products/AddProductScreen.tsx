// path: src/features/admin/screens/Products/AddProductScreen.tsx
/* ───────────────────────────────────────────────────────────────
   AddProductScreen · Create a new product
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
  UIManager,
  Modal,
  FlatList,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import firestore from '@react-native-firebase/firestore';

import { useAuth } from '../../../../auth/context/AuthContext';
import {
  fetchAllCategories,
  fetchUsersPaginated,
  serverTimestamp,
  invalidateProductsCache,
} from '../../utils/firebaseHelpers';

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

/* ─────────────────────────────────────────────────────────────── */

type Biz = {
  id: string;
  businessName: string;
  username: string;
  email: string;
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const COVER_SIZE = SCREEN_WIDTH * 0.9;
const isHttps = (url: string) => /^https:\/\//i.test(url.trim());

/* ─────────────────────────────────────────────────────────────── */

const AddProductScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  useLayoutEffect(
    () => navigation.setOptions({ title: 'Add Product' }),
    [navigation],
  );

  /* ─── hooks / context ─────────────────────────────────────── */
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  /* ─── form state ───────────────────────────────────────────── */
  const [title, setTitle] = useState('');
  const [selectedBiz, setSelectedBiz] = useState<Biz | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null); // cover
  const [productImageUri, setProductImageUri] = useState<string | null>(null); // ✅ product image
  const [price, setPrice] = useState('');
  const [optionalURL, setOptionalURL] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [promoCode, setPromoCode] = useState<PromoCode | null>(null);
  const [locationName, setLocationName] = useState('');
  const [locationLink, setLocationLink] = useState('');

  /* ─── admin-only business list ─────────────────────────────── */
  const [businesses, setBusinesses] = useState<Biz[]>([]);
  const [bizLoading, setBizLoading] = useState(true);
  const [bizModalVisible, setBizModalVisible] = useState(false);
  const [bizSearch, setBizSearch] = useState('');

  /* ─── ui / feedback ────────────────────────────────────────── */
  const [submitting, setSubmitting] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [
    modalConfig,
    setModalConfig,
  ] = useState<Omit<CustomModalProps, 'visible' | 'onClose'>>({});
  const [promoModalVisible, setPromoModalVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* ─── load categories ─────────────────────────────────────── */
  useEffect(() => {
    let mounted = true;
    setCategoriesLoading(true);
    fetchAllCategories()
      .then(cats => {
        if (!mounted) return;
        const prodCats = cats
          .filter(c => c.categoryType === 'product')
          .map(c => c.name);
        setCategories(prodCats);
        if (prodCats.length) setCategory(prodCats[0]);
      })
      .finally(() => mounted && setCategoriesLoading(false));
    return () => {
      mounted = false;
    };
  }, []);

  /* ─── load businesses (admin) ─────────────────────────────── */
  useEffect(() => {
    if (!isAdmin) return;
    setBizLoading(true);
    fetchUsersPaginated(50)
      .then(({ users }) => {
        setBusinesses(users);
        if (users.length) setSelectedBiz(users[0]);
      })
      .finally(() => setBizLoading(false));
  }, [isAdmin]);

  /* ─── filtered businesses (search) ────────────────────────── */
  const filteredBusinesses = useMemo(() => {
    const term = bizSearch.trim().toLowerCase();
    if (!term) return businesses;
    return businesses.filter(b =>
      `${b.businessName} ${b.username} ${b.email}`
        .toLowerCase()
        .includes(term),
    );
  }, [bizSearch, businesses]);

  /* ─── submit handler ──────────────────────────────────────── */
  const handleSubmit = useCallback(async () => {
    Keyboard.dismiss();
    setError(null);

    /* validation ------------------------------------------------ */
    if (isAdmin && !selectedBiz) {
      setModalConfig({
        type: 'error',
        title: 'Missing Merchant',
        message: 'Please select a merchant before saving.',
        confirmText: 'OK',
      });
      setModalVisible(true);
      return;
    }
    if (!title.trim() || !category.trim()) {
      setModalConfig({
        type: 'error',
        title: 'Missing Fields',
        message: 'Title and category are required.',
        confirmText: 'OK',
      });
      setModalVisible(true);
      return;
    }
    if (optionalURL.trim()) {
      if (!isHttps(optionalURL)) {
        setModalConfig({
          type: 'error',
          title: 'Invalid URL',
          message: 'Redemption URL must start with “https://”.',
          confirmText: 'OK',
        });
        setModalVisible(true);
        return;
      }
      if (!price.trim()) {
        setModalConfig({
          type: 'error',
          title: 'Missing Price',
          message: 'Price is required when providing a redemption URL.',
          confirmText: 'OK',
        });
        setModalVisible(true);
        return;
      }
    }
    if (locationLink.trim() && !isHttps(locationLink)) {
      setModalConfig({
        type: 'error',
        title: 'Invalid Location Link',
        message: 'Location link must start with “https://”.',
        confirmText: 'OK',
      });
      setModalVisible(true);
      return;
    }
    if (price.trim() && isNaN(parseFloat(price))) {
      setModalConfig({
        type: 'error',
        title: 'Invalid Price',
        message: 'Please enter a valid numeric price.',
        confirmText: 'OK',
      });
      setModalVisible(true);
      return;
    }

    /* persist --------------------------------------------------- */
    setSubmitting(true);
    try {
      const merchantId = isAdmin ? selectedBiz!.id : user!.uid;
      const businessName = isAdmin
        ? selectedBiz!.businessName
        : user!.username || '';
      const merchantUsername = isAdmin
        ? selectedBiz!.username
        : user!.username || '';

      const payload: Record<string, any> = {
        name: title.trim(),
        businessName: businessName.trim(),
        merchantId,
        merchantUsername,
        imageUrl: imageUri, // cover
        productImageUrl: productImageUri, // ✅ product-only image
        price: price.trim() || null,
        optionalURL: optionalURL.trim() || null,
        description: description.trim() || null,
        category,
        featured,
        promoCode: promoCode ? promoCode.slug : null,
        locationName: locationName.trim() || null,
        locationLink: locationLink.trim() || null,
        createdAt: serverTimestamp(),
        type: 'product',
      };

      const collectionPath =
        user?.role === 'admin' ? 'products' : 'merchantSubmissions';
      const dataToSave =
        user?.role === 'admin'
          ? payload
          : { ...payload, status: 'pending' };

      await firestore().collection(collectionPath).add(dataToSave);
      await invalidateProductsCache(category);

      setModalConfig({
        type: 'success',
        title: 'Done',
        message: 'Product added successfully.',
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
      setError(err.message || 'Submission error');
      setModalConfig({
        type: 'error',
        title: 'Error',
        message: err.message || 'Failed to submit product.',
        confirmText: 'OK',
      });
      setModalVisible(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSubmitting(false);
    }
  }, [
    isAdmin,
    selectedBiz,
    title,
    category,
    optionalURL,
    price,
    imageUri,
    productImageUri,
    description,
    featured,
    promoCode,
    locationName,
    locationLink,
    user,
    navigation,
  ]);

  /* ─── styles (unchanged) ──────────────────────────────────── */
  const styles = useMemo(
    () =>
      StyleSheet.create({
        safe: { flex: 1, backgroundColor: APP_COLORS.background },
        container: { flex: 1 },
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
          fontSize: 16,
          color: APP_COLORS.text,
          borderWidth: 1,
          borderColor: APP_COLORS.inputBorder,
          marginBottom: LAYOUT_CONSTANTS.largeSpacing,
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
        divider: { height: 1, backgroundColor: '#eee' },
        listItem: { padding: 16 },
        listItemText: { ...TYPOGRAPHY.body, fontSize: 16 },
        loadingOverlay: {
          ...StyleSheet.absoluteFillObject,
          backgroundColor: 'rgba(0,0,0,0.2)',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 10,
        },
      }),
    [insets],
  );

  /* ─── render ──────────────────────────────────────────────── */
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <ScrollView
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingBottom:
              LAYOUT_CONSTANTS.saveButtonHeight + insets.bottom + 16,
          }}
        >
          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* title */}
          <Text style={styles.label}>Title *</Text>
          <TextInput
            style={styles.headerInput}
            placeholder="Product Title"
            placeholderTextColor={APP_COLORS.textSecondary}
            value={title}
            onChangeText={setTitle}
          />

          {/* business (admin) */}
          {isAdmin && (
            <>
              <Text style={styles.label}>Business Name *</Text>
              <Pressable onPress={() => setBizModalVisible(true)}>
                <Text style={[styles.input, { paddingVertical: 14 }]}>
                  {selectedBiz
                    ? `${selectedBiz.businessName} – ${selectedBiz.email}`
                    : 'Select Business'}
                </Text>
              </Pressable>
            </>
          )}

          {/* cover image */}
          <Text style={styles.label}>Cover Image</Text>
          <CoverImagePicker
            storagePath="products/images"
            initialUri={imageUri}
            onImagePicked={setImageUri}
          />

          {/* product image */}
          <Text style={styles.label}>Product Image</Text>
          <CoverImagePicker
            storagePath="products/productImages"
            initialUri={productImageUri}
            onImagePicked={setProductImageUri}
          />

          {/* category */}
          {categoriesLoading ? (
            <ActivityIndicator size="large" color={APP_COLORS.accent} />
          ) : (
            <CategorySelectorDropdown
              label="Category *"
              category={category}
              categories={categories}
              categoriesLoading={categoriesLoading}
              onCategoryChange={setCategory}
            />
          )}

          {/* featured */}
          <FeaturedButton
            featured={featured}
            onFeaturedToggle={v => {
              LayoutAnimation.configureNext(
                LayoutAnimation.Presets.easeInEaseOut,
              );
              setFeatured(v);
            }}
          />

          {/* price */}
          <Text style={styles.label}>Price (optional)</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. 150"
            keyboardType="numeric"
            value={price}
            onChangeText={setPrice}
          />

          {/* optional url Redemption URL */}
          <Text style={styles.label}>Redemption URL</Text>
          <TextInput
            style={styles.input}
            placeholder="https://…"
            autoCapitalize="none"
            value={optionalURL}
            onChangeText={setOptionalURL}
          />

          {/* description */}
          <Text style={styles.label}>Description</Text>
          <TextInput
            style={[styles.input, { height: 80 }]}
            placeholder="Describe product…"
            multiline
            value={description}
            onChangeText={setDescription}
          />

          {/* promo code */}
          <Text style={styles.label}>Promo Code </Text>
          <Pressable onPress={() => setPromoModalVisible(true)}>
            <Text style={[styles.input, { paddingVertical: 14 }]}>
              {promoCode
                ? `${promoCode.slug.toUpperCase()} – ${promoCode.discountPercentage}% OFF`
                : 'Select Promo Code'}
            </Text>
          </Pressable>

          {/* location */}
          <Text style={styles.label}>Location Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Cairo"
            value={locationName}
            onChangeText={setLocationName}
          />

          <Text style={styles.label}>Location Link&nbsp;(HTTPS)</Text>
          <TextInput
            style={styles.input}
            placeholder="https://maps.google.com/…"
            autoCapitalize="none"
            value={locationLink}
            onChangeText={setLocationLink}
          />
        </ScrollView>

        {/* save button */}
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

        {/* loading overlay */}
        {submitting && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={APP_COLORS.accent} />
          </View>
        )}

        {/* feedback modal */}
        <CustomModal
          visible={modalVisible}
          onClose={() => {
            setModalVisible(false);
            if (modalConfig.type === 'success') navigation.goBack();
          }}
          {...modalConfig}
        />

        {/* promo-code selector */}
        <Modal
          visible={promoModalVisible}
          animationType="slide"
          onRequestClose={() => setPromoModalVisible(false)}
        >
          <SafeAreaView
            style={{ flex: 1, backgroundColor: APP_COLORS.background }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                padding: 16,
                borderBottomWidth: 1,
                borderColor: '#eee',
              }}
            >
              <Pressable onPress={() => setPromoModalVisible(false)}>
                <Ionicons
                  name="chevron-back"
                  size={24}
                  color={APP_COLORS.text}
                />
              </Pressable>
              <Text
                style={{ flex: 1, textAlign: 'center', ...TYPOGRAPHY.body }}
              >
                Select Promo Code
              </Text>
              <View style={{ width: 24 }} />
            </View>
            <PromoCodeSelector
              onSelect={p => {
                setPromoCode(p);
                setPromoModalVisible(false);
              }}
            />
          </SafeAreaView>
        </Modal>

        {/* business picker (admin) */}
        {isAdmin && (
          <Modal
            visible={bizModalVisible}
            animationType="slide"
            onRequestClose={() => setBizModalVisible(false)}
          >
            <SafeAreaView
              style={{ flex: 1, backgroundColor: APP_COLORS.background }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: 16,
                  borderBottomWidth: 1,
                  borderColor: '#eee',
                }}
              >
                <Pressable onPress={() => setBizModalVisible(false)}>
                  <Ionicons
                    name="chevron-back"
                    size={24}
                    color={APP_COLORS.text}
                  />
                </Pressable>
                <Text
                  style={{
                    flex: 1,
                    textAlign: 'center',
                    ...TYPOGRAPHY.body,
                  }}
                >
                  Select Business
                </Text>
                <View style={{ width: 24 }} />
              </View>
              <SearchBar
                placeholder="Search business…"
                value={bizSearch}
                onChangeText={setBizSearch}
              />
              <FlatList
                data={filteredBusinesses}
                keyExtractor={item => item.id}
                ItemSeparatorComponent={() => <View style={styles.divider} />}
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => {
                      setSelectedBiz(item);
                      setBizModalVisible(false);
                    }}
                  >
                    <View style={styles.listItem}>
                      <Text style={styles.listItemText}>
                        {item.businessName} – {item.email}
                      </Text>
                    </View>
                  </Pressable>
                )}
              />
            </SafeAreaView>
          </Modal>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default AddProductScreen;