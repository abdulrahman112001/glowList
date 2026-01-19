// File: src/features/admin/screens/Extra/VerifyTabs/SubmissionList.tsx

import React, { useState, useEffect } from "react";
import {
  View,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
  TouchableOpacity,
  Text,
  TextInput,
  Modal,
  Image,
} from "react-native";
import firestore, { FirebaseFirestoreTypes } from "@react-native-firebase/firestore";
import { Ionicons } from "@expo/vector-icons";
import { SubmissionType } from "../VerifyTypes";

export interface MerchantSubmission {
  id: string;
  type: SubmissionType;
  merchantId: string;
  merchantUsername?: string;
  title?: string;
  name?: string;
  description?: string;
  details?: string;
  price?: string;
  imageUri?: string;
  imageUrl?: string;
  promoCode?: string;
  status: "pending" | "approved" | "rejected";
  responseMessage?: string;
  createdAt: any;
}

interface SubmissionListProps {
  submissionType: SubmissionType;
}

const SubmissionList: React.FC<SubmissionListProps> = ({ submissionType }) => {
  const [submissions, setSubmissions] = useState<MerchantSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectReason, setRejectReason] = useState("");
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState("");

  // 1) Subscribe to "merchantSubmissions" where type == submissionType AND status == "pending"
  useEffect(() => {
    const q: FirebaseFirestoreTypes.Query = firestore()
      .collection("merchantSubmissions")
      .where("type", "==", submissionType)
      .where("status", "==", "pending");

    const unsubscribe = q.onSnapshot(
      (snapshot) => {
        const data = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        })) as MerchantSubmission[];
        setSubmissions(data);
        setLoading(false);
      },
      (error) => {
        Alert.alert("Error", error.message);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [submissionType]);

  // 2) Approve handler
  const handleApprove = async (submission: MerchantSubmission) => {
    try {
      await firestore()
        .collection("merchantSubmissions")
        .doc(submission.id)
        .update({
          status: "approved",
          reviewedAt: firestore.FieldValue.serverTimestamp(),
        });

      const itemName = submission.title || submission.name || "Untitled";
      const itemDescription = submission.description || submission.details || "";
      const itemPrice = submission.price || "0";
      const itemImage = submission.imageUri || submission.imageUrl || "";
      const itemPromo = submission.promoCode || "N/A";

      if (submission.type === "product") {
        const productData = {
          name: itemName,
          description: itemDescription,
          price: itemPrice,
          promoCode: itemPromo,
          imageUrl: itemImage,
          merchantId: submission.merchantId,
          createdAt: firestore.FieldValue.serverTimestamp(),
        };
        await firestore().collection("products").add(productData);
      } else if (submission.type === "service") {
        const serviceData = {
          name: itemName,
          description: itemDescription,
          price: itemPrice,
          imageUrl: itemImage,
          merchantId: submission.merchantId,
          createdAt: firestore.FieldValue.serverTimestamp(),
        };
        await firestore().collection("services").add(serviceData);
      } else if (submission.type === "article") {
        const articleData = {
          title: itemName,
          description: itemDescription,
          imageUrl: itemImage,
          merchantId: submission.merchantId,
          createdAt: firestore.FieldValue.serverTimestamp(),
        };
        await firestore().collection("articles").add(articleData);
      }

      Alert.alert("Approved", `${itemName} has been approved.`);
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to approve submission.");
    }
  };

  // 3) Reject handler
  const handleReject = async (submission: MerchantSubmission) => {
    try {
      await firestore()
        .collection("merchantSubmissions")
        .doc(submission.id)
        .update({
          status: "rejected",
          responseMessage: rejectReason,
          reviewedAt: firestore.FieldValue.serverTimestamp(),
        });
      Alert.alert(
        "Rejected",
        `${submission.title || submission.name || "Item"} has been rejected.`
      );
    } catch (error: any) {
      Alert.alert("Error", error.message || "Failed to reject submission.");
    } finally {
      setRejectReason("");
      setSelectedSubmissionId(null);
    }
  };

  // 4) Open image preview modal
  const openImagePreview = (url: string) => {
    setPreviewImageUrl(url);
    setPreviewVisible(true);
  };

  // 5) Render each submission card
  const renderItem = ({ item }: { item: MerchantSubmission }) => {
    const itemName = item.title || item.name || "Untitled";
    const itemDescription = item.description || item.details || "No description provided.";
    const itemPrice = item.price || "N/A";
    const itemPromo = item.promoCode || "N/A";
    const itemImage = item.imageUri || item.imageUrl || "";

    return (
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.itemName}>{itemName}</Text>
            <Text style={styles.vendor}>
              Sent by: {item.merchantUsername || "Unknown Merchant"}
            </Text>
          </View>
        </View>

        <View style={styles.bodyRow}>
          {itemImage ? (
            <TouchableOpacity onPress={() => openImagePreview(itemImage)}>
              <Image source={{ uri: itemImage }} style={styles.itemImage} />
            </TouchableOpacity>
          ) : (
            <View style={styles.imagePlaceholder}>
              <Ionicons name="image-outline" size={40} color="#ccc" />
            </View>
          )}
          <View style={styles.itemDetails}>
            <Text style={styles.description} numberOfLines={3}>
              {itemDescription}
            </Text>
            {(submissionType === "product" || submissionType === "service") && (
              <Text style={styles.price}>Price: EGP {itemPrice}</Text>
            )}
            {submissionType === "product" && (
              <Text style={styles.promo}>Promo: {itemPromo}</Text>
            )}
          </View>
        </View>

        <View style={styles.footerRow}>
          <TouchableOpacity
            style={styles.approveButton}
            onPress={() => handleApprove(item)}
          >
            <Text style={styles.buttonText}>Approve</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.rejectButton}
            onPress={() => setSelectedSubmissionId(item.id)}
          >
            <Text style={styles.buttonText}>Reject</Text>
          </TouchableOpacity>
        </View>

        {selectedSubmissionId === item.id && (
          <View style={styles.rejectContainer}>
            <TextInput
              style={styles.rejectInput}
              placeholder="Enter rejection reason (optional)"
              placeholderTextColor="#999"
              value={rejectReason}
              onChangeText={setRejectReason}
            />
            <TouchableOpacity
              style={styles.rejectSubmitButton}
              onPress={() => handleReject(item)}
            >
              <Text style={styles.buttonText}>Submit Rejection</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  // 6) Show loader, or empty state, or the list
  return (
    <>
      {loading ? (
        <ActivityIndicator style={styles.loader} size="large" color="#000" />
      ) : submissions.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="checkmark-done-outline" size={64} color="#ccc" />
          <Text style={styles.emptyText}>
            No pending {submissionType} submissions.
          </Text>
        </View>
      ) : (
        <FlatList
          data={submissions}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
        />
      )}

      <Modal visible={previewVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <TouchableOpacity
              style={styles.modalCloseButton}
              onPress={() => setPreviewVisible(false)}
            >
              <Ionicons name="close-circle" size={32} color="#fff" />
            </TouchableOpacity>
            <Image
              source={{ uri: previewImageUrl }}
              style={styles.previewImage}
            />
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  loader: { marginTop: 20 },
  listContainer: { padding: 16 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  headerRow: { flexDirection: "row", marginBottom: 8 },
  headerText: { flex: 1 },
  itemName: { fontSize: 18, fontWeight: "700", color: "#000" },
  vendor: { fontSize: 14, color: "#555", marginTop: 2 },
  bodyRow: { flexDirection: "row", marginBottom: 12 },
  itemImage: { width: 100, height: 100, borderRadius: 8, resizeMode: "cover" },
  imagePlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 8,
    backgroundColor: "#eee",
    justifyContent: "center",
    alignItems: "center",
  },
  itemDetails: { flex: 1, marginLeft: 12 },
  description: { fontSize: 14, color: "#333", marginBottom: 4 },
  price: { fontSize: 14, fontWeight: "600", color: "#000", marginBottom: 2 },
  promo: { fontSize: 13, color: "#777" },
  footerRow: { flexDirection: "row", justifyContent: "flex-end" },
  approveButton: {
    backgroundColor: "#10B981",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginRight: 8,
  },
  rejectButton: {
    backgroundColor: "#EF4444",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  buttonText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  rejectContainer: { marginTop: 12 },
  rejectInput: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    color: "#000",
    marginBottom: 8,
  },
  rejectSubmitButton: {
    backgroundColor: "#EF4444",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  emptyText: { marginTop: 16, fontSize: 16, color: "#666", textAlign: "center" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    width: "90%",
    height: "80%",
    backgroundColor: "#000",
    borderRadius: 12,
    padding: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  modalCloseButton: { position: "absolute", top: 16, right: 16, zIndex: 10 },
  previewImage: {
    width: "100%",
    height: "100%",
    borderRadius: 12,
    resizeMode: "contain",
  },
});

export default SubmissionList;
