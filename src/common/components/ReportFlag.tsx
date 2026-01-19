// File: src/common/components/ReportFlag.tsx

import React, { useState, useCallback } from 'react';
import { TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ReportModal } from './ReportModal';
import * as Haptics from 'expo-haptics';

// --- Native Firebase imports ---
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import crashlytics from '@react-native-firebase/crashlytics';

export interface ReportFlagProps {
  /** The ID of the document being reported (product, service, article, or review). */
  targetId: string;
  /** What kind of thing you’re reporting. */
  targetType: 'products' | 'services' | 'articles' | 'reviews';
  /**
   * When targetType === 'reviews', this is the parent collection
   * under which that review lives (e.g. 'products').
   */
  parentCollection?: 'products' | 'services' | 'articles';
  /** When targetType === 'reviews', this is the ID of the parent doc. */
  parentId?: string;
  /** Optional callback after a successful report. */
  onReportSubmitted?: () => void;
}

export const ReportFlag: React.FC<ReportFlagProps> = React.memo(
  ({ targetId, targetType, parentCollection, parentId, onReportSubmitted }) => {
    const [modalVisible, setModalVisible] = useState(false);
    const currentUser = auth().currentUser;

    const handleReport = useCallback(
      async (reason: string, details: string) => {
        if (!currentUser) {
          Alert.alert('Not logged in', 'Please log in to report content.');
          return false;
        }

        try {
          let reportRef;

          if (targetType === 'reviews') {
            if (!parentCollection || !parentId) {
              throw new Error(
                'parentId and parentCollection are required when reporting reviews'
              );
            }
            reportRef = firestore()
              .collection(parentCollection)
              .doc(parentId)
              .collection('reviews')
              .doc(targetId)
              .collection('reports')
              .doc(currentUser.uid);
          } else {
            reportRef = firestore()
              .collection(targetType)
              .doc(targetId)
              .collection('reports')
              .doc(currentUser.uid);
          }

          await reportRef.set({
            userId: currentUser.uid,
            reason,
            details: details || '',
            createdAt: firestore.FieldValue.serverTimestamp(),
          });

          crashlytics().log(`Report submitted: ${targetType}/${targetId} by ${currentUser.uid}`);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onReportSubmitted?.();
          return true;
        } catch (err) {
          // Log to Crashlytics
          crashlytics().recordError(err as Error);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          Alert.alert('Error', (err as any).message || 'Could not report content.');
          return false;
        }
      },
      [currentUser, targetType, parentCollection, parentId, onReportSubmitted]
    );

    return (
      <>
        <TouchableOpacity
          style={styles.container}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setModalVisible(true);
          }}
        >
          <Ionicons name="flag-outline" size={24} color="#EF4444" />
        </TouchableOpacity>
        <ReportModal
          visible={modalVisible}
          onClose={() => setModalVisible(false)}
          onSubmit={handleReport}
        />
      </>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    padding: 4,
  },
});
