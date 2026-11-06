/**
 * Seeds the live Firestore database with the pre-installed blue-collar /
 * digital-gig catalog (see src/data/blueCollarCatalog.ts), so a fresh
 * deployment has real, bookable gigs from day one instead of an empty
 * marketplace.
 *
 * Uses Application Default Credentials via firebase-admin, which bypasses
 * firestore.rules entirely (that's the point - a normal client can never
 * create a gig for someone else's account, but a trusted seed script
 * legitimately needs to).
 *
 * Idempotent: every seed user/gig gets a deterministic id derived from the
 * catalog entry and is written with set() (upsert), so running this twice
 * updates the same records instead of duplicating them.
 *
 * Usage:
 *   gcloud auth application-default login   (once, locally)
 *   npm run seed
 */

import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import { BLUE_COLLAR_CATALOG, CatalogEntry } from '../src/data/blueCollarCatalog';

if (!getApps().length) {
  initializeApp({ projectId: firebaseConfig.projectId });
}
const db = getFirestore();

const QUARTIERS = [
  { name: 'Bonapriso', city: 'Douala' },
  { name: 'Akwa', city: 'Douala' },
  { name: 'Bonanjo', city: 'Douala' },
  { name: 'Deido', city: 'Douala' },
  { name: 'Bastos', city: 'Yaoundé' },
  { name: 'Mvog-Mbi', city: 'Yaoundé' },
  { name: 'Essos', city: 'Yaoundé' },
  { name: 'Ngousso', city: 'Yaoundé' },
];

const FIRST_NAMES = ['Aïcha', 'Junior', 'Solange', 'Yannick', 'Brenda', 'Steve', 'Carine', 'Franck', 'Larissa', 'Patrick', 'Divine', 'Armand', 'Nadège', 'Cedric', 'Estelle', 'Bruno'];
const LAST_NAMES = ['Ndjock', 'Mbarga', 'Fotso', 'Talla', 'Etoundi', 'Nkeng', 'Onana', 'Kamdem', 'Mballa', 'Tchoua', 'Ekani', 'Njoya'];

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

// Rough FCFA price bands per gig type - local jobs are quoted as a call-out
// starting price, digital gigs get a tiered basic/standard spread.
const priceBand = (gigType: 'local' | 'digital', seedIndex: number) => {
  if (gigType === 'local') {
    return 5000 + (seedIndex % 6) * 2500; // 5,000 - 17,500 FCFA callout
  }
  return 10000 + (seedIndex % 8) * 5000; // 10,000 - 45,000 FCFA basic tier
};

const placeholderMedia = (seed: string) => ([
  { url: `https://placehold.co/600x400/5C3A24/FAF3E7?text=${encodeURIComponent(seed)}`, type: 'image' as const },
]);

function buildSeedUser(entry: CatalogEntry, index: number) {
  const quartier = QUARTIERS[index % QUARTIERS.length];
  const firstName = FIRST_NAMES[index % FIRST_NAMES.length];
  const lastName = LAST_NAMES[(index * 3 + 1) % LAST_NAMES.length];
  const uid = `seed_talent_${slugify(entry.title_en)}`;
  const username = `${firstName} ${lastName}`;

  const publicData = {
    id: uid,
    username,
    role: 'individual' as const,
    isVerified: true,
    verificationLabel: 'verified' as const,
    profilePic: `https://ui-avatars.com/api/?name=${encodeURIComponent(username)}&background=5C3A24&color=FAF3E7`,
    bio: entry.gigType === 'local'
      ? `Professional ${entry.title_en} serving ${quartier.name}, ${quartier.city}.`
      : `Freelance ${entry.title_en} available for remote projects across Cameroon.`,
    skills: [entry.title_en, entry.category_en],
    isSuspended: false,
    createdAt: new Date().toISOString(),
    preferredLanguage: 'fr' as const,
    hqLocation: `${quartier.name}, ${quartier.city}`,
    companyName: '',
    websiteUrl: '',
    buyerData: { orders: [] },
    sellerData: { gigs: [], ratings: [] },
  };

  const privateData = {
    phone: `+2376${String(70000000 + index * 137).slice(0, 8)}`,
    email: `${slugify(username)}@repara.demo`,
    companyPhone: '',
    registrationNumber: '',
    documentUrl: '',
    idImages: { front: '', back: '' },
    selfieVideo: '',
    teamMembers: [],
    suspensionReason: '',
  };

  return { uid, publicData, privateData, quartier };
}

async function seed() {
  console.log(`Seeding ${BLUE_COLLAR_CATALOG.length} catalog entries...`);
  const batch = db.batch();
  let count = 0;

  BLUE_COLLAR_CATALOG.forEach((entry, index) => {
    const { uid, publicData, privateData, quartier } = buildSeedUser(entry, index);

    batch.set(db.collection('users').doc(uid), publicData, { merge: true });
    batch.set(db.collection('users').doc(uid).collection('private').doc('contact'), privateData, { merge: true });

    const gigId = `seed_gig_${slugify(entry.title_en)}`;
    const basicPrice = priceBand(entry.gigType, index);

    const packages =
      entry.gigType === 'digital'
        ? [
            {
              tier: 'basic' as const,
              name_en: 'Basic',
              name_fr: 'Basique',
              description_en: `Standard ${entry.title_en.toLowerCase()} package.`,
              description_fr: `Forfait ${entry.title_fr.toLowerCase()} standard.`,
              price: basicPrice,
              deliveryDays: 3,
              revisions: 1,
            },
            {
              tier: 'standard' as const,
              name_en: 'Standard',
              name_fr: 'Standard',
              description_en: `Extended ${entry.title_en.toLowerCase()} package with priority delivery.`,
              description_fr: `Forfait ${entry.title_fr.toLowerCase()} étendu avec livraison prioritaire.`,
              price: Math.round(basicPrice * 1.8),
              deliveryDays: 2,
              revisions: 3,
            },
          ]
        : [
            {
              tier: 'basic' as const,
              name_en: 'Basic',
              name_fr: 'Basique',
              description_en: `Call-out visit and diagnosis by a verified ${entry.title_en.toLowerCase()}.`,
              description_fr: `Visite et diagnostic par un(e) ${entry.title_fr.toLowerCase()} vérifié(e).`,
              price: basicPrice,
              deliveryDays: 1,
              revisions: 0,
            },
          ];

    const gigData = {
      id: gigId,
      sellerId: uid,
      gigType: entry.gigType,
      title_en: entry.title_en,
      title_fr: entry.title_fr,
      category_en: entry.category_en,
      category_fr: entry.category_fr,
      description_en: entry.gigType === 'local'
        ? `Reliable, verified ${entry.title_en.toLowerCase()} service in ${quartier.name}, ${quartier.city}. Fast response, fair pricing, no payment through the app.`
        : `Professional ${entry.title_en.toLowerCase()} services for individuals and businesses across Cameroon.`,
      description_fr: entry.gigType === 'local'
        ? `Service de ${entry.title_fr.toLowerCase()} fiable et vérifié à ${quartier.name}, ${quartier.city}. Réponse rapide, prix justes, aucun paiement via l'application.`
        : `Services professionnels de ${entry.title_fr.toLowerCase()} pour particuliers et entreprises au Cameroun.`,
      packages,
      media: placeholderMedia(entry.title_en),
      ...(entry.gigType === 'local' ? { serviceRadius: 10 } : {}),
      reviews: [],
      createdAt: new Date().toISOString(),
    };

    batch.set(db.collection('gigs').doc(gigId), gigData, { merge: true });
    count++;
  });

  await batch.commit();
  console.log(`Seeded ${count} gigs (and their seed talent accounts).`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
