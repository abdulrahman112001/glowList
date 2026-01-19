import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AdminDashboardScreen } from '../../features/admin/screens/AdminDashboardScreen';
import ManageProductsScreen from '../../features/admin/screens/Products/ManageProductsScreen';
import AddProductScreen from '../../features/admin/screens/Products/AddProductScreen';
import EditProductScreen from '../../features/admin/screens/Products/EditProductScreen';
import ManageCategoriesScreen from '../../features/admin/screens/Categories/ManageCategoriesScreen';
import AddCategoryScreen from '../../features/admin/screens/Categories/AddCategoryScreen';
import EditCategoryScreen from '../../features/admin/screens/Categories/EditCategoryScreen';
import MerchantSubmissionsScreen from '../../features/admin/screens/MerchantSubmissionsScreen';
import VerifyScreen from '../../features/admin/screens/Extra/VerifyScreen';
import SubmissionList from '../../features/admin/screens/Extra/VerifyTabs/SubmissionList';
import ManageArticlesScreen from '../../features/admin/screens/Articles/ManageArticle';
import AddArticleScreen from '../../features/admin/screens/Articles/AddArticle';
import EditArticleScreen from '../../features/admin/screens/Articles/EditArticle';
import PromoCodeManagementScreen from '../../features/merchant/screens/PromoCodeManagementScreen';
import AddPromoCodeScreen from '../../features/merchant/screens/AddPromoCodeScreen';
import PromoCodeModalScreen from '../../features/common/screens/PromoCodeModalScreen';
import ScanQRScreen from '../../features/merchant/screens/ScanQRScreen';
import RedemptionHistoryScreen from '../../features/merchant/screens/RedemptionHistoryScreen';
import ReportsScreen from '../../features/admin/screens/Extra/ReportsScreen';
import ProductDetailsScreen from '../../features/home/screens/ProductDetailsScreen';
import { SubmissionType } from '../../features/admin/screens/Extra/VerifyTypes';

export type AdminStackParamList = {
  AdminDashboard: undefined;
  ManageProducts: undefined;
  AddProduct: undefined;
  EditProduct: { product: any };
  ManageCategories: undefined;
  AddCategory: undefined;
  EditCategory: { category: any };
  ManageServices: undefined;
  AddService: undefined;
  EditService: { service: any };
  MerchantSubmissions: undefined;
  Verify: undefined;
  SubmissionList: { tab: SubmissionType };
  ManageArticles: undefined;
  AddArticle: undefined;
  EditArticle: { article: any };
  PromoCodes: undefined;
  AddPromoCode: undefined;
  PromoCodeModal: { onSelect: (promo: any) => void };
  ScanQR: undefined;
  RedemptionHistory: undefined;
  Reports: undefined;

  // ← NEW
  ProductDetails: { product: { id: string } };
};

const Stack = createNativeStackNavigator<AdminStackParamList>();

export function AdminNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#FFFFFF' },
        headerTintColor: '#1F2937',
        headerTitleStyle: { fontSize: 18, fontWeight: '700' },
        contentStyle: { backgroundColor: '#F5F5F5' },
        presentation: 'card',
        gestureEnabled: true,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen
        name="AdminDashboard"
        component={AdminDashboardScreen}
        options={{ title: 'Dashboard' }}
      />

      <Stack.Screen
        name="ManageProducts"
        component={ManageProductsScreen}
        options={{ title: 'Manage Products' }}
      />
      <Stack.Screen
        name="AddProduct"
        component={AddProductScreen}
        options={{ title: 'Add Product' }}
      />
      <Stack.Screen
        name="EditProduct"
        component={EditProductScreen}
        options={{ title: 'Edit Product' }}
      />

      <Stack.Screen
        name="ManageCategories"
        component={ManageCategoriesScreen}
        options={{ title: 'Manage Categories' }}
      />
      <Stack.Screen
        name="AddCategory"
        component={AddCategoryScreen}
        options={{ title: 'Add Category' }}
      />
      <Stack.Screen
        name="EditCategory"
        component={EditCategoryScreen}
        options={{ title: 'Edit Category' }}
      />

      <Stack.Screen
        name="MerchantSubmissions"
        component={MerchantSubmissionsScreen}
        options={{ title: 'Merchant Submissions' }}
      />
      <Stack.Screen
        name="Verify"
        component={VerifyScreen}
        options={{ title: 'Verify' }}
      />
      <Stack.Screen
        name="SubmissionList"
        options={{ title: 'Submissions' }}
      >
        {({ route }) => <SubmissionList submissionType={route.params.tab} />}
      </Stack.Screen>

      <Stack.Screen
        name="ManageArticles"
        component={ManageArticlesScreen}
        options={{ title: 'Manage Articles' }}
      />
      <Stack.Screen
        name="AddArticle"
        component={AddArticleScreen}
        options={{ title: 'Add Article' }}
      />
      <Stack.Screen
        name="EditArticle"
        component={EditArticleScreen}
        options={{ title: 'Edit Article' }}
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
        name="PromoCodeModal"
        component={PromoCodeModalScreen}
        options={{ headerShown: false }}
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
      <Stack.Screen
        name="Reports"
        component={ReportsScreen}
        options={{ title: 'Reports' }}
      />

      {/* ← NEW */}
      <Stack.Screen
        name="ProductDetails"
        component={ProductDetailsScreen}
        options={{ title: 'Product Details' }}
      />
    </Stack.Navigator>
  );
}
