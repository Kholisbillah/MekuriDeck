import type { Accent, Deck } from './types';

export const accentClasses: Record<Accent, { tab: string; glow: string; tint: string; line: string; backlight: string; border: string }> = {
  sage: {
    tab: 'bg-[#A3C9A8]',
    glow: 'bg-[#A3C9A8]/20',
    tint: 'from-[#A3C9A8]/35 to-[#A3C9A8]/5',
    line: 'border-[#A3C9A8]/50',
    backlight: 'rgba(163, 201, 168, 0.22)',
    border: 'border-[#A3C9A8]/30',
  },
  ice: {
    tab: 'bg-[#9EC5E5]',
    glow: 'bg-[#9EC5E5]/20',
    tint: 'from-[#9EC5E5]/35 to-[#9EC5E5]/5',
    line: 'border-[#9EC5E5]/50',
    backlight: 'rgba(158, 197, 229, 0.22)',
    border: 'border-[#9EC5E5]/30',
  },
  peach: {
    tab: 'bg-[#E8B49A]',
    glow: 'bg-[#E8B49A]/20',
    tint: 'from-[#E8B49A]/35 to-[#E8B49A]/5',
    line: 'border-[#E8B49A]/50',
    backlight: 'rgba(232, 180, 154, 0.22)',
    border: 'border-[#E8B49A]/30',
  },
  lavender: {
    tab: 'bg-[#BEB3E5]',
    glow: 'bg-[#BEB3E5]/20',
    tint: 'from-[#BEB3E5]/35 to-[#BEB3E5]/5',
    line: 'border-[#BEB3E5]/50',
    backlight: 'rgba(190, 179, 229, 0.22)',
    border: 'border-[#BEB3E5]/30',
  },
  sand: {
    tab: 'bg-[#DFCFA6]',
    glow: 'bg-[#DFCFA6]/20',
    tint: 'from-[#DFCFA6]/35 to-[#DFCFA6]/5',
    line: 'border-[#DFCFA6]/50',
    backlight: 'rgba(223, 207, 166, 0.22)',
    border: 'border-[#DFCFA6]/30',
  },
  amber: {
    tab: 'bg-[#E5C687]',
    glow: 'bg-[#E5C687]/20',
    tint: 'from-[#E5C687]/35 to-[#E5C687]/5',
    line: 'border-[#E5C687]/50',
    backlight: 'rgba(229, 198, 135, 0.22)',
    border: 'border-[#E5C687]/30',
  },
  slate: {
    tab: 'bg-[#94A3B8]',
    glow: 'bg-[#94A3B8]/20',
    tint: 'from-[#94A3B8]/35 to-[#94A3B8]/5',
    line: 'border-[#94A3B8]/50',
    backlight: 'rgba(148, 163, 184, 0.22)',
    border: 'border-[#94A3B8]/30',
  },
  rose: {
    tab: 'bg-[#E29A9A]',
    glow: 'bg-[#E29A9A]/20',
    tint: 'from-[#E29A9A]/35 to-[#E29A9A]/5',
    line: 'border-[#E29A9A]/50',
    backlight: 'rgba(226, 154, 154, 0.22)',
    border: 'border-[#E29A9A]/30',
  },
};

export const accentOptions: Accent[] = ['sage', 'ice', 'peach', 'lavender', 'sand', 'amber', 'slate', 'rose'];

export const starterDeck: Deck = {
  id: 'kotoba-jft-bab-14',
  title: 'Kotoba JFT Bab 14',
  category: 'Kotoba',
  accent: 'sage',
  sticker: 'book',
  cards: [
    { front: '予約', back: 'yoyaku · reservasi' },
    { front: '間に合う', back: 'maniau · tepat waktu' },
    { front: '都合', back: 'tsugou · keadaan / waktu yang cocok' },
    { front: '予定', back: 'yotei · rencana / jadwal' },
    { front: '連絡する', back: 'renraku suru · menghubungi' },
    { front: '変更', back: 'henkou · perubahan' },
    { front: '忘れ物', back: 'wasuremono · barang yang tertinggal' },
    { front: '確認する', back: 'kakunin suru · memastikan / memeriksa' },
    { front: '必要', back: 'hitsuyou · perlu / dibutuhkan' },
    { front: '参加する', back: 'sanka suru · berpartisipasi' },
  ],
};

export const sampleDecks: Deck[] = [
  starterDeck,
  { id: 'daily-phrases', title: 'Daily phrases', category: 'Japanese', accent: 'ice', sticker: 'sparkles', cards: [{ front: 'おはよう', back: 'Good morning' }, { front: 'ありがとう', back: 'Thank you' }, { front: 'またね', back: 'See you' }, { front: '大丈夫', back: "It's okay" }] },
  { id: 'travel-essentials', title: 'Travel essentials', category: 'Travel', accent: 'peach', sticker: 'compass', cards: [{ front: 'Where is the station?', back: '駅はどこですか？' }, { front: 'One ticket, please.', back: '切符を一枚ください。' }, { front: 'How much is it?', back: 'いくらですか？' }] },
];

export const aiPrompt = `Create a flashcard deck as valid JSON only. Use this exact shape:
{
  "title": "Deck title",
  "category": "Category",
  "accent": "sage",
  "sticker": "book",
  "cards": [
    { "front": "Question or term", "back": "Answer or definition" }
  ]
}
Make the cards practical, concise, and easy to review.`;
