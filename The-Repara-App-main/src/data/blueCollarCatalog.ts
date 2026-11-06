import { GigType } from '../services/types';

export interface CatalogEntry {
  title_en: string;
  title_fr: string;
  category_en: string;
  category_fr: string;
  gigType: GigType;
}

/**
 * Pre-installed job/service catalog. This is the robust backbone for search
 * suggestions - it's bundled into the app itself, so suggestions are always
 * rich and instant even before any real gig has ever been posted (a brand
 * new deployment's `gigs` collection starts empty, but search should not).
 *
 * Also used as the source of truth for `scripts/seedDatabase.ts`, which
 * populates the live Firestore `gigs` collection with real listings built
 * from these same entries - so "pre-installed" is true both client-side
 * (instant suggestions) and in the actual database (real bookable gigs).
 */
export const BLUE_COLLAR_CATALOG: CatalogEntry[] = [
  // --- Local Services: Home Repair & Maintenance ---
  { title_en: 'Plumber', title_fr: 'Plombier', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'Electrician', title_fr: 'Électricien', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'AC Technician', title_fr: 'Technicien Climatisation', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'Generator Repair Technician', title_fr: 'Réparateur de Groupe Électrogène', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'Carpenter', title_fr: 'Menuisier', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'Painter', title_fr: 'Peintre', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'Tiler / Mason', title_fr: 'Carreleur / Maçon', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'Locksmith', title_fr: 'Serrurier', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'Welder', title_fr: 'Soudeur', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'Roofer', title_fr: 'Couvreur', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'Appliance Repair Technician', title_fr: 'Réparateur d\'Électroménager', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },
  { title_en: 'Solar Panel Installer', title_fr: 'Installateur de Panneaux Solaires', category_en: 'Home Repair & Maintenance', category_fr: 'Réparation & Entretien Domicile', gigType: 'local' },

  // --- Local Services: Tailoring / Couture ---
  { title_en: 'Tailor', title_fr: 'Tailleur', category_en: 'Tailoring / Couture', category_fr: 'Couture', gigType: 'local' },
  { title_en: 'Seamstress', title_fr: 'Couturière', category_en: 'Tailoring / Couture', category_fr: 'Couture', gigType: 'local' },
  { title_en: 'Fashion Designer', title_fr: 'Styliste', category_en: 'Tailoring / Couture', category_fr: 'Couture', gigType: 'local' },
  { title_en: 'Shoe Repair / Cobbler', title_fr: 'Cordonnier', category_en: 'Tailoring / Couture', category_fr: 'Couture', gigType: 'local' },

  // --- Local Services: Beauty & Grooming ---
  { title_en: 'Hairdresser', title_fr: 'Coiffeur/Coiffeuse', category_en: 'Beauty & Grooming', category_fr: 'Beauté & Soins', gigType: 'local' },
  { title_en: 'Barber', title_fr: 'Barbier', category_en: 'Beauty & Grooming', category_fr: 'Beauté & Soins', gigType: 'local' },
  { title_en: 'Makeup Artist', title_fr: 'Maquilleuse', category_en: 'Beauty & Grooming', category_fr: 'Beauté & Soins', gigType: 'local' },
  { title_en: 'Nail Technician', title_fr: 'Prothésiste Ongulaire', category_en: 'Beauty & Grooming', category_fr: 'Beauté & Soins', gigType: 'local' },
  { title_en: 'Massage Therapist', title_fr: 'Masseur/Masseuse', category_en: 'Beauty & Grooming', category_fr: 'Beauté & Soins', gigType: 'local' },

  // --- Local Services: Events ---
  { title_en: 'Event Planner', title_fr: 'Organisateur d\'Événements', category_en: 'Events', category_fr: 'Événements', gigType: 'local' },
  { title_en: 'DJ', title_fr: 'DJ', category_en: 'Events', category_fr: 'Événements', gigType: 'local' },
  { title_en: 'Photographer', title_fr: 'Photographe', category_en: 'Events', category_fr: 'Événements', gigType: 'local' },
  { title_en: 'Caterer', title_fr: 'Traiteur', category_en: 'Events', category_fr: 'Événements', gigType: 'local' },
  { title_en: 'MC / Host', title_fr: 'Maître de Cérémonie', category_en: 'Events', category_fr: 'Événements', gigType: 'local' },
  { title_en: 'Event Decorator', title_fr: 'Décorateur d\'Événements', category_en: 'Events', category_fr: 'Événements', gigType: 'local' },

  // --- Local Services: Tutoring / Exam Prep ---
  { title_en: 'Math Tutor', title_fr: 'Répétiteur de Maths', category_en: 'Tutoring / Exam Prep', category_fr: 'Tutorat / Préparation Examens', gigType: 'local' },
  { title_en: 'English Tutor', title_fr: 'Professeur d\'Anglais', category_en: 'Tutoring / Exam Prep', category_fr: 'Tutorat / Préparation Examens', gigType: 'local' },
  { title_en: 'French Tutor', title_fr: 'Professeur de Français', category_en: 'Tutoring / Exam Prep', category_fr: 'Tutorat / Préparation Examens', gigType: 'local' },
  { title_en: 'GCE / BAC Exam Coach', title_fr: 'Coach Examens GCE / BAC', category_en: 'Tutoring / Exam Prep', category_fr: 'Tutorat / Préparation Examens', gigType: 'local' },
  { title_en: 'Music Teacher', title_fr: 'Professeur de Musique', category_en: 'Tutoring / Exam Prep', category_fr: 'Tutorat / Préparation Examens', gigType: 'local' },

  // --- Local Services: Moving & Errands ---
  { title_en: 'Mover', title_fr: 'Déménageur', category_en: 'Moving & Errands', category_fr: 'Déménagement & Courses', gigType: 'local' },
  { title_en: 'Truck / Van Driver', title_fr: 'Chauffeur Camion / Camionnette', category_en: 'Moving & Errands', category_fr: 'Déménagement & Courses', gigType: 'local' },
  { title_en: 'Courier', title_fr: 'Coursier', category_en: 'Moving & Errands', category_fr: 'Déménagement & Courses', gigType: 'local' },
  { title_en: 'Home / Office Cleaner', title_fr: 'Agent d\'Entretien Domicile / Bureau', category_en: 'Moving & Errands', category_fr: 'Déménagement & Courses', gigType: 'local' },

  // --- Local Services: Automotive / Moto Repair ---
  { title_en: 'Auto Mechanic', title_fr: 'Mécanicien Auto', category_en: 'Automotive / Moto Repair', category_fr: 'Réparation Auto / Moto', gigType: 'local' },
  { title_en: 'Moto Mechanic', title_fr: 'Mécanicien Moto', category_en: 'Automotive / Moto Repair', category_fr: 'Réparation Auto / Moto', gigType: 'local' },
  { title_en: 'Auto Electrician', title_fr: 'Électricien Auto', category_en: 'Automotive / Moto Repair', category_fr: 'Réparation Auto / Moto', gigType: 'local' },
  { title_en: 'Panel Beater / Body Repair', title_fr: 'Tôlier / Carrossier', category_en: 'Automotive / Moto Repair', category_fr: 'Réparation Auto / Moto', gigType: 'local' },
  { title_en: 'Tire Repair (Vulcanizer)', title_fr: 'Vulcanisateur', category_en: 'Automotive / Moto Repair', category_fr: 'Réparation Auto / Moto', gigType: 'local' },

  // --- Digital Gigs: Graphic Design ---
  { title_en: 'Logo Designer', title_fr: 'Designer de Logo', category_en: 'Graphic Design', category_fr: 'Design Graphique', gigType: 'digital' },
  { title_en: 'Flyer / Poster Designer', title_fr: 'Designer de Flyers / Affiches', category_en: 'Graphic Design', category_fr: 'Design Graphique', gigType: 'digital' },
  { title_en: 'Brand Identity Designer', title_fr: 'Designer d\'Identité de Marque', category_en: 'Graphic Design', category_fr: 'Design Graphique', gigType: 'digital' },

  // --- Digital Gigs: Web & App Dev ---
  { title_en: 'Website Developer', title_fr: 'Développeur de Sites Web', category_en: 'Web & App Dev', category_fr: 'Dev Web & App', gigType: 'digital' },
  { title_en: 'Mobile App Developer', title_fr: 'Développeur d\'Applications Mobiles', category_en: 'Web & App Dev', category_fr: 'Dev Web & App', gigType: 'digital' },
  { title_en: 'WordPress Developer', title_fr: 'Développeur WordPress', category_en: 'Web & App Dev', category_fr: 'Dev Web & App', gigType: 'digital' },
  { title_en: 'E-commerce Developer', title_fr: 'Développeur E-commerce', category_en: 'Web & App Dev', category_fr: 'Dev Web & App', gigType: 'digital' },

  // --- Digital Gigs: Writing & Translation ---
  { title_en: 'Content Writer', title_fr: 'Rédacteur de Contenu', category_en: 'Writing & Translation', category_fr: 'Rédaction & Traduction', gigType: 'digital' },
  { title_en: 'French-English Translator', title_fr: 'Traducteur Français-Anglais', category_en: 'Writing & Translation', category_fr: 'Rédaction & Traduction', gigType: 'digital' },
  { title_en: 'Copywriter', title_fr: 'Rédacteur Publicitaire', category_en: 'Writing & Translation', category_fr: 'Rédaction & Traduction', gigType: 'digital' },
  { title_en: 'Resume / CV Writer', title_fr: 'Rédacteur de CV', category_en: 'Writing & Translation', category_fr: 'Rédaction & Traduction', gigType: 'digital' },

  // --- Digital Gigs: Digital Marketing ---
  { title_en: 'Social Media Manager', title_fr: 'Gestionnaire de Réseaux Sociaux', category_en: 'Digital Marketing', category_fr: 'Marketing Digital', gigType: 'digital' },
  { title_en: 'SEO Specialist', title_fr: 'Spécialiste SEO', category_en: 'Digital Marketing', category_fr: 'Marketing Digital', gigType: 'digital' },
  { title_en: 'Facebook Ads Manager', title_fr: 'Gestionnaire de Publicités Facebook', category_en: 'Digital Marketing', category_fr: 'Marketing Digital', gigType: 'digital' },

  // --- Digital Gigs: Video & Audio Editing ---
  { title_en: 'Video Editor', title_fr: 'Monteur Vidéo', category_en: 'Video & Audio Editing', category_fr: 'Montage Vidéo & Audio', gigType: 'digital' },
  { title_en: 'Audio / Podcast Editor', title_fr: 'Monteur Audio / Podcast', category_en: 'Video & Audio Editing', category_fr: 'Montage Vidéo & Audio', gigType: 'digital' },
  { title_en: 'Motion Graphics Designer', title_fr: 'Designer Motion Graphics', category_en: 'Video & Audio Editing', category_fr: 'Montage Vidéo & Audio', gigType: 'digital' },

  // --- Digital Gigs: Virtual Assistance ---
  { title_en: 'Virtual Assistant', title_fr: 'Assistant Virtuel', category_en: 'Virtual Assistance', category_fr: 'Assistance Virtuelle', gigType: 'digital' },
  { title_en: 'Data Entry Clerk', title_fr: 'Agent de Saisie de Données', category_en: 'Virtual Assistance', category_fr: 'Assistance Virtuelle', gigType: 'digital' },
  { title_en: 'Customer Support Agent', title_fr: 'Agent Support Client', category_en: 'Virtual Assistance', category_fr: 'Assistance Virtuelle', gigType: 'digital' },

  // --- Digital Gigs: Business & Legal Consulting ---
  { title_en: 'Business Plan Writer', title_fr: 'Rédacteur de Plan d\'Affaires', category_en: 'Business & Legal Consulting', category_fr: 'Conseil Juridique & Affaires', gigType: 'digital' },
  { title_en: 'Accountant / Bookkeeper', title_fr: 'Comptable', category_en: 'Business & Legal Consulting', category_fr: 'Conseil Juridique & Affaires', gigType: 'digital' },
  { title_en: 'Legal Consultant', title_fr: 'Consultant Juridique', category_en: 'Business & Legal Consulting', category_fr: 'Conseil Juridique & Affaires', gigType: 'digital' },
];
