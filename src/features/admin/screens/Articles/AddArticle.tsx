// src/features/admin/screens/Articles/AddArticle.tsx

/* ──────────────────────────────────────────────────────────────────────
   AddArticle.tsx · Create / publish a new article from the Admin panel
   – Supports every segment type, cover upload, category pick, etc.
   – Injects the full product catalogue into each SegmentItem
────────────────────────────────────────────────────────────────────── */

import React, {
  useState,
  useEffect,
  useCallback,
  useReducer,
  useRef,
  useMemo,
} from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Platform,
  Keyboard,
  SafeAreaView,
  KeyboardAvoidingView,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import DraggableFlatList, {
  RenderItemParams,
  DragEndParams,
  ScaleDecorator,
} from 'react-native-draggable-flatlist';
import * as Haptics from 'expo-haptics';
import { v4 as uuidv4 } from 'uuid';

/* ── Firebase (native SDK) ─────────────────────────────────────────── */
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import crashlytics from '@react-native-firebase/crashlytics';

/* ── App-internal imports ──────────────────────────────────────────── */
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Article,
  ArticleSegment,
  SegmentType,
} from '../../types/articleTypes';
import {
  TYPOGRAPHY,
  LAYOUT_CONSTANTS,
  APP_COLORS,
} from '../../constants/appTheme';
import { fetchAllCategories, serverTimestamp } from '../../utils/firebaseHelpers';
import CustomModal, { CustomModalProps } from '../../../../common/components/CustomModal';
import SegmentItem from '../../components/SegmentItem';
import CoverImagePicker from '../../components/CoverImagePicker';
import CategorySelectorDropdown from '../../components/CategorySelectorDropdown';
import FeaturedButton from '../../components/FeaturedButton';
import AddContentGrid from '../../components/AddContentGrid';
import SaveButton from '../../components/submitButton';
import { useProductsCatalog } from '../../../../common/hooks/useProductsCatalog';

/* ────────────────────────────────────────────────────────────────────
   Helpers
────────────────────────────────────────────────────────────────────── */
function makeSegment(type: SegmentType): ArticleSegment {
  const id = '_' + Math.random().toString(36).substring(2, 9);
  const base: ArticleSegment = {
    id,
    type,
    thumbnailUrl: null,
    style: {},
    index: 0,
  };
  switch (type) {
    case 'text':
      base.content = '';
      break;
    case 'photo':
      base.caption = '';
      base.imageUri = null;
      break;
    case 'video':
      base.caption = '';
      base.videoUri = null;
      base.thumbnailUrl = null;
      break;
    case 'poll':
      base.pollQuestion = '';
      base.pollOptions = ['', ''];
      break;
    case 'list':
      base.listItems = [{ id: '_' + Math.random().toString(36).substring(2, 9), topic: '', text: '' }];
      break;
    case 'gallery':
      base.galleryUris = [];
      base.caption = '';
      break;
    case 'link_product':
      base.linkedProducts = [];
      break;
    case 'title':
      base.title = '';
      break;
  }
  return base;
}

type SegmentAction =
  | { type: 'ADD'; segmentType: SegmentType }
  | { type: 'UPDATE'; id: string; key: keyof ArticleSegment; value: any }
  | { type: 'REMOVE'; id: string }
  | { type: 'REORDER'; data: ArticleSegment[] }
  | { type: 'RESET' };

function segmentsReducer(state: ArticleSegment[], action: SegmentAction): ArticleSegment[] {
  switch (action.type) {
    case 'ADD':
      return [...state, makeSegment(action.segmentType)];
    case 'UPDATE':
      return state.map(seg =>
        seg.id === action.id ? { ...seg, [action.key]: action.value } : seg
      );
    case 'REMOVE':
      return state.filter(seg => seg.id !== action.id);
    case 'REORDER':
      return action.data;
    case 'RESET':
      return [];
    default:
      return state;
  }
}

/* ────────────────────────────────────────────────────────────────────
   Component
────────────────────────────────────────────────────────────────────── */
export default function AddArticleScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();

  // ─── Draft ID for cover storage folder
  const [draftArticleId] = useState<string>(() => uuidv4());

  /* form state */
  const [title, setTitle] = useState('');
  const [coverUri, setCoverUri] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('');
  const [categories, setCategories] = useState<string[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [segments, dispatch] = useReducer(segmentsReducer, []);
  const [submitting, setSubmitting] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState<Omit<CustomModalProps, 'visible' | 'onClose'>>({});
  const [error, setError] = useState<string | null>(null);

  const flatListRef = useRef<any>(null);

  /* global product catalogue */
  const {
    products: allProducts,
    loading: productsLoading,
    error: productsError,
  } = useProductsCatalog();

  // Fetch categories once
  useEffect(() => {
    let mounted = true;
    setCategoriesLoading(true);
    fetchAllCategories()
      .then(cats => {
        if (!mounted) return;
        const names = Array.from(
  new Set(
    cats                       // keep only article categories
      .filter(c => c.categoryType === 'article')
      .map(c => c.name)        // names are now unique
  )
);                              // ← names is assuredly string[]

setCategories(names);
        if (!category || !names.includes(category)) setCategory(names[0] || '');
      })
      .catch(err => {
        crashlytics().recordError(err as Error);
        setError('Could not load categories.');
      })
      .finally(() => {
        if (mounted) setCategoriesLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  /* Segment helpers */
  const handleAddSegment = useCallback((type: SegmentType) => {
    dispatch({ type: 'ADD', segmentType: type });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    flatListRef.current?.scrollToEnd({ animated: true });
  }, []);

  const showDeleteModal = useCallback((id: string) => {
    setModalConfig({
      type: 'confirm',
      title: 'Confirm Deletion',
      message: 'Are you sure you want to delete this segment? This action cannot be undone.',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      confirmColor: APP_COLORS.danger,
      onConfirm: () => {
        dispatch({ type: 'REMOVE', id });
        setModalVisible(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      },
    });
    setModalVisible(true);
  }, []);

  const renderSegmentItem = useCallback(
    ({ item, drag, isActive }: RenderItemParams<ArticleSegment>) => (
      <ScaleDecorator>
        <SegmentItem
          item={item}
          drag={drag}
          isActive={isActive}
          allProducts={allProducts}
          onUpdate={(id, key, value) => dispatch({ type: 'UPDATE', id, key, value })}
          onDelete={showDeleteModal}
        />
      </ScaleDecorator>
    ),
    [showDeleteModal, allProducts]
  );

  const onDragEnd = useCallback(
    ({ data }: DragEndParams<ArticleSegment>) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      dispatch({ type: 'REORDER', data });
    },
    []
  );

  /* Save (publish) article */
  const handleSaveArticle = async () => {
    Keyboard.dismiss();
    setSubmitting(true);
    setError(null);

    if (!title.trim() || !coverUri || !category || segments.length === 0) {
      setError('Please provide a title, cover image, category, and at least one segment.');
      setSubmitting(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    try {
      const user = auth().currentUser;
      if (!user) throw new Error('User not authenticated.');

      const articleData: Omit<Article, 'id'> = {
        title: title.trim(),
        coverImageUri: coverUri!,
        category,
        featured,
        segments,
        createdAt: serverTimestamp() as any,
        author: user.displayName || user.email || 'Anonymous',
        merchantId: user.uid,
      };

      await firestore().collection('articles').add(articleData);

      setModalConfig({
        type: 'success',
        title: 'Success',
        message: 'Article published successfully!',
        confirmText: 'OK',
        onConfirm: () => {
          setModalVisible(false);
          navigation.goBack();
        },
      });
      setModalVisible(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err: any) {
      crashlytics().recordError(err as Error);
      setError(err.message || 'Unexpected error while publishing.');
      setModalConfig({
        type: 'error',
        title: 'Error Publishing',
        message: err.message || 'An unexpected error occurred.',
      });
      setModalVisible(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSubmitting(false);
    }
  };

  /* Styles */
  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: APP_COLORS.background },
        headerContainer: {
          paddingHorizontal: LAYOUT_CONSTANTS.horizontalPadding,
          paddingTop: LAYOUT_CONSTANTS.verticalPadding,
          paddingBottom: LAYOUT_CONSTANTS.largeSpacing,
        },
        titleInput: {
          ...TYPOGRAPHY.header,
          marginBottom: LAYOUT_CONSTANTS.largeSpacing,
          paddingVertical: LAYOUT_CONSTANTS.smallSpacing,
          borderBottomWidth: 2,
          borderColor: APP_COLORS.inputBorder,
          paddingBottom: LAYOUT_CONSTANTS.mediumSpacing,
          color: APP_COLORS.text,
          fontSize: 24,
        },
        addContentSpacer: {
          height: LAYOUT_CONSTANTS.largeSpacing * 2,
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: LAYOUT_CONSTANTS.horizontalPadding,
        },
        addContentSpacerText: {
          ...TYPOGRAPHY.body,
          color: APP_COLORS.textSecondary,
          textAlign: 'center',
          fontWeight: '600',
        },
        errorContainer: {
          padding: LAYOUT_CONSTANTS.largeSpacing,
          backgroundColor: '#fff1f1',
          borderRadius: LAYOUT_CONSTANTS.mediumRadius,
          margin: LAYOUT_CONSTANTS.largeSpacing,
          alignItems: 'center',
          borderWidth: 1,
          borderColor: APP_COLORS.danger,
        },
        errorText: { ...TYPOGRAPHY.body, color: APP_COLORS.danger, fontWeight: '600' },
        loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
      }),
    []
  );

  /* Header */
  const ListHeader = useMemo(
    () => (
      <View style={styles.headerContainer}>
        {error && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
        {productsError && (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>{productsError}</Text>
          </View>
        )}

        <TextInput
          style={styles.titleInput}
          placeholder="Article Title"
          placeholderTextColor={APP_COLORS.textSecondary}
          value={title}
          onChangeText={setTitle}
          blurOnSubmit
          returnKeyType="done"
          autoCorrect
          autoCapitalize="sentences"
          {...(Platform.OS === 'ios' && { clearButtonMode: 'while-editing' })}
        />

        {/* Cover Image Picker */}
        <CoverImagePicker
          storagePath={`articles/${draftArticleId}/cover`}
          initialUri={coverUri}
          onImagePicked={(url: string) => setCoverUri(url)}
        />

        {categoriesLoading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={APP_COLORS.accent} />
          </View>
        ) : (
          <CategorySelectorDropdown
            category={category}
            categories={categories}
            categoriesLoading={categoriesLoading}
            onCategoryChange={c => {
              setCategory(c);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }}
            label="Article Category"
            placeholder="Choose a Category"
          />
        )}

        <FeaturedButton
          featured={featured}
          onFeaturedToggle={v => {
            setFeatured(v);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          }}
        />

        <AddContentGrid onAddSegment={handleAddSegment} />

        {segments.length === 0 && (
          <View style={styles.addContentSpacer}>
            <Text style={styles.addContentSpacerText}>
              Start adding content below!
            </Text>
          </View>
        )}
      </View>
    ),
    [
      error,
      productsError,
      title,
      coverUri,
      categoriesLoading,
      category,
      categories,
      featured,
      segments.length,
      handleAddSegment,
    ]
  );

  /* Render */
  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 20}
      >
        <DraggableFlatList
          ref={flatListRef}
          data={segments}
          renderItem={renderSegmentItem}
          keyExtractor={item => item.id}
          onDragEnd={onDragEnd}
          onDragBegin={() =>
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
          }
          ListHeaderComponent={ListHeader}
          contentContainerStyle={{
            paddingBottom:
              LAYOUT_CONSTANTS.saveButtonHeight +
              LAYOUT_CONSTANTS.largeSpacing * 3 +
              insets.bottom,
          }}
          initialNumToRender={6}
          maxToRenderPerBatch={8}
          windowSize={10}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        />

        <SaveButton
          onPress={handleSaveArticle}
          isSubmitting={submitting}
          disabled={submitting || productsLoading}
        />

        <CustomModal
          visible={modalVisible}
          onClose={() => setModalVisible(false)}
          {...modalConfig}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}