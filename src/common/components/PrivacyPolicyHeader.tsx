// src/common/components/PrivacyPolicyHeader.tsx

import React from 'react';
import {
  Text,
  StyleSheet,
  GestureResponderEvent,
  StyleProp,
  TextStyle,
} from 'react-native';

interface PrivacyPolicyHeaderProps {
  /** Optional handler if you want it tappable/navigable */
  onPress?: (e: GestureResponderEvent) => void;
  /** Optional style override */
  style?: StyleProp<TextStyle>;
}

const PrivacyPolicyHeader: React.FC<PrivacyPolicyHeaderProps> = ({
  onPress,
  style,
}) => (
  <Text
    style={[styles.header, style]}
    onPress={onPress}
    allowFontScaling={false}
  >
    Privacy Policy
  </Text>
);

export default PrivacyPolicyHeader;

const styles = StyleSheet.create({
  header: {
    fontSize: 12,              // increased to 12 for readability
    fontFamily: 'tt-bold',
    textDecorationLine: 'underline',
    color: 'black',             // use a valid color string
    marginVertical: 16,
  },
});
