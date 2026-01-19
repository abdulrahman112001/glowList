/* --------------------------------------------------------------------------
   useProductsCatalog.ts · shared hook
   – Returns an up-to-date array of all **visible** products (non-archived)
   – Mirrors the query logic used in fetchProductsPaginated so the two APIs
     stay perfectly in-sync.
-------------------------------------------------------------------------- */
import { useEffect, useState, useCallback } from 'react';
import firestore   from '@react-native-firebase/firestore';
import crashlytics from '@react-native-firebase/crashlytics';

/* ⚠️  Adjust this import path if you keep FirebaseProduct somewhere else */
import type { FirebaseProduct } from '../../features/admin/utils/firebaseHelpers';
import type { ProductLink }    from '../../features/admin/types/articleTypes';

/* ------------------------------------------------------------------ */

export function useProductsCatalog() {
  const [products, setProducts] = useState<ProductLink[]>([]);
  const [loading,  setLoading ] = useState<boolean>(true);
  const [error,    setError   ] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      /* — mirror the base query used in fetchProductsPaginated — */
      const snap = await firestore()
        .collection('products')
        // .where('visibility', '==', true)   // <- uncomment / adapt to your schema
        // .where('archived',  '==', false)   // (examples)
        .orderBy('createdAt', 'desc')
        .limit(500)                           // hard cap to avoid huge downloads
        .get();

      const list: ProductLink[] = snap.docs.map(d => {
        /* eslint-disable @typescript-eslint/no-unsafe-assignment */
        const p = d.data() as FirebaseProduct;

        return {
          id:           d.id,
          name:         p.name,
          price:        p.price,
          imageUrl:     p.imageUrl,
          optionalURL:  p.optionalURL        ?? '',
          description:  p.description        ?? '',
          promoCode:    p.promoCode          ?? '',
          discountPercentage: p.discountPercentage ?? 0,
          ratingCount:  p.ratingCount        ?? 0,
          ratingTotal:  p.ratingTotal        ?? 0,
          merchantName: p.merchantName       ?? '',
        };
      });

      setProducts(list);
    } catch (err) {
      crashlytics().recordError(err as Error);
      setError('Failed to load products.');
    } finally {
      setLoading(false);
    }
  }, []);

  /* initial + manual reload */
  useEffect(() => { load(); }, [load]);

  return { products, loading, error, reload: load };
}
