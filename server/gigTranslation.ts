import crypto from 'crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { cacheStore } from './infra.ts';

export interface GigTranslationInput {
  id: string;
  title_en?: string;
  title_fr?: string;
  description_en?: string;
  description_fr?: string;
  category_en?: string;
  category_fr?: string;
  sourceLocale?: 'en' | 'fr';
}

export interface TranslatedGigFields {
  id: string;
  title_en: string;
  title_fr: string;
  description_en: string;
  description_fr: string;
  category_en: string;
  category_fr: string;
}

export class TranslationConfigError extends Error {
  status: number;
  constructor(message: string, status = 503) {
    super(message);
    this.status = status;
  }
}

export function createServerGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function normalizeComparable(val: unknown): string {
  return cleanText(val, 2000).toLowerCase().replace(/\s+/g, ' ');
}

export function needsBilingualTranslation(fields: {
  title_en?: string;
  title_fr?: string;
  description_en?: string;
  description_fr?: string;
}): boolean {
  const tEn = normalizeComparable(fields.title_en);
  const tFr = normalizeComparable(fields.title_fr);
  const dEn = normalizeComparable(fields.description_en);
  const dFr = normalizeComparable(fields.description_fr);

  const hasTitle = Boolean(tEn || tFr);
  const titleUntranslated = hasTitle && (!tEn || !tFr || tEn === tFr);

  const hasDesc = Boolean(dEn || dFr);
  const descUntranslated = hasDesc && (!dEn || !dFr || dEn === dFr);

  return titleUntranslated || descUntranslated;
}

function buildSourceSnapshot(item: GigTranslationInput) {
  const preferFr = item.sourceLocale === 'fr';
  const title = preferFr
    ? cleanText(item.title_fr, 150) || cleanText(item.title_en, 150)
    : cleanText(item.title_en, 150) || cleanText(item.title_fr, 150);
  const description = preferFr
    ? cleanText(item.description_fr, 2000) || cleanText(item.description_en, 2000)
    : cleanText(item.description_en, 2000) || cleanText(item.description_fr, 2000);
  const category = preferFr
    ? cleanText(item.category_fr, 60) || cleanText(item.category_en, 60)
    : cleanText(item.category_en, 60) || cleanText(item.category_fr, 60);

  return { title, description, category };
}

function computeContentCacheKey(snapshot: { title: string; description: string; category: string }): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${snapshot.title}||${snapshot.description}||${snapshot.category}`)
    .digest('hex')
    .slice(0, 24);
  return `translate:gig:v2:${hash}`;
}

export async function translateGigsWithGemini(
  items: GigTranslationInput[]
): Promise<Map<string, TranslatedGigFields>> {
  const results = new Map<string, TranslatedGigFields>();
  if (!Array.isArray(items) || items.length === 0) return results;

  const pending: Array<{
    item: GigTranslationInput;
    snapshot: { title: string; description: string; category: string };
    cacheKey: string;
  }> = [];

  for (const item of items.slice(0, 20)) {
    const id = cleanText(item?.id, 128);
    if (!id) continue;
    const snapshot = buildSourceSnapshot(item);
    if (!snapshot.title && !snapshot.description) continue;

    const cacheKey = computeContentCacheKey(snapshot);
    const cached = await cacheStore.get<Omit<TranslatedGigFields, 'id'>>(cacheKey);
    if (cached.hit && cached.value) {
      results.set(id, { id, ...cached.value });
      continue;
    }
    pending.push({ item: { ...item, id }, snapshot, cacheKey });
  }

  if (pending.length === 0) {
    return results;
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new TranslationConfigError(
      'Translation service unavailable. Gemini API key is not configured.',
      503
    );
  }

  const ai = createServerGeminiClient(apiKey);
  const BATCH_SIZE = 12;

  for (let offset = 0; offset < pending.length; offset += BATCH_SIZE) {
    const chunk = pending.slice(offset, offset + BATCH_SIZE);
    const payloadInput = chunk.map((entry) => ({
      id: entry.item.id,
      title: entry.snapshot.title,
      description: entry.snapshot.description,
      category: entry.snapshot.category,
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Translate each service gig listing accurately into natural English (en) and natural French (fr).
Auto-detect the language the input is written in (English, French, or mixed Cameroon Pidgin/trade jargon), and produce faithful translations for BOTH languages.
Keep brand names, numerical prices, FCFA/XAF amounts, and Cameroon city names (Douala, Yaoundé, Bafoussam, Bamenda, Buea, Limbe, Garoua, Maroua, Ngaoundéré, Bertoua, Kribi, Ebolowa) accurate.
Translate category labels naturally while staying close to standard trade categories (e.g. Plumber / Plombier, Electrician / Électricien, AC Technician / Technicien Climatisation, Carpenter / Menuisier, Mason / Maçon, Painter / Peintre, Cleaner / Nettoyeur, General Helper / Aide Générale).
If an input description or category is empty, return an empty string for both locales of that field.

Input gigs JSON:
${JSON.stringify(payloadInput)}`,
      config: {
        systemInstruction:
          'You are a professional bilingual (English and French) translator specializing in skilled trades, home repairs, construction, solar, HVAC, and local services marketplace listings in Cameroon.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING, description: 'Matching gig ID from input.' },
              title_en: { type: Type.STRING, description: 'Natural English service title (max 150 chars).' },
              title_fr: { type: Type.STRING, description: 'Natural French service title (max 150 chars).' },
              description_en: { type: Type.STRING, description: 'Natural English description (max 2000 chars).' },
              description_fr: { type: Type.STRING, description: 'Natural French description (max 2000 chars).' },
              category_en: { type: Type.STRING, description: 'English service category label (max 60 chars).' },
              category_fr: { type: Type.STRING, description: 'French service category label (max 60 chars).' },
            },
            required: [
              'id',
              'title_en',
              'title_fr',
              'description_en',
              'description_fr',
              'category_en',
              'category_fr',
            ],
          },
        },
      },
    });

    const rawText = (response.text ?? '[]').trim();
    const parsed = JSON.parse(rawText);
    const list: any[] = Array.isArray(parsed) ? parsed : [];

    for (const entry of chunk) {
      const matched = list.find((r) => String(r?.id) === entry.item.id);
      if (!matched) continue;

      const existingCatEn = cleanText(entry.item.category_en, 60);
      const existingCatFr = cleanText(entry.item.category_fr, 60);
      const hasDistinctBilingualCategory =
        Boolean(existingCatEn && existingCatFr) &&
        existingCatEn.toLowerCase() !== existingCatFr.toLowerCase();

      const translated: Omit<TranslatedGigFields, 'id'> = {
        title_en: cleanText(matched.title_en, 150) || cleanText(entry.item.title_en, 150) || entry.snapshot.title,
        title_fr: cleanText(matched.title_fr, 150) || cleanText(entry.item.title_fr, 150) || entry.snapshot.title,
        description_en:
          cleanText(matched.description_en, 2000) ||
          cleanText(entry.item.description_en, 2000) ||
          entry.snapshot.description,
        description_fr:
          cleanText(matched.description_fr, 2000) ||
          cleanText(entry.item.description_fr, 2000) ||
          entry.snapshot.description,
        category_en: hasDistinctBilingualCategory
          ? existingCatEn
          : cleanText(matched.category_en, 60) || existingCatEn || entry.snapshot.category,
        category_fr: hasDistinctBilingualCategory
          ? existingCatFr
          : cleanText(matched.category_fr, 60) || existingCatFr || entry.snapshot.category,
      };

      await cacheStore.set(entry.cacheKey, translated, 86_400);
      results.set(entry.item.id, { id: entry.item.id, ...translated });
    }
  }

  return results;
}
