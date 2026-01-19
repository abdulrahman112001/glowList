// File: src/common/hooks/useFirestoreCollection.ts

import { useEffect, useState } from 'react';
import firestore, { FirebaseFirestoreTypes } from '@react-native-firebase/firestore';
import crashlytics from '@react-native-firebase/crashlytics';

export interface UseFirestoreCollectionResult<T> {
  data: T[];
  loading: boolean;
  error: Error | null;
}

/**
 * Listen to a Firestore collection (native SDK), with optional query constraints.
 * @param path  The path of the collection in Firestore (e.g. "products").
 * @param constraints  An array of functions. Each function receives a CollectionReference or Query
 *                     and returns a Query with additional constraints (e.g. ref => ref.where(...)).
 */
export function useFirestoreCollection<T = any>(
  path: string,
  constraints: ((
    ref: FirebaseFirestoreTypes.CollectionReference | FirebaseFirestoreTypes.Query
  ) => FirebaseFirestoreTypes.Query)[] = []
): UseFirestoreCollectionResult<T> {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    // Start with the base collection reference
    let ref: FirebaseFirestoreTypes.CollectionReference | FirebaseFirestoreTypes.Query =
      firestore().collection(path);

    // Apply each constraint in sequence
    constraints.forEach((constraintFn) => {
      ref = constraintFn(ref);
    });

    const unsubscribe = (ref as FirebaseFirestoreTypes.Query).onSnapshot(
      (snapshot) => {
        const docs = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as object),
        })) as T[];
        setData(docs);
        setLoading(false);
      },
      (err) => {
        crashlytics().recordError(err as Error);
        setError(err as Error);
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [path, JSON.stringify(constraints.map((fn) => fn.toString()))]);

  return { data, loading, error };
}
