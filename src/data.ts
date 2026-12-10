import type { Accent } from './types';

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

export const folderThemes: Record<
  string,
  {
    backShell: string;
    tab: string;
    frontFlap: string;
    glow: string;
    pillBorder: string;
  }
> = {
  sage: {
    backShell: 'bg-[#213527]',
    tab: 'bg-[#294231]',
    frontFlap: 'bg-gradient-to-b from-[#395B43] via-[#2A4332] to-[#1D3023]',
    glow: 'rgba(163, 201, 168, 0.22)',
    pillBorder: 'border-[#A3C9A8]/30',
  },
  ice: {
    backShell: 'bg-[#1E2E42]',
    tab: 'bg-[#263A53]',
    frontFlap: 'bg-gradient-to-b from-[#35547B] via-[#243C5A] to-[#18283D]',
    glow: 'rgba(158, 197, 229, 0.22)',
    pillBorder: 'border-[#9EC5E5]/30',
  },
  peach: {
    backShell: 'bg-[#3A261F]',
    tab: 'bg-[#483027]',
    frontFlap: 'bg-gradient-to-b from-[#664337] via-[#4B3027] to-[#321F19]',
    glow: 'rgba(232, 180, 154, 0.22)',
    pillBorder: 'border-[#E8B49A]/30',
  },
  lavender: {
    backShell: 'bg-[#2E2445]',
    tab: 'bg-[#3A2E57]',
    frontFlap: 'bg-gradient-to-b from-[#53437D] via-[#3C305C] to-[#271E3D]',
    glow: 'rgba(190, 179, 229, 0.22)',
    pillBorder: 'border-[#BEB3E5]/30',
  },
  sand: {
    backShell: 'bg-[#373020]',
    tab: 'bg-[#463D29]',
    frontFlap: 'bg-gradient-to-b from-[#62563A] via-[#483F2B] to-[#302A1C]',
    glow: 'rgba(223, 207, 166, 0.22)',
    pillBorder: 'border-[#DFCFA6]/30',
  },
  amber: {
    backShell: 'bg-[#3D3010]',
    tab: 'bg-[#4E3D14]',
    frontFlap: 'bg-gradient-to-b from-[#6E571E] via-[#514015] to-[#362A0D]',
    glow: 'rgba(229, 198, 135, 0.22)',
    pillBorder: 'border-[#E5C687]/30',
  },
  slate: {
    backShell: 'bg-[#1E2635]',
    tab: 'bg-[#283144]',
    frontFlap: 'bg-gradient-to-b from-[#364762] via-[#263348] to-[#192231]',
    glow: 'rgba(148, 163, 184, 0.22)',
    pillBorder: 'border-[#94A3B8]/30',
  },
  rose: {
    backShell: 'bg-[#3A1F27]',
    tab: 'bg-[#4A2733]',
    frontFlap: 'bg-gradient-to-b from-[#663747] via-[#4B2834] to-[#321C23]',
    glow: 'rgba(226, 154, 154, 0.22)',
    pillBorder: 'border-[#E29A9A]/30',
  },
};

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
