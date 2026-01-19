// File: src/features/merchant/screens/MerchantDashboardScreen.tsx

import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MerchantNavCard } from '../components/MerchantNavCard';
import type { MerchantStackParamList } from '../../../common/navigation/MerchantNavigator';

const MerchantDashboardScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<MerchantStackParamList>>();

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* Row 1: Products & Overview */}
      <View style={styles.row}>
        <MerchantNavCard
          title="My Products"
          iconName="cube-outline"
          onPress={() => navigation.navigate('ManageProducts')}
        />
        <MerchantNavCard
          title="Overview"
          iconName="bar-chart-outline"
          onPress={() => navigation.navigate('MerchantAnalytics')}
        />
      </View>

      {/* Row 2: Scan QR & Redemption History */}
      <View style={styles.row}>
        <MerchantNavCard
          title="Scan QR"
          iconName="qr-code-outline"
          onPress={() => navigation.navigate('ScanQR')}
        />
        <MerchantNavCard
          title="Redemption History"
          iconName="time-outline"
          onPress={() => navigation.navigate('RedemptionHistory')}
        />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 16,
    backgroundColor: '#fff',
    flexGrow: 1,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
  },
});

export default MerchantDashboardScreen;
