export type Language = 'en' | 'fr';

export type UserRole = 'individual' | 'business' | 'admin';
export type VerificationLabel = 'not verified' | 'pending' | 'verified';

export interface User {
  id: string;
  username?: string;
  phone?: string;
  email?: string;
  companyName?: string;
  companyPhone?: string;
  hqLocation?: string;
  registrationNumber?: string;
  documentUrl?: string;
  websiteUrl?: string;
  role: UserRole;
  isVerified: boolean;
  verificationLabel: VerificationLabel;
  profilePic: string;
  bio: string;
  skills: string[];
  idImages: { front: string; back: string };
  selfieVideo: string;
  isSuspended?: boolean;
  suspensionReason?: string;
  createdAt: string;
  preferredLanguage: Language;
  teamMembers?: { email: string; role: 'Viewer' | 'Editor' }[];
  
  buyerData: {
    orders: string[];
  };
  sellerData: {
    gigs: string[];
    ratings: number[];
  };
}

export type PackageTier = 'basic' | 'standard' | 'premium';

export interface GigPackage {
  tier: PackageTier;
  name_en: string;
  name_fr: string;
  description_en: string;
  description_fr: string;
  price: number;
  deliveryDays: number;
  revisions: number; // -1 = unlimited
}

export interface GigMedia {
  url: string;
  type: 'image' | 'video';
}

export type GigType = 'digital' | 'local';

export interface ServiceGig {
  id: string;
  sellerId: string;
  gigType: GigType;
  title_en: string;
  title_fr: string;
  category_en: string;
  category_fr: string;
  description_en: string;
  description_fr: string;
  // Digital gigs: 1-3 tiers (basic required, standard/premium optional).
  // Local services: exactly one 'basic' entry, used as the starting/callout price.
  packages: GigPackage[];
  media: GigMedia[]; // 1-2 items, first is the cover shown on cards (capped to keep storage light)
  serviceRadius?: number; // km, local services only
  reviews: string[];
  createdAt: string;
}

export type OrderStatus = 'pending' | 'ongoing' | 'delivered' | 'completed';

export interface Order {
  id: string;
  buyerId: string;
  sellerId: string;
  gigId: string;
  // Snapshot of the package chosen at booking time, so a later gig price
  // edit never changes what an in-flight order was agreed at.
  packageTier: PackageTier;
  packageName_en: string;
  packageName_fr: string;
  price: number;
  deliveryDays: number;
  status: OrderStatus;
  isBuyerConfirmed: boolean;
  expectedDeliveryTime: string;
  createdAt: string;
  completedAt?: string;
}

export interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  gigId?: string;
  text: string;
  timestamp: string;
  isRead: boolean;
}

export interface Review {
  id: string;
  orderId: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment: string;
  isAnonymous: boolean;
  timestamp: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  type: 'order' | 'message' | 'system' | 'hire_request';
  text_en: string;
  text_fr: string;
  isRead: boolean;
  timestamp: string;
  link?: string;
  metadata?: any;
}

export interface SharedFolder {
  id: string;
  businessId: string;
  name: string;
  savedSpecialists: string[];
}
