import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../auth/context/AuthContext';

/* ——————————————————————————————————————————— TYPES —————————————————————————————————————————— */

export type WishlistItem = {
  id: string;
  name: string;
  price: string;          // keep as string because you show it formatted
  imageUrl?: string;
  category?: string;
  type: 'product' | 'service';
};

type WishlistContextType = {
  wishlist: WishlistItem[];
  addToWishlist: (item: WishlistItem) => void;
  removeFromWishlist: (itemId: string) => void;
  bulkRemoveFromWishlist: (ids: string[]) => void;   //  ← NEW (optional helper)
  isWishlisted: (itemId: string) => boolean;
};

/* ————————————————————————————————————————— CONTEXT ————————————————————————————————————————— */

const WishlistContext = createContext<WishlistContextType | undefined>(
  undefined,
);

export const WishlistProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const { user } = useAuth();
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const storageKey = user ? `wishlist_${user.uid}` : 'wishlist_guest';

  /* ── Load on mount ────────────────────────────────────────────────────── */
  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(storageKey);
        if (saved) setWishlist(JSON.parse(saved));
      } catch (err) {
        console.error('[Wishlist] failed to load', err);
      }
    })();
  }, [storageKey]);

  /* ── Persist every change ─────────────────────────────────────────────── */
  useEffect(() => {
    AsyncStorage.setItem(storageKey, JSON.stringify(wishlist)).catch(err =>
      console.error('[Wishlist] failed to save', err),
    );
  }, [wishlist, storageKey]);

  /* ── Mutators ─────────────────────────────────────────────────────────── */
  const addToWishlist = useCallback((item: WishlistItem) => {
    setWishlist(prev =>
      prev.some(i => i.id === item.id) ? prev : [...prev, item],
    );
  }, []);

  const removeFromWishlist = useCallback((itemId: string) => {
    setWishlist(prev => prev.filter(i => i.id !== itemId));
  }, []);

  /** Handy batch-remove – used by WishlistScreen, but exposed for reuse. */
  const bulkRemoveFromWishlist = useCallback((ids: string[]) => {
    if (!ids.length) return;
    setWishlist(prev => prev.filter(i => !ids.includes(i.id)));
  }, []);

  const isWishlisted = useCallback(
    (itemId: string) => wishlist.some(i => i.id === itemId),
    [wishlist],
  );

  return (
    <WishlistContext.Provider
      value={{
        wishlist,
        addToWishlist,
        removeFromWishlist,
        bulkRemoveFromWishlist,
        isWishlisted,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
};

export const useWishlist = () => {
  const ctx = useContext(WishlistContext);
  if (!ctx)
    throw new Error('useWishlist must be used inside a WishlistProvider');
  return ctx;
};
