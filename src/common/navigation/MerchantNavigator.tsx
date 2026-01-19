import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import MerchantDashboardScreen from '../../features/merchant/screens/MerchantDashboardScreen';
import ManageProductsScreen from '../../features/admin/screens/Products/ManageProductsScreen';
import AddProductScreen from '../../features/admin/screens/Products/AddProductScreen';
import ManageArticleScreen from '../../features/admin/screens/Articles/ManageArticle';
import AddArticleScreen from '../../features/admin/screens/Articles/AddArticle';
import PromoCodeManagementScreen from '../../features/merchant/screens/PromoCodeManagementScreen';
import AddPromoCodeScreen from '../../features/merchant/screens/AddPromoCodeScreen';
import AdminAnalyticsScreen from '../../features/admin/screens/Extra/AnalyticsScreen';
import ScanQRScreen from '../../features/merchant/screens/ScanQRScreen';
import RedemptionHistoryScreen from '../../features/merchant/screens/RedemptionHistoryScreen';

export type MerchantStackParamList = {
  MerchantDashboard: undefined;
  ManageProducts: undefined;
  AddProduct: undefined;
  ManageServices: undefined;
  AddService: undefined;
  ManageArticles: undefined;
  AddArticle: undefined;
  PromoCodes: undefined;
  AddPromoCode: undefined;
  MerchantAnalytics: undefined;
  ScanQR: undefined;
  RedemptionHistory: undefined;
};

const Stack = createNativeStackNavigator<MerchantStackParamList>();

export default function MerchantNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#fff' },
        headerTintColor: '#1F2937',
        headerTitleStyle: { fontSize: 18, fontWeight: '700' },
        contentStyle: { backgroundColor: '#fff' },
      }}
    >
      <Stack.Screen
        name="MerchantDashboard"
        component={MerchantDashboardScreen}
        options={{ title: 'Dashboard' }}
      />

      <Stack.Screen
        name="ManageProducts"
        component={ManageProductsScreen}
        options={{
          title: 'My Products',
          // ← merchants cannot navigate back:
          headerLeft: () => null,
        }}
      />
      <Stack.Screen
        name="AddProduct"
        component={AddProductScreen}
        options={{ title: 'Add Product' }}
      />

      <Stack.Screen
        name="ManageArticles"
        component={ManageArticleScreen}
        options={{ title: 'Manage Articles' }}
      />
      <Stack.Screen
        name="AddArticle"
        component={AddArticleScreen}
        options={{ title: 'Add Article' }}
      />

      <Stack.Screen
        name="PromoCodes"
        component={PromoCodeManagementScreen}
        options={{ title: 'Promo Codes' }}
      />
      <Stack.Screen
        name="AddPromoCode"
        component={AddPromoCodeScreen}
        options={{ title: 'Add Promo Code' }}
      />

      <Stack.Screen
        name="MerchantAnalytics"
        component={AdminAnalyticsScreen}
        options={{ title: 'Overview' }}
      />
      <Stack.Screen
        name="ScanQR"
        component={ScanQRScreen}
        options={{ title: 'Scan QR' }}
      />
      <Stack.Screen
        name="RedemptionHistory"
        component={RedemptionHistoryScreen}
        options={{ title: 'Redemption History' }}
      />
    </Stack.Navigator>
  );
}
