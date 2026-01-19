// src/features/admin/screens/AdminDashboardScreen.tsx

import React from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AdminStackParamList } from '../../../common/navigation/AdminNavigator';
import { AdminNavCard } from '../components/AdminNavCard';

const AdminDashboardScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AdminStackParamList>>();
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView
      style={styles.safeArea}
      // only apply safe‐area on left/right/bottom — header handles the top
      edges={['left', 'right', 'bottom']}
    >
      <ScrollView
        contentContainerStyle={{
          paddingTop: 16,                                  // 16px under the header
          paddingHorizontal: 16,                           // 16px sides
          paddingBottom: insets.bottom + 16,               // safe‐area + 16px on bottom
          backgroundColor: '#F5F5F5',
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Row 1: Products */}
        <View style={styles.row}>
          <AdminNavCard
            title="Manage Products"
            iconName="cube-outline"
            onPress={() => navigation.navigate('ManageProducts')}
          />
          <AdminNavCard
            title="Add Product"
            iconName="add-circle-outline"
            onPress={() => navigation.navigate('AddProduct')}
          />
        </View>

        {/* Row 2: Articles */}
        <View style={styles.row}>
          <AdminNavCard
            title="Manage Articles"
            iconName="albums-outline"
            onPress={() => navigation.navigate('ManageArticles')}
          />
          <AdminNavCard
            title="Add Article"
            iconName="add-circle-outline"
            onPress={() => navigation.navigate('AddArticle')}
          />
        </View>

        {/* Row 3: Categories */}
        <View style={styles.row}>
          <AdminNavCard
            title="Manage Categories"
            iconName="grid-outline"
            onPress={() => navigation.navigate('ManageCategories')}
          />
          <AdminNavCard
            title="Add Category"
            iconName="add-circle-outline"
            onPress={() => navigation.navigate('AddCategory')}
          />
        </View>

        {/* Row 4: Promo Codes */}
        <View style={styles.row}>
          <AdminNavCard
            title="Manage Promo"
            iconName="pricetag-outline"
            onPress={() => navigation.navigate('PromoCodes')}
          />
          <AdminNavCard
            title="Add Promo"
            iconName="add-circle-outline"
            onPress={() => navigation.navigate('AddPromoCode')}
          />
        </View>

        {/* Row 5: Verify & Reports */}
        <View style={styles.row}>
          <AdminNavCard
            title="Verify Vendors"
            iconName="checkmark-done-outline"
            onPress={() => navigation.navigate('Verify')}
          />
          <AdminNavCard
            title="Reports"
            iconName="alert-circle-outline"
            onPress={() => navigation.navigate('Reports')}
          />
        </View>

        {/* Row 6: Scan QR & Redemption History */}
        <View style={styles.row}>
          <AdminNavCard
            title="Scan QR"
            iconName="qr-code-outline"
            onPress={() => navigation.navigate('ScanQR')}
          />
          <AdminNavCard
            title="Redemption History"
            iconName="time-outline"
            onPress={() => navigation.navigate('RedemptionHistory')}
          />
        </View>

        {/* Spacer to keep layout symmetric */}
        <View style={styles.row}>
          <View style={styles.emptyCard} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,   // 16px between rows
  },
  emptyCard: {
    flex: 1,
    marginLeft: 8,
  },
});

export { AdminDashboardScreen };
