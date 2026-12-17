import React, { useEffect, useState } from 'react';
import {
  Bird,
  Bot,
  Cat,
  Clover,
  Coffee,
  Crown,
  Dog,
  Feather,
  Fish,
  Flame,
  Gem,
  Ghost,
  Leaf,
  LucideIcon,
  Moon,
  Music,
  Rabbit,
  Rocket,
  Smile,
  Sparkles,
  Star,
} from 'lucide-react';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  /** Wrap the avatar in a refined ring */
  story?: boolean;
  className?: string;
}

const DEFAULT_AVATAR_ICONS: LucideIcon[] = [
  Cat,
  Rabbit,
  Bird,
  Dog,
  Fish,
  Ghost,
  Bot,
  Rocket,
  Sparkles,
  Smile,
  Crown,
  Clover,
  Moon,
  Coffee,
  Music,
  Feather,
  Leaf,
  Gem,
  Star,
  Flame,
];

/** Soft muted studio tones matching TackiPad's calm aesthetic */
const AVATAR_TONES = [
  'bg-[#5B6799]/15 text-[#495585] dark:bg-[#96A2D4]/18 dark:text-[#B3BEE8]',
  'bg-[#A67C37]/15 text-[#8A6324] dark:bg-[#D4B06A]/18 dark:text-[#E2C282]',
  'bg-[#A35757]/15 text-[#8A4444] dark:bg-[#D48A8A]/18 dark:text-[#E4A5A5]',
  'bg-[#3D7A80]/15 text-[#2E6268] dark:bg-[#78B7BD]/18 dark:text-[#96CCD1]',
  'bg-[#825B8C]/15 text-[#694673] dark:bg-[#BA94C4]/18 dark:text-[#CFAED8]',
  'bg-[#4D7A61]/15 text-[#3A634C] dark:bg-[#84B399]/18 dark:text-[#A1CCB4]',
  'bg-[#4F6D8F]/15 text-[#3C5878] dark:bg-[#8AA8CA]/18 dark:text-[#A5C0DE]',
  'bg-[#9E604A]/15 text-[#824B38] dark:bg-[#CF937D]/18 dark:text-[#DFAC99]',
];

function hashSeed(input: string, salt: number): number {
  let hash = (2166136261 ^ salt) >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  // Final avalanche mix for good spread even on short Thai strings
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  return hash >>> 0;
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  src,
  size = 'md',
  story = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const sizes = {
    xs: 'w-6 h-6',
    sm: 'w-8 h-8',
    md: 'w-9 h-9',
    lg: 'w-12 h-12',
    xl: 'w-14 h-14',
  };

  const iconSizes = {
    xs: 'w-3.5 h-3.5',
    sm: 'w-4 h-4',
    md: 'w-[18px] h-[18px]',
    lg: 'w-6 h-6',
    xl: 'w-7 h-7',
  };

  const seed = (name || 'TackiPad').trim().toLowerCase();
  const Icon = DEFAULT_AVATAR_ICONS[hashSeed(seed, 17) % DEFAULT_AVATAR_ICONS.length];
  const toneClass = AVATAR_TONES[hashSeed(seed, 73) % AVATAR_TONES.length];

  const hasValidSrc = Boolean(src && !imgFailed);

  const inner = hasValidSrc ? (
    <img
      src={src}
      alt={name}
      onError={() => setImgFailed(true)}
      className={`${sizes[size]} rounded-full object-cover ring-2 ring-surface shrink-0 ${story ? '' : className}`}
    />
  ) : (
    <div
      title={name}
      aria-label={name}
      className={`${sizes[size]} ${toneClass} rounded-full flex items-center justify-center ring-2 ring-surface border border-black/[0.06] dark:border-white/[0.08] shrink-0 select-none ${story ? '' : className}`}
    >
      <Icon className={`${iconSizes[size]} stroke-[1.9]`} aria-hidden="true" />
    </div>
  );

  if (story) {
    return <span className={`story-ring ${className}`}>{inner}</span>;
  }
  return inner;
};
