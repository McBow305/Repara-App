export interface CameroonCity {
  id: string;
  name: string;
  isCapital?: boolean;
}

export interface CameroonRegion {
  id: string;
  name_en: string;
  name_fr: string;
  capital_en: string;
  capital_fr: string;
  code: string;
  majorCities: CameroonCity[];
  description_en: string;
  description_fr: string;
}

export const CAMEROON_REGIONS: CameroonRegion[] = [
  {
    id: 'littoral',
    code: 'LT',
    name_en: 'Littoral Region',
    name_fr: 'Région du Littoral',
    capital_en: 'Douala',
    capital_fr: 'Douala',
    description_en: 'Economic hub of Cameroon, coastal commercial port',
    description_fr: 'Poumon économique du Cameroun, grand port commercial',
    majorCities: [
      { id: 'douala', name: 'Douala (Akwa, Bonanjo, Deido, Bonamoussadi, Makepe, Bali)', isCapital: true },
      { id: 'edea', name: 'Edéa' },
      { id: 'nkongsamba', name: 'Nkongsamba' },
      { id: 'loum', name: 'Loum' },
      { id: 'mbanga', name: 'Mbanga' },
      { id: 'manjo', name: 'Manjo' },
      { id: 'yabassi', name: 'Yabassi' }
    ]
  },
  {
    id: 'centre',
    code: 'CE',
    name_en: 'Centre Region',
    name_fr: 'Région du Centre',
    capital_en: 'Yaoundé',
    capital_fr: 'Yaoundé',
    description_en: 'Political capital and institutional headquarters of Cameroon',
    description_fr: 'Capitale politique et siège des institutions de la République',
    majorCities: [
      { id: 'yaounde', name: 'Yaoundé (Bastos, Mokolo, Omnisports, Biyem-Assi, Mendong)', isCapital: true },
      { id: 'mbalmayo', name: 'Mbalmayo' },
      { id: 'obala', name: 'Obala' },
      { id: 'bafia', name: 'Bafia' },
      { id: 'eseka', name: 'Éséka' },
      { id: 'nanga-eboko', name: 'Nanga-Éboko' },
      { id: 'soa', name: 'Soa' }
    ]
  },
  {
    id: 'west',
    code: 'OU',
    name_en: 'West Region',
    name_fr: 'Région de l\'Ouest',
    capital_en: 'Bafoussam',
    capital_fr: 'Bafoussam',
    description_en: 'Agricultural and artisanal heartland of the Western Highlands',
    description_fr: 'Carrefour artisanal et agricole des Hauts-Plateaux',
    majorCities: [
      { id: 'bafoussam', name: 'Bafoussam', isCapital: true },
      { id: 'dschang', name: 'Dschang' },
      { id: 'foumban', name: 'Foumban' },
      { id: 'bangangte', name: 'Bangangté' },
      { id: 'mbouda', name: 'Mbouda' },
      { id: 'bafang', name: 'Bafang' },
      { id: 'bandjoun', name: 'Bandjoun' }
    ]
  },
  {
    id: 'southwest',
    code: 'SW',
    name_en: 'Southwest Region',
    name_fr: 'Région du Sud-Ouest',
    capital_en: 'Buea',
    capital_fr: 'Buéa',
    description_en: 'Anglophone coastal tech & educational hub beneath Mount Cameroon',
    description_fr: 'Pôle universitaire, technologique et balnéaire anglophone',
    majorCities: [
      { id: 'buea', name: 'Buea (Molyko, Clerks Quarters, Bokwango)', isCapital: true },
      { id: 'limbe', name: 'Limbe (Down Beach, Bota, Isokolo)' },
      { id: 'kumba', name: 'Kumba' },
      { id: 'tiko', name: 'Tiko' },
      { id: 'mamfe', name: 'Mamfe' },
      { id: 'mutengene', name: 'Mutengene' }
    ]
  },
  {
    id: 'northwest',
    code: 'NW',
    name_en: 'Northwest Region',
    name_fr: 'Région du Nord-Ouest',
    capital_en: 'Bamenda',
    capital_fr: 'Bamenda',
    description_en: 'Grassfields cultural hub, commerce and skilled artisan trades',
    description_fr: 'Cœur culturel des Grassfields et carrefour commercial',
    majorCities: [
      { id: 'bamenda', name: 'Bamenda (Commercial Ave, Up Station, Mile 4)', isCapital: true },
      { id: 'kumbo', name: 'Kumbo' },
      { id: 'wum', name: 'Wum' },
      { id: 'fundong', name: 'Fundong' },
      { id: 'mbengwi', name: 'Mbengwi' },
      { id: 'ndop', name: 'Ndop' }
    ]
  },
  {
    id: 'north',
    code: 'NO',
    name_en: 'North Region',
    name_fr: 'Région du Nord',
    capital_en: 'Garoua',
    capital_fr: 'Garoua',
    description_en: 'Major northern river port, cotton and livestock trading hub',
    description_fr: 'Grand port fluvial du Bénoué et carrefour cotonnier',
    majorCities: [
      { id: 'garoua', name: 'Garoua', isCapital: true },
      { id: 'guider', name: 'Guider' },
      { id: 'figuil', name: 'Figuil' },
      { id: 'rey-bouba', name: 'Rey-Bouba' },
      { id: 'lagdo', name: 'Lagdo' },
      { id: 'poli', name: 'Poli' }
    ]
  },
  {
    id: 'farnorth',
    code: 'EN',
    name_en: 'Far North Region',
    name_fr: 'Région de l\'Extrême-Nord',
    capital_en: 'Maroua',
    capital_fr: 'Maroua',
    description_en: 'Sahelian craft, leatherwork, and Lake Chad cross-border trade',
    description_fr: 'Centre sahélien d\'artisanat, tannerie et commerce transfrontalier',
    majorCities: [
      { id: 'maroua', name: 'Maroua', isCapital: true },
      { id: 'kousseri', name: 'Kousséri' },
      { id: 'mokolo', name: 'Mokolo' },
      { id: 'yagoua', name: 'Yagoua' },
      { id: 'mora', name: 'Mora' },
      { id: 'kaele', name: 'Kaélé' }
    ]
  },
  {
    id: 'adamawa',
    code: 'AD',
    name_en: 'Adamawa Region',
    name_fr: 'Région de l\'Adamaoua',
    capital_en: 'Ngaoundéré',
    capital_fr: 'Ngaoundéré',
    description_en: 'High plateau railway terminus, cattle ranching, and gateway north',
    description_fr: 'Terminus ferroviaire du Transcamerounais et château d\'eau',
    majorCities: [
      { id: 'ngaoundere', name: 'Ngaoundéré', isCapital: true },
      { id: 'meiganga', name: 'Meiganga' },
      { id: 'tibati', name: 'Tibati' },
      { id: 'banyo', name: 'Banyo' },
      { id: 'tignere', name: 'Tignère' },
      { id: 'bankim', name: 'Bankim' }
    ]
  },
  {
    id: 'south',
    code: 'SU',
    name_en: 'South Region',
    name_fr: 'Région du Sud',
    capital_en: 'Ebolowa',
    capital_fr: 'Ebolowa',
    description_en: 'Deep-sea port of Kribi, equatorial forestry, and cocoa belt',
    description_fr: 'Port en eau profonde de Kribi, cacao et bois',
    majorCities: [
      { id: 'ebolowa', name: 'Ebolowa', isCapital: true },
      { id: 'kribi', name: 'Kribi (Port en eau profonde, Mpalla, Dombè)' },
      { id: 'sangmelima', name: 'Sangmélima' },
      { id: 'ambam', name: 'Ambam' },
      { id: 'campo', name: 'Campo' },
      { id: 'meyomessala', name: 'Meyomessala' }
    ]
  },
  {
    id: 'east',
    code: 'ES',
    name_en: 'East Region',
    name_fr: 'Région de l\'Est',
    capital_en: 'Bertoua',
    capital_fr: 'Bertoua',
    description_en: 'Largest geographic region, timber, gold mining, and trans-African route',
    description_fr: 'Plus vaste région du Cameroun, richesse forestière et minière',
    majorCities: [
      { id: 'bertoua', name: 'Bertoua', isCapital: true },
      { id: 'batouri', name: 'Batouri' },
      { id: 'abong-mbang', name: 'Abong-Mbang' },
      { id: 'yokadouma', name: 'Yokadouma' },
      { id: 'belabo', name: 'Bélabo' },
      { id: 'garoua-boulai', name: 'Garoua-Boulaï' }
    ]
  }
];

export function getRegionById(id: string): CameroonRegion | undefined {
  return CAMEROON_REGIONS.find(r => r.id.toLowerCase() === id.toLowerCase() || r.code.toLowerCase() === id.toLowerCase());
}

export function getAllCameroonCities(): { regionId: string; regionName: string; cityName: string }[] {
  const result: { regionId: string; regionName: string; cityName: string }[] = [];
  CAMEROON_REGIONS.forEach(region => {
    region.majorCities.forEach(city => {
      result.push({
        regionId: region.id,
        regionName: region.name_en,
        cityName: city.name
      });
    });
  });
  return result;
}

export function formatCameroonLocation(cityOrRegion: string, locale: 'en' | 'fr' = 'en'): string {
  if (!cityOrRegion) return locale === 'en' ? 'Cameroon (All Regions)' : 'Cameroun (Toutes Régions)';
  
  const lower = cityOrRegion.toLowerCase();
  for (const reg of CAMEROON_REGIONS) {
    if (lower.includes(reg.id) || lower.includes(reg.capital_en.toLowerCase()) || lower.includes(reg.capital_fr.toLowerCase())) {
      return `${locale === 'en' ? reg.capital_en : reg.capital_fr}, ${locale === 'en' ? reg.name_en : reg.name_fr}`;
    }
    for (const city of reg.majorCities) {
      if (lower.includes(city.id) || lower.includes(city.name.toLowerCase().split(' ')[0])) {
        return `${city.name.split(' (')[0]}, ${locale === 'en' ? reg.name_en : reg.name_fr}`;
      }
    }
  }
  return cityOrRegion;
}
