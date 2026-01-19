// File: src/screens/ScanQRScreen.tsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { confirmRedemption } from '../../../services/redeemAPI';
import CustomModal from '../../../common/components/CustomModal';

const { width, height } = Dimensions.get('window');
const FRAME_SIZE = width * 0.7;

export default function ScanQRScreen() {
  const navigation = useNavigation<any>();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [loading, setLoading] = useState(false);

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [modalTitle, setModalTitle] = useState('');
  const [modalMessage, setModalMessage] = useState<string | React.ReactElement>('');
  const [modalType, setModalType] = useState<'info'|'error'|'success'|'confirm'>('info');
  const [onModalConfirm, setOnModalConfirm] = useState<() => void>(() => {});

  // Ref guard to block rapid duplicate scans
  const scanningRef = useRef(false);

  useEffect(() => {
    if (permission && !permission.granted) {
      requestPermission();
    }
  }, [permission, requestPermission]);

  const showModal = useCallback((
    title: string,
    message: string | React.ReactElement,
    type: 'info'|'error'|'success'|'confirm',
    onConfirm?: () => void
  ) => {
    setModalTitle(title);
    setModalMessage(message);
    setModalType(type);
    setOnModalConfirm(() => () => {
      setModalVisible(false);
      onConfirm?.();
    });
    setModalVisible(true);
  }, []);

  const onBarcodeScanned = useCallback(
    async ({ data }: { type: string; data: string }) => {
      if (scanningRef.current) return;
      scanningRef.current = true;
      setScanned(true);
      setLoading(true);

      try {
        const { token } = JSON.parse(data);
        if (!token) throw new Error('Invalid QR payload');
        const { commission } = await confirmRedemption(token);

        showModal(
          'Success',
          `Redemption confirmed.\nCommission owed: EGP ${commission.toFixed(2)}`,
          'success',
          () => navigation.goBack()
        );
      } catch (err: any) {
        showModal(
          'Error',
          err.message || 'Failed to process redemption',
          'error',
          () => {
            // reset to allow re-scan
            scanningRef.current = false;
            setScanned(false);
          }
        );
      } finally {
        setLoading(false);
      }
    },
    [navigation, showModal]
  );

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.info}>
          We need camera permission to scan QR codes.
        </Text>
        <TouchableOpacity onPress={requestPermission} style={styles.button}>
          <Text style={styles.buttonText}>Grant Permission</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={scanned ? undefined : onBarcodeScanned}
        onMountError={e =>
          showModal(
            'Camera Error',
            e.message || 'Failed to start camera',
            'error',
            () => navigation.goBack()
          )
        }
      />

      {/* Overlay with scan frame */}
      <View style={styles.overlay}>
        <View style={styles.scanFrame} />
        <Text style={styles.instruction}>Align QR code inside the frame</Text>
      </View>

      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#fff" />
        </View>
      )}

      {scanned && !loading && (
        <TouchableOpacity
          style={styles.rescan}
          onPress={() => {
            scanningRef.current = false;
            setScanned(false);
          }}
        >
          <Ionicons name="reload-outline" size={28} color="#fff" />
          <Text style={styles.rescanText}>Tap to Scan Again</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity
        style={styles.close}
        onPress={() => navigation.goBack()}
      >
        <Ionicons name="close" size={28} color="#fff" />
      </TouchableOpacity>

      <CustomModal
        visible={modalVisible}
        title={modalTitle}
        message={modalMessage}
        type={modalType}
        onClose={() => setModalVisible(false)}
        onConfirm={onModalConfirm}
        showCancel={false}
        confirmText="OK"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  info: { fontSize: 16, textAlign: 'center', marginBottom: 12 },
  button: { backgroundColor: '#000', padding: 12, borderRadius: 8 },
  buttonText: { color: '#fff', fontSize: 16 },
  overlay: {
    position: 'absolute',
    top: (height - FRAME_SIZE) / 2 - 40,
    left: (width - FRAME_SIZE) / 2,
    width: FRAME_SIZE,
    height: FRAME_SIZE + 40,
    alignItems: 'center',
  },
  scanFrame: {
    width: FRAME_SIZE,
    height: FRAME_SIZE,
    borderWidth: 2,
    borderColor: '#fff',
    borderRadius: 8,
  },
  instruction: {
    color: '#fff',
    marginTop: 8,
    fontSize: 14,
    textAlign: 'center',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  rescan: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    padding: 12,
    borderRadius: 8,
  },
  rescanText: { color: '#fff', marginLeft: 8, fontSize: 16 },
  close: {
    position: 'absolute',
    top: 40,
    left: 16,
    backgroundColor: 'rgba(0,0,0,0.6)',
    padding: 8,
    borderRadius: 20,
  },
});
