// src/common/components/CategoryGrid.tsx
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  ImageSourcePropType,
} from 'react-native';

// 7 PNG icons
import BeautyIcon from '../../../assets/icons/Beauty.png';
import FitnessIcon from '../../../assets/icons/Fitness.png';
import GlowEssentialsIcon from '../../../assets/icons/GlowEssentials.png';
import HairIcon from '../../../assets/icons/Hair.png';
import JewelryIcon from '../../../assets/icons/Jewelry.png';
import NailsIcon from '../../../assets/icons/Nails.png';
import WellnessIcon from '../../../assets/icons/Wellness.png';

export type Category = {
  id: string;
  name: string;
  icon: keyof typeof iconMap;
};

const iconMap = {
  Beauty: BeautyIcon,
  Fitness: FitnessIcon,
  GlowEssentials: GlowEssentialsIcon,
  Hair: HairIcon,
  Jewelry: JewelryIcon,
  Nails: NailsIcon,
  Wellness: WellnessIcon,
};

type Props = {
  categories: Category[];
  onSelectCategory?: (category: Category) => void;
};

export const CategoryGrid: React.FC<Props> = ({
  categories,
  onSelectCategory,
}) => (
  <View style={styles.container}>
    {categories.map((cat) => (
      <TouchableOpacity
        key={cat.id}
        style={styles.item}
        onPress={() => onSelectCategory?.(cat)}
      >
        <Image
          source={(iconMap[cat.icon] as ImageSourcePropType) || BeautyIcon}
          style={styles.icon}
        />
        <Text style={styles.text}>{cat.name}</Text>
      </TouchableOpacity>
    ))}
  </View>
);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  item: {
    width: '30%',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 8,
    elevation: 2,
    marginBottom: 12,
  },
  icon: {
    width: 40,
    height: 40,
    resizeMode: 'contain',
  },
  text: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '500',
    color: '#1F2937',
    textAlign: 'center',
  },
});
