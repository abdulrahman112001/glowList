// src/features/home/components/NotificationIcon.tsx
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

type Props = {
  onPress: () => void;
  count?: number;
};

export const NotificationIcon: React.FC<Props> = ({ onPress, count }) => {
  return (
    <TouchableOpacity onPress={onPress} style={{ marginRight: 16 }}>
      <Ionicons name="notifications" size={24} color="#1F2937" />
      {count && (
        <View style={styles.badge}>
          <Text style={styles.count}>{count}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    right: -6,
    top: -3,
    backgroundColor: '#EF4444',
    borderRadius: 9,
    width: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  count: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
  },
});