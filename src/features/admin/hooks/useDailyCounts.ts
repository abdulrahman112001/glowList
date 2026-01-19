// File: src/features/admin/hooks/useDailyCounts.ts

import { useEffect, useState } from 'react';
import firestore from '@react-native-firebase/firestore';
import crashlytics from '@react-native-firebase/crashlytics';

export type DailyCount = { dateLabel: string; count: number };

/**
 * Fetches total count and daily counts for the past `daysBack` days
 * from a Firestore collection (using React Native Firebase).
 */
export function useDailyCounts(
  collectionName: string,
  daysBack = 7
): {
  total: number;
  daily: DailyCount[];
  loading: boolean;
} {
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [daily, setDaily] = useState<DailyCount[]>([]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        // Get all documents from the collection
        const snap = await firestore().collection(collectionName).get();
        setTotal(snap.size);

        // Build a map of YYYY-MM-DD → count
        const map: Record<string, number> = {};
        snap.docs.forEach((docSnap) => {
          const data = docSnap.data();
          let created: Date | null = null;

          // RNFirebase Timestamps have a toDate() method
          if (data.createdAt && typeof data.createdAt.toDate === 'function') {
            created = data.createdAt.toDate();
          } else if (data.createdAt) {
            // fallback if someone stored a raw string or number
            const d = new Date(data.createdAt as any);
            if (!isNaN(d.getTime())) {
              created = d;
            }
          }

          if (created) {
            const key = created.toISOString().slice(0, 10);
            map[key] = (map[key] || 0) + 1;
          }
        });

        setDaily(buildDailyCounts(map, daysBack));
      } catch (err) {
        crashlytics().recordError(err as Error);
        console.error(`Error fetching ${collectionName}:`, err);
      } finally {
        setLoading(false);
      }
    })();
  }, [collectionName, daysBack]);

  return { total, daily, loading };
}

function buildDailyCounts(
  countsMap: Record<string, number>,
  daysBack: number
): DailyCount[] {
  const result: DailyCount[] = [];
  const now = new Date();
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  for (let i = daysBack - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    result.push({
      dateLabel: `${MONTHS[d.getMonth()]} ${d.getDate()}`,
      count: countsMap[key] || 0,
    });
  }
  return result;
}
