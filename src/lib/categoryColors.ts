import { EquipmentCategory } from '@/types/inventory';

/** High-contrast dark obsidian category configuration with blue-gradient accent harmony */
export const CATEGORY_CONFIG: Record<
  EquipmentCategory,
  {
    label: string;
    badge: string;
    icon: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
  }
> = {
  gants: {
    label: 'Gants de Boxe',
    badge: 'Gants',
    icon: '🥊',
    badgeBg: 'bg-sky-500/12',
    badgeText: 'text-sky-300',
    badgeBorder: 'border-sky-400/25',
  },
  protege_tibias: {
    label: 'Protège-Tibias',
    badge: 'Tibias',
    icon: '🦵',
    badgeBg: 'bg-blue-500/15',
    badgeText: 'text-blue-300',
    badgeBorder: 'border-blue-400/25',
  },
  bandes: {
    label: 'Bandes de Boxe',
    badge: 'Bandes',
    icon: '🎗️',
    badgeBg: 'bg-indigo-500/15',
    badgeText: 'text-indigo-300',
    badgeBorder: 'border-indigo-400/25',
  },
  protege_dents: {
    label: 'Protège-Dents',
    badge: 'Dents',
    icon: '🦷',
    badgeBg: 'bg-cyan-500/12',
    badgeText: 'text-cyan-300',
    badgeBorder: 'border-cyan-400/25',
  },
  coquilles: {
    label: 'Coquilles de Protection',
    badge: 'Coquilles',
    icon: '🛡️',
    badgeBg: 'bg-purple-500/15',
    badgeText: 'text-purple-300',
    badgeBorder: 'border-purple-400/25',
  },
  protections: {
    label: 'Protections',
    badge: 'Protections',
    icon: '🛡️',
    badgeBg: 'bg-sky-500/15',
    badgeText: 'text-sky-300',
    badgeBorder: 'border-sky-400/25',
  },
  textile: {
    label: 'Textile',
    badge: 'Textile',
    icon: '👕',
    badgeBg: 'bg-violet-500/15',
    badgeText: 'text-violet-300',
    badgeBorder: 'border-violet-400/25',
  },
  tenue_competition: {
    label: 'Tenue de compétition',
    badge: 'Tenue Compétition',
    icon: '🥋',
    badgeBg: 'bg-amber-500/12',
    badgeText: 'text-amber-300',
    badgeBorder: 'border-amber-400/25',
  },
  pantalon_combat: {
    label: 'Pantalon de combat',
    badge: 'Pantalon Combat',
    icon: '👖',
    badgeBg: 'bg-indigo-500/15',
    badgeText: 'text-indigo-300',
    badgeBorder: 'border-indigo-400/25',
  },
  textile_competition: {
    label: 'Textile de compétition',
    badge: 'Textile Compétition',
    icon: '🎽',
    badgeBg: 'bg-rose-500/12',
    badgeText: 'text-rose-300',
    badgeBorder: 'border-rose-400/25',
  },
  short_combat: {
    label: 'Short de combat',
    badge: 'Short Combat',
    icon: '🩳',
    badgeBg: 'bg-cyan-500/15',
    badgeText: 'text-cyan-300',
    badgeBorder: 'border-cyan-400/25',
  },
  tenue_entrainement: {
    label: 'Tenue d’entraînement',
    badge: 'Tenue Entraînement',
    icon: '🏋️',
    badgeBg: 'bg-blue-500/15',
    badgeText: 'text-sky-300',
    badgeBorder: 'border-blue-400/25',
  },
  autres: {
    label: 'Autres Accessoires',
    badge: 'Accessoires',
    icon: '⚡',
    badgeBg: 'bg-white/[0.06]',
    badgeText: 'text-slate-300',
    badgeBorder: 'border-white/10',
  },
};

// Aliases for French labels and alternative casing
CATEGORY_CONFIG['Protections'] = CATEGORY_CONFIG['protections'];
CATEGORY_CONFIG['Textile'] = CATEGORY_CONFIG['textile'];
CATEGORY_CONFIG['Tenue de compétition'] = CATEGORY_CONFIG['tenue_competition'];
CATEGORY_CONFIG['Pantalon de combat'] = CATEGORY_CONFIG['pantalon_combat'];
CATEGORY_CONFIG['Textile de compétition'] = CATEGORY_CONFIG['textile_competition'];
CATEGORY_CONFIG['Short de combat'] = CATEGORY_CONFIG['short_combat'];
CATEGORY_CONFIG['Tenue d’entraînement'] = CATEGORY_CONFIG['tenue_entrainement'];
CATEGORY_CONFIG["Tenue d'entraînement"] = CATEGORY_CONFIG['tenue_entrainement'];

/** High-contrast stock status tokens for Obsidian dark & blue-gradient theme */
export function getStockStatus(stock: number, minAlert: number, lang: 'fr' | 'ar' = 'fr') {
  if (stock === 0) {
    return {
      label: lang === 'ar' ? 'نفد المخزون' : 'Rupture',
      badgeClass: 'bg-rose-500/12 text-rose-300 border-rose-400/25 font-bold',
      textClass: 'text-rose-400 font-black',
      dotColor: '#fb7185',
      isOut: true,
      isLow: false,
    };
  }
  if (stock <= minAlert) {
    return {
      label: lang === 'ar' ? 'مخزون منخفض' : 'Stock Faible',
      badgeClass: 'bg-amber-500/12 text-amber-300 border-amber-400/25 font-bold',
      textClass: 'text-amber-400 font-black',
      dotColor: '#fbbf24',
      isOut: false,
      isLow: true,
    };
  }
  return {
    label: lang === 'ar' ? 'متوفر' : 'En Stock',
    badgeClass: 'bg-sky-500/12 text-sky-300 border-sky-400/25 font-bold',
    textClass: 'text-sky-400 font-black',
    dotColor: '#38bdf8',
    isOut: false,
    isLow: false,
  };
}

/** Standard combat sports / martial arts color choices for selects and swatches */
export interface ColorPreset {
  value: string;
  label: string;
  swatch: string; // CSS color or gradient
  group: 'Classique' | 'Combinaisons Bicolores' | 'Spécial & Fluo';
}

export const STANDARD_COLORS: ColorPreset[] = [
  // Classiques
  { value: 'Noir', label: 'Noir (Black)', swatch: '#0f172a', group: 'Classique' },
  { value: 'Blanc', label: 'Blanc (White)', swatch: '#f8fafc', group: 'Classique' },
  { value: 'Rouge', label: 'Rouge (Red)', swatch: '#ef4444', group: 'Classique' },
  { value: 'Bleu', label: 'Bleu Royal (Blue)', swatch: '#2563eb', group: 'Classique' },
  { value: 'Gris', label: 'Gris Anthracite', swatch: '#64748b', group: 'Classique' },

  // Combinaisons Bicolores
  {
    value: 'Or / Noir',
    label: 'Or & Noir (Gold / Black)',
    swatch: 'linear-gradient(135deg, #eab308 50%, #0f172a 50%)',
    group: 'Combinaisons Bicolores',
  },
  {
    value: 'Noir / Or',
    label: 'Noir & Or (Black / Gold)',
    swatch: 'linear-gradient(135deg, #0f172a 50%, #eab308 50%)',
    group: 'Combinaisons Bicolores',
  },
  {
    value: 'Rouge / Noir',
    label: 'Rouge & Noir',
    swatch: 'linear-gradient(135deg, #ef4444 50%, #0f172a 50%)',
    group: 'Combinaisons Bicolores',
  },
  {
    value: 'Noir / Rouge',
    label: 'Noir & Rouge',
    swatch: 'linear-gradient(135deg, #0f172a 50%, #ef4444 50%)',
    group: 'Combinaisons Bicolores',
  },
  {
    value: 'Blanc / Noir',
    label: 'Blanc & Noir',
    swatch: 'linear-gradient(135deg, #f8fafc 50%, #0f172a 50%)',
    group: 'Combinaisons Bicolores',
  },
  {
    value: 'Bleu / Blanc',
    label: 'Bleu & Blanc',
    swatch: 'linear-gradient(135deg, #2563eb 50%, #f8fafc 50%)',
    group: 'Combinaisons Bicolores',
  },
  {
    value: 'Rouge / Blanc',
    label: 'Rouge & Blanc',
    swatch: 'linear-gradient(135deg, #ef4444 50%, #f8fafc 50%)',
    group: 'Combinaisons Bicolores',
  },
  {
    value: 'Noir / Blanc / Gris',
    label: 'Noir / Blanc / Gris',
    swatch: 'linear-gradient(135deg, #0f172a 33%, #f8fafc 33%, #f8fafc 66%, #64748b 66%)',
    group: 'Combinaisons Bicolores',
  },
  {
    value: 'Noir / Assorti',
    label: 'Noir / Assorti (Mixte)',
    swatch: 'linear-gradient(135deg, #0f172a 33%, #ef4444 33%, #ef4444 66%, #2563eb 66%)',
    group: 'Combinaisons Bicolores',
  },

  // Spécial, Fluo & Accessoires
  { value: 'Vert', label: 'Vert Kaki / Militaire', swatch: '#15803d', group: 'Spécial & Fluo' },
  { value: 'Vert Fluo', label: 'Vert Fluo (Neon Green)', swatch: '#84cc16', group: 'Spécial & Fluo' },
  { value: 'Orange', label: 'Orange Vif', swatch: '#f97316', group: 'Spécial & Fluo' },
  { value: 'Jaune', label: 'Jaune Combat', swatch: '#eab308', group: 'Spécial & Fluo' },
  { value: 'Rose', label: 'Rose / Pink', swatch: '#ec4899', group: 'Spécial & Fluo' },
  { value: 'Violet', label: 'Violet / Purple', swatch: '#a855f7', group: 'Spécial & Fluo' },
  {
    value: 'Argent',
    label: 'Argenté (Silver)',
    swatch: 'linear-gradient(135deg, #f1f5f9 0%, #94a3b8 100%)',
    group: 'Spécial & Fluo',
  },
  {
    value: 'Transparent',
    label: 'Transparent (Protège-Dents)',
    swatch: 'radial-gradient(circle, #cbd5e1 20%, #475569 100%)',
    group: 'Spécial & Fluo',
  },
];

/** Helper to get CSS swatch for any color name (known preset or fallback) */
export function getColorSwatch(colorName: string): string {
  if (!colorName) return '#94a3b8';
  const found = STANDARD_COLORS.find(
    (c) => c.value.toLowerCase() === colorName.trim().toLowerCase()
  );
  if (found) return found.swatch;

  // Fallback heuristic for custom names
  const lower = colorName.toLowerCase();
  if (lower.includes('gold') || lower.includes('or')) return '#eab308';
  if (lower.includes('rouge') || lower.includes('red')) return '#ef4444';
  if (lower.includes('bleu') || lower.includes('blue')) return '#2563eb';
  if (lower.includes('blanc') || lower.includes('white')) return '#f8fafc';
  if (lower.includes('noir') || lower.includes('black')) return '#0f172a';
  if (lower.includes('vert') || lower.includes('green')) return '#16a34a';
  if (lower.includes('gris') || lower.includes('grey')) return '#64748b';
  if (lower.includes('rose') || lower.includes('pink')) return '#ec4899';
  if (lower.includes('orange')) return '#f97316';
  if (lower.includes('jaune') || lower.includes('yellow')) return '#eab308';
  return '#64748b';
}
