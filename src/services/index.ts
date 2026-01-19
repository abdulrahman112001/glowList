import { Timestamp } from 'firebase/firestore';

export type User = {
    uid: string;
    email: string;
    username: string;
    role: 'user' | 'merchant' | 'admin';
    merchantStatus?: 'pending' | 'approved' | 'rejected';
    createdAt: Timestamp;
  };
  
  export type MerchantRequest = {
    businessName: string;
    address: string;
    taxId: string;
    documents: string[]; // Array of storage URLs
  };