// File: src/features/admin/screens/Extra/AnalyticsScreen.tsx

import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Dimensions,
  ActivityIndicator,
  TouchableOpacity,
  Animated,
} from "react-native";
import firestore, { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import auth from "@react-native-firebase/auth";

const SCREEN_WIDTH = Dimensions.get("window").width;
const DAYS_BACK = 7;
const COLORS = {
  primary: "#000",
  bgCard: "#F9FAFB",
};

type DailyCount = { dateLabel: string; count: number };
type CategoryCount = { name: string; count: number };

// Allow view state to cover both roles; merchants will only ever see 'products' or 'services'
type ViewKey = "products" | "services" | "users";

export default function AnalyticsScreen() {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const currentUser = auth().currentUser;

  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const [totals, setTotals] = useState({
    products: 0,
    services: 0,
    categories: 0,
    users: 0,
  });

  const [dailyData, setDailyData] = useState<{
    products: DailyCount[];
    services: DailyCount[];
    users: DailyCount[];
  }>({ products: [], services: [], users: [] });

  const [topCategories, setTopCategories] = useState<CategoryCount[]>([]);
  const [view, setView] = useState<ViewKey>("products");

  // 1) Figure out role by inspecting custom claim 'admin'
  useEffect(() => {
    if (!currentUser) return;
    currentUser
      .getIdTokenResult()
      .then((t) => {
        setIsAdmin(!!t.claims.admin);
      })
      .catch((err) => {
        console.error("Failed to fetch token claims", err);
        setIsAdmin(false);
      });
  }, [currentUser]);

  // 2) Build a 7-day series from a { "YYYY-MM-DD": count } map
  const buildDaily = useCallback((map: Record<string, number>) => {
    const now = new Date();
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    return Array.from({ length: DAYS_BACK }).map((_, i) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (DAYS_BACK - 1 - i));
      const key = d.toISOString().slice(0, 10);
      return { dateLabel: `${months[d.getMonth()]} ${d.getDate()}`, count: map[key] || 0 };
    });
  }, []);

  // 3) Fetch analytics whenever the user or their role changes
  useEffect(() => {
    if (!currentUser) return;
    fetchAnalytics();
  }, [currentUser, isAdmin]);

  // 4) Fade‐in animation whenever dailyData or view changes
  useEffect(() => {
    fadeAnim.setValue(0);
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, [dailyData, view]);

  // 5) The main data‐gathering function
  async function fetchAnalytics() {
    setLoading(true);

    try {
      let pSnap: FirebaseFirestoreTypes.QuerySnapshot;
      let sSnap: FirebaseFirestoreTypes.QuerySnapshot;
      let cSnap: FirebaseFirestoreTypes.QuerySnapshot | null = null;
      let uSnap: FirebaseFirestoreTypes.QuerySnapshot | null = null;

      if (isAdmin) {
        // Admin: see all products, services, categories, and users
        pSnap = await firestore().collection("products").get();
        sSnap = await firestore().collection("services").get();
        cSnap = await firestore().collection("categories").get();
        uSnap = await firestore().collection("users").get();
      } else {
        // Merchant: only see their own products & services
        pSnap = await firestore()
          .collection("products")
          .where("merchantId", "==", currentUser!.uid)
          .get();
        sSnap = await firestore()
          .collection("services")
          .where("merchantId", "==", currentUser!.uid)
          .get();
      }

      // 5a) Totals
      const prodCount = pSnap.size;
      const servCount = sSnap.size;
      const catCount = isAdmin
        ? cSnap!.size
        : new Set(pSnap.docs.map((docSnap) => docSnap.data().category || "Unknown")).size;
      const userCount = isAdmin ? uSnap!.size : 0;

      setTotals({
        products: prodCount,
        services: servCount,
        categories: catCount,
        users: userCount,
      });

      // 5b) Build daily counts for the last 7 days
      const mapMaker = (snap: FirebaseFirestoreTypes.QuerySnapshot) => {
        const m: Record<string, number> = {};
        snap.forEach((docSnap) => {
          const raw = docSnap.data().createdAt;
          let dt: Date;
          if (raw && typeof (raw as any).toDate === "function") {
            dt = (raw as any).toDate();
          } else {
            dt = new Date(raw);
          }
          const key = dt.toISOString().slice(0, 10);
          m[key] = (m[key] || 0) + 1;
        });
        return m;
      };

      const dailyProds = buildDaily(mapMaker(pSnap));
      const dailyServs = buildDaily(mapMaker(sSnap));
      const dailyUsers = isAdmin && uSnap ? buildDaily(mapMaker(uSnap)) : [];

      setDailyData({
        products: dailyProds,
        services: dailyServs,
        users: dailyUsers,
      });

      // 5c) Determine top 5 categories (by product count)
      const catMap: Record<string, number> = {};
      pSnap.forEach((docSnap) => {
        const category = (docSnap.data().category as string) || "Unknown";
        catMap[category] = (catMap[category] || 0) + 1;
      });
      const catArr = Object.entries(catMap)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);
      setTopCategories(catArr);
    } catch (err) {
      console.warn("Analytics load failed", err);
    } finally {
      setLoading(false);
    }
  }

  // 6) Show loader if we're still waiting for data
  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  // 7) Build grid items depending on admin vs merchant
  const gridData = isAdmin
    ? [
        { label: "Products", value: totals.products },
        { label: "Services", value: totals.services },
        { label: "Categories", value: totals.categories },
        { label: "Users", value: totals.users },
      ]
    : [
        { label: "Products", value: totals.products },
        { label: "Services", value: totals.services },
      ];

  // 8) Toggle keys
  const toggleKeys: ViewKey[] = isAdmin
    ? ["products", "services", "users"]
    : ["products", "services"];

  const current = dailyData[view];
  const maxCount = Math.max(1, ...current.map((d) => d.count));

  return (
    <ScrollView style={styles.container}>
      {/* Totals Grid */}
      <View style={styles.grid}>
        {gridData.map((item) => (
          <View key={item.label} style={styles.card}>
            <Text style={styles.cardLabel}>{item.label}</Text>
            <Text style={styles.cardValue}>{item.value}</Text>
          </View>
        ))}
      </View>

      {/* View Toggle */}
      <View style={styles.toggleRow}>
        {toggleKeys.map((k) => (
          <TouchableOpacity
            key={k}
            style={[styles.toggleBtn, view === k && styles.toggleActive]}
            onPress={() => setView(k)}
          >
            <Text
              style={[
                styles.toggleText,
                view === k && styles.toggleTextActive,
              ]}
            >
              {k.charAt(0).toUpperCase() + k.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Daily Bar Chart */}
      <Animated.View style={{ opacity: fadeAnim }}>
        <Text style={styles.chartTitle}>
          Daily {view.charAt(0).toUpperCase() + view.slice(1)}
        </Text>
        {current.map((d, i) => {
          const width = (d.count / maxCount) * (SCREEN_WIDTH - 100);
          return (
            <View key={i} style={styles.barRow}>
              <Text style={styles.barLabel}>{d.dateLabel}</Text>
              <View style={styles.barTrack}>
                <View style={[styles.barFill, { width }]} />
              </View>
              <Text style={styles.barCount}>{d.count}</Text>
            </View>
          );
        })}
      </Animated.View>

      {/* Top Categories */}
      <View style={styles.section}>
        <Text style={styles.sectionHeader}>Top Categories (by Products)</Text>
        {topCategories.map((cat, idx) => (
          <View key={cat.name} style={styles.listItem}>
            <Text style={styles.listIndex}>{idx + 1}.</Text>
            <Text style={styles.listText}>
              {cat.name} – {cat.count}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, justifyContent: "center", alignItems: "center" },
  container: { flex: 1, backgroundColor: "#fff" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    padding: 16,
  },
  card: {
    width: "48%",
    backgroundColor: COLORS.bgCard,
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    alignItems: "center",
  },
  cardLabel: { fontSize: 14, color: "#555", marginBottom: 4 },
  cardValue: { fontSize: 20, fontWeight: "700", color: COLORS.primary },

  toggleRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginHorizontal: 16,
    marginBottom: 16,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 8,
    marginHorizontal: 4,
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    alignItems: "center",
  },
  toggleActive: { backgroundColor: COLORS.primary },
  toggleText: { color: "#555", fontWeight: "600" },
  toggleTextActive: { color: "#fff" },

  chartTitle: {
    textAlign: "center",
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 12,
  },
  barRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 4,
    paddingHorizontal: 16,
  },
  barLabel: { width: 60, fontSize: 12, color: "#333" },
  barTrack: {
    flex: 1,
    height: 10,
    backgroundColor: "#eee",
    marginHorizontal: 6,
    borderRadius: 5,
    overflow: "hidden",
  },
  barFill: { height: 10, backgroundColor: COLORS.primary, borderRadius: 5 },
  barCount: { width: 28, textAlign: "right", fontSize: 12, color: COLORS.primary },

  section: { padding: 16 },
  sectionHeader: { fontSize: 16, fontWeight: "700", marginBottom: 8 },
  listItem: { flexDirection: "row", alignItems: "center", paddingVertical: 4 },
  listIndex: { width: 24, fontSize: 14, fontWeight: "600" },
  listText: { fontSize: 14, color: "#333" },
});
