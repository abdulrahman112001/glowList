// File: src/common/navigation/MainNavigator.tsx
/* ──────────────────────────────────────────────────────────────── */

import React, { useState, useCallback, useMemo } from 'react';
import {
  createBottomTabNavigator,
  BottomTabNavigationOptions,
  BottomTabNavigationProp,
} from '@react-navigation/bottom-tabs';
import {
  createNativeStackNavigator,
  NativeStackNavigationOptions,
} from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  useNavigation,
  useFocusEffect,
  NavigationProp,
} from '@react-navigation/native';

import auth from '@react-native-firebase/auth';
import { useAuth } from '../../auth/context/AuthContext';
import { AuthNavigator } from './AuthNavigator';
import { AdminNavigator } from './AdminNavigator';
import MerchantNavigator from './MerchantNavigator';
import CustomModal from '../components/CustomModal';

import HomeScreen from '../../features/home/screens/HomeScreen';
import DiscoverScreen from '../../features/discover/screens/DiscoverScreen';
import SearchScreen from '../../features/search/screens/SearchScreen';
import ProfileScreen from '../../features/profile/screens/ProfileScreen';
import SettingsScreen from '../../features/profile/screens/SettingsScreen';
import TransactionHistoryScreen from '../../features/profile/screens/TransactionHistoryScreen';

/* ────────────────────────────────────────────────────────────── */
/*  1. Type Definitions                                           */
/* ────────────────────────────────────────────────────────────── */

export type RootStackParamList = {
  Auth: undefined;
  MainApp: undefined;
  Wishlist: undefined;
  ProductDetails: { product: any };
  ServiceDetails: { service: any };
  AllProducts: { context: 'suggested' | 'glow' } | undefined;
  AllCategories: undefined;
  CategoryProducts: { category: any };
  AllServices: undefined;
  DiscoverDetail: { article: any };
  Bookings: undefined;
  RedeemOnline: { productId: string; promoCode?: string; merchantURL: string };
  RedeemInstore: { productId: string; promoCode?: string };
  Support: undefined;
  PrivacyPolicy: undefined;
  ContactUs: undefined;
  Profile: undefined;
  Settings: undefined;
  TransactionHistory: undefined;
  RedemptionHistory: undefined;
  MerchantRequest: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Admin: undefined;
  Discover: undefined;
  Search: undefined;
  Merchant: undefined;
  Profile: undefined;
};

/* ────────────────────────────────────────────────────────────── */
/*  2. Guest Login Guard                                          */
/* ────────────────────────────────────────────────────────────── */

export const GuestLoginGuard: React.FC = () => {
  const [visible, setVisible] = useState(true);
  const navigation = useNavigation<NavigationProp<any>>();
  const { logout } = useAuth();

  // Reset modal visibility on every focus
  useFocusEffect(
    useCallback(() => {
      setVisible(true);
    }, [])
  );

  const handleClose = () => {
    setVisible(false);
    // If we can go back, do so
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    // Otherwise jump to Home tab
    const parentTab =
      navigation.getParent<BottomTabNavigationProp<MainTabParamList>>();
    parentTab?.jumpTo?.('Home');
  };

  const handleConfirm = async () => {
    setVisible(false);
    await logout(); // will send user into Auth flow
  };

  return (
    <CustomModal
      visible={visible}
      title="Account Required"
      message="You must be logged in to access this feature."
      showCancel
      cancelText="Cancel"
      onClose={handleClose}
      confirmText="Login"
      onConfirm={handleConfirm}
      type="info"
    />
  );
};

/* ------------------------------  Bottom Tabs  ------------------------------ */

const Tab = createBottomTabNavigator<MainTabParamList>();

export function MainTabs(): React.ReactElement {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const isGuest = auth().currentUser?.isAnonymous ?? false;

  const tabBarStyle = useMemo<BottomTabNavigationOptions['tabBarStyle']>(
    () => ({
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 50 + insets.bottom,
      paddingBottom: insets.bottom,
      backgroundColor: '#fff',
      borderTopWidth: 0,
      elevation: 0,
    }),
    [insets.bottom]
  );

  const sharedTabOptions = useMemo<BottomTabNavigationOptions>(
    () => ({
      lazy: true,
      headerShown: false,
      tabBarActiveTintColor: '#000',
      tabBarInactiveTintColor: '#888',
      tabBarHideOnKeyboard: true,
      tabBarStyle,
    }),
    [tabBarStyle]
  );

  return (
    <Tab.Navigator initialRouteName="Home" screenOptions={sharedTabOptions}>
      {/* Home */}
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />

      {/* Admin */}
      {user?.role === 'admin' && (
        <Tab.Screen
          name="Admin"
          component={AdminNavigator}
          options={{
            tabBarIcon: ({ focused, color, size }) => (
              <Ionicons
                name={focused ? 'settings' : 'settings-outline'}
                size={size}
                color={color}
              />
            ),
          }}
        />
      )}

      {/* Discover */}
      <Tab.Screen
        name="Discover"
        component={DiscoverScreen}
        options={{
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? 'compass' : 'compass-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />

      {/* Search */}
      <Tab.Screen
        name="Search"
        component={SearchScreen}
        options={{
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? 'search' : 'search-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />

      {/* Merchant */}
      {user?.role === 'merchant' && (
        <Tab.Screen
          name="Merchant"
          component={MerchantNavigator}
          options={{
            tabBarIcon: ({ focused, color, size }) => (
              <Ionicons
                name={focused ? 'briefcase' : 'briefcase-outline'}
                size={size}
                color={color}
              />
            ),
          }}
        />
      )}

      {/* Profile */}
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarLabel: 'Profile',
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? 'person' : 'person-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

/* -----------------------------  Root Stack  ------------------------------ */

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator(): React.ReactElement {
  const { user } = useAuth();

  const stackOpts = useMemo<NativeStackNavigationOptions>(
    () => ({
      headerShown: false,
      statusBar: { translucent: true, backgroundColor: 'transparent' },
      contentStyle: { backgroundColor: '#F5F5F5' },
      detachPreviousScreen: true,
    }),
    []
  );

  return (
    <Stack.Navigator screenOptions={stackOpts}>
      {user ? (
        <>
          <Stack.Screen name="MainApp" component={MainTabs} />

          <Stack.Screen
            name="Wishlist"
            getComponent={() =>
              require('../../features/wishlist/screens/WishlistScreen').default
            }
          />
          <Stack.Screen
            name="ProductDetails"
            getComponent={() =>
              require('../../features/home/screens/ProductDetailsScreen')
                .default
            }
          />
          <Stack.Screen
            name="AllProducts"
            getComponent={() =>
              require('../../features/home/screens/AllProductsScreen')
                .default
            }
          />
          <Stack.Screen
            name="AllCategories"
            getComponent={() =>
              require('../../features/home/screens/AllCategoriesScreen')
                .default
            }
          />
          <Stack.Screen
            name="CategoryProducts"
            getComponent={() =>
              require('../../features/home/screens/CategoryProductsScreen')
                .default
            }
          />
          <Stack.Screen
            name="RedeemInstore"
            getComponent={() =>
              require('../../features/redeem/screens/RedeemInstoreScreen')
                .default
            }
            options={{ title: 'Redeem In-Store' }}
          />
          <Stack.Screen
            name="RedeemOnline"
            getComponent={() =>
              require('../../features/redeem/screens/RedeemOnlineScreen')
                .default
            }
            options={{ title: 'Redeem Online' }}
          />
          <Stack.Screen
            name="DiscoverDetail"
            getComponent={() =>
              require('../../features/discover/screens/DiscoverDetailScreen')
                .default
            }
          />
          <Stack.Screen
            name="Bookings"
            getComponent={() =>
              require('../../features/profile/screens/BookingsScreen').default
            }
          />
          <Stack.Screen
            name="Settings"
            component={SettingsScreen}
            options={{ title: 'Settings' }}
          />
          <Stack.Screen
            name="Support"
            getComponent={() =>
              require('../../features/profile/screens/SupportScreen').default
            }
          />
          <Stack.Screen
            name="PrivacyPolicy"
            getComponent={() =>
              require('../../auth/screens/PrivacyPolicy')
                .default
            }
          />
          <Stack.Screen
  name="MerchantRequest"
  getComponent={() =>
    require('../../features/profile/screens/ApiDoc').default
  }
  options={{ title: 'For Merchants' }}
/>
          <Stack.Screen
            name="ContactUs"
            getComponent={() =>
              require('../../features/profile/screens/ContactUsScreen').default
            }
          />
          <Stack.Screen
            name="TransactionHistory"
            component={TransactionHistoryScreen}
            options={{ title: 'Transaction History' }}
          />
          <Stack.Screen
            name="RedemptionHistory"
            getComponent={() =>
              require('../../features/merchant/screens/RedemptionHistoryScreen')
                .default
            }
          />
        </>
      ) : (
        <Stack.Screen name="Auth" component={AuthNavigator} />
      )}
    </Stack.Navigator>
  );
}