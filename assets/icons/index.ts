//path: GlowList/assets/icons/index.ts
import React from 'react';
import { SvgProps } from 'react-native-svg';

import Beauty from './Beauty.svg';
import Fitness from './Fitness.svg';
import GlowEssentials from './GlowEssentials.svg';
import Hair from './Hair.svg';
import Jewelry from './Jewelry.svg';
import Nails from './Nails.svg';
import Wellness from './Wellness.svg';

export const CategoryIconMap: Record<string, React.FC<SvgProps>> = {
  Beauty,
  Fitness,
  GlowEssentials,
  Hair,
  Jewelry,
  Nails,
  Wellness,
} as const;
