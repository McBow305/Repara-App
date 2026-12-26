export interface LatLng {
  lat: number;
  lng: number;
}

export interface ResolvedLocation extends LatLng {
  label: string;
  precision: 'neighborhood' | 'city' | 'region';
}

interface LocationEntry extends ResolvedLocation {
  aliases: string[];
}

function normalizeLocationText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Approximate coordinates for neighborhoods, cities, and regions across Cameroon.
// Used strictly for privacy-preserving city/area-level distance estimates (~km).
const NEIGHBORHOOD_ENTRIES: LocationEntry[] = [
  // Douala neighborhoods
  { label: 'Akwa, Douala', lat: 4.0511, lng: 9.7019, precision: 'neighborhood', aliases: ['akwa'] },
  { label: 'Bonanjo, Douala', lat: 4.0434, lng: 9.6908, precision: 'neighborhood', aliases: ['bonanjo'] },
  { label: 'Bonapriso, Douala', lat: 4.0273, lng: 9.6975, precision: 'neighborhood', aliases: ['bonapriso'] },
  { label: 'Deido, Douala', lat: 4.0631, lng: 9.7096, precision: 'neighborhood', aliases: ['deido'] },
  { label: 'Bali, Douala', lat: 4.0419, lng: 9.7056, precision: 'neighborhood', aliases: ['bali'] },
  { label: 'Bonamoussadi, Douala', lat: 4.0885, lng: 9.7443, precision: 'neighborhood', aliases: ['bonamoussadi'] },
  { label: 'Makepe, Douala', lat: 4.0754, lng: 9.7484, precision: 'neighborhood', aliases: ['makepe'] },
  { label: 'Kotto, Douala', lat: 4.0937, lng: 9.7604, precision: 'neighborhood', aliases: ['kotto'] },
  { label: 'Logpom, Douala', lat: 4.0879, lng: 9.7717, precision: 'neighborhood', aliases: ['logpom'] },
  { label: 'Logbessou, Douala', lat: 4.0766, lng: 9.7848, precision: 'neighborhood', aliases: ['logbessou'] },
  { label: 'Bonaberi, Douala', lat: 4.0717, lng: 9.6642, precision: 'neighborhood', aliases: ['bonaberi'] },
  { label: 'Bepanda, Douala', lat: 4.0628, lng: 9.7322, precision: 'neighborhood', aliases: ['bepanda'] },
  { label: 'Ndokoti, Douala', lat: 4.0472, lng: 9.7469, precision: 'neighborhood', aliases: ['ndokoti'] },
  { label: 'New Bell, Douala', lat: 4.0329, lng: 9.7136, precision: 'neighborhood', aliases: ['new bell', 'newbell'] },
  { label: 'Yassa, Douala', lat: 4.0067, lng: 9.8117, precision: 'neighborhood', aliases: ['yassa'] },
  { label: 'Village, Douala', lat: 4.0229, lng: 9.7694, precision: 'neighborhood', aliases: ['village douala', 'nyalla'] },

  // Yaoundé neighborhoods
  { label: 'Bastos, Yaoundé', lat: 3.8906, lng: 11.5122, precision: 'neighborhood', aliases: ['bastos'] },
  { label: 'Mokolo, Yaoundé', lat: 3.8739, lng: 11.4981, precision: 'neighborhood', aliases: ['mokolo'] },
  { label: 'Omnisports, Yaoundé', lat: 3.8842, lng: 11.5391, precision: 'neighborhood', aliases: ['omnisports', 'mfandena'] },
  { label: 'Biyem-Assi, Yaoundé', lat: 3.8414, lng: 11.4848, precision: 'neighborhood', aliases: ['biyem assi', 'biyemassi'] },
  { label: 'Mendong, Yaoundé', lat: 3.8358, lng: 11.4648, precision: 'neighborhood', aliases: ['mendong'] },
  { label: 'Mvan, Yaoundé', lat: 3.8229, lng: 11.5236, precision: 'neighborhood', aliases: ['mvan'] },
  { label: 'Nlongkak, Yaoundé', lat: 3.8825, lng: 11.5208, precision: 'neighborhood', aliases: ['nlongkak'] },
  { label: 'Essos, Yaoundé', lat: 3.8689, lng: 11.5403, precision: 'neighborhood', aliases: ['essos'] },
  { label: 'Ngousso, Yaoundé', lat: 3.8986, lng: 11.5444, precision: 'neighborhood', aliases: ['ngousso'] },
  { label: 'Emana, Yaoundé', lat: 3.9255, lng: 11.5249, precision: 'neighborhood', aliases: ['emana'] },
  { label: 'Odza, Yaoundé', lat: 3.8027, lng: 11.5364, precision: 'neighborhood', aliases: ['odza'] },
  { label: 'Simbock, Yaoundé', lat: 3.8211, lng: 11.4697, precision: 'neighborhood', aliases: ['simbock'] },
  { label: 'Ekounou, Yaoundé', lat: 3.8425, lng: 11.5425, precision: 'neighborhood', aliases: ['ekounou'] },
  { label: 'Melen, Yaoundé', lat: 3.8617, lng: 11.4979, precision: 'neighborhood', aliases: ['melen'] },
  { label: 'Tsinga, Yaoundé', lat: 3.8841, lng: 11.4957, precision: 'neighborhood', aliases: ['tsinga'] },
  { label: 'Etoudi, Yaoundé', lat: 3.9142, lng: 11.5269, precision: 'neighborhood', aliases: ['etoudi'] },
  { label: 'Nsam, Yaoundé', lat: 3.8266, lng: 11.5061, precision: 'neighborhood', aliases: ['nsam'] },

  // Buea neighborhoods
  { label: 'Molyko, Buea', lat: 4.1560, lng: 9.2916, precision: 'neighborhood', aliases: ['molyko'] },
  { label: 'Clerks Quarters, Buea', lat: 4.1536, lng: 9.2423, precision: 'neighborhood', aliases: ['clerks quarters', 'clerks quarter'] },
  { label: 'Bokwango, Buea', lat: 4.1422, lng: 9.2356, precision: 'neighborhood', aliases: ['bokwango'] },
  { label: 'Great Soppo, Buea', lat: 4.1511, lng: 9.2578, precision: 'neighborhood', aliases: ['great soppo'] },
  { label: 'Bonduma, Buea', lat: 4.1605, lng: 9.2665, precision: 'neighborhood', aliases: ['bonduma'] },
  { label: 'Muea, Buea', lat: 4.1695, lng: 9.3106, precision: 'neighborhood', aliases: ['muea'] },
  { label: 'Mile 16, Buea', lat: 4.1436, lng: 9.3075, precision: 'neighborhood', aliases: ['mile 16', 'bolifamba'] },
  { label: 'Mile 17, Buea', lat: 4.1503, lng: 9.2981, precision: 'neighborhood', aliases: ['mile 17'] },
  { label: 'Sandpit, Buea', lat: 4.1589, lng: 9.2772, precision: 'neighborhood', aliases: ['sandpit'] },

  // Limbe neighborhoods
  { label: 'Down Beach, Limbe', lat: 4.0067, lng: 9.2051, precision: 'neighborhood', aliases: ['down beach'] },
  { label: 'Bota, Limbe', lat: 4.0119, lng: 9.1932, precision: 'neighborhood', aliases: ['bota'] },
  { label: 'Isokolo, Limbe', lat: 4.0195, lng: 9.2089, precision: 'neighborhood', aliases: ['isokolo'] },
  { label: 'Half Mile, Limbe', lat: 4.0209, lng: 9.2016, precision: 'neighborhood', aliases: ['half mile'] },
  { label: 'Newtown, Limbe', lat: 4.0156, lng: 9.2111, precision: 'neighborhood', aliases: ['newtown limbe'] },

  // Bamenda neighborhoods
  { label: 'Commercial Ave, Bamenda', lat: 5.9597, lng: 10.1459, precision: 'neighborhood', aliases: ['commercial ave', 'commercial avenue'] },
  { label: 'Up Station, Bamenda', lat: 5.9488, lng: 10.1516, precision: 'neighborhood', aliases: ['up station'] },
  { label: 'Mile 4, Bamenda', lat: 5.9912, lng: 10.1819, precision: 'neighborhood', aliases: ['mile 4 bamenda', 'nkwen'] },
  { label: 'Mankon, Bamenda', lat: 5.9617, lng: 10.1233, precision: 'neighborhood', aliases: ['mankon'] },

  // Kribi neighborhoods
  { label: 'Mpalla, Kribi', lat: 2.9522, lng: 9.9147, precision: 'neighborhood', aliases: ['mpalla'] },
  { label: 'Dombè, Kribi', lat: 2.9271, lng: 9.9082, precision: 'neighborhood', aliases: ['dombe'] },
  { label: 'Port en eau profonde, Kribi', lat: 2.7429, lng: 9.8939, precision: 'neighborhood', aliases: ['port en eau profonde'] },
];

const CITY_ENTRIES: LocationEntry[] = [
  // Littoral
  { label: 'Douala', lat: 4.0511, lng: 9.7679, precision: 'city', aliases: ['douala'] },
  { label: 'Edéa', lat: 3.8000, lng: 10.1333, precision: 'city', aliases: ['edea'] },
  { label: 'Nkongsamba', lat: 4.9547, lng: 9.9404, precision: 'city', aliases: ['nkongsamba'] },
  { label: 'Loum', lat: 4.7182, lng: 9.7351, precision: 'city', aliases: ['loum'] },
  { label: 'Mbanga', lat: 4.5016, lng: 9.5671, precision: 'city', aliases: ['mbanga'] },
  { label: 'Manjo', lat: 4.8428, lng: 9.8217, precision: 'city', aliases: ['manjo'] },
  { label: 'Yabassi', lat: 4.4567, lng: 9.9682, precision: 'city', aliases: ['yabassi'] },

  // Centre
  { label: 'Yaoundé', lat: 3.8480, lng: 11.5021, precision: 'city', aliases: ['yaounde'] },
  { label: 'Mbalmayo', lat: 3.5167, lng: 11.5000, precision: 'city', aliases: ['mbalmayo'] },
  { label: 'Obala', lat: 4.1667, lng: 11.5333, precision: 'city', aliases: ['obala'] },
  { label: 'Bafia', lat: 4.7500, lng: 11.2333, precision: 'city', aliases: ['bafia'] },
  { label: 'Éséka', lat: 3.6500, lng: 10.7667, precision: 'city', aliases: ['eseka'] },
  { label: 'Nanga-Éboko', lat: 4.6833, lng: 12.3667, precision: 'city', aliases: ['nanga eboko'] },
  { label: 'Soa', lat: 3.9806, lng: 11.5944, precision: 'city', aliases: ['soa'] },

  // West
  { label: 'Bafoussam', lat: 5.4778, lng: 10.4176, precision: 'city', aliases: ['bafoussam'] },
  { label: 'Dschang', lat: 5.4439, lng: 10.0533, precision: 'city', aliases: ['dschang'] },
  { label: 'Foumban', lat: 5.7266, lng: 10.8987, precision: 'city', aliases: ['foumban'] },
  { label: 'Bangangté', lat: 5.1408, lng: 10.5254, precision: 'city', aliases: ['bangangte'] },
  { label: 'Mbouda', lat: 5.6261, lng: 10.2542, precision: 'city', aliases: ['mbouda'] },
  { label: 'Bafang', lat: 5.1571, lng: 10.1771, precision: 'city', aliases: ['bafang'] },
  { label: 'Bandjoun', lat: 5.3757, lng: 10.4133, precision: 'city', aliases: ['bandjoun'] },

  // Southwest
  { label: 'Buea', lat: 4.1527, lng: 9.2410, precision: 'city', aliases: ['buea'] },
  { label: 'Limbe', lat: 4.0244, lng: 9.2149, precision: 'city', aliases: ['limbe'] },
  { label: 'Kumba', lat: 4.6363, lng: 9.4469, precision: 'city', aliases: ['kumba'] },
  { label: 'Tiko', lat: 4.0750, lng: 9.3601, precision: 'city', aliases: ['tiko'] },
  { label: 'Mamfe', lat: 5.7513, lng: 9.3137, precision: 'city', aliases: ['mamfe'] },
  { label: 'Mutengene', lat: 4.0913, lng: 9.3144, precision: 'city', aliases: ['mutengene'] },

  // Northwest
  { label: 'Bamenda', lat: 5.9631, lng: 10.1591, precision: 'city', aliases: ['bamenda'] },
  { label: 'Kumbo', lat: 6.2000, lng: 10.6667, precision: 'city', aliases: ['kumbo'] },
  { label: 'Wum', lat: 6.3833, lng: 10.0667, precision: 'city', aliases: ['wum'] },
  { label: 'Fundong', lat: 6.2500, lng: 10.2667, precision: 'city', aliases: ['fundong'] },
  { label: 'Mbengwi', lat: 6.0167, lng: 10.0000, precision: 'city', aliases: ['mbengwi'] },
  { label: 'Ndop', lat: 6.0000, lng: 10.4167, precision: 'city', aliases: ['ndop'] },

  // North
  { label: 'Garoua', lat: 9.3014, lng: 13.3977, precision: 'city', aliases: ['garoua'] },
  { label: 'Guider', lat: 9.9333, lng: 13.9467, precision: 'city', aliases: ['guider'] },
  { label: 'Figuil', lat: 9.7581, lng: 13.9628, precision: 'city', aliases: ['figuil'] },
  { label: 'Rey-Bouba', lat: 8.6724, lng: 14.1786, precision: 'city', aliases: ['rey bouba'] },
  { label: 'Lagdo', lat: 9.0500, lng: 13.7333, precision: 'city', aliases: ['lagdo'] },
  { label: 'Poli', lat: 8.4756, lng: 13.2410, precision: 'city', aliases: ['poli'] },

  // Far North
  { label: 'Maroua', lat: 10.5910, lng: 14.3159, precision: 'city', aliases: ['maroua'] },
  { label: 'Kousséri', lat: 12.0769, lng: 15.0306, precision: 'city', aliases: ['kousseri'] },
  { label: 'Mokolo', lat: 10.7424, lng: 13.8023, precision: 'city', aliases: ['mokolo'] },
  { label: 'Yagoua', lat: 10.3411, lng: 15.2329, precision: 'city', aliases: ['yagoua'] },
  { label: 'Mora', lat: 11.0461, lng: 14.1401, precision: 'city', aliases: ['mora'] },
  { label: 'Kaélé', lat: 10.1092, lng: 14.4508, precision: 'city', aliases: ['kaele'] },

  // Adamawa
  { label: 'Ngaoundéré', lat: 7.3167, lng: 13.5833, precision: 'city', aliases: ['ngaoundere'] },
  { label: 'Meiganga', lat: 6.5167, lng: 14.3000, precision: 'city', aliases: ['meiganga'] },
  { label: 'Tibati', lat: 6.4667, lng: 12.6333, precision: 'city', aliases: ['tibati'] },
  { label: 'Banyo', lat: 6.7500, lng: 11.8167, precision: 'city', aliases: ['banyo'] },
  { label: 'Tignère', lat: 7.3667, lng: 12.6500, precision: 'city', aliases: ['tignere'] },
  { label: 'Bankim', lat: 6.0833, lng: 11.4833, precision: 'city', aliases: ['bankim'] },

  // South
  { label: 'Ebolowa', lat: 2.9000, lng: 11.1500, precision: 'city', aliases: ['ebolowa'] },
  { label: 'Kribi', lat: 2.9400, lng: 9.9100, precision: 'city', aliases: ['kribi'] },
  { label: 'Sangmélima', lat: 2.9333, lng: 11.9833, precision: 'city', aliases: ['sangmelima'] },
  { label: 'Ambam', lat: 2.3833, lng: 11.2833, precision: 'city', aliases: ['ambam'] },
  { label: 'Campo', lat: 2.3667, lng: 9.8167, precision: 'city', aliases: ['campo'] },
  { label: 'Meyomessala', lat: 2.9833, lng: 12.2500, precision: 'city', aliases: ['meyomessala'] },

  // East
  { label: 'Bertoua', lat: 4.5773, lng: 13.6846, precision: 'city', aliases: ['bertoua'] },
  { label: 'Batouri', lat: 4.4333, lng: 14.3667, precision: 'city', aliases: ['batouri'] },
  { label: 'Abong-Mbang', lat: 3.9833, lng: 13.1833, precision: 'city', aliases: ['abong mbang'] },
  { label: 'Yokadouma', lat: 3.5167, lng: 15.0500, precision: 'city', aliases: ['yokadouma'] },
  { label: 'Bélabo', lat: 4.9333, lng: 13.3000, precision: 'city', aliases: ['belabo'] },
  { label: 'Garoua-Boulaï', lat: 5.8833, lng: 14.5500, precision: 'city', aliases: ['garoua boulai'] },
];

const REGION_ENTRIES: LocationEntry[] = [
  { label: 'Far North Region', lat: 10.5910, lng: 14.3159, precision: 'region', aliases: ['far north', 'farnorth', 'extreme nord'] },
  { label: 'Northwest Region', lat: 5.9631, lng: 10.1591, precision: 'region', aliases: ['northwest', 'north west', 'nord ouest'] },
  { label: 'Southwest Region', lat: 4.1527, lng: 9.2410, precision: 'region', aliases: ['southwest', 'south west', 'sud ouest'] },
  { label: 'Littoral Region', lat: 4.0511, lng: 9.7679, precision: 'region', aliases: ['littoral'] },
  { label: 'Centre Region', lat: 3.8480, lng: 11.5021, precision: 'region', aliases: ['centre', 'center'] },
  { label: 'West Region', lat: 5.4778, lng: 10.4176, precision: 'region', aliases: ['west', 'ouest'] },
  { label: 'North Region', lat: 9.3014, lng: 13.3977, precision: 'region', aliases: ['north region', 'region du nord', 'nord'] },
  { label: 'Adamawa Region', lat: 7.3167, lng: 13.5833, precision: 'region', aliases: ['adamawa', 'adamaoua'] },
  { label: 'South Region', lat: 2.9000, lng: 11.1500, precision: 'region', aliases: ['south region', 'region du sud', 'sud'] },
  { label: 'East Region', lat: 4.5773, lng: 13.6846, precision: 'region', aliases: ['east region', 'region de l est', 'east', 'est'] },
];

function containsPhrase(haystack: string, phrase: string): boolean {
  if (!haystack || !phrase) return false;
  return ` ${haystack} `.includes(` ${phrase} `);
}

function findMatchingEntry(normalized: string, entries: LocationEntry[]): ResolvedLocation | null {
  for (const entry of entries) {
    if (entry.aliases.some((alias) => containsPhrase(normalized, alias))) {
      return {
        label: entry.label,
        lat: entry.lat,
        lng: entry.lng,
        precision: entry.precision,
      };
    }
  }
  return null;
}

/**
 * Resolves a free-text Cameroon location (neighborhood, city, or region)
 * into approximate coordinates. Returns null when no known area matches.
 */
export function resolveLocationCoords(location?: string | null): ResolvedLocation | null {
  if (!location || typeof location !== 'string') return null;
  const normalized = normalizeLocationText(location);
  if (!normalized || normalized === 'cameroon' || normalized === 'cameroun' || normalized === 'all') {
    return null;
  }

  // Prefer the most specific match: neighborhood > city > region
  return (
    findMatchingEntry(normalized, NEIGHBORHOOD_ENTRIES) ||
    findMatchingEntry(normalized, CITY_ENTRIES) ||
    findMatchingEntry(normalized, REGION_ENTRIES)
  );
}

/**
 * Calculates great-circle distance in kilometers using the Haversine formula.
 */
export function calculateDistanceKm(from: LatLng, to: LatLng): number {
  const EARTH_RADIUS_KM = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(from.lat)) *
      Math.cos(toRad(to.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Returns the approximate distance in km between a buyer reference (GPS coords
 * or saved city/area string) and a seller's city/area string.
 */
export function getApproxDistanceKm(
  buyerRef: LatLng | string | null | undefined,
  sellerLocation?: string | null
): number | null {
  if (!buyerRef || !sellerLocation) return null;

  const buyerCoords: LatLng | null =
    typeof buyerRef === 'string'
      ? resolveLocationCoords(buyerRef)
      : Number.isFinite(buyerRef.lat) && Number.isFinite(buyerRef.lng)
      ? buyerRef
      : null;
  if (!buyerCoords) return null;

  const sellerCoords = resolveLocationCoords(sellerLocation);
  if (!sellerCoords) return null;

  return calculateDistanceKm(buyerCoords, sellerCoords);
}

/**
 * Formats an approximate distance for display inside brackets beside a gig title,
 * e.g. "~12 km" or "< 1 km".
 */
export function formatApproxDistance(km: number | null | undefined): string | null {
  if (km == null || !Number.isFinite(km) || km < 0) return null;
  if (km < 1) return '< 1 km';
  if (km < 100) return `~${Math.round(km)} km`;
  return `~${Math.round(km / 5) * 5} km`;
}

/**
 * Finds the nearest known Cameroon city label for a GPS coordinate pair,
 * used to show a friendly area name without exposing exact coordinates.
 */
export function resolveNearestCityLabel(coords: LatLng): string | null {
  if (!Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) return null;
  let nearest: LocationEntry | null = null;
  let bestDist = Infinity;

  for (const entry of CITY_ENTRIES) {
    const dist = calculateDistanceKm(coords, entry);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = entry;
    }
  }

  return nearest && bestDist <= 150 ? nearest.label : null;
}
