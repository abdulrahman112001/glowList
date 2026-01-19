/* ──────────────────────────────────────────────────────────────────────
   EditArticle.tsx · Update an existing article in the Admin panel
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
} from 'react-native';
import DraggableFlatList, {
  RenderItemParams,
  DragEndParams,
  ScaleDecorator,
} from 'react-native-draggable-flatlist';
import * as Haptics from 'expo-haptics';
import firestore from '@react-native-firebase/firestore';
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
import {
  invalidateArticlesCache,
} from '../../utils/firebaseHelpers';

import CustomModal, {
  CustomModalProps,
} from '../../../../common/components/CustomModal';
import SegmentItem from '../../components/SegmentItem';
import CoverImagePicker from '../../components/CoverImagePicker';
import CategorySelectorDropdown from '../../components/CategorySelectorDropdown';
import FeaturedButton from '../../components/FeaturedButton';
import AddContentGrid from '../../components/AddContentGrid';
import SaveButton from '../../components/submitButton';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

/* Global catalogue hook ­------------------------------------------------ */
import { useProductsCatalog } from '../../../../common/hooks/useProductsCatalog';

/* Navigation typings ­--------------------------------------------------- */
type RootStackParamList = {
  EditArticle: { article: Article };
};
type Props = NativeStackScreenProps<RootStackParamList, 'EditArticle'>;

/* Helper to create a blank segment ­------------------------------------ */
function makeSegment(type: SegmentType): ArticleSegment {
  const id = '_' + Math.random().toString(36).slice(2, 9);
  const base: Partial<ArticleSegment> = { id, type, style: {}, index: 0 };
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
      base.listItems = [
        {
          id: '_' + Math.random().toString(36).slice(2, 9),
          topic: '',
          text: '',
        },
      ];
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
  return base as ArticleSegment;
}

/* Reducer for segment operations ­------------------------------------- */
type SegmentAction =
  | { type: 'ADD'; segmentType: SegmentType }
  | { type: 'UPDATE'; id: string; key: keyof ArticleSegment; value: any }
  | { type: 'REMOVE'; id: string }
  | { type: 'REORDER'; data: ArticleSegment[] }
  | { type: 'RESET'; initial?: ArticleSegment[] };

function segmentsReducer(
  state: ArticleSegment[],
  action: SegmentAction
): ArticleSegment[] {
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
      return action.initial ?? [];
    default:
      return state;
  }
}

/* ────────────────────────────────────────────────────────────────────
   Component
───────────────────────────────────────────────────────────────────── */
export default function EditArticleScreen({ route, navigation }: Props) {
  /* Base article data -------------------------------------------------- */
  const initial = route.params.article;
  const insets = useSafeAreaInsets();

  /* Form state --------------------------------------------------------- */
  const [title, setTitle] = useState(initial.title);
  const [coverUri, setCoverUri] = useState<string | null>(
    initial.coverImageUri
  );
  const [category, setCategory] = useState(initial.category);
  const [featured, setFeatured] = useState(initial.featured);
  const [segments, dispatch] = useReducer(
    segmentsReducer,
    initial.segments || []
  );
  const [categories, setCategories] = useState<string[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalConfig, setModalConfig] = useState<
    Omit<CustomModalProps, 'visible' | 'onClose'>
  >({});
  const [modalVisible, setModalVisible] = useState(false);

  const flatListRef = useRef<any>(null);

  /* Global product catalogue ------------------------------------------ */
  const {
    products: allProducts,
    loading: productsLoading,
    error: productsError,
  } = useProductsCatalog();

  /* One-time category fetch ------------------------------------------- */
  useEffect(() => {
    (async () => {
      try {
        const snap = await firestore()
          .collection('categories')
          .where('categoryType', '==', 'article')
          .get();
        const names = Array.from(
  new Set(
    snap.docs
      .map(d => (d.data() as any).name as string | undefined)
      .filter((n): n is string => typeof n === 'string' && n.length > 0)
  )
);

setCategories(names); 
      } catch (e) {
        console.error(e);
        setError('Failed to load categories.');
      } finally {
        setCategoriesLoading(false);
      }
    })();
  }, []);

  /* Segment helpers ---------------------------------------------------- */
  const handleAddSegment = useCallback(
    (type: SegmentType) => {
      dispatch({ type: 'ADD', segmentType: type });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      flatListRef.current?.scrollToEnd({ animated: true });
    },
    []
  );

  const renderSegmentItem = useCallback(
    ({ item, drag, isActive }: RenderItemParams<ArticleSegment>) => (
      <ScaleDecorator>
        <SegmentItem
          item={item}
          drag={drag}
          isActive={isActive}
          allProducts={allProducts}
          onUpdate={(id, key, value) =>
            dispatch({ type: 'UPDATE', id, key, value })
          }
          onDelete={id => {
            setModalConfig({
              type: 'confirm',
              title: 'Delete Segment?',
              message: 'This cannot be undone.',
              confirmText: 'Delete',
              cancelText: 'Cancel',
              onConfirm: () => {
                dispatch({ type: 'REMOVE', id });
                setModalVisible(false);
              },
            });
            setModalVisible(true);
          }}
        />
      </ScaleDecorator>
    ),
    [allProducts]
  );

  const onDragEnd = useCallback(
    ({ data }: DragEndParams<ArticleSegment>) =>
      dispatch({ type: 'REORDER', data }),
    []
  );

  /* Save (update) ------------------------------------------------------ */
  const handleSaveUpdate = useCallback(async () => {
    Keyboard.dismiss();
    setSubmitting(true);
    setError(null);

    if (!title.trim() || !coverUri || !category || segments.length === 0) {
      setError(
        'Please provide a title, cover image, category and at least one segment.'
      );
      setSubmitting(false);
      return;
    }

    try {
      await firestore()
        .collection('articles')
        .doc(initial.id)
        .update({
          title: title.trim(),
          coverImageUri: coverUri,
          category,
          featured,
          segments,
          updatedAt: firestore.FieldValue.serverTimestamp(),
        });

      /* make the update visible in the client cache */
      await invalidateArticlesCache();
      navigation.goBack();
    } catch (e: any) {
      console.error(e);
      setError(e.message || 'Update failed.');
    } finally {
      setSubmitting(false);
    }
  }, [title, coverUri, category, featured, segments, initial.id, navigation]);

  /* Styles ------------------------------------------------------------- */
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
          borderBottomWidth: 2,
          borderColor: APP_COLORS.inputBorder,
          paddingVertical: LAYOUT_CONSTANTS.smallSpacing,
          color: APP_COLORS.text,
        },
        loadingContainer: {
          justifyContent: 'center',
          alignItems: 'center',
        },
        errorBox: {
          backgroundColor: '#fee',
          padding: LAYOUT_CONSTANTS.smallSpacing,
          borderRadius: 8,
          marginBottom: LAYOUT_CONSTANTS.mediumSpacing,
        },
        errorText: { color: APP_COLORS.danger },
      }),
    []
  );

  /* Render ------------------------------------------------------------- */
  return (
    <SafeAreaView
      style={[styles.container, { paddingBottom: insets.bottom }]}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={80}
      >
        <DraggableFlatList
          ref={flatListRef}
          data={segments}
          renderItem={renderSegmentItem}
          keyExtractor={item => item.id}
          onDragEnd={onDragEnd}
          ListHeaderComponent={
            <View style={styles.headerContainer}>
              {error && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}
              {productsError && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{productsError}</Text>
                </View>
              )}

              {/* Title -------------------------------------------------- */}
              <TextInput
                style={styles.titleInput}
                placeholder="Article Title"
                placeholderTextColor={APP_COLORS.textSecondary}
                value={title}
                onChangeText={setTitle}
                returnKeyType="done"
                autoCorrect
                autoCapitalize="sentences"
                {...(Platform.OS === 'ios' && {
                  clearButtonMode: 'while-editing',
                })}
              />

              {/* Cover image (unified picker) -------------------------- */}
              <CoverImagePicker
                storagePath={`articles/${initial.id}/cover`}
                initialUri={coverUri}
                onImagePicked={(url: string) => setCoverUri(url)}
              />

              {/* Category selector ------------------------------------ */}
              {categoriesLoading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator
                    size="large"
                    color={APP_COLORS.accent}
                  />
                </View>
              ) : (
                <CategorySelectorDropdown
                  category={category}
                  categories={categories}
                  categoriesLoading={categoriesLoading}
                  onCategoryChange={c => {
                    setCategory(c);
                    Haptics.impactAsync(
                      Haptics.ImpactFeedbackStyle.Light
                    );
                  }}
                />
              )}

              {/* Featured toggle & Add-segment grid ------------------- */}
              <FeaturedButton
                featured={featured}
                onFeaturedToggle={setFeatured}
              />
              <AddContentGrid onAddSegment={handleAddSegment} />
            </View>
          }
          contentContainerStyle={{
            paddingBottom: LAYOUT_CONSTANTS.largeSpacing * 3,
          }}
          keyboardShouldPersistTaps="handled"
        />

        <SaveButton
          onPress={handleSaveUpdate}
          isSubmitting={submitting}
          disabled={submitting || segments.length === 0 || productsLoading}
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