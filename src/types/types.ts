import { Timestamp as FirebaseTimestamp } from '@react-native-firebase/firestore';

export type User = {
  uid: string;
  email: string;
  username: string;
  role: 'user' | 'merchant' | 'admin';
  merchantStatus?: 'pending' | 'approved' | 'rejected';
  createdAt: FirebaseTimestamp;
};

export type MerchantRequest = {
  businessName: string;
  address: string;
  taxId: string;
  documents: string[];
  userId: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: FirebaseTimestamp;
  reviewedAt?: FirebaseTimestamp;
};