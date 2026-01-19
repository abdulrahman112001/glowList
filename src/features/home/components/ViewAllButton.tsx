import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';

interface ViewAllButtonProps {
  onPress: () => void;
}

const ViewAllButton: React.FC<ViewAllButtonProps> = ({ onPress }) => (
  <TouchableOpacity style={styles.container} onPress={onPress} activeOpacity={0.7}>
    <Text style={styles.text}>View All</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  text: {
    fontSize: 14,
    color: 'grey',
    fontWeight: '500',
    fontFamily: 'urbanist',
  },
});

export default ViewAllButton;
