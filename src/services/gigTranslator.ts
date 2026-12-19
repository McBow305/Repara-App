import { ServiceGig, Language } from './types';

// Category translations
export const CATEGORY_TRANSLATIONS: Record<string, { en: string; fr: string }> = {
  plumbing: { en: 'Plumbing & Pipes', fr: 'Plomberie & Tuyauterie' },
  plumber: { en: 'Plumbing & Pipes', fr: 'Plomberie & Tuyauterie' },
  electrical: { en: 'Electrical & Wiring', fr: 'Électricité & Câblage' },
  electrician: { en: 'Electrical & Wiring', fr: 'Électricité & Câblage' },
  ac: { en: 'AC & Refrigeration', fr: 'Climatisation & Froid' },
  carpentry: { en: 'Carpentry & Woodwork', fr: 'Menuiserie & Bois' },
  carpenter: { en: 'Carpentry & Woodwork', fr: 'Menuiserie & Bois' },
  masonry: { en: 'Masonry & Concrete', fr: 'Maçonnerie & Gros Œuvre' },
  mason: { en: 'Masonry & Concrete', fr: 'Maçonnerie & Gros Œuvre' },
  cleaning: { en: 'Cleaning & Janitorial', fr: 'Nettoyage & Entretien' },
  cleaner: { en: 'Cleaning & Janitorial', fr: 'Nettoyage & Entretien' },
  painting: { en: 'Painting & Finishing', fr: 'Peinture & Finition' },
  painter: { en: 'Painting & Finishing', fr: 'Peinture & Finition' },
  tiling: { en: 'Tiling & Flooring', fr: 'Carrelage & Revêtement' },
  tiler: { en: 'Tiling & Flooring', fr: 'Carrelage & Revêtement' },
  welding: { en: 'Welding & Metalwork', fr: 'Soudure & Métallerie' },
  welder: { en: 'Welding & Metalwork', fr: 'Soudure & Métallerie' },
  generator: { en: 'Generator Repair', fr: 'Groupes Électrogènes' },
  solar: { en: 'Solar Panels & Inverters', fr: 'Panneaux Solaires & Onduleurs' },
  mechanic: { en: 'Mechanic (Auto/Bike)', fr: 'Mécanicien (Auto/Moto)' },
  tailor: { en: 'Tailor & Fashion', fr: 'Tailleur & Couture' },
  helper: { en: 'General Helper & Handyman', fr: 'Aide Générale & Bricolage' },
  handyman: { en: 'General Helper & Handyman', fr: 'Aide Générale & Bricolage' },
  hairdresser: { en: 'Hairdresser & Beauty', fr: 'Coiffeur & Beauté' },
  general: { en: 'General Repair', fr: 'Dépannage Général' },
  other: { en: 'Specialist Repair', fr: 'Réparation Spécialisée' },
};

// Common bilingual phrases in repair and craft marketplace
const EN_TO_FR_PHRASES: [RegExp, string][] = [
  [/expert plumbing repair/gi, 'Réparation de plomberie experte'],
  [/leak repair/gi, 'Réparation de fuites d\'eau'],
  [/pipe fitting/gi, 'Raccords de tuyauterie'],
  [/water heaters?/gi, 'Chauffe-eau'],
  [/clogged drains?/gi, 'Débouchage de canalisation'],
  [/bathroom installation/gi, 'Installation sanitaire et salle de bain'],
  [/electrical repair/gi, 'Dépannage électrique'],
  [/short circuit/gi, 'Court-circuit'],
  [/wiring & lighting/gi, 'Câblage et éclairage'],
  [/circuit breaker/gi, 'Disjoncteur et tableau électrique'],
  [/air conditioning/gi, 'Climatisation'],
  [/ac maintenance/gi, 'Entretien et recharge climatiseur'],
  [/gas refill/gi, 'Recharge de gaz frigorifique'],
  [/compressor repair/gi, 'Réparation compresseur'],
  [/custom furniture/gi, 'Meubles sur mesure'],
  [/door & window repair/gi, 'Réparation portes et fenêtres'],
  [/roof carpentry/gi, 'Charpente et toiture'],
  [/cabinet maker/gi, 'Ébénisterie et placards'],
  [/wall crack repair/gi, 'Réparation fissures et maçonnerie'],
  [/concrete paving/gi, 'Pavage et dallage béton'],
  [/foundation/gi, 'Fondations et crépissage'],
  [/house painting/gi, 'Peinture bâtiment et façades'],
  [/interior paint/gi, 'Peinture intérieure'],
  [/exterior paint/gi, 'Peinture extérieure et étanchéité'],
  [/deep home cleaning/gi, 'Nettoyage en profondeur de domicile'],
  [/post-construction cleaning/gi, 'Nettoyage après chantier'],
  [/generator maintenance/gi, 'Entretien de groupe électrogène'],
  [/diesel generator/gi, 'Groupe électrogène diesel'],
  [/solar installation/gi, 'Installation solaire photovoltaïque'],
  [/inverter setup/gi, 'Onduleur et batteries de secours'],
  [/gate welding/gi, 'Soudure portail et antivol'],
  [/metal roofing/gi, 'Tôlerie et structure métallique'],
  [/same day service/gi, 'Intervention le jour même'],
  [/quality guaranteed/gi, 'Travail de qualité garanti'],
  [/affordable price/gi, 'Tarif abordable et transparent'],
  [/years of experience/gi, 'années d\'expérience'],
  [/emergency service/gi, 'Service d\'urgence 24/7'],
  [/certified specialist/gi, 'Artisan certifié et vérifié'],
  [/in Douala/gi, 'à Douala'],
  [/in Yaoundé/gi, 'à Yaoundé'],
  [/in Bafoussam/gi, 'à Bafoussam'],
  [/in Bamenda/gi, 'à Bamenda'],
  [/in Buea/gi, 'à Buéa'],
  [/in Limbe/gi, 'à Limbé'],
  [/in Garoua/gi, 'à Garoua'],
  [/in Maroua/gi, 'à Maroua'],
  [/in Ngaoundéré/gi, 'à Ngaoundéré'],
  [/in Bertoua/gi, 'à Bertoua'],
  [/in Ebolowa/gi, 'à Ebolowa'],
  [/in Kribi/gi, 'à Kribi'],
];

const FR_TO_EN_PHRASES: [RegExp, string][] = [
  [/réparation de plomberie/gi, 'Plumbing Repair'],
  [/fuite d'eau/gi, 'Water Leak'],
  [/chauffe-eau/gi, 'Water Heater'],
  [/débouchage/gi, 'Unclogging & Drain Clearing'],
  [/dépannage électrique/gi, 'Electrical Troubleshooting'],
  [/tableau électrique/gi, 'Electrical Panel'],
  [/climatisation/gi, 'Air Conditioning'],
  [/recharge de gaz/gi, 'AC Gas Refill'],
  [/menuiserie/gi, 'Carpentry & Woodwork'],
  [/meubles sur mesure/gi, 'Custom Furniture'],
  [/maçonnerie/gi, 'Masonry Construction'],
  [/crépissage/gi, 'Plastering & Rendering'],
  [/peinture bâtiment/gi, 'Building Painting'],
  [/étanchéité/gi, 'Waterproofing & Sealing'],
  [/nettoyage en profondeur/gi, 'Deep Cleaning'],
  [/groupe électrogène/gi, 'Generator Repair'],
  [/panneaux solaires/gi, 'Solar Panel Installation'],
  [/soudure/gi, 'Welding & Fabrication'],
  [/portail métallique/gi, 'Metal Gate'],
  [/intervention rapide/gi, 'Fast Intervention'],
  [/garantie de service/gi, 'Service Warranty'],
  [/à Douala/gi, 'in Douala'],
  [/à Yaoundé/gi, 'in Yaoundé'],
  [/à Bafoussam/gi, 'in Bafoussam'],
  [/à Bamenda/gi, 'in Bamenda'],
  [/à Buéa/gi, 'in Buea'],
  [/à Limbé/gi, 'in Limbe'],
];

export function translateTextToLocale(text: string, targetLocale: Language): string {
  if (!text || typeof text !== 'string') return '';
  let result = text;
  
  if (targetLocale === 'fr') {
    for (const [pattern, replacement] of EN_TO_FR_PHRASES) {
      result = result.replace(pattern, replacement);
    }
  } else {
    for (const [pattern, replacement] of FR_TO_EN_PHRASES) {
      result = result.replace(pattern, replacement);
    }
  }
  return result;
}

export function translateCategory(cat: string, targetLocale: Language): string {
  if (!cat) return targetLocale === 'en' ? 'General Service' : 'Service Général';
  const lower = cat.toLowerCase().trim();
  
  for (const key of Object.keys(CATEGORY_TRANSLATIONS)) {
    if (lower.includes(key)) {
      return CATEGORY_TRANSLATIONS[key][targetLocale];
    }
  }
  
  if (lower.includes('plomb') || lower.includes('plumb')) return CATEGORY_TRANSLATIONS.plumbing[targetLocale];
  if (lower.includes('elect') || lower.includes('élec')) return CATEGORY_TRANSLATIONS.electrical[targetLocale];
  if (lower.includes('clim') || lower.includes('ac') || lower.includes('froid')) return CATEGORY_TRANSLATIONS.ac[targetLocale];
  if (lower.includes('menuis') || lower.includes('carpent') || lower.includes('bois')) return CATEGORY_TRANSLATIONS.carpentry[targetLocale];
  if (lower.includes('maçon') || lower.includes('mason') || lower.includes('bâtiment')) return CATEGORY_TRANSLATIONS.masonry[targetLocale];
  if (lower.includes('peint') || lower.includes('paint')) return CATEGORY_TRANSLATIONS.painting[targetLocale];
  if (lower.includes('nettoy') || lower.includes('clean')) return CATEGORY_TRANSLATIONS.cleaning[targetLocale];
  if (lower.includes('soud') || lower.includes('weld')) return CATEGORY_TRANSLATIONS.welding[targetLocale];
  if (lower.includes('solair') || lower.includes('solar')) return CATEGORY_TRANSLATIONS.solar[targetLocale];
  if (lower.includes('group') || lower.includes('generat')) return CATEGORY_TRANSLATIONS.generator[targetLocale];

  return cat;
}

export interface LocalizedGigFields {
  title: string;
  description: string;
  category: string;
}

function normComparable(val?: string): string {
  return (val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function needsServerTranslation(gig: ServiceGig, targetLocale: Language): boolean {
  if (!gig || !gig.id) return false;
  const tEn = normComparable(gig.title_en);
  const tFr = normComparable(gig.title_fr);
  const dEn = normComparable(gig.description_en);
  const dFr = normComparable(gig.description_fr);

  const hasTitle = Boolean(tEn || tFr);
  const hasDesc = Boolean(dEn || dFr);

  if (targetLocale === 'fr') {
    if (hasTitle && (!tFr || (tEn && tEn === tFr))) return true;
    if (hasDesc && (!dFr || (dEn && dEn === dFr))) return true;
  } else {
    if (hasTitle && (!tEn || (tFr && tEn === tFr))) return true;
    if (hasDesc && (!dEn || (dFr && dEn === dFr))) return true;
  }
  return false;
}

export function getLocalizedGig(gig: ServiceGig, locale: Language): LocalizedGigFields {
  if (!gig) {
    return { title: '', description: '', category: '' };
  }

  let title = locale === 'en' ? gig.title_en : gig.title_fr;
  let description = locale === 'en' ? gig.description_en : gig.description_fr;
  let category = locale === 'en' ? (gig.category_en || gig.category_fr) : (gig.category_fr || gig.category_en);

  // Fallback phrase substitution while async Gemini translation settles
  if (locale === 'fr') {
    if (!title || (gig.title_en && title === gig.title_en)) {
      title = translateTextToLocale(gig.title_en, 'fr');
    }
    if (!description || (gig.description_en && description === gig.description_en)) {
      description = translateTextToLocale(gig.description_en, 'fr');
    }
  } else {
    if (!title || (gig.title_fr && title === gig.title_fr)) {
      title = translateTextToLocale(gig.title_fr, 'en');
    }
    if (!description || (gig.description_fr && description === gig.description_fr)) {
      description = translateTextToLocale(gig.description_fr, 'en');
    }
  }

  category = translateCategory(category, locale);

  return {
    title: title || (locale === 'en' ? gig.title_en : gig.title_fr) || 'Service Gig',
    description: description || (locale === 'en' ? gig.description_en : gig.description_fr) || '',
    category
  };
}
