// File: src/common/components/CustomModal.tsx
import React, { useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  StyleSheet,
  Animated,
  Dimensions,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const SCREEN_WIDTH = Dimensions.get('window').width;

export interface CustomModalProps {
  visible: boolean;
  title?: string;
  message?: string | React.ReactElement;
  onClose: () => void;
  confirmText?: string;
  showCancel?: boolean;
  onConfirm?: () => void;
  type?: 'info' | 'error' | 'confirm' | 'success';
  children?: React.ReactNode;
  cancelText?: string;
  confirmColor?: string;
}

export const CustomModal: React.FC<CustomModalProps> = ({
  visible,
  title = '',
  message = '',
  onClose,
  confirmText = 'OK',
  showCancel = false,
  onConfirm,
  type = 'info',
  children,
}) => {
  const opacityAnim = new Animated.Value(0);
  const scaleAnim = new Animated.Value(0.8);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
          friction: 4,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 0.8,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible]);

  if (!visible) return null;

  const iconName =
    type === 'success'
      ? 'checkmark-circle-outline'
      : type === 'error'
      ? 'close-circle-outline'
      : type === 'confirm'
      ? 'help-circle-outline'
      : 'information-circle-outline';

  const iconColor =
    type === 'success'
      ? '#10B981'
      : type === 'error'
      ? '#EF4444'
      : type === 'confirm'
      ? '#F59E0B'
      : '#000';

  return (
    <Modal visible={visible} transparent animationType="none">
      <TouchableWithoutFeedback onPress={onClose}>
        <Animated.View style={[styles.backdrop, { opacity: opacityAnim }]} />
      </TouchableWithoutFeedback>
      <View style={styles.container}>
        <Animated.View
          style={[
            styles.modalBox,
            {
              transform: [{ scale: scaleAnim }],
              opacity: opacityAnim,
            },
          ]}
        >
          <Ionicons name={iconName} size={48} color={iconColor} style={styles.icon} />
          {title ? <Text style={styles.title}>{title}</Text> : null}
          {message ? <Text style={styles.message}>{message}</Text> : null}
          {children}
          <View style={styles.buttonRow}>
            {showCancel && (
              <Pressable style={[styles.btn, styles.cancelBtn]} onPress={onClose}>
                <Text style={styles.btnText}>Cancel</Text>
              </Pressable>
            )}
            <Pressable style={[styles.btn, styles.confirmBtn]} onPress={onConfirm || onClose}>
              <Text style={[styles.btnText, { color: '#FFF' }]}>{confirmText}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
  modalBox: {
    width: SCREEN_WIDTH * 0.85,
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    // Flat design: no shadow/elevation
  },
  icon: { marginBottom: 12 },
  title: { fontSize: 20, fontWeight: '700', color: '#000', marginBottom: 8, textAlign: 'center' },
  message: { fontSize: 16, color: '#333', marginBottom: 16, textAlign: 'center' },
  buttonRow: { flexDirection: 'row', marginTop: 12 },
  btn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 0, marginHorizontal: 8 },
  cancelBtn: { backgroundColor: '#F3F3F3' },
  confirmBtn: { backgroundColor: '#000' },
  btnText: { fontSize: 16, fontWeight: '600' },
});

export default CustomModal;
