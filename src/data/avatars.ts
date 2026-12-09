import type { AvatarStyleOption, LocaleOption } from '@/types/nextmax';

export const UI_LOCALES: LocaleOption[] = [
  { code: 'en-US', label: 'English (US)', nativeLabel: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)', nativeLabel: 'English (UK)' },
  { code: 'es-ES', label: 'Español', nativeLabel: 'Español' },
  { code: 'fr-FR', label: 'Français', nativeLabel: 'Français' },
  { code: 'de-DE', label: 'Deutsch', nativeLabel: 'Deutsch' },
  { code: 'it-IT', label: 'Italiano', nativeLabel: 'Italiano' },
  { code: 'pt-BR', label: 'Português (BR)', nativeLabel: 'Português (BR)' },
  { code: 'hi-IN', label: 'हिन्दी', nativeLabel: 'हिन्दी' },
  { code: 'ja-JP', label: '日本語', nativeLabel: '日本語' },
  { code: 'ko-KR', label: '한국어', nativeLabel: '한국어' },
  { code: 'zh-CN', label: '中文', nativeLabel: '中文' },
  { code: 'ar-SA', label: 'العربية', nativeLabel: 'العربية' },
  { code: 'tr-TR', label: 'Türkçe', nativeLabel: 'Türkçe' },
  { code: 'ru-RU', label: 'Русский', nativeLabel: 'Русский' },
  { code: 'bn-BD', label: 'বাংলা', nativeLabel: 'বাংলা' },
  { code: 'ur-PK', label: 'اردو', nativeLabel: 'اردو' },
];

export const AVATAR_STYLES: AvatarStyleOption[] = [
  // Minimalist (20)
  { id: 'identicon', name: 'Identicon', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'initials', name: 'Initials', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'rings', name: 'Rings', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'shapes', name: 'Shapes', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'thumbs', name: 'Thumbs', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'icons', name: 'Icons', category: 'Minimalist', license: 'DiceBear · MIT' },
  { id: 'glass', name: 'Glass', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'bauhaus', name: 'Bauhaus', category: 'Minimalist', license: 'DiceBear · MIT' },
  { id: 'beam', name: 'Beam', category: 'Minimalist', license: 'DiceBear · MIT' },
  { id: 'marble', name: 'Marble', category: 'Minimalist', license: 'DiceBear · MIT' },
  { id: 'pixel-grid', name: 'Pixel Grid', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'mono-glyph', name: 'Mono Glyph', category: 'Minimalist', license: 'DiceBear · MIT' },
  { id: 'prism', name: 'Prism', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'orbit', name: 'Orbit', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'duotone', name: 'Duotone', category: 'Minimalist', license: 'DiceBear · MIT' },
  { id: 'mosaic', name: 'Mosaic', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'waveform', name: 'Waveform', category: 'Minimalist', license: 'DiceBear · MIT' },
  { id: 'aperture', name: 'Aperture', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'monogram', name: 'Monogram', category: 'Minimalist', license: 'DiceBear · CC0-1.0' },
  { id: 'halo', name: 'Halo', category: 'Minimalist', license: 'DiceBear · MIT' },

  // Characters (45)
  { id: 'lorelei', name: 'Lorelei', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'lorelei-neutral', name: 'Lorelei Neutral', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'adventurer', name: 'Adventurer', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'adventurer-neutral', name: 'Adventurer Neutral', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'avataaars', name: 'Avataaars', category: 'Characters', license: 'DiceBear · MIT' },
  { id: 'avataaars-neutral', name: 'Avataaars Neutral', category: 'Characters', license: 'DiceBear · MIT' },
  { id: 'bears', name: 'Bears', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'big-ears', name: 'Big Ears', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'big-ears-neutral', name: 'Big Ears Neutral', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'big-smile', name: 'Big Smile', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'bottts', name: 'Bottts', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'bottts-neutral', name: 'Bottts Neutral', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'cameo', name: 'Cameo', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'cats', name: 'Cats', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'clay', name: 'Clay', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'critters', name: 'Critters', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'croodles', name: 'Croodles', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'croodles-neutral', name: 'Croodles Neutral', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'dylan', name: 'Dylan', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'fun-emoji', name: 'Fun Emoji', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'micah', name: 'Micah', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'miniavs', name: 'Miniavs', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'notionists', name: 'Notionists', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'notionists-neutral', name: 'Notionists Neutral', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'open-peeps', name: 'Open Peeps', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'personas', name: 'Personas', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'pixel-art', name: 'Pixel Art', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'pixel-art-neutral', name: 'Pixel Art Neutral', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'anime-hero', name: 'Anime Hero', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'astro', name: 'Astro', category: 'Characters', license: 'DiceBear · MIT' },
  { id: 'chibi', name: 'Chibi', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'cyber-punk', name: 'Cyber Punk', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'doodle-folk', name: 'Doodle Folk', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'foxes', name: 'Foxes', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'golem', name: 'Golem', category: 'Characters', license: 'DiceBear · MIT' },
  { id: 'ink-sketch', name: 'Ink Sketch', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'mecha', name: 'Mecha', category: 'Characters', license: 'DiceBear · MIT' },
  { id: 'monsters', name: 'Monsters', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'noir-cast', name: 'Noir Cast', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'owls', name: 'Owls', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'pandas', name: 'Pandas', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'retro-sprite', name: 'Retro Sprite', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'samurai', name: 'Samurai', category: 'Characters', license: 'DiceBear · CC BY 4.0' },
  { id: 'sketchbook', name: 'Sketchbook', category: 'Characters', license: 'DiceBear · CC0-1.0' },
  { id: 'villagers', name: 'Villagers', category: 'Characters', license: 'DiceBear · CC BY 4.0' },

  // Scenes (4)
  { id: 'cinema-dusk', name: 'Cinema Dusk', category: 'Scenes', license: 'DiceBear · CC0-1.0' },
  { id: 'neon-alley', name: 'Neon Alley', category: 'Scenes', license: 'DiceBear · CC0-1.0' },
  { id: 'midnight-reel', name: 'Midnight Reel', category: 'Scenes', license: 'DiceBear · MIT' },
  { id: 'starlight', name: 'Starlight', category: 'Scenes', license: 'DiceBear · CC0-1.0' },
];

export const DEFAULT_AVATAR_PATH = '/assets/avatars/default-lorelei.svg';

export function buildAvatarUrl(seed: string, style: string): string {
  const cleanSeed = seed.trim() || 'flickadda-default';
  const cleanStyle = style.trim() || 'lorelei';
  if (cleanSeed === 'flickadda-default' && cleanStyle === 'lorelei') {
    return DEFAULT_AVATAR_PATH;
  }
  return `/api/avatar?seed=${encodeURIComponent(cleanSeed)}&style=${encodeURIComponent(cleanStyle)}`;
}
