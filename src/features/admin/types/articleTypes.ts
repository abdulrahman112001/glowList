// src/features/admin/types/articleTypes.ts
import { Timestamp } from 'firebase/firestore';
import { Ionicons } from '@expo/vector-icons';
import { ViewStyle, TextStyle } from 'react-native';
type IoniconsNames = keyof typeof Ionicons.glyphMap;

export type SegmentType =
  | 'text'
  | 'photo'
  | 'video'
  | 'poll'
  | 'list'
  | 'gallery'
  | 'link_product'
  | 'title';

export interface ListItem {
  id: string;
  topic: string;
  text: string;
}

export interface ProductLink {
  promoCode: any;
  discountPercentage: any;
  ratingCount: any;
  ratingTotal: any;
  merchantName: string;
  id: string;
  name: string;
  imageUrl?: string;
  price: string;
  optionalURL?: string;
  description?: string;
  rating?: number;
}

export interface Product {
  discountPercentage: any;
  id: string;
  name: string;
  price: string;
  imageUrl?: string;
  description?: string;
  optionalURL?: string;
  category: string;
  featured: boolean;
  merchantId: string;
  createdAt: Timestamp;
  promoCode?: string | null;
}

export interface ArticleSegmentStyle {
  containerStyle?: ViewStyle; // For View components
  textStyle?: TextStyle; // For Text components
  captionStyle?: TextStyle; // For captions
  topicStyle?: TextStyle; // For list topics
}

export interface ArticleSegment {
  index: number;
  style: ArticleSegmentStyle;
  id: string;
  type: SegmentType;
  thumbnailUrl?: string | null;
  content?: string;
  imageUri?: string | null;
  videoUri?: string | null;
  caption?: string;
  pollQuestion?: string;
  pollOptions?: string[];
  listItems?: ListItem[];
  galleryUris?: string[];
  linkedProducts?: ProductLink[];
  title?: string;
  fontSize?: number;
  textStyles?: {
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
  };
}

export interface Article {
  id: string;
  title: string;
  coverImageUri: string | null;
  category: string;
  featured: boolean;
  segments: ArticleSegment[];
  createdAt: Timestamp;
  author: string;
  merchantId: string;
}

export const SEGMENT_TYPE_CONFIGS: { type: SegmentType; icon: IoniconsNames; label: string }[] = [
  { type: 'text', icon: 'document-text-outline', label: 'Text' },
  { type: 'photo', icon: 'image-outline', label: 'Photo' },
  { type: 'video', icon: 'videocam-outline', label: 'Video' },
  { type: 'list', icon: 'list-outline', label: 'List' },
  { type: 'poll', icon: 'help-circle-outline', label: 'Poll' },
  { type: 'gallery', icon: 'images-outline', label: 'Gallery' },
  { type: 'link_product', icon: 'pricetag-outline', label: 'Link Product' },
  { type: 'title', icon: 'text-outline', label: 'Title' },
];