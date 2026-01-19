# 🏪 Branches Feature Specification

> **⚠️ PRODUCTION WARNING**: This project is in production. All changes must be carefully tested and backward-compatible.

---

## 📋 Table of Contents

1. [Overview](#overview)
2. [Database Schema](#database-schema)
3. [Type Definitions](#type-definitions)
4. [Files to Modify](#files-to-modify)
5. [New Files to Create](#new-files-to-create)
6. [User Flows](#user-flows)
7. [Implementation Phases](#implementation-phases)
8. [Migration Strategy](#migration-strategy)
9. [Testing Checklist](#testing-checklist)
10. [Rollback Plan](#rollback-plan)
11. [Feature: Brands Section on Home Screen](#feature-brands-section-on-home-screen)
12. [Feature: Admin Push Notifications](#feature-admin-push-notifications)

---

## 🎯 Overview

### Feature Description

Allow Brands (Merchants) to have multiple branches, where each branch:

- Has its own login credentials (email/password)
- Can scan QR codes for redemptions
- Has its own analytics and redemption history
- Operates under the parent Brand

### Key Points

- **Admin** controls everything (add brands, branches, products)
- **Brand** can view all its branches and their analytics
- **Branch** works exactly like a Merchant but filtered to its own data
- **Products** can be assigned to: all branches / specific branches / brand only (no branches)
- Branches are **optional** - a Brand can work without any branches

### User Roles

| Role       | Description                    |
| ---------- | ------------------------------ |
| `user`     | Regular app user               |
| `merchant` | Brand owner (main account)     |
| `branch`   | Branch account (under a Brand) |
| `admin`    | Platform administrator         |
| `guest`    | Anonymous user                 |

---

## 🗄️ Database Schema

### New Collection: `branches`

```javascript
// Collection: branches/{branchId}
{
  // Document ID (auto-generated)
  id: string,

  // Parent Brand reference
  parentMerchantId: string,        // UID of the merchant/brand

  // Branch Info
  branchName: string,              // e.g., "Sheikh Zayed Branch"
  branchCode: string,              // e.g., "SZ01" (unique per brand)

  // Location
  address: string,
  locationLink: string | null,     // Google Maps link
  city: string,                    // e.g., "Sheikh Zayed"

  // Contact
  phone: string | null,
  email: string,                   // Login email (same as user email)

  // Status
  isActive: boolean,               // Can be deactivated without deletion

  // Metadata
  createdAt: Timestamp,
  createdBy: string,               // Admin UID who created it
  updatedAt: Timestamp | null,
  updatedBy: string | null,
}
```

### Modified Collection: `users`

```javascript
// For Branch users - users/{uid}
{
  // Existing fields...
  uid: string,
  email: string,
  username: string,

  // Modified
  role: 'user' | 'merchant' | 'branch' | 'admin' | 'guest',

  // New fields (for role === 'branch' only)
  parentMerchantId: string | null,   // Brand UID this branch belongs to
  branchId: string | null,           // Reference to branches collection

  // Existing fields...
  merchantStatus?: 'pending' | 'approved' | 'rejected',
  createdAt: Timestamp,
}
```

### Modified Collection: `products`

```javascript
// products/{productId}
{
  // Existing fields...
  id: string,
  name: string,
  price: string,
  imageUrl: string,
  productImageUrl: string,
  description: string,
  promoCode: string,
  discountPercentage: number,
  merchantId: string,              // Brand ID
  merchantUsername: string,
  category: string,
  featured: boolean,
  type: 'product',
  locationName: string | null,
  locationLink: string | null,

  // ⭐ NEW FIELDS
  branchAvailability: 'all' | 'specific' | 'none',
  // - 'all': Available at all branches of this brand
  // - 'specific': Available only at branches in branchIds array
  // - 'none': Available at brand level only (no branches)

  branchIds: string[],             // Array of branch IDs (when 'specific')

  // Existing fields...
  createdAt: Timestamp,
  updatedAt: Timestamp,
}
```

### Modified Collection: `redemptions`

```javascript
// redemptions/{redemptionId}
{
  // Existing fields...
  id: string,
  userId: string,
  productId: string,
  merchantId: string,
  promoCode: string | null,
  redemptionType: 'online' | 'instore',
  status: 'pending' | 'confirmed' | 'expired',
  token: string,
  originalPrice: number,
  discountPercentage: number,
  commission: number,

  // ⭐ NEW FIELDS
  branchId: string | null,         // Branch where redeemed (null = brand level)
  selectedBranchId: string | null, // Branch user selected when creating redemption
  confirmedByUid: string | null,   // UID of user who scanned (branch or merchant)
  confirmedByType: 'merchant' | 'branch' | null,

  // Existing fields...
  createdAt: Timestamp,
  confirmedAt: Timestamp | null,
  expiresAt: Timestamp,
}
```

### Index Requirements (Firestore)

```
// New compound indexes needed:

// 1. Branches by merchant
Collection: branches
Fields: parentMerchantId (ASC), createdAt (DESC)

// 2. Redemptions by branch
Collection: redemptions
Fields: branchId (ASC), createdAt (DESC)

// 3. Redemptions by merchant + branch
Collection: redemptions
Fields: merchantId (ASC), branchId (ASC), createdAt (DESC)

// 4. Products by branch availability
Collection: products
Fields: merchantId (ASC), branchAvailability (ASC)
```

---

## 📝 Type Definitions

### New Types (add to `src/types/index.ts` or `src/types/types.ts`)

```typescript
// ═══════════════════════════════════════════════════════════════
// BRANCH TYPES
// ═══════════════════════════════════════════════════════════════

export type UserRole = "user" | "merchant" | "branch" | "admin" | "guest";

export type BranchAvailability = "all" | "specific" | "none";

export interface Branch {
  id: string;
  parentMerchantId: string;
  branchName: string;
  branchCode: string;
  address: string;
  locationLink: string | null;
  city: string;
  phone: string | null;
  email: string;
  isActive: boolean;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date | null;
  updatedBy: string | null;
}

export interface BranchCreateInput {
  parentMerchantId: string;
  branchName: string;
  branchCode: string;
  address: string;
  locationLink?: string | null;
  city: string;
  phone?: string | null;
  email: string;
  password: string; // For creating the auth user
}

export interface BranchWithMerchant extends Branch {
  merchantName: string;
  merchantUsername: string;
}

// ═══════════════════════════════════════════════════════════════
// MODIFIED USER TYPE
// ═══════════════════════════════════════════════════════════════

export interface User {
  uid: string;
  email: string;
  username: string;
  firstName?: string;
  lastName?: string;
  birthday?: Date;
  role: UserRole;
  merchantStatus?: MerchantStatus;

  // Branch-specific fields
  parentMerchantId?: string | null;
  branchId?: string | null;

  createdAt: FirebaseFirestoreTypes.Timestamp;
}

// ═══════════════════════════════════════════════════════════════
// MODIFIED PRODUCT TYPE
// ═══════════════════════════════════════════════════════════════

export interface FirebaseProduct {
  id: string;
  name: string;
  price: string;
  imageUrl?: string;
  productImageUrl?: string;
  optionalURL?: string | null;
  description?: string;
  promoCode?: string;
  discountPercentage: number;
  merchantName?: string;
  merchantId?: string;
  ratingCount: number;
  ratingTotal: number;
  category: string;
  featured?: boolean;
  type: "product";
  locationName?: string | null;
  locationLink?: string | null;

  // ⭐ NEW
  branchAvailability: BranchAvailability;
  branchIds: string[];

  createdAt: Date;
}

// ═══════════════════════════════════════════════════════════════
// MODIFIED REDEMPTION TYPE
// ═══════════════════════════════════════════════════════════════

export interface Redemption {
  id: string;
  userId: string;
  productId: string;
  merchantId: string;
  promoCode: string | null;
  redemptionType: "online" | "instore";
  status: "pending" | "confirmed" | "expired";
  token: string;
  originalPrice: number;
  discountPercentage: number;
  commission: number;

  // ⭐ NEW
  branchId: string | null;
  selectedBranchId: string | null;
  confirmedByUid: string | null;
  confirmedByType: "merchant" | "branch" | null;

  createdAt: Date;
  confirmedAt: Date | null;
  expiresAt: Date;
}
```

---

## 📁 Files to Modify

### Priority: HIGH (Core Functionality)

| File                                          | Changes                                                     |
| --------------------------------------------- | ----------------------------------------------------------- |
| `src/types/index.ts`                          | Add new types (Branch, BranchAvailability, etc.)            |
| `src/types/types.ts`                          | Update UserRole, add branch fields                          |
| `src/auth/context/AuthContext.tsx`            | Handle `role === 'branch'`, fetch branchId/parentMerchantId |
| `src/common/navigation/MainNavigator.tsx`     | Route `branch` role to MerchantNavigator with context       |
| `src/features/admin/utils/firebaseHelpers.ts` | Add branch CRUD functions                                   |

### Priority: MEDIUM (Admin Features)

| File                                                        | Changes                      |
| ----------------------------------------------------------- | ---------------------------- |
| `src/features/admin/screens/AdminDashboardScreen.tsx`       | Add "Manage Branches" card   |
| `src/features/admin/screens/Products/AddProductScreen.tsx`  | Add branch selection UI      |
| `src/features/admin/screens/Products/EditProductScreen.tsx` | Add branch selection UI      |
| `src/common/navigation/AdminNavigator.tsx`                  | Add branch management routes |

### Priority: MEDIUM (Merchant Features)

| File                                                        | Changes                                 |
| ----------------------------------------------------------- | --------------------------------------- |
| `src/features/merchant/screens/MerchantDashboardScreen.tsx` | Add "My Branches" section (conditional) |
| `src/features/merchant/screens/MerchantAnalyticsScreen.tsx` | Add branch filter                       |
| `src/features/merchant/screens/RedemptionHistoryScreen.tsx` | Add branch filter                       |
| `src/features/merchant/screens/ScanQRScreen.tsx`            | Save branchId on confirm                |
| `src/common/navigation/MerchantNavigator.tsx`               | Add branch routes                       |

### Priority: MEDIUM (User Features)

| File                                                  | Changes                             |
| ----------------------------------------------------- | ----------------------------------- |
| `src/features/home/screens/ProductDetailsScreen.tsx`  | Display available branches          |
| `src/features/home/components/ProductCard.tsx`        | Optional: badge for branch-specific |
| `src/features/redeem/screens/RedeemInstoreScreen.tsx` | Branch selection before QR          |

### Priority: LOW (Backend)

| File                     | Changes                                 |
| ------------------------ | --------------------------------------- |
| `functions/src/index.ts` | Handle branchId in redemption endpoints |

---

## 📄 New Files to Create

### Admin Screens

```
src/features/admin/screens/Branches/
├── ManageBranchesScreen.tsx      # List all branches by brand
├── AddBranchScreen.tsx           # Create new branch + user
├── EditBranchScreen.tsx          # Edit branch details
└── BranchDetailsScreen.tsx       # View branch info + stats
```

### Merchant Screens

```
src/features/merchant/screens/
├── BranchesListScreen.tsx        # Brand sees all its branches
└── BranchAnalyticsScreen.tsx     # Analytics for specific branch
```

### Common Components

```
src/common/components/
├── BranchSelector.tsx            # Dropdown/modal for selecting branches
├── BranchBadge.tsx               # Badge showing branch availability
└── BranchLocationCard.tsx        # Card showing branch location info
```

### Services/Hooks

```
src/features/admin/hooks/
└── useBranches.ts                # Hook for branch data fetching

src/services/
└── branchAPI.ts                  # Branch-related API calls (if needed)
```

---

## 🔄 User Flows

### Flow 1: Admin Creates Branch

```
1. Admin → Dashboard → "Manage Branches"
2. Admin selects a Brand from list
3. Admin taps "Add Branch"
4. Admin fills form:
   - Branch Name
   - Branch Code (unique per brand)
   - Address, City
   - Location Link (Google Maps)
   - Phone
   - Email (for login)
   - Password (for login)
5. System creates:
   - Firebase Auth user with email/password
   - User document with role='branch', parentMerchantId, branchId
   - Branch document in 'branches' collection
6. Success → Branch can now login
```

### Flow 2: Admin Adds Product with Branch Selection

```
1. Admin → Add Product (existing flow)
2. NEW: After selecting Brand (merchantId):
   - System checks if brand has branches
   - If yes: Show branch availability options:
     ○ All Branches
     ○ Specific Branches (multi-select)
     ○ Brand Only (no branches)
   - If no: Skip (branchAvailability = 'none')
3. Admin completes form
4. Product saved with branchAvailability + branchIds
```

### Flow 3: User Redeems at Specific Branch

```
1. User → Product Details
2. User sees "Available at:" section
   - Lists all branches where product available
   - Each branch shows: name, address, map link
3. User taps "Redeem Offer"
4. NEW: If multiple branches available:
   - Modal: "Select Branch"
   - User picks a branch
5. QR Code generated with selectedBranchId
6. User goes to branch
7. Branch staff scans QR
8. Redemption confirmed with branchId
```

### Flow 4: Brand Views Branch Analytics

```
1. Brand (Merchant) → Dashboard
2. Sees "My Branches" section (if has branches)
3. Taps to see list of branches
4. Can tap each branch to see:
   - Branch details
   - Redemption history (filtered)
   - Analytics (filtered)
5. Or view "All Branches" combined analytics
```

### Flow 5: Branch Staff Daily Operations

```
1. Branch staff → Login (email/password)
2. System detects role='branch'
3. Redirected to MerchantNavigator
4. All data automatically filtered by branchId:
   - Only sees redemptions for their branch
   - Only sees analytics for their branch
5. Scans QR → Confirms redemption → branchId auto-attached
```

---

## 📅 Implementation Phases

### Phase 1: Foundation (Database & Types)

**Duration: ~2-3 hours**
**Risk: LOW**

- [ ] Update type definitions in `src/types/`
- [ ] Add Branch types
- [ ] Update User type with branch fields
- [ ] Update Product type with branchAvailability
- [ ] Update Redemption type with branchId
- [ ] Create Firestore indexes (via Firebase Console)

**Backward Compatibility:**

- All new fields have default values (null, 'none', [])
- Existing data works without modification

---

### Phase 2: Firebase Helpers

**Duration: ~3-4 hours**
**Risk: LOW**

- [ ] Add branch CRUD functions to `firebaseHelpers.ts`:
  - `createBranch()`
  - `updateBranch()`
  - `deleteBranch()`
  - `fetchBranchesByMerchant()`
  - `fetchBranchById()`
- [ ] Add helper: `fetchMerchantBranches(merchantId)`
- [ ] Add helper: `fetchProductBranches(productId)`

---

### Phase 3: Auth & Navigation

**Duration: ~2-3 hours**
**Risk: MEDIUM**

- [ ] Update `AuthContext.tsx`:
  - Fetch `branchId` and `parentMerchantId` for branch users
  - Expose `isBranch` flag
  - Expose `branchData` if needed
- [ ] Update `MainNavigator.tsx`:
  - Route `role === 'branch'` to MerchantNavigator
  - Pass branch context

**Testing Required:**

- [ ] Branch user can login
- [ ] Branch user sees MerchantNavigator
- [ ] Existing merchant login still works
- [ ] Existing user login still works

---

### Phase 4: Admin - Branch Management

**Duration: ~6-8 hours**
**Risk: LOW**

- [ ] Create `ManageBranchesScreen.tsx`
- [ ] Create `AddBranchScreen.tsx`
- [ ] Create `EditBranchScreen.tsx`
- [ ] Update `AdminNavigator.tsx` with new routes
- [ ] Update `AdminDashboardScreen.tsx` with new card

---

### Phase 5: Admin - Product Branch Selection

**Duration: ~3-4 hours**
**Risk: MEDIUM**

- [ ] Create `BranchSelector.tsx` component
- [ ] Update `AddProductScreen.tsx`:
  - Fetch branches when merchant selected
  - Show branch availability options
  - Save branchAvailability + branchIds
- [ ] Update `EditProductScreen.tsx` similarly

**Testing Required:**

- [ ] Can add product to all branches
- [ ] Can add product to specific branches
- [ ] Can add product to brand only
- [ ] Existing products still display correctly

---

### Phase 6: Merchant - Branch Views

**Duration: ~4-5 hours**
**Risk: LOW**

- [ ] Create `BranchesListScreen.tsx`
- [ ] Update `MerchantDashboardScreen.tsx`:
  - Show "My Branches" if branches exist
- [ ] Update `MerchantAnalyticsScreen.tsx`:
  - Add branch filter dropdown
- [ ] Update `RedemptionHistoryScreen.tsx`:
  - Add branch filter
  - Filter by branchId for branch users

---

### Phase 7: Branch Operations (Scan QR)

**Duration: ~2-3 hours**
**Risk: MEDIUM**

- [ ] Update `ScanQRScreen.tsx`:
  - Get branchId from user context (if branch user)
  - Pass branchId to confirmRedemption
- [ ] Update `functions/src/index.ts`:
  - Accept branchId in confirm endpoint
  - Save to redemption document

**Testing Required:**

- [ ] Branch can scan and confirm
- [ ] branchId saved correctly
- [ ] Merchant can still scan (branchId = null)

---

### Phase 8: User Experience

**Duration: ~5-6 hours**
**Risk: MEDIUM**

- [ ] Create `BranchLocationCard.tsx`
- [ ] Create `SelectBranchModal.tsx`
- [ ] Update `ProductDetailsScreen.tsx`:
  - Fetch and display available branches
  - Show branch locations with map links
- [ ] Update `RedeemInstoreScreen.tsx`:
  - Show branch selection if multiple branches
  - Pass selectedBranchId to createRedemption
- [ ] Update API to accept selectedBranchId

**Testing Required:**

- [ ] Products show correct branch availability
- [ ] User can select branch before redeem
- [ ] QR contains correct branch info

---

## 🔀 Migration Strategy

### For Existing Data

```javascript
// All existing products get default values:
{
  branchAvailability: 'none',  // No branches (works as before)
  branchIds: []
}

// All existing redemptions get:
{
  branchId: null,
  selectedBranchId: null,
  confirmedByUid: null,        // Can backfill from existing data if available
  confirmedByType: null
}

// No migration script needed - use default values in code
```

### Firestore Security Rules Update

```javascript
// Add to firestore.rules

// Branches collection
match /branches/{branchId} {
  // Admin can do anything
  allow read, write: if isAdmin();

  // Merchant can read their own branches
  allow read: if isMerchant() &&
    resource.data.parentMerchantId == request.auth.uid;

  // Branch user can read their own branch
  allow read: if request.auth.uid != null &&
    get(/databases/$(database)/documents/users/$(request.auth.uid)).data.branchId == branchId;
}
```

---

## ✅ Testing Checklist

### Admin Tests

- [ ] Can view all brands with branch count
- [ ] Can add new branch to a brand
- [ ] Can edit branch details
- [ ] Can deactivate branch (not delete)
- [ ] Can add product to all branches
- [ ] Can add product to specific branches
- [ ] Can add product without branches

### Brand (Merchant) Tests

- [ ] Can see "My Branches" on dashboard
- [ ] Can view list of branches
- [ ] Can view individual branch analytics
- [ ] Can view combined analytics
- [ ] Can filter redemption history by branch
- [ ] Can still scan QR (if brand-level redemption)

### Branch Tests

- [ ] Can login with email/password
- [ ] Sees MerchantNavigator (same as brand)
- [ ] Only sees own redemption history
- [ ] Only sees own analytics
- [ ] Can scan QR successfully
- [ ] branchId saved on redemption

### User Tests

- [ ] Sees available branches on product details
- [ ] Can tap location to open maps
- [ ] Prompted to select branch when redeeming
- [ ] QR code works at selected branch
- [ ] Products without branches work as before

### Backward Compatibility Tests

- [ ] Existing merchants can login
- [ ] Existing products display correctly
- [ ] Existing redemptions work
- [ ] Existing users not affected

---

## 🔙 Rollback Plan

### If Issues in Production:

1. **Phase rollback**: Each phase is independent, can be rolled back separately

2. **Feature flag approach**:

```typescript
// Add to constants or remote config
const BRANCHES_ENABLED = false; // Set to true when ready

// In code
if (BRANCHES_ENABLED && hasBranches) {
  // Show branch UI
} else {
  // Original behavior
}
```

3. **Database rollback**:

   - New fields have defaults, no data loss
   - Can ignore new fields in queries
   - Branch users can be deactivated, not deleted

4. **Quick disable**:
   - Set all branch users `isActive: false`
   - Hide branch UI with feature flag
   - System works as before

---

## 📞 Questions to Clarify

1. **Branch creation**: Should branch email be unique globally or just within brand?

2. **Branch deletion**: Soft delete (deactivate) or hard delete? What about redemption history?

3. **Product inheritance**: If brand adds product, should all future branches auto-get it?

4. **Analytics**: Does brand see branch staff names who confirmed redemptions?

5. **Notifications**: Should brand get notified when branch confirms redemption?

---

## 📝 Notes

- All timestamps should use `serverTimestamp()` for consistency
- Branch codes should be validated (uppercase, no spaces)
- Email validation required before creating branch user
- Consider rate limiting branch creation
- Log all branch operations for audit trail

---

**Document Version**: 1.0  
**Last Updated**: January 17, 2026  
**Author**: Development Team

---

## 🏬 Feature: Brands Section on Home Screen

### Description

Display all approved Brands (Merchants) on the Home Screen, similar to the Categories section. When user taps on a Brand, they see all products/offers from that Brand.

### UI Design

#### Home Screen - Brands Section

```
┌─────────────────────────────────────────────────────────────────┐
│                         Home Screen                              │
├─────────────────────────────────────────────────────────────────┤
│  [Featured Products Carousel]                                    │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  Categories                                        View All >    │
│  ─────────────────────────────────────────────────────────────  │
│  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐                    │
│  │ 💄     │ │ 💇     │ │ 💪     │ │ 🧘     │                    │
│  │Beauty  │ │ Hair   │ │Fitness │ │ Spa    │                    │
│  └────────┘ └────────┘ └────────┘ └────────┘                    │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  🏪 Brands                                         View All >    │  ← NEW
│  ─────────────────────────────────────────────────────────────  │
│  ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐                    │
│  │ [Logo] │ │ [Logo] │ │ [Logo] │ │ [Logo] │                    │
│  │Divine  │ │  ZO    │ │Within  │ │ Elle   │                    │
│  │ Salon  │ │ Skin   │ │Studio  │ │ Salon  │                    │
│  │12 deals│ │ 5 deals│ │ 8 deals│ │ 3 deals│                    │
│  └────────┘ └────────┘ └────────┘ └────────┘                    │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  Suggested For You                                 View All >    │
│  ─────────────────────────────────────────────────────────────  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

#### Brand Details Screen

```
┌─────────────────────────────────────────────────────────────────┐
│  ← Back                                                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                    [Cover Image]                         │    │
│  │                                                          │    │
│  │         ┌──────────┐                                     │    │
│  │         │  [Logo]  │                                     │    │
│  │         └──────────┘                                     │    │
│  │                                                          │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
│  Divine Salon                                                    │
│  ⭐ 4.8 (234 reviews)                                           │
│  📍 5 Branches                                                   │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  About                                                           │
│  ─────────────────────────────────────────────────────────────  │
│  Divine Salon offers premium beauty services across Cairo...     │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  📍 Locations                                      View All >    │
│  ─────────────────────────────────────────────────────────────  │
│  • Sheikh Zayed  • Maadi  • New Cairo  +2 more                  │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  🎁 Available Offers (12)                                        │
│  ─────────────────────────────────────────────────────────────  │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐                │
│  │ [Product 1] │ │ [Product 2] │ │ [Product 3] │                │
│  │ 25% Off     │ │ 30% Off     │ │ 15% Off     │                │
│  │ All Services│ │ Hair Color  │ │ Spa Package │                │
│  └─────────────┘ └─────────────┘ └─────────────┘                │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

#### All Brands Screen

```
┌─────────────────────────────────────────────────────────────────┐
│  ← Back              All Brands                    🔍 Search    │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  [Filter: All Categories ▼]  [Sort: A-Z ▼]                      │
│                                                                  │
│  ┌──────────────────────┐  ┌──────────────────────┐             │
│  │       [Logo]         │  │       [Logo]         │             │
│  │     Divine Salon     │  │      Elle Salon      │             │
│  │   ⭐ 4.8 · 12 deals  │  │   ⭐ 4.5 · 3 deals   │             │
│  │   💄 Beauty · Hair   │  │   💇 Hair            │             │
│  └──────────────────────┘  └──────────────────────┘             │
│                                                                  │
│  ┌──────────────────────┐  ┌──────────────────────┐             │
│  │       [Logo]         │  │       [Logo]         │             │
│  │    Within Studio     │  │    ZO Skin Centre    │             │
│  │   ⭐ 4.7 · 8 deals   │  │   ⭐ 4.9 · 5 deals   │             │
│  │   💪 Fitness         │  │   💄 Beauty          │             │
│  └──────────────────────┘  └──────────────────────┘             │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

### Database Changes

#### Update `users` collection (for merchants)

```javascript
// users/{merchantUid} - when role === 'merchant'
{
  // Existing fields...
  uid: string,
  email: string,
  username: string,
  role: 'merchant',
  merchantStatus: 'approved',

  // ⭐ NEW FIELDS for Brand Display
  businessName: string,              // Brand display name
  businessLogo: string | null,       // Logo image URL
  businessCover: string | null,      // Cover image URL
  businessDescription: string | null,// About text
  businessCategory: string,          // Primary category (Beauty, Hair, etc.)
  businessCategories: string[],      // All categories this brand operates in

  // Contact & Social
  businessPhone: string | null,
  businessWebsite: string | null,
  businessInstagram: string | null,

  // Display Settings
  isPublic: boolean,                 // Show on home screen? (default: true)
  displayOrder: number,              // For manual sorting (optional)

  // Computed/Cached (updated via Cloud Function)
  totalProducts: number,             // Count of active products
  totalBranches: number,             // Count of active branches
  averageRating: number,             // Average from all products
  totalReviews: number,              // Sum of all product reviews

  createdAt: Timestamp,
}
```

#### Firestore Indexes

```
// Brands list query
Collection: users
Fields: role (ASC), merchantStatus (ASC), isPublic (ASC), displayOrder (ASC)

// Brands by category
Collection: users
Fields: role (ASC), merchantStatus (ASC), isPublic (ASC), businessCategory (ASC)
```

---

### Type Definitions

```typescript
// ═══════════════════════════════════════════════════════════════
// BRAND DISPLAY TYPES
// ═══════════════════════════════════════════════════════════════

export interface BrandPublicInfo {
  uid: string;
  businessName: string;
  businessLogo: string | null;
  businessCover: string | null;
  businessDescription: string | null;
  businessCategory: string;
  businessCategories: string[];
  businessPhone: string | null;
  businessWebsite: string | null;
  businessInstagram: string | null;
  username: string;
  totalProducts: number;
  totalBranches: number;
  averageRating: number;
  totalReviews: number;
}

export interface BrandWithProducts extends BrandPublicInfo {
  products: FirebaseProduct[];
  branches: Branch[];
}
```

---

### New Files to Create

```
src/features/brands/
├── screens/
│   ├── AllBrandsScreen.tsx          # Grid of all brands
│   └── BrandDetailsScreen.tsx       # Single brand page with products
├── components/
│   ├── BrandCard.tsx                # Card for brand in grid/list
│   ├── BrandLogo.tsx                # Circular logo component
│   └── BrandHeader.tsx              # Header for details screen
└── hooks/
    └── useBrands.ts                 # Fetch brands hook
```

---

### Files to Modify

| File                                                       | Changes                                       |
| ---------------------------------------------------------- | --------------------------------------------- |
| `src/features/home/screens/HomeScreen.tsx`                 | Add Brands section                            |
| `src/features/admin/utils/firebaseHelpers.ts`              | Add `fetchPublicBrands()`, `fetchBrandById()` |
| `src/common/navigation/MainNavigator.tsx`                  | Add routes for AllBrands, BrandDetails        |
| `src/features/admin/screens/MerchantSubmissionsScreen.tsx` | Add brand info fields when approving          |

---

### Firebase Helpers

```typescript
// Add to firebaseHelpers.ts

/**
 * Fetch all public brands for home screen
 */
export async function fetchPublicBrands(
  limitCount: number = 10
): Promise<BrandPublicInfo[]> {
  const q = query(
    collection(firestore, "users"),
    where("role", "==", "merchant"),
    where("merchantStatus", "==", "approved"),
    where("isPublic", "==", true),
    orderBy("displayOrder", "asc"),
    limit(limitCount)
  );

  const snap = await getDocs(q);
  return snap.docs.map((doc) => ({
    uid: doc.id,
    businessName: doc.data().businessName || doc.data().username,
    businessLogo: doc.data().businessLogo || null,
    businessCover: doc.data().businessCover || null,
    businessDescription: doc.data().businessDescription || null,
    businessCategory: doc.data().businessCategory || "Other",
    businessCategories: doc.data().businessCategories || [],
    businessPhone: doc.data().businessPhone || null,
    businessWebsite: doc.data().businessWebsite || null,
    businessInstagram: doc.data().businessInstagram || null,
    username: doc.data().username,
    totalProducts: doc.data().totalProducts || 0,
    totalBranches: doc.data().totalBranches || 0,
    averageRating: doc.data().averageRating || 0,
    totalReviews: doc.data().totalReviews || 0,
  }));
}

/**
 * Fetch brand with all its products
 */
export async function fetchBrandWithProducts(
  merchantId: string
): Promise<BrandWithProducts | null> {
  // Get brand info
  const brandDoc = await getDoc(doc(firestore, "users", merchantId));
  if (!brandDoc.exists()) return null;

  // Get brand's products
  const productsQuery = query(
    collection(firestore, "products"),
    where("merchantId", "==", merchantId),
    orderBy("createdAt", "desc")
  );
  const productsSnap = await getDocs(productsQuery);

  // Get brand's branches
  const branchesQuery = query(
    collection(firestore, "branches"),
    where("parentMerchantId", "==", merchantId),
    where("isActive", "==", true)
  );
  const branchesSnap = await getDocs(branchesQuery);

  return {
    uid: brandDoc.id,
    ...(brandDoc.data() as BrandPublicInfo),
    products: productsSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as FirebaseProduct[],
    branches: branchesSnap.docs.map((d) => ({
      id: d.id,
      ...d.data(),
    })) as Branch[],
  };
}
```

---

### Implementation Phase (Add to existing phases)

### Phase 9: Brands Section on Home Screen

**Duration: ~6-8 hours**
**Risk: LOW**

#### Step 1: Database Updates

- [ ] Add new fields to merchant users (via Admin when approving)
- [ ] Create Firestore indexes
- [ ] Update existing merchants with default values:
  ```javascript
  {
    businessName: username,  // fallback
    businessLogo: null,
    isPublic: true,
    totalProducts: 0,  // will be computed
    // etc.
  }
  ```

#### Step 2: Firebase Helpers

- [ ] Add `fetchPublicBrands()`
- [ ] Add `fetchBrandWithProducts()`
- [ ] Add `fetchAllBrandsPaginated()` for "View All" screen

#### Step 3: Components

- [ ] Create `BrandCard.tsx`
- [ ] Create `BrandLogo.tsx`
- [ ] Create `BrandHeader.tsx`

#### Step 4: Screens

- [ ] Create `AllBrandsScreen.tsx`
- [ ] Create `BrandDetailsScreen.tsx`

#### Step 5: Home Screen Integration

- [ ] Add `BrandsSection` component to HomeScreen
- [ ] Add horizontal scroll list of brands
- [ ] Add "View All" button

#### Step 6: Navigation

- [ ] Add `AllBrands` route to RootStackParamList
- [ ] Add `BrandDetails` route with params

#### Step 7: Admin Updates

- [ ] Update merchant approval flow to collect brand info
- [ ] Add brand logo/cover upload
- [ ] Add isPublic toggle

---

### Testing Checklist (Add to existing)

#### Brands Section Tests

- [ ] Brands appear on home screen
- [ ] Only approved & public brands shown
- [ ] Brand logos load correctly
- [ ] "View All" navigates to AllBrandsScreen
- [ ] Tapping brand goes to BrandDetailsScreen
- [ ] Brand products load correctly
- [ ] Brand branches shown (if any)
- [ ] Product tap goes to ProductDetails
- [ ] Filter by category works in AllBrandsScreen
- [ ] Search brands works

---

### Questions to Clarify

1. **Brand Logo**: Required or optional? Placeholder if missing?
2. **Sorting**: By what? Rating? Number of products? Manual order?
3. **Categories Filter**: Filter brands by their primary category?
4. **Search**: Include brands in global search?
5. **Featured Brands**: Special section for promoted brands?

---

## 🔔 Feature: Admin Push Notifications

### Description

Allow Admin to send push notifications to app users. Admin can:

- Send to **all users** or **specific users**
- Write custom **title** and **body** content
- Optionally attach a **deep link** (e.g., to a product or offer)
- Schedule notifications or send immediately
- View notification history

### UI Design

#### Admin Dashboard - Notifications Card

```
┌─────────────────────────────────────────────────────────────────┐
│                      Admin Dashboard                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │ Manage       │  │ Manage       │  │ 🔔 Send      │  ← NEW    │
│  │ Products     │  │ Branches     │  │ Notification │           │
│  └──────────────┘  └──────────────┘  └──────────────┘           │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

#### Send Notification Screen

```
┌─────────────────────────────────────────────────────────────────┐
│  ← Back              Send Notification                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  📝 Notification Content                                         │
│  ─────────────────────────────────────────────────────────────  │
│                                                                  │
│  Title *                                                         │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │ 🎉 Mother's Day Special!                                │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
│  Message *                                                       │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │ Get 30% off all beauty services this weekend!           │    │
│  │ Use code: MOM30                                          │    │
│  │                                                          │    │
│  └─────────────────────────────────────────────────────────┘    │
│  Characters: 85/150                                              │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  🔗 Deep Link (Optional)                                         │
│  ─────────────────────────────────────────────────────────────  │
│                                                                  │
│  Link Type                                                       │
│  ○ None                                                         │
│  ○ Product    [Select Product ▼]                                │
│  ○ Category   [Select Category ▼]                               │
│  ○ Brand      [Select Brand ▼]                                  │
│  ○ Custom URL ___________________________                       │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  👥 Recipients                                                   │
│  ─────────────────────────────────────────────────────────────  │
│                                                                  │
│  ● All Users (12,450 users)                                     │
│  ○ Specific Users                                               │
│  ○ By User Role                                                 │
│      □ Regular Users                                            │
│      □ Merchants                                                │
│      □ Branches                                                 │
│  ○ By Category Interest                                         │
│      □ Beauty    □ Hair    □ Fitness    □ Spa                  │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│  ⏰ Schedule                                                     │
│  ─────────────────────────────────────────────────────────────  │
│                                                                  │
│  ● Send Now                                                     │
│  ○ Schedule for Later                                           │
│      Date: [Jan 20, 2026]  Time: [10:00 AM]                    │
│                                                                  │
│  ─────────────────────────────────────────────────────────────  │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │              📱 Preview                                  │    │
│  │  ┌─────────────────────────────────────────────────┐    │    │
│  │  │ 🔔 GlowList                              now    │    │    │
│  │  │ 🎉 Mother's Day Special!                        │    │    │
│  │  │ Get 30% off all beauty services this w...      │    │    │
│  │  └─────────────────────────────────────────────────┘    │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
│            [ 📤 Send Notification ]                              │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

#### Notification History Screen

```
┌─────────────────────────────────────────────────────────────────┐
│  ← Back           Notification History           🔍 Search      │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │ 🎉 Mother's Day Special!                                │    │
│  │ Get 30% off all beauty services...                      │    │
│  │ 📅 Jan 17, 2026 · 3:45 PM                               │    │
│  │ 👥 All Users (12,450) · ✅ Sent · 📊 8,234 delivered   │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │ 💄 New Brand Alert!                                     │    │
│  │ Divine Salon just joined GlowList...                    │    │
│  │ 📅 Jan 15, 2026 · 11:00 AM                              │    │
│  │ 👥 Beauty Lovers (5,230) · ✅ Sent · 📊 4,102 delivered│    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │ 🏋️ Fitness Friday Deal                                  │    │
│  │ 50% off gym memberships...                              │    │
│  │ 📅 Jan 12, 2026 · 9:00 AM                               │    │
│  │ 👥 Fitness Fans (3,120) · ⏰ Scheduled · Jan 19, 9 AM   │    │
│  └─────────────────────────────────────────────────────────┘    │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

### Database Schema

#### New Collection: `notifications`

```javascript
// Collection: notifications/{notificationId}
{
  id: string,                        // Auto-generated

  // Content
  title: string,                     // Notification title
  body: string,                      // Notification message
  imageUrl: string | null,           // Optional image

  // Deep Link
  linkType: 'none' | 'product' | 'category' | 'brand' | 'custom',
  linkId: string | null,             // Product/Category/Brand ID
  customUrl: string | null,          // For custom links

  // Recipients
  recipientType: 'all' | 'specific' | 'role' | 'category_interest',
  recipientUserIds: string[],        // For 'specific'
  recipientRoles: string[],          // For 'role' (user, merchant, branch)
  recipientCategories: string[],     // For 'category_interest'
  totalRecipients: number,           // Count at send time

  // Scheduling
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed',
  scheduledAt: Timestamp | null,     // If scheduled
  sentAt: Timestamp | null,          // When actually sent

  // Stats
  deliveredCount: number,            // Successfully delivered
  openedCount: number,               // Clicked/opened (if tracking)
  failedCount: number,               // Failed to deliver

  // Metadata
  createdAt: Timestamp,
  createdBy: string,                 // Admin UID
  createdByName: string,             // Admin name for display
  updatedAt: Timestamp | null,
}
```

#### Update `users` Collection (for FCM tokens)

```javascript
// users/{uid}
{
  // Existing fields...

  // ⭐ NEW FIELDS for Push Notifications
  fcmTokens: string[],               // Array of FCM device tokens
  notificationSettings: {
    enabled: boolean,                // Global on/off
    promotions: boolean,             // Promotional notifications
    updates: boolean,                // App updates
    reminders: boolean,              // Redemption reminders
  },
  categoryInterests: string[],       // Categories user is interested in
  lastNotificationAt: Timestamp | null,
}
```

---

### Type Definitions

```typescript
// ═══════════════════════════════════════════════════════════════
// NOTIFICATION TYPES
// ═══════════════════════════════════════════════════════════════

export type NotificationLinkType =
  | "none"
  | "product"
  | "category"
  | "brand"
  | "custom";
export type NotificationRecipientType =
  | "all"
  | "specific"
  | "role"
  | "category_interest";
export type NotificationStatus =
  | "draft"
  | "scheduled"
  | "sending"
  | "sent"
  | "failed";

export interface PushNotification {
  id: string;

  // Content
  title: string;
  body: string;
  imageUrl: string | null;

  // Deep Link
  linkType: NotificationLinkType;
  linkId: string | null;
  customUrl: string | null;

  // Recipients
  recipientType: NotificationRecipientType;
  recipientUserIds: string[];
  recipientRoles: string[];
  recipientCategories: string[];
  totalRecipients: number;

  // Scheduling
  status: NotificationStatus;
  scheduledAt: Date | null;
  sentAt: Date | null;

  // Stats
  deliveredCount: number;
  openedCount: number;
  failedCount: number;

  // Metadata
  createdAt: Date;
  createdBy: string;
  createdByName: string;
  updatedAt: Date | null;
}

export interface NotificationCreateInput {
  title: string;
  body: string;
  imageUrl?: string | null;
  linkType: NotificationLinkType;
  linkId?: string | null;
  customUrl?: string | null;
  recipientType: NotificationRecipientType;
  recipientUserIds?: string[];
  recipientRoles?: string[];
  recipientCategories?: string[];
  scheduledAt?: Date | null;
}

export interface UserNotificationSettings {
  enabled: boolean;
  promotions: boolean;
  updates: boolean;
  reminders: boolean;
}
```

---

### New Files to Create

```
src/features/admin/screens/Notifications/
├── SendNotificationScreen.tsx       # Create & send notification
├── NotificationHistoryScreen.tsx    # List of sent notifications
├── NotificationDetailsScreen.tsx    # View single notification stats
└── SelectRecipientsModal.tsx        # Modal for selecting specific users

src/features/admin/components/
├── NotificationPreview.tsx          # Preview card component
├── RecipientSelector.tsx            # Recipients selection component
└── DeepLinkSelector.tsx             # Deep link type selector

src/services/
└── notificationService.ts           # FCM sending logic
```

---

### Files to Modify

| File                                                  | Changes                           |
| ----------------------------------------------------- | --------------------------------- |
| `src/features/admin/screens/AdminDashboardScreen.tsx` | Add "Send Notification" card      |
| `src/common/navigation/AdminNavigator.tsx`            | Add notification routes           |
| `functions/src/index.ts`                              | Add notification sending endpoint |
| `App.tsx`                                             | Setup FCM token registration      |
| `src/features/profile/screens/SettingsScreen.tsx`     | Add notification preferences      |

---

### Backend (Cloud Functions)

```typescript
// Add to functions/src/index.ts

import * as admin from "firebase-admin";

/**
 * Send push notification to users
 * Called from Admin panel
 */
app.post(
  "/v1/admin/send-notification",
  requireAdmin, // Middleware to check admin role
  async (req: Request, res: Response) => {
    const {
      title,
      body,
      imageUrl,
      linkType,
      linkId,
      customUrl,
      recipientType,
      recipientUserIds,
      recipientRoles,
      recipientCategories,
    } = req.body;

    try {
      // 1. Get recipient FCM tokens based on recipientType
      let tokens: string[] = [];
      let totalRecipients = 0;

      if (recipientType === "all") {
        // Get all users with FCM tokens
        const usersSnap = await db
          .collection("users")
          .where("fcmTokens", "!=", [])
          .get();
        tokens = usersSnap.docs.flatMap((d) => d.data().fcmTokens || []);
        totalRecipients = usersSnap.size;
      } else if (recipientType === "specific") {
        // Get specific users
        for (const uid of recipientUserIds) {
          const userDoc = await db.collection("users").doc(uid).get();
          if (userDoc.exists) {
            tokens.push(...(userDoc.data()?.fcmTokens || []));
            totalRecipients++;
          }
        }
      } else if (recipientType === "role") {
        // Get users by role
        const usersSnap = await db
          .collection("users")
          .where("role", "in", recipientRoles)
          .where("fcmTokens", "!=", [])
          .get();
        tokens = usersSnap.docs.flatMap((d) => d.data().fcmTokens || []);
        totalRecipients = usersSnap.size;
      } else if (recipientType === "category_interest") {
        // Get users interested in specific categories
        const usersSnap = await db
          .collection("users")
          .where("categoryInterests", "array-contains-any", recipientCategories)
          .where("fcmTokens", "!=", [])
          .get();
        tokens = usersSnap.docs.flatMap((d) => d.data().fcmTokens || []);
        totalRecipients = usersSnap.size;
      }

      // 2. Build notification payload
      const payload: admin.messaging.MulticastMessage = {
        tokens,
        notification: {
          title,
          body,
          ...(imageUrl && { imageUrl }),
        },
        data: {
          linkType,
          linkId: linkId || "",
          customUrl: customUrl || "",
        },
        android: {
          priority: "high",
          notification: {
            sound: "default",
            channelId: "promotions",
          },
        },
        apns: {
          payload: {
            aps: {
              sound: "default",
              badge: 1,
            },
          },
        },
      };

      // 3. Send notification in batches (FCM limit: 500 per batch)
      let deliveredCount = 0;
      let failedCount = 0;

      for (let i = 0; i < tokens.length; i += 500) {
        const batch = tokens.slice(i, i + 500);
        const response = await admin.messaging().sendEachForMulticast({
          ...payload,
          tokens: batch,
        });
        deliveredCount += response.successCount;
        failedCount += response.failureCount;
      }

      // 4. Save notification to database
      const notificationDoc = await db.collection("notifications").add({
        title,
        body,
        imageUrl: imageUrl || null,
        linkType,
        linkId: linkId || null,
        customUrl: customUrl || null,
        recipientType,
        recipientUserIds: recipientUserIds || [],
        recipientRoles: recipientRoles || [],
        recipientCategories: recipientCategories || [],
        totalRecipients,
        status: "sent",
        scheduledAt: null,
        sentAt: admin.firestore.FieldValue.serverTimestamp(),
        deliveredCount,
        openedCount: 0,
        failedCount,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        createdBy: (req as any).uid,
        createdByName: (req as any).userName || "Admin",
        updatedAt: null,
      });

      res.json({
        success: true,
        notificationId: notificationDoc.id,
        stats: {
          totalRecipients,
          deliveredCount,
          failedCount,
        },
      });
    } catch (error) {
      console.error("Send notification error:", error);
      res.status(500).json({ error: "Failed to send notification" });
    }
  }
);
```

---

### FCM Setup in App

```typescript
// Add to App.tsx or create src/services/fcmService.ts

import messaging from "@react-native-firebase/messaging";
import firestore from "@react-native-firebase/firestore";
import auth from "@react-native-firebase/auth";

/**
 * Request permission and save FCM token
 */
export async function setupFCM() {
  // Request permission
  const authStatus = await messaging().requestPermission();
  const enabled =
    authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
    authStatus === messaging.AuthorizationStatus.PROVISIONAL;

  if (enabled) {
    // Get FCM token
    const token = await messaging().getToken();

    // Save to user document
    const user = auth().currentUser;
    if (user && token) {
      await firestore()
        .collection("users")
        .doc(user.uid)
        .update({
          fcmTokens: firestore.FieldValue.arrayUnion(token),
        });
    }

    // Listen for token refresh
    messaging().onTokenRefresh(async (newToken) => {
      const user = auth().currentUser;
      if (user) {
        await firestore()
          .collection("users")
          .doc(user.uid)
          .update({
            fcmTokens: firestore.FieldValue.arrayUnion(newToken),
          });
      }
    });
  }
}

/**
 * Handle notification tap (deep linking)
 */
export function setupNotificationHandlers(navigation: any) {
  // App opened from quit state
  messaging()
    .getInitialNotification()
    .then((remoteMessage) => {
      if (remoteMessage) {
        handleNotificationTap(remoteMessage.data, navigation);
      }
    });

  // App in background
  messaging().onNotificationOpenedApp((remoteMessage) => {
    handleNotificationTap(remoteMessage.data, navigation);
  });
}

function handleNotificationTap(data: any, navigation: any) {
  if (!data) return;

  switch (data.linkType) {
    case "product":
      navigation.navigate("ProductDetails", { productId: data.linkId });
      break;
    case "category":
      navigation.navigate("CategoryProducts", { categoryId: data.linkId });
      break;
    case "brand":
      navigation.navigate("BrandDetails", { brandId: data.linkId });
      break;
    case "custom":
      // Handle custom URL or deep link
      Linking.openURL(data.customUrl);
      break;
  }
}
```

---

### Implementation Phase

### Phase 10: Admin Push Notifications

**Duration: ~8-10 hours**
**Risk: MEDIUM**

#### Step 1: FCM Setup (App Side)

- [ ] Add `@react-native-firebase/messaging` (if not installed)
- [ ] Request notification permissions
- [ ] Save FCM token to user document
- [ ] Handle token refresh
- [ ] Setup notification tap handlers

#### Step 2: Database

- [ ] Create `notifications` collection
- [ ] Add FCM fields to users collection
- [ ] Create Firestore indexes

#### Step 3: Backend Endpoint

- [ ] Create `/v1/admin/send-notification` endpoint
- [ ] Add admin role verification middleware
- [ ] Implement batch sending (500 tokens per batch)
- [ ] Save notification history

#### Step 4: Admin Screens

- [ ] Create `SendNotificationScreen.tsx`
- [ ] Create `NotificationHistoryScreen.tsx`
- [ ] Create `RecipientSelector.tsx` component
- [ ] Create `NotificationPreview.tsx` component

#### Step 5: Navigation & Dashboard

- [ ] Add routes to AdminNavigator
- [ ] Add card to AdminDashboardScreen

#### Step 6: User Settings

- [ ] Add notification preferences to SettingsScreen
- [ ] Implement category interests selection

---

### Testing Checklist

#### Push Notifications Tests

- [ ] FCM token saved on login
- [ ] Token refreshed correctly
- [ ] Admin can access Send Notification screen
- [ ] Title & body validation works
- [ ] Deep link selector works
- [ ] Recipient selection works (all/specific/role/category)
- [ ] Preview shows correctly
- [ ] Notification sent successfully
- [ ] Notification received on device
- [ ] Deep link opens correct screen
- [ ] Notification history shows sent notifications
- [ ] Stats (delivered/failed) are accurate
- [ ] User can toggle notifications in settings

---

### Security Considerations

1. **Admin Only**: Endpoint must verify admin role
2. **Rate Limiting**: Prevent notification spam
3. **Content Validation**: Sanitize title/body content
4. **Token Cleanup**: Remove invalid tokens on send failure
5. **Audit Log**: Track who sent what notification

---

### Questions to Clarify

1. **Scheduling**: Support scheduled notifications? (More complex)
2. **Images**: Support notification images?
3. **Rich Notifications**: Expandable notifications with actions?
4. **Analytics**: Track open rates?
5. **Templates**: Pre-made notification templates?
6. **A/B Testing**: Test different messages?
