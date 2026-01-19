import type { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";

export type UserRole = "user" | "merchant" | "admin" | "guest";
export type MerchantStatus = "pending" | "approved" | "rejected";

export interface User {
  uid: string;
  email: string;
  username: string;
  firstName?: string;
  lastName?: string;
  birthday?: Date;
  role: UserRole;
  merchantStatus?: MerchantStatus;
  createdAt: FirebaseFirestoreTypes.Timestamp;
}

export interface MerchantRequest {
  userId: string;
  businessName: string;
  address: string;
  taxId: string;
  documents: string[];
  status: MerchantStatus;
  createdAt: FirebaseFirestoreTypes.Timestamp;
  reviewedAt?: FirebaseFirestoreTypes.Timestamp;
}
