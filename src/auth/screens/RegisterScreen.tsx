// screens/RegisterScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  StyleSheet,
  Modal,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useAuth } from '../../auth/context/AuthContext';
import { AuthStackParamList } from '../../common/navigation/AuthNavigator';
import { FancyTextInput, FancyPasswordInput } from '../../common/components/FancyFields';
import CustomModal from '../../common/components/CustomModal';
import Loader from '../../common/components/Loader';

const glowlistLogo = require('../../../assets/glowlistLogo.png');
const INPUT_HEIGHT = 48;
const MIN_AGE_YEARS = 13;
const MIN_DATE = new Date(1900, 0, 1);
const MAX_DATE = new Date(new Date().setFullYear(new Date().getFullYear() - MIN_AGE_YEARS));

const calculateAge = (d: Date) => {
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  if (
    now.getMonth() < d.getMonth() ||
    (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())
  ) {
    age--;
  }
  return age;
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  logo: { width: 100, height: 100, resizeMode: 'contain' },
  formContainer: { flex: 1 },
  scrollContent: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 16, paddingVertical: 16 },
  form: { width: '100%', maxWidth: 400 },
  title: { fontFamily: 'tt-reg', fontSize: 32, color: '#000', marginBottom: 24, fontWeight: 700, },
  fieldBlock: { width: '100%', marginBottom: 16 },
  helperErr: { color: '#dc3545', fontSize: 12, marginBottom: 4, fontFamily: 'tt-reg' },
  pwConstraints: { marginTop: 4, marginBottom: 12 },
  pwLine: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  pwIcon: { marginRight: 6 },
  pwText: { fontSize: 12, fontFamily: 'tt-reg' },
  pwValid: { color: '#28a745' },
  pwInvalid: { color: '#666' },
  cta: { backgroundColor: '#000', height: INPUT_HEIGHT, justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  ctaTxt: { fontFamily: 'urbanist-regular', fontWeight: 600, fontSize: 16, color: '#fff' },
  agreeRow: { marginTop: 12, alignItems: 'center' },
  agreeText: { fontFamily: 'tt-reg', fontSize: 12, color: '#000', textAlign: 'center' },
  agreeLink: { fontFamily: 'tt-bold', textDecorationLine: 'underline' },
  switchRow: { marginTop: 18, alignItems: 'center', marginBottom: 40 },
  switchTxt: { fontFamily: 'tt-reg', fontSize: 16 },
  switchLink: { fontFamily: 'tt-bold', textDecorationLine: 'underline' },

  // BirthdaySheet
  sheet: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    backgroundColor: '#fff',
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'ios' ? 0 : 16,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: { elevation: 8 },
    }),
  },
  doneBtn: {
    paddingVertical: 16,
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: '#e0e0e0',
  },
  doneTxt: { fontFamily: 'tt-bold', fontSize: 16, color: '#007aff' },
});

const BirthdaySheet: React.FC<{
  visible: boolean;
  current: Date;
  onPick: (d: Date) => void;
  onHide: () => void;
}> = ({ visible, current, onPick, onHide }) => {
  const translateY = useSharedValue(300);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));

  useEffect(() => {
    translateY.value = withTiming(visible ? 0 : 300, {
      duration: 250,
      easing: Easing.out(Easing.ease),
    });
  }, [visible]);

  const [tempDate, setTempDate] = useState(current);
  useEffect(() => {
    if (visible) setTempDate(current);
  }, [visible, current]);

  const onChange = (e: DateTimePickerEvent, d?: Date) => {
    if (e.type === 'set' && d) {
      if (Platform.OS === 'android') {
        onPick(d);
        onHide();
      } else {
        setTempDate(d);
      }
    } else {
      onHide();
    }
  };

  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onHide}>
      <Pressable style={{ flex: 1 }} onPress={onHide} />
      <Animated.View style={[styles.sheet, animStyle]}>
        <DateTimePicker
          value={tempDate}
          mode="date"
          display="spinner"
          minimumDate={MIN_DATE}
          maximumDate={MAX_DATE}
          onChange={onChange}
          style={{ width: '100%', height: 216 }}
        />
        {Platform.OS === 'ios' && (
          <TouchableOpacity style={styles.doneBtn} onPress={() => { onPick(tempDate); onHide(); }}>
            <Text style={styles.doneTxt}>Done</Text>
          </TouchableOpacity>
        )}
      </Animated.View>
    </Modal>
  );
};

export const RegisterScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList, 'Register'>>();
  const { register } = useAuth();

  /* Form state */
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [birthday, setBirthday] = useState<Date>();
  const [pickerVisible, setPickerVisible] = useState(false);
  const [androidPickerVisible, setAndroidPickerVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  /* Validations */
  const userRx = /^[a-zA-Z0-9._]{3,15}$/;
  const emailRx = /^(?:[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+)*|"(?:[\x01-\x08\x0b\x0c\x0e-\x1f\x21\x23-\x5b\x5d-\x7f]|\\[\x01-\x09\x0b\x0c\x0e-\x7f])*")@(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/;

  const valid = {
    firstName: firstName.trim() !== '',
    lastName: lastName.trim() !== '',
    phone: phone.trim() === '' || /^01[0125]\d{8}$/.test(phone.trim()),
    username: userRx.test(username.trim()),
    email: emailRx.test(email.trim()),
    password: password.length >= 6 && /[A-Z]/.test(password) && /\d/.test(password),
    confirm: confirm === password && confirm.length > 0,
    birthday: birthday ? calculateAge(birthday) >= MIN_AGE_YEARS : false,
  };
  const showErr = (f: keyof typeof valid) => !valid[f] && (touched[f] || submitted);

  /* Modal */
  const [modal, setModal] = useState<{
    visible: boolean;
    type: 'info' | 'error' | 'success';
    title: string;
    message: string;
    onConfirm?: () => void;
  }>({ visible: false, type: 'info', title: '', message: '' });

  const openModal = (
    type: 'info' | 'error' | 'success',
    title: string,
    message: string,
    onConfirm?: () => void
  ) => setModal({ visible: true, type, title, message, onConfirm });

  const mapError = (err: any): [string, string] => {
    if (err.message === 'username_taken') {
      return ['Username Taken', 'That username is already in use. Please choose another.'];
    }
    if (err.message === 'email_taken') {
      return ['Email Taken', 'That email address is already registered. Please log in or use a different one.'];
    }
    if (err.code === 'auth/network-request-failed') {
      return ['Network Error', 'Please check your connection and try again.'];
    }
    return ['Registration Error', 'Something went wrong. Please try again later.'];
  };

  const openPicker = () => {
    setTouched((t) => ({ ...t, birthday: true }));
    Platform.OS === 'android' ? setAndroidPickerVisible(true) : setPickerVisible(true);
  };
  const onAndroidChange = (e: DateTimePickerEvent, d?: Date) => {
    setAndroidPickerVisible(false);
    if (e.type === 'set' && d) setBirthday(d);
  };

  const handleRegister = async () => {
    setSubmitted(true);
    if (Object.values(valid).some((v) => !v)) {
      openModal('error', 'Fix Errors', 'Please correct the highlighted fields.');
      return;
    }
    setLoading(true);
    try {
      const status = await register(
        email.trim(),
        password,
        username.trim(),
        firstName.trim(),
        lastName.trim(),
        phone.trim(),
        birthday!.toISOString()
      );
      if (status === 'resent') {
        openModal(
          'info',
          'Verification Email Resent',
          'Resent the validation link, check your email and then login',
          () => navigation.goBack()
        );
      } else {
        openModal(
          'success',
          'Almost there',
          'Check your email to verify your Glowlist account and then login',
          () => navigation.goBack()
        );
      }
    } catch (err: any) {
      const [title, msg] = mapError(err);
      openModal('error', title, msg);
    } finally {
      setLoading(false);
    }
  };

  /* Entrance animation */
  const fade = useSharedValue(0);
  const slide = useSharedValue(20);
  useEffect(() => {
    fade.value = withTiming(1, { duration: 600, easing: Easing.out(Easing.ease) });
    slide.value = withTiming(0, { duration: 600, easing: Easing.out(Easing.ease) });
  }, []);
  const animStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: slide.value }],
  }));

  return (
    <SafeAreaView style={[styles.root, { paddingBottom: insets.bottom }]} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={24} color="#000" />
        </TouchableOpacity>
        <Image source={glowlistLogo} style={styles.logo} />
      </View>

      <KeyboardAvoidingView style={styles.formContainer} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Animated.View style={[styles.form, animStyle]}>
            <Text style={styles.title}>Create Account</Text>

            {[
              { key: 'firstName', value: firstName, set: setFirstName, placeholder: 'First Name', error: 'First name is required.' },
              { key: 'lastName',  value: lastName,  set: setLastName,  placeholder: 'Last Name',  error: 'Last name is required.' },
            ].map(({ key, value, set, placeholder, error }) => (
              <View key={key} style={styles.fieldBlock}>
                {showErr(key as keyof typeof valid) && <Text style={styles.helperErr}>{error}</Text>}
                <FancyTextInput
                  value={value}
                  onChangeText={set}
                  onBlur={() => setTouched((t) => ({ ...t, [key]: true }))}
                  placeholder={placeholder}
                  placeholderTextColor="#666"
                />
              </View>
            ))}

            <View style={styles.fieldBlock}>
              {showErr('phone') && <Text style={styles.helperErr}>Enter a valid Egyptian phone number.</Text>}
              <FancyTextInput
                value={phone}
                onChangeText={setPhone}
                onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                placeholder="Phone (optional)"
                placeholderTextColor="#666"
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.fieldBlock}>
              {showErr('birthday') && <Text style={styles.helperErr}>You must be at least {MIN_AGE_YEARS} years old.</Text>}
              <Pressable onPress={openPicker}>
                <FancyTextInput
                  value={birthday ? birthday.toLocaleDateString() : ''}
                  placeholder="Birthday"
                  placeholderTextColor="#666"
                  editable={false}
                  pointerEvents="none"
                />
              </Pressable>
            </View>

            <View style={styles.fieldBlock}>
              {showErr('username') && <Text style={styles.helperErr}>3–15 letters, numbers, “.” or “_” only.</Text>}
              <FancyTextInput
                value={username}
                onChangeText={setUsername}
                onBlur={() => setTouched((t) => ({ ...t, username: true }))}
                placeholder="Username"
                placeholderTextColor="#666"
                autoCapitalize="none"
              />
            </View>

            <View style={styles.fieldBlock}>
              {showErr('email') && <Text style={styles.helperErr}>Enter a valid email address.</Text>}
              <FancyTextInput
                value={email}
                onChangeText={setEmail}
                onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                placeholder="Email"
                placeholderTextColor="#666"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            {[
              { key: 'password', value: password, set: setPassword, placeholder: 'Password', showValidation: true },
              { key: 'confirm',  value: confirm,  set: setConfirm,  placeholder: 'Confirm Password', showValidation: false },
            ].map(({ key, value, set, placeholder, showValidation }) => (
              <View key={key} style={styles.fieldBlock}>
                {showErr(key as keyof typeof valid) && (
                  <Text style={styles.helperErr}>
                    {key === 'password' ? 'Password must meet all requirements.' : 'Passwords do not match.'}
                  </Text>
                )}
                <FancyPasswordInput
                  value={value}
                  onChangeText={set}
                  onBlur={() => setTouched((t) => ({ ...t, [key]: true }))}
                  placeholder={placeholder}
                  placeholderTextColor="#666"
                />
                {showValidation && (
                  <View style={styles.pwConstraints}>
                    {[
                      { label: 'At least 6 characters', valid: password.length >= 6 },
                      { label: '1 uppercase letter',      valid: /[A-Z]/.test(password) },
                      { label: '1 number',                valid: /\d/.test(password) },
                    ].map(({ label, valid }) => (
                      <View key={label} style={styles.pwLine}>
                        <Ionicons
                          name={valid ? 'checkmark-circle' : 'ellipse-outline'}
                          size={16}
                          style={styles.pwIcon}
                          color={valid ? '#28a745' : '#666'}
                        />
                        <Text style={[styles.pwText, valid ? styles.pwValid : styles.pwInvalid]}>{label}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ))}

            <TouchableOpacity style={styles.cta} onPress={handleRegister} disabled={loading}>
              {loading
                ? <Loader color="#fff" size={24} stroke={2} duration={600} />
                : <Text style={styles.ctaTxt}>REGISTER</Text>}
            </TouchableOpacity>

            <View style={styles.agreeRow}>
              <Text style={styles.agreeText}>
                By registering, you agree to our{' '}
                <Text style={styles.agreeLink} onPress={() => navigation.navigate('PrivacyPolicy')}>
                  Privacy Policy
                </Text>
                .
              </Text>
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.switchTxt}>
                Already have an account?{' '}
                <Text style={styles.switchLink} onPress={() => navigation.navigate('Login')}>
                  Login Now
                </Text>
              </Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      <CustomModal
        visible={modal.visible}
        type={modal.type}
        title={modal.title}
        message={modal.message}
        onClose={() => setModal((m) => ({ ...m, visible: false }))}
        confirmText="OK"
        onConfirm={() => {
          if (modal.onConfirm) modal.onConfirm();
          setModal((m) => ({ ...m, visible: false }));
        }}
      />

      {Platform.OS === 'ios' ? (
        <BirthdaySheet
          visible={pickerVisible}
          current={birthday || new Date(2000, 0, 1)}
          onPick={setBirthday}
          onHide={() => setPickerVisible(false)}
        />
      ) : (
        androidPickerVisible && (
          <DateTimePicker
            value={birthday || new Date(2000, 0, 1)}
            mode="date"
            display="spinner"
            minimumDate={MIN_DATE}
            maximumDate={MAX_DATE}
            onChange={onAndroidChange}
          />
        )
      )}
    </SafeAreaView>
  );
};

export default RegisterScreen;