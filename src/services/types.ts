export type Language = 'en' | 'fr';

export type UserRole = 'individual' | 'business' | 'admin';
export type VerificationLabel = 'not verified' | 'pending' | 'verified' | 'rejected';

export interface SpamMeta {
  _hp?: string;
  _ts?: number;
  _elapsed?: number;
}

export interface UserSummary {
  id: string;
  username?: string;
  companyName?: string;
  profilePic?: string;
  bio?: string;
  skills?: string[];
  hqLocation?: string;
  websiteUrl?: string;
  role?: UserRole;
  isVerified?: boolean;
  verificationLabel?: VerificationLabel;
  isSuspended?: boolean;
  createdAt?: string;
}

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
  password?: string;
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

export interface ServiceGig {
  id: string;
  sellerId: string;
  seller?: UserSummary;
  title_en: string;
  title_fr: string;
  category_en: string;
  category_fr: string;
  description_en: string;
  description_fr: string;
  price: number;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  size: number;
  reviews: string[];
  createdAt: string;
}

export type OrderStatus = 'pending' | 'ongoing' | 'delivered' | 'completed';

export interface Order {
  id: string;
  buyerId: string;
  sellerId: string;
  gigId: string;
  status: OrderStatus;
  isBuyerConfirmed: boolean;
  expectedDeliveryTime: string;
  createdAt: string;
  acceptedAt?: string;
  deliveredAt?: string;
  completedAt?: string;
  updatedAt?: string;
  price?: number;
  buyerName?: string;
  sellerName?: string;
  gigTitleEn?: string;
  gigTitleFr?: string;
  gigMediaUrl?: string;
  gigPrice?: number;
}

export interface Message {
  id: string;
  senderId: string;
  receiverId: string;
  gigId?: string;
  text: string;
  timestamp: string;
  isRead: boolean;
  senderName?: string;
  senderPic?: string;
  receiverName?: string;
  receiverPic?: string;
}

export interface Review {
  id: string;
  orderId?: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment: string;
  isAnonymous: boolean;
  timestamp: string;
  reviewerName?: string;
  reviewerPic?: string;
  isVerifiedClient?: boolean;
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
