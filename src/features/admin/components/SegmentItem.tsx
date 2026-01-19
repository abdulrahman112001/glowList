/* ──────────────────────────────────────────────────────────────────────────
   SegmentItem.tsx · Editor card for a single article segment
   – Handles uploads, gallery & list editing, polls, product linking, titles
   – NEW ❶: Product selector shows **one product per row**
   – NEW ❷: Instant client-side **search bar** inside the selector
   – Self-heals product-link segments: removes dead products / segments
────────────────────────────────────────────────────────────────────────── */

import React, {
  memo,
  useCallback,
  useState,
  useEffect,
  useMemo,
} from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  StyleSheet,
  ActivityIndicator,
  Pressable,
  Platform,
  LayoutAnimation,
  Modal,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  FadeIn,
  FadeOut,
} from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { debounce } from 'lodash';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useNavigation } from '@react-navigation/native';

import crashlytics from '@react-native-firebase/crashlytics';
import firestore, { firebase } from '@react-native-firebase/firestore';

import {
  pickAndUploadImage,
  pickAndUploadVideo,
  cacheImage,
} from '../utils/firebaseHelpers';

import { ArticleSegment, ProductLink } from '../types/articleTypes';
import { APP_COLORS, TYPOGRAPHY, LAYOUT_CONSTANTS } from '../constants/appTheme';
import Loader from '../../../common/components/Loader';

const SCREEN_WIDTH = Dimensions.get('window').width;
const HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 };
const TINY_SPACING = 4;
const ACTIVE_QUERY_FIELD = 'status';
const ACTIVE_VALUE = 'active';

/** Split an array into ≤10-item chunks for Firestore “in” queries. */
const chunk = <T,>(arr: T[], size = 10) =>
  Array.from({ length: Math.ceil(arr.length / size) }, (_, i) =>
    arr.slice(i * size, i * size + size)
  );

interface Props {
  item: ArticleSegment;
  drag: () => void;
  isActive: boolean;
  onUpdate: (id: string, key: keyof ArticleSegment, value: any) => void;
  onDelete: (id: string) => void;
  /** Optional: full product list injected from AddArticle.tsx */
  allProducts?: ProductLink[];
}

const SegmentItem: React.FC<Props> = memo(
  ({ item, drag, isActive, onUpdate, onDelete, allProducts }) => {
    /* ── generic upload state ───────────────────────────────────────── */
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);

    /* ── cache single imageUri for immediate display ───────────────── */
    const [cachedUri, setCachedUri] = useState<string | null>(null);
    useEffect(() => {
      let mounted = true;
      if (item.type === 'photo' && item.imageUri) {
        cacheImage(item.imageUri)
          .then(local => {
            if (mounted) setCachedUri(local ?? item.imageUri!);
          })
          .catch(() => {
            if (mounted) setCachedUri(item.imageUri!);
          });
      } else {
        setCachedUri(null);
      }
      return () => {
        mounted = false;
      };
    }, [item.imageUri, item.type]);

    /* ── cache gallery images ───────────────────────────────────────── */
    const [galleryCache, setGalleryCache] = useState<Record<string, string>>(
      {}
    );
    useEffect(() => {
      if (item.type !== 'gallery') return;
      let mounted = true;
      (item.galleryUris ?? []).forEach(uri => {
        if (galleryCache[uri]) return;
        cacheImage(uri)
          .then(local => {
            if (!mounted) return;
            setGalleryCache(m => ({ ...m, [uri]: local ?? uri }));
          })
          .catch(() => {
            if (!mounted) return;
            setGalleryCache(m => ({ ...m, [uri]: uri }));
          });
      });
      return () => {
        mounted = false;
      };
    }, [item.galleryUris]);

    /* ── video player & aspect ratio ───────────────────────────────── */
    const [ratio, setRatio] = useState(16 / 9);
    const player = useVideoPlayer(
      item.type === 'video' && item.videoUri ? item.videoUri : null,
      p => p && (p.loop = true)
    );

    const overlay = useSharedValue(0);
    useEffect(() => {
      LayoutAnimation.configureNext(
        LayoutAnimation.Presets.easeInEaseOut
      );
      overlay.value = withTiming(uploading ? 1 : 0, { duration: 200 });
    }, [uploading]);
    const overlayStyle = useAnimatedStyle(() => ({
      opacity: overlay.value,
      pointerEvents: uploading ? 'auto' : 'none',
    }));

    const haptic = useCallback(() => {
      Platform.OS !== 'web' &&
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }, []);

    const debouncedUpdate = useCallback(
      debounce((id: string, key: keyof ArticleSegment, val: any) => {
        onUpdate(id, key, val);
      }, 350),
      [onUpdate]
    );

    const onMediaLoad = useCallback((e: any) => {
      const { width, height } =
        e?.nativeEvent?.source || e.nativeEvent;
      width && height && setRatio(width / height);
    }, []);

    /* ── pick & upload photo/video ──────────────────────────────────── */
    const handlePickMedia = useCallback(
      async (type: 'photo' | 'video') => {
        haptic();
        setUploading(true);
        setProgress(0);
        const prog = (p: number) => setProgress(p);

        try {
          if (type === 'photo') {
            const { url, localUri } = await pickAndUploadImage(
              'articles/media',
              prog
            );
            if (item.type === 'gallery') {
              // preview immediately in gallery
              setGalleryCache(m => ({ ...m, [url]: localUri }));
              onUpdate(
                item.id,
                'galleryUris',
                [...(item.galleryUris ?? []), url]
              );
            } else {
              setCachedUri(localUri);
              onUpdate(item.id, 'imageUri', url);
            }
          } else {
            const { url, thumbnailUrl } =
              await pickAndUploadVideo('articles/media', prog);
            onUpdate(item.id, 'videoUri', url);
            onUpdate(item.id, 'thumbnailUrl', thumbnailUrl);
          }
        } catch (err: any) {
          crashlytics().recordError(err);
        } finally {
          setUploading(false);
          setProgress(0);
        }
      },
      [item, onUpdate, haptic]
    );

    /* ── product-link modal state ───────────────────────────────────── */
    const [modalVisible, setModalVisible] = useState(false);
    const [products, setProducts] = useState<ProductLink[]>(
      () => allProducts ?? []
    );
    const [loadingProducts, setLoadingProducts] = useState<boolean>(
      !allProducts?.length
    );
    const [catalogError, setCatalogError] = useState<string | null>(null);
    const [selectedIds, setSelectedIds] = useState<string[]>(
      (item.linkedProducts ?? []).map(p => p.id)
    );
    const [search, setSearch] = useState('');
    const navigation = useNavigation<any>();

    /* derived data – filter on search (case-insensitive) */
    const filteredProducts = useMemo(() => {
      const q = search.trim().toLowerCase();
      if (!q) return products;
      return products.filter(
        p =>
          p.name.toLowerCase().includes(q) ||
          (p.merchantName ?? '').toLowerCase().includes(q)
      );
    }, [products, search]);

    /* catalogue loader – prefers injected list, falls back to query */
    useEffect(() => {
      if (!modalVisible) return;
      let mounted = true;

      const load = async () => {
        if (allProducts?.length) {
          setProducts(allProducts);
          setLoadingProducts(false);
          setCatalogError(null);
          return;
        }

        setLoadingProducts(true);
        setCatalogError(null);

        try {
          const snap = await firestore()
            .collection('products')
            .where(ACTIVE_QUERY_FIELD, '==', ACTIVE_VALUE)
            .get();

          if (!mounted) return;
          const list: ProductLink[] = snap.docs.map(d => {
            const p = d.data() as any;
            return {
              id: d.id,
              name: p.name,
              price: p.price,
              imageUrl: p.imageUrl,
              optionalURL: p.optionalURL ?? '',
              description: p.description ?? '',
              promoCode: p.promoCode ?? '',
              discountPercentage: p.discountPercentage ?? 0,
              ratingCount: p.ratingCount ?? 0,
              ratingTotal: p.ratingTotal ?? 0,
              merchantName: p.merchantName ?? '',
            };
          });
          setProducts(list);
        } catch (err) {
          crashlytics().recordError(err as Error);
          mounted && setCatalogError('Unable to load products.');
        } finally {
          mounted && setLoadingProducts(false);
        }
      };

      load();
      return () => {
        mounted = false;
      };
    }, [modalVisible, allProducts]);

    /* if AddArticle injects later, refresh immediately */
    useEffect(() => {
      if (modalVisible && allProducts?.length) {
        setProducts(allProducts);
        setLoadingProducts(false);
        setCatalogError(null);
      }
    }, [allProducts, modalVisible]);

    /* ── self-healing: purge removed products ───────────────────────── */
    useEffect(() => {
      if (item.type !== 'link_product') return;
      const links = item.linkedProducts ?? [];
      if (!links.length) return;

      let cancelled = false;
      (async () => {
        try {
          const ids = links.map(p => p.id);
          const alive = new Set<string>();

          for (const slice of chunk(ids)) {
            const snap = await firestore()
              .collection('products')
              .where(
                firebase.firestore.FieldPath.documentId(),
                'in',
                slice
              )
              .get();
            snap.forEach(d => alive.add(d.id));
          }

          if (cancelled) return;
          const kept = links.filter(p => alive.has(p.id));
          if (kept.length === links.length) return;
          if (kept.length) {
            onUpdate(item.id, 'linkedProducts', kept);
          } else {
            onDelete(item.id);
          }
        } catch (err) {
          console.error('[SegmentItem] link validation error', err);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [item.id, item.type, item.linkedProducts, onUpdate, onDelete]);

    /* ── render: product-link UI ────────────────────────────────────── */
    const renderLinkProduct = () => {
      const links = item.linkedProducts ?? [];
      return (
        <View style={styles.section}>
          <Pressable
            style={styles.linkButton}
            onPress={() => {
              setSelectedIds(links.map(p => p.id));
              setModalVisible(true);
            }}
          >
            <Ionicons
              name="pricetag"
              size={20}
              color={APP_COLORS.text}
            />
            <Text style={styles.linkButtonText}>
              {links.length
                ? `Linked (${links.length})`
                : 'Link Products'}
            </Text>
          </Pressable>

          <FlatList
            horizontal
            data={links}
            keyExtractor={p => p.id}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item: p }) => (
              <Pressable
                style={styles.productCard}
                onPress={() =>
                  navigation.navigate('ProductDetails', {
                    product: p,
                  })
                }
              >
                {p.imageUrl ? (
                  <Image
                    source={{ uri: p.imageUrl }}
                    style={styles.cardImage}
                  />
                ) : (
                  <View
                    style={[styles.cardImage, styles.placeholder]}
                  >
                    <Ionicons
                      name="image-outline"
                      size={32}
                      color="#ccc"
                    />
                  </View>
                )}
                <Text
                  style={styles.cardTitle}
                  numberOfLines={1}
                >
                  {p.name}
                </Text>
                <Text style={styles.cardSubtitle}>
                  {p.price}
                </Text>
                <Pressable
                  style={styles.cardRemove}
                  onPress={() =>
                    onUpdate(
                      item.id,
                      'linkedProducts',
                      links.filter(x => x.id !== p.id)
                    )
                  }
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={APP_COLORS.danger}
                  />
                </Pressable>
              </Pressable>
            )}
          />

          <Modal
            visible={modalVisible}
            transparent
            animationType="slide"
          >
            <SafeAreaView style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <Text style={styles.modalTitle}>
                  Select Products
                </Text>

                {/* 🔍 search bar */}
                <View style={styles.searchRow}>
                  <Ionicons
                    name="search"
                    size={20}
                    color={APP_COLORS.textSecondary}
                  />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search products"
                    placeholderTextColor={
                      APP_COLORS.placeholder
                    }
                    value={search}
                    onChangeText={setSearch}
                    returnKeyType="search"
                  />
                  {search.length > 0 && (
                    <TouchableOpacity
                      onPress={() => setSearch('')}
                    >
                      <Ionicons
                        name="close-circle"
                        size={20}
                        color={APP_COLORS.placeholder}
                      />
                    </TouchableOpacity>
                  )}
                </View>

                {loadingProducts && (
                  <ActivityIndicator
                    size="large"
                    color={APP_COLORS.text}
                    style={{ marginVertical: 24 }}
                  />
                )}

                {catalogError && !loadingProducts && (
                  <View style={{ padding: 12 }}>
                    <Text
                      style={{
                        color: APP_COLORS.danger,
                        textAlign: 'center',
                      }}
                    >
                      {catalogError}
                    </Text>
                    <Pressable
                      style={{ marginTop: 8 }}
                      onPress={() => {
                        setCatalogError(null);
                        setLoadingProducts(true);
                      }}
                    >
                      <Text
                        style={{
                          color: APP_COLORS.accent,
                          textAlign: 'center',
                        }}
                      >
                        Retry
                      </Text>
                    </Pressable>
                  </View>
                )}

                {!loadingProducts && !catalogError && (
                  <FlatList
                    data={filteredProducts}
                    keyExtractor={p => p.id}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                    renderItem={({ item: p }) => {
                      const sel = selectedIds.includes(p.id);
                      return (
                        <TouchableOpacity
                          style={[
                            styles.modalRow,
                            sel && styles.modalRowSel,
                          ]}
                          onPress={() =>
                            setSelectedIds(curr =>
                              curr.includes(p.id)
                                ? curr.filter(id => id !== p.id)
                                : [...curr, p.id]
                            )
                          }
                        >
                          {p.imageUrl ? (
                            <Image
                              source={{ uri: p.imageUrl }}
                              style={styles.modalRowImg}
                            />
                          ) : (
                            <View
                              style={[
                                styles.modalRowImg,
                                styles.placeholder,
                              ]}
                            >
                              <Ionicons
                                name="image-outline"
                                size={32}
                                color="#ccc"
                              />
                            </View>
                          )}
                          <View style={styles.modalRowMeta}>
                            <Text
                              style={styles.modalRowName}
                              numberOfLines={1}
                            >
                              {p.name}
                            </Text>
                            <Text
                              style={styles.modalRowPrice}
                              numberOfLines={1}
                            >
                              {p.price}
                            </Text>
                            {!!p.merchantName && (
                              <Text
                                style={styles.modalRowMerchant}
                                numberOfLines={1}
                              >
                                {p.merchantName}
                              </Text>
                            )}
                          </View>
                          {sel && (
                            <Ionicons
                              name="checkmark-circle"
                              size={22}
                              color={APP_COLORS.accent}
                            />
                          )}
                        </TouchableOpacity>
                      );
                    }}
                  />
                )}

                <View style={styles.modalActions}>
                  <Pressable
                    style={styles.modalBtn}
                    onPress={() => setModalVisible(false)}
                  >
                    <Text style={styles.modalBtnText}>
                      Cancel
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.modalBtn}
                    onPress={() => {
                      const sel = products.filter(p =>
                        selectedIds.includes(p.id)
                      );
                      onUpdate(
                        item.id,
                        'linkedProducts',
                        sel
                      );
                      setModalVisible(false);
                    }}
                  >
                    <Text style={styles.modalBtnText}>
                      Done
                    </Text>
                  </Pressable>
                </View>
              </View>
            </SafeAreaView>
          </Modal>
        </View>
      );
    };

    /* ── renderInner (switch by segment type) ───────────────────────── */
    const renderInner = (): React.ReactNode => {
      switch (item.type) {
        case 'text':
          return (
            <TextInput
              style={styles.textInput}
              placeholder="Write something..."
              placeholderTextColor={APP_COLORS.placeholder}
              multiline
              defaultValue={item.content}
              onChangeText={t =>
                debouncedUpdate(item.id, 'content', t)
              }
            />
          );

        case 'title':
          return (
            <TextInput
              style={[styles.textInput, styles.titleInput]}
              placeholder="Enter title..."
              placeholderTextColor={APP_COLORS.placeholder}
              defaultValue={item.title}
              onChangeText={t =>
                debouncedUpdate(item.id, 'title', t)
              }
            />
          );

        case 'photo': {
          const hasPhoto = !!item.imageUri;
          return (
            <View>
              {uploading && (
                <View style={styles.uploadingContainer}>
                  <ActivityIndicator
                    color={APP_COLORS.text}
                    size="small"
                  />
                  <Text style={styles.progressText}>
                    {progress.toFixed(0)}%
                  </Text>
                </View>
              )}

              {!uploading && !hasPhoto && (
                <Pressable
                  style={styles.addButton}
                  onPress={() => handlePickMedia('photo')}
                >
                  <Ionicons
                    name="image-outline"
                    size={32}
                    color={APP_COLORS.text}
                  />
                  <Text style={styles.addText}>
                    Add Photo
                  </Text>
                </Pressable>
              )}

              {!uploading && hasPhoto && (
                <View style={styles.mediaContainer}>
                  <Image
                    source={{
                      uri: cachedUri ?? item.imageUri!,
                    }}
                    style={[
                      styles.media,
                      { aspectRatio: ratio },
                    ]}
                    resizeMode="cover"
                    onLoad={onMediaLoad}
                  />
                  <Pressable
                    style={styles.changeMediaButton}
                    onPress={() =>
                      handlePickMedia('photo')
                    }
                  >
                    <Ionicons
                      name="pencil-outline"
                      size={18}
                      color={APP_COLORS.background}
                    />
                  </Pressable>
                </View>
              )}
            </View>
          );
        }

        case 'video': {
          const hasVideo = !!item.videoUri;
          return (
            <View>
              {uploading && (
                <View style={styles.uploadingContainer}>
                  <ActivityIndicator
                    color={APP_COLORS.text}
                    size="small"
                  />
                  <Text style={styles.progressText}>
                    {progress.toFixed(0)}%
                  </Text>
                </View>
              )}

              {!uploading && !hasVideo && (
                <Pressable
                  style={styles.addButton}
                  onPress={() => handlePickMedia('video')}
                >
                  <Ionicons
                    name="videocam-outline"
                    size={32}
                    color={APP_COLORS.text}
                  />
                  <Text style={styles.addText}>
                    Add Video
                  </Text>
                </Pressable>
              )}

              {!uploading && hasVideo && player && (
                <View style={styles.mediaContainer}>
                  <VideoView
                    player={player}
                    style={[
                      styles.media,
                      { aspectRatio: ratio },
                    ]}
                    nativeControls
                    allowsFullscreen
                    contentFit="contain"
                  />
                  <Pressable
                    style={styles.changeMediaButton}
                    onPress={() =>
                      handlePickMedia('video')
                    }
                  >
                    <Ionicons
                      name="pencil-outline"
                      size={18}
                      color={APP_COLORS.background}
                    />
                  </Pressable>
                </View>
              )}
            </View>
          );
        }

        case 'list':
          return (
            <View>
              {(item.listItems ?? []).map((li, i) => (
                <View
                  key={li.id}
                  style={styles.subItemRow}
                >
                  <View style={{ flex: 1 }}>
                    <TextInput
                      style={[
                        styles.textInput,
                        styles.listItemTopicInput,
                      ]}
                      placeholder={`Item ${i + 1} Topic`}
                      placeholderTextColor={
                        APP_COLORS.placeholder
                      }
                      defaultValue={li.topic}
                      onChangeText={t =>
                        debouncedUpdate(
                          item.id,
                          'listItems',
                          [
                            ...(item.listItems ?? []).slice(
                              0,
                              i
                            ),
                            { ...li, topic: t },
                            ...(item.listItems ?? []).slice(
                              i + 1
                            ),
                          ]
                        )
                      }
                    />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Details..."
                      placeholderTextColor={
                        APP_COLORS.placeholder
                      }
                      multiline
                      defaultValue={li.text}
                      onChangeText={t =>
                        debouncedUpdate(
                          item.id,
                          'listItems',
                          [
                            ...(item.listItems ?? []).slice(
                              0,
                              i
                            ),
                            { ...li, text: t },
                            ...(item.listItems ?? []).slice(
                              i + 1
                            ),
                          ]
                        )
                      }
                    />
                  </View>
                  <Pressable
                    onPress={() =>
                      debouncedUpdate(
                        item.id,
                        'listItems',
                        (item.listItems ?? []).filter(
                          (_, idx) => idx !== i
                        )
                      )
                    }
                    style={styles.removeItemButton}
                  >
                    <Ionicons
                      name="remove-circle-outline"
                      size={22}
                      color={APP_COLORS.danger}
                    />
                  </Pressable>
                </View>
              ))}
              <Pressable
                style={styles.smallAdd}
                onPress={() =>
                  onUpdate(item.id, 'listItems', [
                    ...(item.listItems ?? []),
                    {
                      id:
                        Date.now().toString() +
                        Math.random()
                          .toString(36)
                          .substring(2, 7),
                      topic: '',
                      text: '',
                    },
                  ])
                }
              >
                <Ionicons
                  name="add-circle-outline"
                  size={20}
                  color={APP_COLORS.text}
                />
                <Text style={styles.smallAddText}>
                  Add Item
                </Text>
              </Pressable>
            </View>
          );

        case 'poll':
          return (
            <View>
              <TextInput
                style={styles.textInput}
                placeholder="Ask a question..."
                placeholderTextColor={
                  APP_COLORS.placeholder
                }
                defaultValue={item.pollQuestion}
                onChangeText={t =>
                  debouncedUpdate(
                    item.id,
                    'pollQuestion',
                    t
                  )
                }
              />
              {(item.pollOptions ?? []).map(
                (opt, i) => (
                  <View
                    key={i}
                    style={styles.subItemRow}
                  >
                    <TextInput
                      style={[
                        styles.textInput,
                        { flex: 1, marginBottom: 0 },
                      ]}
                      placeholder={`Option ${i + 1}`}
                      placeholderTextColor={
                        APP_COLORS.placeholder
                      }
                      defaultValue={opt}
                      onChangeText={t =>
                        debouncedUpdate(
                          item.id,
                          'pollOptions',
                          [
                            ...(item.pollOptions ?? []).slice(
                              0,
                              i
                            ),
                            t,
                            ...(item.pollOptions ?? []).slice(
                              i + 1
                            ),
                          ]
                        )
                      }
                    />
                    {(item.pollOptions?.length ?? 0) >
                      2 && (
                      <Pressable
                        onPress={() =>
                          debouncedUpdate(
                            item.id,
                            'pollOptions',
                            (
                              item.pollOptions ?? []
                            ).filter(
                              (_, idx) => idx !== i
                            )
                          )
                        }
                        style={styles.removeItemButton}
                      >
                        <Ionicons
                          name="remove-circle-outline"
                          size={22}
                          color={APP_COLORS.danger}
                        />
                      </Pressable>
                    )}
                  </View>
                )
              )}
              <Pressable
                style={styles.smallAdd}
                onPress={() =>
                  onUpdate(item.id, 'pollOptions', [
                    ...(item.pollOptions ?? []),
                    '',
                  ])
                }
              >
                <Ionicons
                  name="add-circle-outline"
                  size={20}
                  color={APP_COLORS.text}
                />
                <Text style={styles.smallAddText}>
                  Add Option
                </Text>
              </Pressable>
            </View>
          );

        case 'gallery':
          return (
            <View style={styles.galleryContainer}>
              {(item.galleryUris ?? []).map((uri, i) => (
                <View
                  key={`${uri}-${i}`}
                  style={styles.galleryItem}
                >
                  <Image
                    source={{
                      uri: galleryCache[uri] ?? uri,
                    }}
                    style={styles.galleryThumb}
                  />
                  <Pressable
                    style={styles.galleryDeleteButton}
                    onPress={() =>
                      onUpdate(
                        item.id,
                        'galleryUris',
                        (item.galleryUris ?? []).filter(
                          (_, idx) => idx !== i
                        )
                      )
                    }
                  >
                    <Ionicons
                      name="close-circle"
                      size={22}
                      color={APP_COLORS.danger}
                    />
                  </Pressable>
                </View>
              ))}
              <Pressable
                style={styles.addGalleryButton}
                onPress={() => handlePickMedia('photo')}
                disabled={uploading}
              >
                {uploading ? (
                  <ActivityIndicator
                    color={APP_COLORS.text}
                    size="small"
                  />
                ) : (
                  <Ionicons
                    name="add-circle-outline"
                    size={32}
                    color={APP_COLORS.text}
                  />
                )}
              </Pressable>
            </View>
          );

        case 'link_product':
          return renderLinkProduct();

        default:
          return (
            <View style={styles.errorContainer}>
              <Ionicons
                name="alert-circle-outline"
                size={24}
                color={APP_COLORS.danger}
              />
              <Text style={styles.errorText}>
                Unknown segment type “{item.type}”.
              </Text>
            </View>
          );
      }
    };

    /* ── card wrapper ──────────────────────────────────────────────── */
    return (
      <GestureHandlerRootView>
        <Animated.View
          entering={FadeIn.duration(250)}
          exiting={FadeOut.duration(200)}
          style={[
            styles.card,
            isActive && styles.activeCard,
          ]}
        >
          <Animated.View
            style={[styles.overlay, overlayStyle]}
          >
            <Loader />
            <Text style={styles.progressText}>
              {progress.toFixed(0)}%
            </Text>
          </Animated.View>

          <Pressable
            onLongPress={drag}
            delayLongPress={150}
            style={styles.dragHandle}
            hitSlop={HIT_SLOP}
          >
            <Ionicons
              name="reorder-three-outline"
              size={28}
              color={APP_COLORS.textSecondary}
            />
          </Pressable>

          <View style={styles.content}>
            {renderInner()}
          </View>

          <Pressable
            onPress={() => {
              haptic();
              onDelete(item.id);
            }}
            style={styles.deleteButton}
            hitSlop={HIT_SLOP}
          >
            <Ionicons
              name="trash-outline"
              size={22}
              color={APP_COLORS.danger}
            />
          </Pressable>
        </Animated.View>
      </GestureHandlerRootView>
    );
  },
  (prev, next) =>
    prev.item === next.item &&
    prev.isActive === next.isActive &&
    prev.onUpdate === next.onUpdate &&
    prev.onDelete === next.onDelete &&
    prev.drag === next.drag &&
    prev.allProducts === next.allProducts
);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: APP_COLORS.card,
    borderRadius: LAYOUT_CONSTANTS.smallRadius,
    borderWidth: 1,
    borderColor: APP_COLORS.inputBorder,
    marginVertical: LAYOUT_CONSTANTS.smallSpacing,
    paddingVertical: LAYOUT_CONSTANTS.mediumSpacing,
    paddingHorizontal: LAYOUT_CONSTANTS.smallSpacing,
    overflow: 'hidden',
  },
  activeCard: { borderColor: APP_COLORS.accent },
  dragHandle: {
    paddingHorizontal: LAYOUT_CONSTANTS.smallSpacing,
    paddingVertical: TINY_SPACING,
    alignSelf: 'center',
    marginRight: TINY_SPACING,
  },
  content: { flex: 1, marginHorizontal: TINY_SPACING },
  deleteButton: {
    paddingHorizontal: LAYOUT_CONSTANTS.smallSpacing,
    paddingVertical: TINY_SPACING,
    alignSelf: 'center',
    marginLeft: TINY_SPACING,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: LAYOUT_CONSTANTS.smallRadius,
    zIndex: 10,
  },
  progressText: {
    ...TYPOGRAPHY.label,
    color: APP_COLORS.text,
    marginTop: TINY_SPACING,
  },
  textInput: {
    backgroundColor: APP_COLORS.inputBackground,
    borderColor: APP_COLORS.inputBorder,
    borderWidth: 1,
    borderRadius: LAYOUT_CONSTANTS.smallRadius,
    paddingHorizontal: LAYOUT_CONSTANTS.smallSpacing,
    paddingVertical: LAYOUT_CONSTANTS.smallSpacing,
    marginBottom: LAYOUT_CONSTANTS.smallSpacing,
    fontSize: TYPOGRAPHY.body.fontSize,
    color: APP_COLORS.text,
    fontFamily: 'tt-reg',
  },
  titleInput: { fontFamily: 'tt-bold', fontSize: 20 },
  listItemTopicInput: {
    fontWeight: 'bold',
    marginBottom: TINY_SPACING,
  },
  uploadingContainer: {
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: APP_COLORS.inputBackground,
    borderRadius: LAYOUT_CONSTANTS.smallRadius,
    marginBottom: LAYOUT_CONSTANTS.smallSpacing,
  },
  addButton: {
    height: 180,
    borderRadius: LAYOUT_CONSTANTS.smallRadius,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: APP_COLORS.placeholder,
    backgroundColor: APP_COLORS.inputBackground,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: LAYOUT_CONSTANTS.smallSpacing,
  },
  addText: {
    ...TYPOGRAPHY.bodySecondary,
    color: APP_COLORS.textSecondary,
    marginTop: TINY_SPACING,
  },
  mediaContainer: {
    position: 'relative',
    marginBottom: LAYOUT_CONSTANTS.smallSpacing,
  },
  media: {
    width: '100%',
    backgroundColor: APP_COLORS.inputBackground,
    borderRadius: LAYOUT_CONSTANTS.smallRadius,
  },
  changeMediaButton: {
    position: 'absolute',
    top: TINY_SPACING,
    right: TINY_SPACING,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 15,
    padding: TINY_SPACING,
  },
  subItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: LAYOUT_CONSTANTS.smallSpacing,
  },
  removeItemButton: {
    paddingLeft: LAYOUT_CONSTANTS.smallSpacing,
    paddingTop: LAYOUT_CONSTANTS.smallSpacing,
  },
  smallAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: TINY_SPACING,
    paddingVertical: TINY_SPACING,
  },
  smallAddText: {
    marginLeft: TINY_SPACING,
    ...TYPOGRAPHY.body,
    color: APP_COLORS.text,
  },
  galleryContainer: { flexDirection: 'row', flexWrap: 'wrap' },
  galleryItem: {
    position: 'relative',
    width: 90,
    height: 90,
    marginRight: LAYOUT_CONSTANTS.smallSpacing,
    marginBottom: LAYOUT_CONSTANTS.smallSpacing,
    borderRadius: LAYOUT_CONSTANTS.smallRadius,
    overflow: 'hidden',
    backgroundColor: APP_COLORS.inputBackground,
  },
  galleryThumb: { width: '100%', height: '100%' },
  galleryDeleteButton: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 12,
    padding: 1,
  },
  addGalleryButton: {
    width: 90,
    height: 90,
    borderRadius: LAYOUT_CONSTANTS.smallRadius,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: APP_COLORS.placeholder,
    backgroundColor: APP_COLORS.inputBackground,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: LAYOUT_CONSTANTS.smallSpacing,
    marginBottom: LAYOUT_CONSTANTS.smallSpacing,
  },
  section: { marginBottom: 12 },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  linkButtonText: {
    marginLeft: 6,
    color: APP_COLORS.text,
    fontWeight: '600',
    fontSize: 14,
  },
  placeholder: {
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  productCard: {
    width: 140,
    marginRight: 12,
    borderColor: '#000',
    borderWidth: 1,
    borderRadius: 6,
    padding: 8,
    backgroundColor: APP_COLORS.card,
  },
  cardImage: {
    width: '100%',
    height: 100,
    borderRadius: 4,
    marginBottom: 6,
  },
  cardTitle: { fontSize: 14, fontWeight: '600', color: '#000' },
  cardSubtitle: { fontSize: 12, color: '#000' },
  cardRemove: { position: 'absolute', top: 4, right: 4 },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
    justifyContent: 'center',
  },
  modalContent: {
    margin: 16,
    backgroundColor: '#fff',
    borderColor: '#000',
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
  },

  /* ── NEW search bar & one-per-row styles ───────────────────────── */
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: APP_COLORS.inputBorder,
    borderRadius: 8,
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 8,
    marginLeft: 6,
    color: APP_COLORS.text,
  },

  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 0.5,
    borderColor: APP_COLORS.inputBorder,
  },
  modalRowSel: { backgroundColor: '#f3f4f6' },
  modalRowImg: {
    width: 60,
    height: 60,
    borderRadius: 6,
    marginRight: 12,
  },
  modalRowMeta: { flex: 1 },
  modalRowName: {
    fontSize: 15,
    fontWeight: '600',
    color: APP_COLORS.text,
  },
  modalRowPrice: {
    fontSize: 13,
    color: APP_COLORS.textSecondary,
    marginTop: 2,
  },
  modalRowMerchant: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },

  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 12,
  },
  modalBtn: { marginLeft: 16 },
  modalBtnText: {
    fontSize: 16,
    color: '#000',
    fontWeight: '600',
  },

  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: LAYOUT_CONSTANTS.mediumSpacing,
    backgroundColor: '#ffebee',
    borderRadius: LAYOUT_CONSTANTS.smallRadius,
  },
  errorText: {
    color: APP_COLORS.danger,
    marginLeft: LAYOUT_CONSTANTS.smallSpacing,
    flexShrink: 1,
  },
});

export default SegmentItem;