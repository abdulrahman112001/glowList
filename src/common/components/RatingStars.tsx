// File: src/common/components/RatingStars.tsx

import React, { useState, useEffect } from "react";
import { View, TouchableOpacity, StyleSheet, Text } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import firestore from "@react-native-firebase/firestore";
import auth from "@react-native-firebase/auth";

/**
 * RatingStarsProps:
 *  - docCollection: 'products' | 'services' – which Firestore collection are we rating?
 *  - docId: The ID of the product or service doc.
 *  - ratingTotal: The sum of all ratings for this doc.
 *  - ratingCount: The number of ratings for this doc.
 *  - interactive: If true, user can tap to rate. Default = false.
 *  - onSubmitRating: Callback to handle rating submission. Typically calls a function
 *    to update ratingCount/ratingTotal in Firestore via transaction.
 */
type RatingStarsProps = {
  docCollection: "products" | "services";
  docId: string;
  ratingTotal: number;
  ratingCount: number;
  interactive?: boolean;
  onSubmitRating?: (rating: number) => void;
};

export const RatingStars: React.FC<RatingStarsProps> = ({
  docCollection,
  docId,
  ratingTotal,
  ratingCount,
  interactive = false,
  onSubmitRating,
}) => {
  // Compute average rating as a fallback for non-interactive usage
  const averageRating = ratingCount > 0 ? ratingTotal / ratingCount : 0;
  // Round the average for display if non-interactive
  const roundedAverage = Math.round(averageRating);

  // Local state to track what we actually render
  const [userRating, setUserRating] = useState<number>(0);

  // If interactive and the user is logged in, fetch their existing rating from Firestore
  useEffect(() => {
    const currentUser = auth().currentUser;
    if (interactive && currentUser && docCollection && docId) {
      const ratingDocRef = firestore()
        .collection(docCollection)
        .doc(docId)
        .collection("ratings")
        .doc(currentUser.uid);

      ratingDocRef
        .get()
        .then((snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.data();
            if (data && typeof data.rating === "number") {
              setUserRating(data.rating);
            }
          }
        })
        .catch((err) => {
          console.error("Error fetching user rating:", err);
        });
    }
  }, [interactive, docCollection, docId]);

  // If not interactive, just display the *rounded average* as the star fill
  useEffect(() => {
    if (!interactive) {
      setUserRating(roundedAverage);
    }
  }, [interactive, roundedAverage]);

  // Called when user taps a star in interactive mode
  const handlePressStar = (starValue: number) => {
    if (interactive && onSubmitRating) {
      setUserRating(starValue);
      onSubmitRating(starValue);
    }
  };

  // Render the 5 stars
  const stars = [];
  for (let i = 1; i <= 5; i++) {
    const isFilled = userRating >= i;
    const iconName = isFilled ? "star" : "star-outline";
    stars.push(
      <TouchableOpacity
        key={i}
        activeOpacity={interactive ? 0.7 : 1}
        onPress={() => handlePressStar(i)}
        disabled={!interactive}
      >
        <Ionicons
          name={iconName}
          size={24}
          color="#000"
          style={styles.starIcon}
        />
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.starRow}>{stars}</View>
      <Text style={styles.ratingText}>
        {ratingCount} {ratingCount === 1 ? "rating" : "ratings"}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flexDirection: "row", alignItems: "center" },
  starRow: { flexDirection: "row" },
  starIcon: { marginRight: 2 },
  ratingText: { marginLeft: 8, fontSize: 14, color: "#000" },
});
