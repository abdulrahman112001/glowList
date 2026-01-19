// src/features/admin/components/CoverImagePicker.tsx

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  Pressable,
  StyleSheet,
  Alert,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Loader from '../../../common/components/Loader';
import { pickAndUploadImage } from '../utils/firebaseHelpers';

interface Props {
  /** e.g. 'covers/posts' */
  storagePath: string;
  /** receives the final CDN URL */
  onImagePicked: (url: string) => void;
  /** optional initial preview (CDN URL or local) */
  initialUri?: string | null;
}

const SIZE = Dimensions.get('window').width * 0.9;

export default function CoverImagePicker({
  storagePath,
  onImagePicked,
  initialUri = null,
}: Props) {
  const [displayUri, setDisplayUri] = useState<string | null>(initialUri);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  // Keep displayUri in sync if initialUri changes (e.g. on edit)
  useEffect(() => {
    setDisplayUri(initialUri);
  }, [initialUri]);

  const handlePick = async () => {
    try {
      setUploading(true);
      const { url, localUri: preview } = await pickAndUploadImage(
        storagePath,
        (pct: number) => setProgress(pct),
        { quality: 0.8 }
      );
      // show local preview immediately
      setDisplayUri(preview);
      // notify parent with the CDN URL
      onImagePicked(url);
    } catch (err: any) {
      console.error(err);
      Alert.alert('Upload failed', err.message || 'Please try again.');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  return (
    <View style={styles.container}>
      {displayUri ? (
        <Pressable onPress={handlePick} style={styles.imageWrapper}>
          <Image
            source={{ uri: displayUri }}
            style={styles.image}
            resizeMode="cover"
          />
        </Pressable>
      ) : (
        <Pressable onPress={handlePick} style={styles.placeholder}>
          <Ionicons name="add" size={48} color="#666" />
          <Text>Add Cover Image</Text>
        </Pressable>
      )}

      {uploading && (
        <View style={styles.overlay}>
          <Loader />
          <Text style={styles.progress}>{Math.round(progress)}%</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: SIZE,
    height: SIZE,
    alignSelf: 'center',
    backgroundColor: '#f0f0f0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  imageWrapper: { flex: 1 },
  image: { width: '100%', height: '100%' },
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  progress: { marginTop: 8 },
});