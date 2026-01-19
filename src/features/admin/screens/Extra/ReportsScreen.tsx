// File: src/features/admin/screens/Extra/ReportsScreen.tsx

import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  Image,
  StyleSheet,
  Alert,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
  FlatList,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import firestore from "@react-native-firebase/firestore";
import auth from "@react-native-firebase/auth";
import * as Haptics from "expo-haptics";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

/** Define your own Product type here, matching what you pass to ProductDetails */
export interface Product {
  id: string;
  name: string;
  price: string;
  description?: string;
  imageUrl: string;
  promoCode?: string;
  optionalURL?: string;
  merchantURL?: string;
  merchantName?: string;
  discountPercentage?: number;
  ratingTotal?: number;
  ratingCount?: number;
  type: "product";
}

type RootStackParamList = {
  ProductDetails: { product: Product };
};

export interface Report {
  path: string;
  targetType: "product" | "service" | "article" | "review";
  parentId: string;
  targetId: string;
  userId: string;
  reason: string;
  details?: string;
  createdAt: Date;
  imageUrl?: string;
  contentName?: string;
  contentData?: Product;
}

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const TAB_DEFS: { label: string; key: Report["targetType"] }[] = [
  { label: "Products", key: "product" },
  { label: "Articles", key: "article" },
  { label: "Reviews", key: "review" },
];

const ReportsScreen: React.FC = () => {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<Report["targetType"]>("product");

  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const subscribe = useCallback(() => {
    const currentUser = auth().currentUser;
    if (!currentUser) {
      setLoading(false);
      Alert.alert("Error", "Please log in as an admin to view reports.");
      return () => {};
    }

    const unsub = firestore()
      .collectionGroup("reports")
      .onSnapshot(
        async (snap) => {
          const arr = await Promise.all(
            snap.docs.map(async (d) => {
              const data = d.data();
              const path = d.ref.path;
              const parts = path.split("/");

              let targetType: Report["targetType"] = "product";
              if (parts.includes("services")) targetType = "service";
              else if (parts.includes("articles")) targetType = "article";
              else if (parts.includes("reviews")) targetType = "review";

              let parentId: string, targetId: string;
              if (targetType === "review") {
                const idx = parts.indexOf("reviews");
                parentId = parts[idx - 1];
                targetId = parts[idx + 1];
              } else {
                const idx = parts.indexOf("reports");
                parentId = parts[idx - 1];
                targetId = parentId;
              }

              let imageUrl: string | undefined;
              let contentName: string | undefined;
              let contentData: Product | undefined;

              try {
                const col =
                  targetType === "review"
                    ? parts.includes("products")
                      ? "products"
                      : parts.includes("services")
                      ? "services"
                      : "articles"
                    : `${targetType}s`;

                const parentSnap = await firestore()
                  .collection(col)
                  .doc(parentId)
                  .get();

                if (parentSnap.exists()) {
                  const p = parentSnap.data() as any;
                  contentName =
                    p.name || p.serviceName || p.title || "Unknown Content";

                  if (col === "services") {
                    imageUrl = p.imageUrls?.[0];
                  } else if (col === "articles") {
                    imageUrl = p.coverImageUri;
                  } else {
                    imageUrl = p.imageUrl || p.imageUrls?.[0];
                  }

                  if (col === "products") {
                    contentData = {
                      id: parentId,
                      name: p.name,
                      price: p.price,
                      description: p.description,
                      imageUrl: p.imageUrl,
                      promoCode: p.promoCode,
                      merchantURL: p.merchantURL,
                      optionalURL: p.optionalURL,
                      merchantName: p.merchantName,
                      discountPercentage: p.discountPercentage,
                      ratingTotal: p.ratingTotal,
                      ratingCount: p.ratingCount,
                      type: "product",
                    };
                  }
                }
              } catch (error) {
                console.error("Parent fetch error:", error);
              }

              return {
                path,
                targetType,
                parentId,
                targetId,
                userId: data.userId,
                reason: data.reason,
                details: data.details,
                createdAt: data.createdAt?.toDate
                  ? data.createdAt.toDate()
                  : new Date(),
                imageUrl,
                contentName,
                contentData,
              } as Report;
            })
          );

          arr.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
          setReports(arr);
          setLoading(false);
          setRefreshing(false);
        },
        (err) => {
          console.error(err);
          Alert.alert("Error", err.message || "Could not load reports.");
          setLoading(false);
          setRefreshing(false);
        }
      );

    return unsub;
  }, []);

  useEffect(() => {
    const unsub = subscribe();
    return () => unsub();
  }, [subscribe]);

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 400);
  };

  const filtered = useMemo(() => {
    return reports.filter((r) => r.targetType === activeTab);
  }, [reports, activeTab]);

  const dismiss = (r: Report) =>
    Alert.alert("Confirm Dismiss", "Dismiss this report?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Dismiss",
        style: "destructive",
        onPress: async () => {
          try {
            await firestore().doc(r.path).delete();
            Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Success
            );
          } catch (e: any) {
            Alert.alert("Error", e.message || "Could not dismiss.");
          }
        },
      },
    ]);

  const deleteContent = (r: Report) =>
    Alert.alert(
      "Confirm Delete",
      `Delete this ${r.targetType} and its report?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const col =
                r.targetType === "review"
                  ? ["products", "services", "articles"].find((c) =>
                      r.path.includes(c)
                    )!
                  : `${r.targetType}s`;

              if (r.targetType === "review") {
                await firestore()
                  .collection(col)
                  .doc(r.parentId)
                  .collection("reviews")
                  .doc(r.targetId)
                  .delete();
              } else {
                await firestore().collection(col).doc(r.parentId).delete();
              }

              await firestore().doc(r.path).delete();
              Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Success
              );
            } catch (e: any) {
              Alert.alert("Error", e.message || "Delete failed.");
            }
          },
        },
      ]
    );

  const ReportCard: React.FC<{ item: Report }> = React.memo(({ item }) => {
    const isLinkable =
      item.contentData != null &&
      (item.targetType === "product" || item.targetType === "review");

    return (
      <View style={styles.card}>
        {item.imageUrl && (
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={!isLinkable}
            onPress={() =>
              isLinkable &&
              navigation.navigate("ProductDetails", {
                product: item.contentData as Product,
              })
            }
          >
            <Image
              source={{ uri: item.imageUrl }}
              style={styles.thumbnail}
            />
          </TouchableOpacity>
        )}
        <View style={styles.content}>
          <View style={styles.header}>
            <Text style={styles.title}>{item.targetType.toUpperCase()}</Text>
            <Text style={styles.date}>
              {item.createdAt.toLocaleDateString()}
            </Text>
            <Text style={styles.date}>
              {item.createdAt.toLocaleTimeString()}
            </Text>
          </View>

          {item.contentName && (
            <Text style={styles.contentName}>{item.contentName}</Text>
          )}

          <Text style={styles.reason}>
            <Text style={styles.bold}>Reason: </Text>
            {item.reason}
          </Text>
          {item.details && (
            <Text style={styles.details}>
              <Text style={styles.bold}>Details: </Text>
              {item.details}
            </Text>
          )}

          <View style={styles.buttons}>
            <View style={styles.button}>
              <Ionicons.Button
                name="trash"
                backgroundColor="#E5E7EB"
                color="#1F2937"
                onPress={() => deleteContent(item)}
              >
                Delete
              </Ionicons.Button>
            </View>
            <View style={styles.button}>
              <Ionicons.Button
                name="close-circle"
                backgroundColor="#FEE2E2"
                color="#EF4444"
                onPress={() => dismiss(item)}
              >
                Dismiss
              </Ionicons.Button>
            </View>
          </View>
        </View>
      </View>
    );
  });

  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color="#1F2937" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.filterContainer}>
        <View style={styles.tabRow}>
          {TAB_DEFS.map((t) => {
            const active = activeTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                onPress={() => setActiveTab(t.key)}
                style={[styles.tab, active && styles.tabActive]}
              >
                <Text
                  style={[styles.tabText, active && styles.tabTextActive]}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(r) => r.path}
        renderItem={({ item }) => <ReportCard item={item} />}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No reports found.</Text>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F3F4F6" },
  filterContainer: {
    backgroundColor: "#FFF",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderColor: "#E5E7EB",
  },
  tabRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    marginHorizontal: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#888",
    alignItems: "center",
  },
  tabActive: {
    backgroundColor: "#000",
    borderColor: "#000",
  },
  tabText: {
    fontSize: 14,
    color: "#444",
    fontWeight: "600",
  },
  tabTextActive: {
    color: "#fff",
  },

  list: { padding: 12, paddingBottom: 80 },
  loaderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
  },
  card: {
    flexDirection: "row",
    backgroundColor: "#FFF",
    borderRadius: 10,
    padding: 16,
    marginBottom: 10,
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  thumbnail: {
    width: SCREEN_WIDTH * 0.5,
    height: SCREEN_WIDTH * 0.5,
    resizeMode: "cover",
    borderRadius: 8,
  },
  content: { flex: 1, marginLeft: 12 },
  header: {
    flexDirection: "column",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  title: {
    fontSize: Math.min(16, SCREEN_WIDTH * 0.045),
    fontWeight: "700",
    color: "#1F2937",
    textTransform: "uppercase",
  },
  date: {
    fontSize: Math.min(12, SCREEN_WIDTH * 0.035),
    color: "#6B7280",
  },
  contentName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 8,
  },
  reason: {
    fontSize: Math.min(14, SCREEN_WIDTH * 0.04),
    color: "#4B5563",
    marginBottom: 6,
    lineHeight: 22,
  },
  details: {
    fontSize: Math.min(14, SCREEN_WIDTH * 0.04),
    color: "#4B5563",
    marginBottom: 10,
    lineHeight: 22,
  },
  bold: { fontWeight: "600", color: "#1F2937" },
  buttons: {
    flexDirection: "column",
    marginTop: 12,
  },
  button: {
    marginBottom: 8,
  },
  emptyText: {
    fontSize: Math.min(16, SCREEN_WIDTH * 0.045),
    color: "#6B7280",
    textAlign: "center",
    marginTop: 20,
  },
});

export default ReportsScreen;
