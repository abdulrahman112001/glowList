// ReportModal.tsx

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
  ScrollView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const REASONS = [
  { key: 'spam', label: 'Spam' },
  { key: 'harassment', label: 'Harassment' },
  { key: 'inappropriate', label: 'Inappropriate' },
  { key: 'misinfo', label: 'Misinformation' },
  { key: 'other', label: 'Other' },
];

export interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (reason: string, details: string) => Promise<boolean>;
}

export const ReportModal: React.FC<ReportModalProps> = React.memo(({ visible, onClose, onSubmit }) => {
  const [step, setStep] = useState<'select'|'details'|'success'>('select');
  const [selected, setSelected] = useState('');
  const [details, setDetails] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // animation values
  const opacity             = useRef(new Animated.Value(0)).current;     // backdrop
  const modalOpacity        = useRef(new Animated.Value(0)).current;     // container fade
  const modalScale          = useRef(new Animated.Value(0.95)).current;  // container scale
  const modalTranslateY     = useRef(new Animated.Value(-20)).current;   // container swoop
  const contentOpacity      = useRef(new Animated.Value(0)).current;     // content fade
  const buttonScale         = useRef(new Animated.Value(1)).current;     // button taps
  // success
  const successScale        = useRef(new Animated.Value(0)).current;
  const checkmarkOpacity    = useRef(new Animated.Value(0)).current;
  const successTextOpacity  = useRef(new Animated.Value(0)).current;
  const successTextTranslateY = useRef(new Animated.Value(20)).current;
  const glowOpacity         = useRef(new Animated.Value(0.3)).current;

  const scrollRef = useRef<ScrollView>(null);
  const isAnimating = useRef(false);

  // Animate the modal in
  const animateModalIn = useCallback(() => {
    isAnimating.current = true;
    opacity.setValue(0);
    modalOpacity.setValue(0);
    modalScale.setValue(0.95);
    modalTranslateY.setValue(-20);
    contentOpacity.setValue(0);

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(modalOpacity, {
        toValue: 1,
        duration: 120,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(modalScale, {
        toValue: 1,
        friction: 8,
        tension: 150,
        useNativeDriver: true,
      }),
      Animated.timing(modalTranslateY, {
        toValue: 0,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 120,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    ]).start(() => {
      isAnimating.current = false;
    });
  }, [opacity, modalOpacity, modalScale, modalTranslateY, contentOpacity]);

  // Animate the modal out immediately (kills in-flight anims)
  const animateModalOut = useCallback((done: () => void) => {
    opacity.stopAnimation();
    modalOpacity.stopAnimation();
    modalScale.stopAnimation();
    modalTranslateY.stopAnimation();
    contentOpacity.stopAnimation();

    Animated.parallel([
      Animated.timing(contentOpacity, {
        toValue: 0,
        duration: 100,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 100,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(modalOpacity, {
        toValue: 0,
        duration: 100,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(modalTranslateY, {
        toValue: -20,
        duration: 150,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(modalScale, {
        toValue: 0.95,
        duration: 150,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      done();
    });
  }, [opacity, modalOpacity, modalScale, modalTranslateY, contentOpacity]);

  // Reset state & success anims
  const resetState = useCallback((full = true) => {
    requestAnimationFrame(() => {
      setStep('select');
      setSelected('');
      setDetails('');
      setIsSubmitting(false);
      if (full) {
        successScale.setValue(0);
        checkmarkOpacity.setValue(0);
        successTextOpacity.setValue(0);
        successTextTranslateY.setValue(20);
        glowOpacity.setValue(0.3);
        buttonScale.setValue(1);
      }
    });
  }, [successScale, checkmarkOpacity, successTextOpacity, successTextTranslateY, glowOpacity, buttonScale]);

  // Open modal when `visible` flips
  useEffect(() => {
    if (visible) {
      resetState(false);
      animateModalIn();
      Haptics.selectionAsync();
    }
  }, [visible, animateModalIn, resetState]);

  // Cross-fade between steps
  const changeStep = useCallback((newStep: 'select'|'details'|'success') => {
    if (isAnimating.current && step !== newStep) return;
    isAnimating.current = true;
    Animated.timing(contentOpacity, {
      toValue: 0,
      duration: 80,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setStep(newStep);
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 80,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        isAnimating.current = false;
      });
    });
  }, [step, contentOpacity]);

  // Next button
  const handleNext = useCallback(() => {
    if (!selected) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    changeStep('details');
  }, [selected, changeStep]);

  // Submit & success
  const handleSubmit = useCallback(async () => {
    Animated.sequence([
      Animated.timing(buttonScale, { toValue: 0.8, duration: 80, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(buttonScale, { toValue: 1,   duration: 100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();

    if (isSubmitting) return;
    setIsSubmitting(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const ok = await onSubmit(selected, details.trim());
    if (!ok) {
      setIsSubmitting(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    changeStep('success');
    [successScale, checkmarkOpacity, successTextOpacity, glowOpacity].forEach(r => r.setValue(0));
    successTextTranslateY.setValue(20);

    Animated.sequence([
      Animated.timing(successScale, { toValue: 1, duration: 200, easing: Easing.out(Easing.exp), useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(checkmarkOpacity,   { toValue: 1, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(successTextOpacity, { toValue: 1, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(successTextTranslateY, { toValue: 0, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.sequence([
          Animated.timing(glowOpacity, { toValue: 0.7, duration: 100, useNativeDriver: true }),
          Animated.timing(glowOpacity, { toValue: 0.3, duration: 100, useNativeDriver: true }),
        ]),
      ]),
      Animated.delay(200),
    ]).start(() => {
      animateModalOut(() => {
        onClose();
        resetState(true);
      });
    });
  }, [
    isSubmitting, selected, details,
    onSubmit, changeStep, animateModalOut, onClose, resetState,
    buttonScale, successScale, checkmarkOpacity, successTextOpacity, successTextTranslateY, glowOpacity,
  ]);

  // Button tap pop
  const animateButtonPress = useCallback(() => {
    Animated.sequence([
      Animated.timing(buttonScale, { toValue: 0.9, duration: 80, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(buttonScale, { toValue: 1,   duration: 100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
  }, [buttonScale]);

  // Reasons list
  const renderReason = useCallback((item: { key: string; label: string }) => (
    <TouchableOpacity
      key={item.key}
      activeOpacity={0.7}
      style={[styles.reasonRow, item.key === selected && styles.reasonRowSelected]}
      onPress={() => { setSelected(item.key); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft); }}
    >
      <Text style={[styles.reasonText, item.key === selected && styles.reasonTextSelected]}>
        {item.label}
      </Text>
      {item.key === selected && <Ionicons name="checkmark" size={22} color="#000" />}
    </TouchableOpacity>
  ), [selected]);

  const reasonList = useMemo(() => REASONS, []);

  // Main content
  const renderContent = useMemo(() => {
    if (step === 'select') {
      return (
        <Animated.View style={{ opacity: contentOpacity, flex:1, justifyContent:'space-between' }}>
          <View>
            <Text style={styles.title}>Report Content</Text>
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
              scrollEnabled={reasonList.length > 4}
            >
              {reasonList.map(renderReason)}
            </ScrollView>
          </View>
          <View style={styles.buttons}>
            <TouchableOpacity
              style={[styles.button, styles.cancelBtn]}
              onPress={() => {
                animateButtonPress();
                animateModalOut(() => { onClose(); resetState(true); });
              }}
            >
              <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Animated.View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.submitBtn, !selected && styles.disabled]}
              disabled={!selected}
              onPress={() => { animateButtonPress(); handleNext(); }}
            >
              <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                <Text style={styles.submitText}>Next</Text>
              </Animated.View>
            </TouchableOpacity>
          </View>
        </Animated.View>
      );
    }

    if (step === 'details') {
      return (
        <Animated.View style={{ opacity: contentOpacity, flex:1, justifyContent:'space-between' }}>
          <View>
            <Text style={styles.title}>Add Details (Optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="Provide more details..."
              placeholderTextColor="#6B7280"
              value={details}
              onChangeText={setDetails}
              multiline
              textAlignVertical="top"
              maxLength={300}
              returnKeyType="done"
              onFocus={() => scrollRef.current?.scrollTo({ y:0, animated:true })}
            />
            <Text style={styles.charCount}>{details.length}/300</Text>
          </View>
          <View style={styles.buttons}>
            <TouchableOpacity
              style={[styles.button, styles.cancelBtn]}
              onPress={() => { animateButtonPress(); changeStep('select'); }}
            >
              <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                <Text style={styles.cancelText}>Back</Text>
              </Animated.View>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.button, styles.submitBtn, isSubmitting && styles.disabled]}
              disabled={isSubmitting}
              onPress={handleSubmit}
            >
              <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                <Text style={styles.submitText}>Submit</Text>
              </Animated.View>
            </TouchableOpacity>
          </View>
        </Animated.View>
      );
    }

    return (
      <Animated.View style={[styles.successContainer, { opacity: contentOpacity }]}>
        <Animated.View
          style={[
            styles.successCircle,
            { transform: [{ scale: successScale }], shadowOpacity: glowOpacity },
          ]}
        >
          <Animated.View style={{ opacity: checkmarkOpacity }}>
            <Ionicons name="checkmark-outline" size={60} color="#FFF" />
          </Animated.View>
        </Animated.View>
        <Animated.View
          style={{
            opacity: successTextOpacity,
            transform: [{ translateY: successTextTranslateY }],
          }}
        >
          <Text style={styles.successText}>Report Submitted</Text>
        </Animated.View>
      </Animated.View>
    );
  }, [
    step, selected, details, isSubmitting,
    contentOpacity, buttonScale,
    successScale, checkmarkOpacity, successTextOpacity, successTextTranslateY, glowOpacity,
    reasonList, renderReason,
    animateButtonPress, handleNext, handleSubmit, changeStep,
    animateModalOut, onClose, resetState,
  ]);

  return (
    <Modal visible={visible} transparent animationType="none">
      <Animated.View style={[styles.backdrop, { opacity }]} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        style={styles.centered}
      >
        <Animated.View
          style={[
            styles.modal,
            {
              opacity: modalOpacity,
              transform: [
                { translateY: modalTranslateY },
                { scale: modalScale },
              ],
            },
          ]}
        >
          <ScrollView
            ref={scrollRef}
            scrollEnabled={false}
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {renderContent}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.75)',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SCREEN_WIDTH * 0.05,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  modal: {
    width: SCREEN_WIDTH * 0.9,
    maxWidth: 420,
    minHeight: SCREEN_HEIGHT * 0.4,
    maxHeight: SCREEN_HEIGHT * 0.85,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#000',
    borderRadius: 0,
    padding: SCREEN_WIDTH * 0.05,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
  },
  title: {
    fontSize: Math.min(22, SCREEN_WIDTH * 0.06),
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 24,
    textAlign: 'center',
  },
  list: {
    maxHeight: SCREEN_HEIGHT * 0.35,
    marginBottom: 20,
  },
  listContent: {
    paddingBottom: 6,
  },
  reasonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    marginVertical: 6,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 0,
  },
  reasonRowSelected: {
    backgroundColor: '#F3F4F6',
    borderColor: '#000',
    borderWidth: 1.5,
  },
  reasonText: {
    fontSize: Math.min(16, SCREEN_WIDTH * 0.043),
    color: '#374151',
  },
  reasonTextSelected: {
    fontWeight: '600',
    color: '#000',
  },
  input: {
    borderWidth: 1.5,
    borderColor: '#000',
    borderRadius: 0,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: SCREEN_HEIGHT * 0.12,
    marginBottom: 12,
    backgroundColor: '#F9FAFB',
    fontSize: Math.min(15, SCREEN_WIDTH * 0.04),
    color: '#1F2937',
    lineHeight: 20,
  },
  charCount: {
    fontSize: Math.min(12, SCREEN_WIDTH * 0.032),
    color: '#6B7280',
    textAlign: 'right',
    marginBottom: 20,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  button: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    backgroundColor: '#E5E7EB',
    marginRight: 8,
  },
  submitBtn: {
    backgroundColor: '#000',
    marginLeft: 8,
  },
  cancelText: {
    fontSize: Math.min(16, SCREEN_WIDTH * 0.043),
    color: '#374151',
    fontWeight: '600',
  },
  submitText: {
    fontSize: Math.min(16, SCREEN_WIDTH * 0.043),
    color: '#FFF',
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.5,
  },
  successContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  successCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#10B981',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
    elevation: 8,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
  },
  successText: {
    fontSize: Math.min(22, SCREEN_WIDTH * 0.06),
    fontWeight: '700',
    color: '#1F2937',
    textAlign: 'center',
  },
});
