// File: services/firebase.ts

import auth from '@react-native-firebase/auth';
import storage from '@react-native-firebase/storage';
import functions from '@react-native-firebase/functions';
import {
  getFirestore,
  serverTimestamp,
  Timestamp,
  FieldValue,
} from '@react-native-firebase/firestore';

// Initialize a singleton Firestore instance
const firestore = getFirestore();

// Export everything under consistent names:
export { auth, firestore, storage, functions, serverTimestamp, Timestamp, FieldValue };
