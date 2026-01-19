// File: src/features/merchant/screens/AddPromoCodeScreen.tsx

import React, { useState, useEffect, useCallback } from 'react';
import {
  SafeAreaView,
  KeyboardAvoidingView,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  StyleSheet,
  Platform,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  interpolateColor,
} from 'react-native-reanimated';
import firestore, { serverTimestamp } from '@react-native-firebase/firestore';
import { useAuth } from '../../../auth/context/AuthContext';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AdminStackParamList } from '../../../common/navigation/AdminNavigator';
import CustomModal, { CustomModalProps } from '../../../common/components/CustomModal';
import SaveButton from '../../admin/components/submitButton';
import { TYPOGRAPHY, LAYOUT_CONSTANTS, APP_COLORS } from '../../admin/constants/appTheme';

type NavigationProp = NativeStackNavigationProp<AdminStackParamList, 'AddPromoCode'>;

////////////////////////////////////////////////////////////////////////////////
// FloatingLabelInput (same as your AddCategory)
////////////////////////////////////////////////////////////////////////////////
const FloatingLabelInput: React.FC<{
  label: string;
  value: string;
  onChange: (t: string) => void;
  error?: string;
  keyboardType?: 'default' | 'numeric';
  editable?: boolean;
}> = ({
  label,
  value,
  onChange,
  error,
  keyboardType = 'default',
  editable = true,
}) => {
  const focused = useSharedValue(0);

  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: withTiming(
          focused.value || !!value ? -20 : 0,
          { duration: 200 }
        ),
      },
    ],
    fontSize: withTiming(
      focused.value || !!value ? 12 : 16,
      { duration: 200 }
    ),
    color: interpolateColor(
      focused.value,
      [0, 1],
      [APP_COLORS.textSecondary, APP_COLORS.text]
    ),
  }));

  const underlineStyle = useAnimatedStyle(() => ({
    height: withTiming(
      focused.value || !!value ? 2 : 1,
      { duration: 200 }
    ),
    backgroundColor: interpolateColor(
      focused.value,
      [0, 1],
      [APP_COLORS.inputBorder, APP_COLORS.primary]
    ),
  }));

  return (
    <View style={styles.fieldContainer}>
      <Animated.Text style={[styles.fieldLabel, labelStyle]}>
        {label}
      </Animated.Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChange}
        onFocus={() => { focused.value = 1; }}
        onBlur={() => { focused.value = 0; }}
        placeholder=""
        keyboardType={keyboardType}
        editable={editable}
        autoCapitalize="none"
        returnKeyType="done"
      />
      <Animated.View style={[styles.fieldUnderline, underlineStyle]} />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
};

const AddPromoCodeScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const { promo: editingPromo } = (useRoute().params || {}) as {
    promo?: { id: string; slug: string; discountPercentage: number };
  };
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [slug, setSlug] = useState(editingPromo?.slug || '');
  const [discount, setDiscount] = useState(
    editingPromo ? String(editingPromo.discountPercentage) : ''
  );
  const [slugError, setSlugError] = useState('');
  const [discountError, setDiscountError] = useState('');
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalConfig, setModalConfig] = useState<
    Omit<CustomModalProps, 'visible' | 'onClose'>
  >({});

  useEffect(() => {
    navigation.setOptions({
      title: editingPromo ? 'Edit Promo Code' : 'Add Promo Code',
    });
  }, [editingPromo, navigation]);

  // validate function
  const validate = () => {
    let ok = true;
    if (!slug.trim()) {
      setSlugError('Promo code is required.');
      ok = false;
    }else {
      setSlugError('');
    }
    if (discount.trim()) {
      const num = Number(discount);
      if (isNaN(num) || num <= 0 || num > 100) {
        setDiscountError('Enter a number between 1 and 100.');
        ok = false;
      }else {
        setDiscountError('');
      }
    }else{
      setDiscountError('');
    }
    return ok;
  };

  /*
  const validate = () => {
    let ok = true;
    if (!slug.trim()) {
      setSlugError('Promo code is required.');
      ok = false;
    } else {
      setSlugError('');
    }
    const num = Number(discount);
    if (!discount.trim()) {
      setDiscountError('Discount is required.');
      ok = false;
    } else if (isNaN(num) || num <= 0 || num > 100) {
      setDiscountError('Enter a number between 1 and 100.');
      ok = false;
    } else {
      setDiscountError('');
    }
    return ok;
  };
  */

  const handleSubmit = useCallback(async () => {
    Keyboard.dismiss();
    if (!validate()) return;

    setLoading(true);

    // --- UNIQUE SLUG CHECK ---
    try {
      const snap = await firestore()
        .collection('promoCodes')
        .where('slug', '==', slug)
        .get();

      // If adding new, any existing is error. If editing, only conflicts if another doc has that slug.
      if (
        (!editingPromo && !snap.empty) ||
        (editingPromo && snap.docs.some((d) => d.id !== editingPromo.id))
      ) {
        setModalConfig({
          type: 'error',
          title: 'Duplicate Code',
          message:
            'That promo code already exists. Please choose a different code.',
          confirmText: 'OK',
        });
        setModalVisible(true);
        setLoading(false);
        return;
      }
    } catch {
      // fallback to letting the add/update itself error
    }

    // --- PROCEED WITH CREATE / UPDATE ---
    try {
      if (editingPromo) {
        await firestore()
          .collection('promoCodes')
          .doc(editingPromo.id)
          .update({
            slug,
            /*discountPercentage: Number(discount),*/
            /*discountPercentage: discount.trim() ? Number(discount) : null,*/
            discountPercentage: discount.trim() ? Number(discount) : 0,
          });
        setModalConfig({
          type: 'success',
          title: 'Updated',
          message: 'Promo code updated successfully.',
          confirmText: 'OK',
          onConfirm: () => {
            setModalVisible(false);
            navigation.goBack();
          },
        });
      } else {
        await firestore().collection('promoCodes').add({
          slug,
          /*discountPercentage: discount.trim() ? Number(discount) : null,*/
          discountPercentage: discount.trim() ? Number(discount) : 0,
          creatorId: user!.uid,
          createdAt: serverTimestamp(),
          /*slug,
          discountPercentage: Number(discount),
          creatorId: user!.uid,
          createdAt: serverTimestamp(),
          */
        });
        setModalConfig({
          type: 'success',
          title: 'Added',
          message: 'Promo code added successfully.',
          confirmText: 'OK',
          onConfirm: () => {
            setModalVisible(false);
            navigation.goBack();
          },
        });
      }
    } catch {
      setModalConfig({
        type: 'error',
        title: 'Error',
        message: editingPromo
          ? 'Failed to update promo code.'
          : 'Failed to add promo code.',
        confirmText: 'OK',
      });
    } finally {
      setLoading(false);
      setModalVisible(true);
    }
  }, [slug, discount, editingPromo, navigation, user]);

  return (
    <SafeAreaView style={styles.safe}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 20}
        >
          <ScrollView
            contentContainerStyle={{
              paddingBottom:
                LAYOUT_CONSTANTS.saveButtonHeight +
                LAYOUT_CONSTANTS.largeSpacing * 2 +
                insets.bottom,
              paddingHorizontal: LAYOUT_CONSTANTS.horizontalPadding,
            }}
            keyboardShouldPersistTaps="always"
          >
            <FloatingLabelInput
              label="Promo Code"
              value={slug}
              onChange={(t) => {
                const formatted = t.replace(/\s+/g, '-');
                setSlug(formatted);
                if (slugError) setSlugError('');
              }}
              error={slugError}
              editable={!loading}
            />

            <FloatingLabelInput
              label="Discount (%)"
              value={discount}
              onChange={(t) => {
                setDiscount(t);
                if (discountError) setDiscountError('');
              }}
              error={discountError}
              keyboardType="numeric"
              editable={!loading}
            />
          </ScrollView>

          <SaveButton
            onPress={handleSubmit}
            isSubmitting={loading}
            disabled={loading}
          />

          <CustomModal
            visible={modalVisible}
            onClose={() => setModalVisible(false)}
            {...modalConfig}
          />
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: APP_COLORS.background },
  container: { flex: 1 },
  fieldContainer: {
    marginTop: LAYOUT_CONSTANTS.largeSpacing,
  },
  fieldLabel: {
    position: 'absolute',
    left: 0,
  },
  fieldInput: {
    borderBottomWidth: 1,
    borderColor: APP_COLORS.inputBorder,
    paddingVertical: 8,
    fontSize: 16,
    color: APP_COLORS.text,
  },
  fieldUnderline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  errorText: {
    color: APP_COLORS.danger,
    fontSize: 14,
    marginTop: 4,
  },
});

export default AddPromoCodeScreen;
