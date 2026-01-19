// src/features/admin/constants/appTheme.ts
import { StyleSheet, Dimensions, TextStyle } from 'react-native';

const { width } = Dimensions.get('window');

export interface AppColors {
  shadowColor: any;
  overlayLight: any;
  overlayDark: any;
  rippleColor: string;
  background: string;
  card: string;
  text: string;
  textSecondary: string;
  inputBackground: string;
  inputBorder: string;
  primary: string;
  primaryContrast: string;
  danger: string;
  success: string;
  separator: string;
  switchTrackFalse: string;
  switchTrackTrue: string;
  switchThumb: string;
  placeholder: string;
  accent: string;
  shadow: string;
  dragActive: string;
  ripple: string;
  disabled: string;
  white: string;
  lightGray: string;
  errorBackground: string;
  list: string;
}

export const APP_COLORS: AppColors = {
  background: '#FFFFFF', // White background
  card: '#FFFFFF',
  text: '#000000', 
  list: "grey", // Black text
  textSecondary: '#666666', // Gray for secondary text
  inputBackground: '#F5F5F5',
  inputBorder: '#CCCCCC',
  primary: '#000000', // Changed to black
  primaryContrast: '#FFFFFF',
  danger: '#FF0000',
  success: '#000000', // Changed to black
  separator: '#E0E0E0',
  switchTrackFalse: '#BDBDBD',
  switchTrackTrue: '#666666', // Changed to gray
  switchThumb: '#FFFFFF',
  placeholder: '#999999',
  accent: '#000000', // Changed to black
  shadow: '#000000',
  dragActive: '#E0E0E0',
  ripple: 'rgba(0, 0, 0, 0.1)',
  rippleColor: '',
  disabled: '#B0BEC5',
  overlayLight: undefined,
  overlayDark: undefined,
  shadowColor: undefined,
  white: '#FFFFFF',
  lightGray: '#EEEEEE',
  errorBackground: '#FFF0F0',
};

type AppTypographyStyle = Omit<TextStyle, 'fontWeight'> & {
  fontWeight: TextStyle['fontWeight'];
  lineHeight: number;
};

export const TYPOGRAPHY: {
  heading: unknown;
  button: unknown;
  header: AppTypographyStyle;
  title: AppTypographyStyle;
  body: AppTypographyStyle;
  bodySecondary: AppTypographyStyle;
  buttonText: AppTypographyStyle;
  label: AppTypographyStyle;
  baseText: AppTypographyStyle;
} = {
  header: {
    fontSize: 28,
    fontWeight: '700' as TextStyle['fontWeight'],
    color: APP_COLORS.text,
    lineHeight: 36,
  },
  title: {
    fontSize: 20,
    fontWeight: '600' as TextStyle['fontWeight'],
    color: APP_COLORS.text,
    lineHeight: 28,
  },
  body: {
    fontSize: 16,
    fontWeight: '400' as TextStyle['fontWeight'],
    color: APP_COLORS.text,
    lineHeight: 24,
  },
  bodySecondary: {
    fontSize: 14,
    fontWeight: '400' as TextStyle['fontWeight'],
    color: APP_COLORS.textSecondary,
    lineHeight: 20,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '600' as TextStyle['fontWeight'],
    color: APP_COLORS.primaryContrast,
    lineHeight: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: '500' as TextStyle['fontWeight'],
    color: APP_COLORS.text,
    lineHeight: 20,
  },
  baseText: {
    fontSize: 16,
    fontWeight: '400' as TextStyle['fontWeight'],
    color: APP_COLORS.text,
    lineHeight: 24,
  },
  heading: undefined,
  button: undefined,
};

export const LAYOUT_CONSTANTS = {
  smallRadius: 8,
  mediumRadius: 12,
  largeRadius: 16,
  horizontalPadding: 20,
  verticalPadding: 24,
  smallSpacing: 10,
  mediumSpacing: 16,
  largeSpacing: 24,
  segmentTypeGridColumns: 3,
  segmentTypeButtonMarginH: 20,
  segmentTypeButtonMarginV: 20,
  get segmentTypeButtonWidth() {
    return (
      (width -
        LAYOUT_CONSTANTS.horizontalPadding * 2 -
        LAYOUT_CONSTANTS.segmentTypeButtonMarginH * (LAYOUT_CONSTANTS.segmentTypeGridColumns - 1)) /
      LAYOUT_CONSTANTS.segmentTypeGridColumns
    );
  },
  saveButtonHeight: 56,
};

export const commonStyles = StyleSheet.create({
  card: {
    backgroundColor: APP_COLORS.card,
    borderRadius: LAYOUT_CONSTANTS.mediumRadius,
    borderWidth: 1,
    borderColor: APP_COLORS.inputBorder,
    shadowColor: APP_COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
    marginBottom: LAYOUT_CONSTANTS.mediumSpacing,
    overflow: 'hidden',
  },
  input: {
    ...TYPOGRAPHY.body,
    backgroundColor: APP_COLORS.inputBackground,
    borderColor: APP_COLORS.inputBorder,
    borderWidth: 1,
    borderRadius: LAYOUT_CONSTANTS.smallRadius,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  baseText: TYPOGRAPHY.baseText,
});