// File: src/features/common/screens/PromoCodeModalScreen.tsx
import React from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { PromoCodeSelector, PromoCode } from '../components/PromoCodeSelector';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

type PromoModalParams = {
  PromoCodeModal: { onSelect: (promo: PromoCode) => void };
};

type Props = NativeStackScreenProps<PromoModalParams, 'PromoCodeModal'>;

const PromoCodeModalScreen: React.FC<Props> = ({ navigation, route }) => {
  const { onSelect } = route.params;
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={28} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Select Promo Code</Text>
        {/* Dummy view for alignment */}
        <View style={{ width: 28 }} />
      </View>
      <PromoCodeSelector onSelect={onSelect} />
    </SafeAreaView>
  );
};

export default PromoCodeModalScreen;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#fff' },
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    padding: 16, 
    borderBottomWidth: 1, 
    borderBottomColor: '#eee' 
  },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '600', color: '#000' },
});
