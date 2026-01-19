import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  ImageBackground,
  StyleSheet,
  TouchableOpacity,
  Platform,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AuthStackParamList } from '../../common/navigation/AuthNavigator';
import { useAuth } from '../context/AuthContext';
import Loader from '../../common/components/Loader';

const bgImage = require('../../../assets/images/welcomeBG-mobile.png');
const glowlistLogo = require('../../../assets/images/welcomeLogo.png');
const LOGO_ASPECT_RATIO = 3.75;
const ANIMATION_DURATION = 800;

// Match this to your loader size + stroke so it's perfectly centered:
const BUTTON_HEIGHT = 52;

export const WelcomeScreen: React.FC = () => {
  const navigation = useNavigation<
    NativeStackNavigationProp<AuthStackParamList, 'Welcome'>
  >();
  const { loginAsGuest } = useAuth();
  const [loading, setLoading] = useState(false);

  const fadeVal = useSharedValue(0);
  const scaleVal = useSharedValue(0.9);

  useEffect(() => {
    fadeVal.value = withTiming(1, {
      duration: ANIMATION_DURATION,
      easing: Easing.out(Easing.cubic),
    });
    scaleVal.value = withTiming(1, {
      duration: ANIMATION_DURATION,
      easing: Easing.out(Easing.cubic),
    });
  }, [fadeVal, scaleVal]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: fadeVal.value,
    transform: [{ scale: scaleVal.value }],
  }));

  const handleGuest = async () => {
    setLoading(true);
    try {
      await loginAsGuest();
    } catch (err) {
      console.error('Guest login failed', err);
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <StatusBar
        barStyle="light-content"
        translucent={Platform.OS === 'android'}
        backgroundColor="transparent"
      />

      <ImageBackground
        source={bgImage}
        style={styles.background}
        imageStyle={styles.bgImageStyle}
      >
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          <Animated.View style={[styles.container, containerStyle]}>
            <View style={styles.logoContainer}>
              <Image
                source={glowlistLogo}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>

            <View style={styles.buttonsContainer}>
              <Text style={styles.introText}>
                Discover the world of beauty with the{'\n'}highest quality and best deals
              </Text>

              {/* LOGIN */}
              <View style={styles.loginButtonWrapper}>
                <TouchableOpacity
                  style={[styles.button, styles.loginBtn]}
                  onPress={() => navigation.navigate('Login')}
                >
                  <Text style={styles.loginBtnText}>LOGIN</Text>
                </TouchableOpacity>
              </View>

              {/* REGISTER */}
              <View style={styles.buttonWrapper}>
                <TouchableOpacity
                  style={[styles.button, styles.registerBtn]}
                  onPress={() => navigation.navigate('Register')}
                >
                  <Text style={styles.registerBtnText}>REGISTER</Text>
                </TouchableOpacity>
              </View>

              {/* DIVIDER WITH OR */}
              <View style={styles.dividerContainer}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>OR</Text>
                <View style={styles.dividerLine} />
              </View>

              {/* CONTINUE AS GUEST */}
                <TouchableOpacity
                  onPress={handleGuest}
                  disabled={loading}
                  style={{ marginTop: 8 }}
                >
                  {loading ? (
                    <Loader color="#fff" size={20} stroke={2.5} duration={600} />
                  ) : (
                    <Text style={styles.guestLink}>Continue as guest</Text>
                  )}
                </TouchableOpacity>
            </View>
          </Animated.View>
        </SafeAreaView>
      </ImageBackground>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  safeArea: { flex: 1 },
  background: { flex: 1, width: '100%', height: '100%' },
  bgImageStyle: { resizeMode: 'cover' },
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  logoContainer: { alignItems: 'center', marginBottom: 60 },
  logo: { width: '60%', maxWidth: 800, aspectRatio: LOGO_ASPECT_RATIO},
  buttonsContainer: { alignItems: 'center', marginTop: 60 },
  introText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '500',
    textAlign: 'center',
    fontFamily: 'urbanist',
    marginBottom: 20,
  },
  loginButtonWrapper: { marginVertical: 5, width: '99%' },
  buttonWrapper: { marginVertical: 15, width: '99%' },

  // Shared button base
  button: {
    width: '100%',
    height: BUTTON_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Variants
  loginBtn: {
    backgroundColor: '#fff',
  },
  loginBtnText: {
    color: '#000',
    fontSize: 18,
    fontFamily: 'urbanist',
    fontWeight: '700',
  },
  registerBtn: {
    borderWidth: 1,
    borderColor: '#fff',
    backgroundColor: 'transparent',
  },
  registerBtnText: {
    color: '#fff',
    fontSize: 18,
    fontFamily: 'urbanist',
    fontWeight: '700',
  },

  // Divider
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '99%',
    marginVertical: 15,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#fff',
  },
  dividerText: {
    marginHorizontal: 10,
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    fontFamily: 'urbanist',
  },
  guestLink: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
    textDecorationLine: 'underline',
    opacity: 0.7,
    fontFamily: 'urbanist',
    marginTop: 4,
  },
});