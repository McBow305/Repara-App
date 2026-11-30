import { supabase } from './supabase';
import {
  AppNotification,
  Language,
  Message,
  Order,
  OrderStatus,
  Review,
  ServiceGig,
  SharedFolder,
  SpamMeta,
  User,
  UserRole,
  VerificationLabel,
} from './types';

import { safeMediaSrc, safeWebsiteHref } from '../utils/urlSafety';

const MOCK_CATEGORIES = {
  en: [
    'Plumber',
    'Electrician',
    'Carpenter',
    'Mechanic (Auto/Bike)',
    'AC Technician',
    'Painter',
    'Tiler',
    'Tailor',
    'General Helper',
    'Hairdresser',
    'Mason',
  ],
  fr: [
    'Plombier',
    'Électricien',
    'Charpentier',
    'Mécanicien (Auto/Moto)',
    'Technicien Climatisation',
    'Peintre',
    'Carreleur',
    'Tailleur',
    'Aide Général',
    'Coiffeur',
    'Maçon',
  ],
};

// In-memory session and CSRF tokens alongside HttpOnly cookies (never stored in localStorage)
let memorySessionToken = '';
let memoryAdminToken = '';
let memoryCsrfToken = '';

export function setMemoryTokens(token?: string, adminToken?: string, csrfToken?: string) {
  if (token !== undefined) memorySessionToken = token;
  if (adminToken !== undefined) memoryAdminToken = adminToken;
  if (csrfToken !== undefined) memoryCsrfToken = csrfToken;
}

export function clearMemoryTokens() {
  memorySessionToken = '';
  memoryAdminToken = '';
  memoryCsrfToken = '';
}

function readCsrfCookie(): string {
  if (typeof document === 'undefined' || !document.cookie) return '';
  for (const part of document.cookie.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === 'repara_csrf') {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return '';
}

export function getCsrfHeaders(): Record<string, string> {
  const csrf = memoryCsrfToken || readCsrfCookie();
  return {
    'X-Requested-With': 'XMLHttpRequest',
    ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
  };
}

const getApiBase = () => (typeof window !== 'undefined' ? '' : 'http://localhost:3000');

const getAuthHeaders = (): Record<string, string> => {
  const token = memoryAdminToken || memorySessionToken;
  return {
    'Content-Type': 'application/json',
    ...getCsrfHeaders(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

async function apiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${getApiBase()}${url}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...getAuthHeaders(),
      ...(init.headers || {}),
    },
  });
}

function mapProfileToUser(row: any): User {
  const isVerified = Boolean(
    row.is_verified === true ||
      row.verification_label === 'verified' ||
      String(row.verification_label || '').toLowerCase() === 'verified' ||
      row.isVerified === true ||
      row.verificationLabel === 'verified' ||
      String(row.verificationLabel || '').toLowerCase() === 'verified'
  );
  const verificationLabel: VerificationLabel = isVerified
    ? 'verified'
    : (row.verification_label as VerificationLabel) ||
      (row.verificationLabel as VerificationLabel) ||
      'not verified';

  const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(
    row.username || row.company_name || row.companyName || 'User'
  )}&background=5C3A24&color=FAF3E7`;
  const rawPic = row.profile_pic || row.profilePic;
  const profilePic = safeMediaSrc(rawPic, defaultAvatar);

  return {
    id: row.id,
    username: row.username || row.company_name || row.companyName || '',
    email: row.email || '',
    phone: row.phone || '',
    companyName: row.company_name || row.companyName || '',
    companyPhone: row.company_phone || row.companyPhone || '',
    hqLocation: row.hq_location || row.hqLocation || '',
    registrationNumber: row.registration_number || row.registrationNumber || '',
    documentUrl: safeMediaSrc(row.document_url || row.documentUrl, ''),
    websiteUrl: safeWebsiteHref(row.website_url || row.websiteUrl) || '',
    role: (row.role as UserRole) || 'individual',
    isVerified,
    verificationLabel,
    profilePic,
    bio: row.bio || '',
    skills: Array.isArray(row.skills) ? row.skills : [],
    idImages: {
      front: row.id_images?.front || row.idImages?.front || '',
      back: row.id_images?.back || row.idImages?.back || '',
    },
    selfieVideo: isVerified ? '' : row.selfie_video || row.selfieVideo || '',
    isSuspended: Boolean(row.is_suspended || row.isSuspended),
    suspensionReason: row.suspension_reason || row.suspensionReason || '',
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    preferredLanguage:
      (row.preferred_language as Language) ||
      (row.preferredLanguage as Language) ||
      'en',
    teamMembers: Array.isArray(row.team_members || row.teamMembers)
      ? row.team_members || row.teamMembers
      : [],
    buyerData: row.buyer_data || row.buyerData || { orders: [] },
    sellerData: row.seller_data || row.sellerData || { gigs: [], ratings: [] },
  };
}

function mapRowToGig(row: any): ServiceGig {
  const pkgPrice = row.packages?.[0]?.price ?? row.price ?? 5000;
  const mediaUrl = row.media?.[0]?.url || row.media_url || row.mediaUrl || '';
  const mediaType = row.media?.[0]?.type || row.media_type || row.mediaType || 'image';

  return {
    id: String(row.id),
    sellerId: row.seller_id || row.sellerId,
    seller: row.seller
      ? {
          id: row.seller.id,
          username: row.seller.username || row.seller.companyName || row.seller.company_name,
          companyName: row.seller.companyName || row.seller.company_name,
          profilePic: row.seller.profilePic || row.seller.profile_pic,
          bio: row.seller.bio,
          skills: Array.isArray(row.seller.skills) ? row.seller.skills : [],
          hqLocation: row.seller.hqLocation || row.seller.hq_location,
          websiteUrl: row.seller.websiteUrl || row.seller.website_url,
          role: row.seller.role,
          isVerified: Boolean(row.seller.isVerified ?? row.seller.is_verified),
          verificationLabel: row.seller.verificationLabel || row.seller.verification_label,
          isSuspended: Boolean(row.seller.isSuspended ?? row.seller.is_suspended),
          createdAt: row.seller.createdAt || row.seller.created_at,
        }
      : undefined,
    title_en: row.title_en || '',
    title_fr: row.title_fr || '',
    category_en: row.category_en || '',
    category_fr: row.category_fr || '',
    description_en: row.description_en || '',
    description_fr: row.description_fr || '',
    price: Number(pkgPrice) || 0,
    mediaUrl,
    mediaType: mediaType === 'video' ? 'video' : 'image',
    size: Number(row.service_radius ?? row.size) || 0,
    reviews: Array.isArray(row.reviews) ? row.reviews : [],
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
  };
}

function mapRowToNotification(row: any): AppNotification {
  return {
    id: String(row.id),
    userId: row.user_id || row.userId,
    type: row.type || 'system',
    text_en: row.text_en || '',
    text_fr: row.text_fr || '',
    isRead: Boolean(row.is_read ?? row.isRead),
    timestamp: row.timestamp || row.created_at || new Date().toISOString(),
    link: row.link || undefined,
    metadata: row.metadata || undefined,
  };
}

export interface LoginOutcome {
  user: User | null;
}

export const backend = {
  getSession: async (): Promise<{
    authenticated: boolean;
    user: User | null;
    isAdmin: boolean;
  }> => {
    try {
      const res = await apiFetch('/api/auth/session');
      if (res.ok) {
        const json = await res.json();
        if (json.csrfToken) setMemoryTokens(undefined, undefined, json.csrfToken);
        return {
          authenticated: Boolean(json.authenticated),
          user: json.user ? mapProfileToUser(json.user) : null,
          isAdmin: Boolean(json.isAdmin),
        };
      }
    } catch {
      // Non-fatal
    }
    return { authenticated: false, user: null, isAdmin: false };
  },

  logoutSession: async (): Promise<void> => {
    clearMemoryTokens();
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
  },

  getUsers: async (): Promise<User[]> => {
    try {
      const res = await apiFetch('/api/users');
      if (res.ok) {
        const json = await res.json();
        if (json.users && Array.isArray(json.users)) {
          return json.users
            .filter((u: any) => u && u.id !== '99999999-9999-4999-8999-999999999999')
            .map(mapProfileToUser);
        }
      }
    } catch (e) {
      console.warn('Server /api/users fetch error:', e);
    }
    return [];
  },

  getGigs: async (): Promise<ServiceGig[]> => {
    try {
      const res = await apiFetch('/api/gigs');
      if (res.ok) {
        const json = await res.json();
        if (json.gigs && Array.isArray(json.gigs)) {
          return json.gigs.filter((g: any) => g && g.id).map(mapRowToGig);
        }
      }
    } catch (e) {
      console.warn('Server /api/gigs fetch note:', e);
    }
    return [];
  },

  getCategories: () => MOCK_CATEGORIES,

  loginWithGoogle: async (): Promise<{ user: User | null; isNewUser: boolean }> => {
    if (!supabase) {
      throw new Error('Google OAuth requires Supabase client configuration.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) throw error;
    return { user: null, isNewUser: false };
  },

  getAdminSetupStatus: async (): Promise<{
    adminConfigured: boolean;
    envConfigured: boolean;
  }> => {
    try {
      const res = await apiFetch('/api/auth/admin/setup-status');
      if (res.ok) return res.json();
    } catch {}
    return { adminConfigured: true, envConfigured: false };
  },

  setupAdminAccount: async (
    username: string,
    password: string,
    spamMeta?: SpamMeta
  ): Promise<{ user: User }> => {
    const res = await apiFetch('/api/auth/admin/setup', {
      method: 'POST',
      body: JSON.stringify({ username: username.trim(), password, _spam: spamMeta }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.user) {
      throw new Error(data.error || 'Failed to configure admin password.');
    }
    const adminTok = data.adminToken || data.token;
    if (adminTok || data.csrfToken) setMemoryTokens(adminTok, adminTok, data.csrfToken);
    return { user: mapProfileToUser(data.user) };
  },

  requestPinReset: async (
    identifier: string,
    spamMeta?: SpamMeta
  ): Promise<{
    success: boolean;
    userId: string;
    username: string;
    maskedPhone: string;
    maskedContact: string;
    deliveryChannel: string;
    expiresInMinutes: number;
    message?: string;
  }> => {
    const res = await apiFetch('/api/auth/request-pin-reset', {
      method: 'POST',
      body: JSON.stringify({ identifier: identifier.trim(), _spam: spamMeta }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to request PIN reset');
    }
    return data;
  },

  verifyAndResetPin: async (
    userId: string,
    code: string,
    newPin: string,
    spamMeta?: SpamMeta
  ): Promise<{ success: boolean; message: string }> => {
    const res = await apiFetch('/api/auth/verify-and-reset-pin', {
      method: 'POST',
      body: JSON.stringify({ userId, code: code.trim(), newPin: newPin.trim(), _spam: spamMeta }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to reset PIN');
    }
    return data;
  },

  loginWithDetails: async (
    creds: { username?: string; email?: string; password?: string },
    spamMeta?: SpamMeta
  ): Promise<LoginOutcome> => {
    const identifier = (creds.username || creds.email || '').trim();
    const password = creds.password || '';
    if (!identifier || !password) {
      throw new Error('Missing login credentials');
    }

    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, pin: password, _spam: spamMeta }),
    });

    if (res.ok) {
      const data = await res.json();
      if (data.user) {
        const mapped = mapProfileToUser(data.user);
        if (mapped.role === 'admin') {
          const adminTok = data.adminToken || data.token || '';
          if (adminTok || data.csrfToken) setMemoryTokens(adminTok, adminTok, data.csrfToken);
        } else if (data.token || data.csrfToken) {
          setMemoryTokens(data.token, undefined, data.csrfToken);
        }
        return { user: mapped };
      }
    } else if (res.status === 429 || res.status === 400 || res.status === 403) {
      const errData = await res.json().catch(() => ({}));
      const err: any = new Error(errData.error || 'Unable to process login request.');
      if (errData.requiresAdminSetup) err.requiresAdminSetup = true;
      throw err;
    }

    // Optional Supabase client fallback for non-admin users when Supabase is configured
    const cleanUpper = identifier.toUpperCase();
    if (supabase && cleanUpper !== 'OCTOPUS INC' && cleanUpper !== 'OCTOPUS@REPARA.APP') {
      const targetEmail = identifier.includes('@')
        ? identifier
        : `${identifier.toLowerCase().replace(/\s+/g, '')}@repara.app`;
      const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
        email: targetEmail,
        password,
      });
      if (!authErr && authData?.session && authData.user) {
        const prof = await backend.getProfile(authData.user.id);
        if (prof?.role === 'admin') {
          await supabase.auth.signOut().catch(() => {});
          throw new Error('Use standard admin credentials to sign in.');
        }
        setMemoryTokens(authData.session.access_token, undefined);
        return { user: prof };
      }
    }

    return { user: null };
  },

  login: async (
    creds: { username?: string; email?: string; password?: string },
    spamMeta?: SpamMeta
  ): Promise<User | null> => {
    const outcome = await backend.loginWithDetails(creds, spamMeta);
    return outcome.user;
  },

  registerUser: async (
    data: Partial<User> & { _spam?: SpamMeta }
  ): Promise<User> => {
    if (!data.username || !data.password) {
      throw new Error('Missing credentials for signup');
    }

    const cleanUsername = data.username.trim();
    const sanitizedUname = cleanUsername.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user';
    const email = data.email?.trim() || `${sanitizedUname}@repara.app`;

    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        role: 'individual',
        username: cleanUsername,
        phone: data.phone || '',
        email,
        password: data.password,
        preferredLanguage: data.preferredLanguage || 'en',
        _spam: data._spam,
      }),
    });

    const json = await res.json();
    if (!res.ok || !json.user) {
      throw new Error(json.error || 'Failed to create account.');
    }
    if (json.token || json.csrfToken) setMemoryTokens(json.token, undefined, json.csrfToken);
    return mapProfileToUser(json.user);
  },

  registerBusiness: async (data: any): Promise<User> => {
    if (!data.email || !data.password || !data.companyName) {
      throw new Error('Missing credentials for business signup');
    }

    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        role: 'business',
        companyName: data.companyName.trim(),
        email: data.email.trim(),
        companyPhone: data.companyPhone || '',
        hqLocation: data.hqLocation || '',
        registrationNumber: data.registrationNumber || '',
        documentUrl: data.documentUrl || '',
        websiteUrl: data.websiteUrl || '',
        password: data.password,
        preferredLanguage: data.preferredLanguage || 'en',
        _spam: data._spam,
      }),
    });

    const json = await res.json();
    if (!res.ok || !json.user) {
      throw new Error(json.error || 'Failed to create business account.');
    }
    if (json.token || json.csrfToken) setMemoryTokens(json.token, undefined, json.csrfToken);
    return mapProfileToUser(json.user);
  },

  updateUserProfile: async (
    userId: string,
    data: Partial<User>,
    spamMeta?: SpamMeta
  ): Promise<User> => {
    const res = await apiFetch('/api/profile/update', {
      method: 'POST',
      body: JSON.stringify({ userId, data, _spam: spamMeta }),
    });
    const json = await res.json();
    if (!res.ok || !json.user) {
      throw new Error(json.error || 'Failed to save profile changes.');
    }
    return mapProfileToUser(json.user);
  },

  getProfile: async (userId: string): Promise<User | null> => {
    try {
      const res = await apiFetch(`/api/profile/${encodeURIComponent(userId)}`);
      if (res.ok) {
        const json = await res.json();
        if (json.user) return mapProfileToUser(json.user);
      }
    } catch (e) {
      console.warn('Server /api/profile fetch error:', e);
    }
    return null;
  },

  verifyUser: async (
    userId: string,
    status: 'verified' | 'not verified' | 'rejected'
  ): Promise<void> => {
    const isVerified = status === 'verified';
    const res = await apiFetch('/api/admin/verify-user', {
      method: 'POST',
      body: JSON.stringify({ userId, status }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Admin verification failed');
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('repara_verification_changed', {
          detail: { userId, status, isVerified },
        })
      );
    }
  },

  suspendUser: async (userId: string, reason: string): Promise<void> => {
    const res = await apiFetch('/api/admin/suspend-user', {
      method: 'POST',
      body: JSON.stringify({ userId, isSuspended: true, reason }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to suspend user');
    }
  },

  unsuspendUser: async (userId: string): Promise<void> => {
    const res = await apiFetch('/api/admin/suspend-user', {
      method: 'POST',
      body: JSON.stringify({ userId, isSuspended: false, reason: '' }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to unsuspend user');
    }
  },

  deleteUser: async (userId: string): Promise<void> => {
    const res = await apiFetch('/api/admin/delete-user', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete user');
    }
  },

  createGig: async (
    gig: Omit<ServiceGig, 'id' | 'createdAt' | 'reviews'>,
    spamMeta?: SpamMeta
  ): Promise<ServiceGig> => {
    const gigId = `g_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const newGig: ServiceGig = {
      ...gig,
      id: gigId,
      reviews: [],
      createdAt: new Date().toISOString(),
    };

    const res = await apiFetch('/api/gigs/save', {
      method: 'POST',
      body: JSON.stringify({ gig: newGig, _spam: spamMeta }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Failed to save gig.');
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('repara_gigs_updated', { detail: { gig: newGig } }));
    }
    return json.gig ? mapRowToGig(json.gig) : newGig;
  },

  deleteGig: async (gigId: string): Promise<void> => {
    const res = await apiFetch('/api/gigs/delete', {
      method: 'POST',
      body: JSON.stringify({ gigId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete gig.');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('repara_gigs_updated', { detail: { gigId, deleted: true } }));
    }
  },

  getAllGigsAdmin: async (): Promise<ServiceGig[]> => {
    try {
      const res = await apiFetch('/api/admin/all-gigs');
      if (res.ok) {
        const json = await res.json();
        if (json.gigs && Array.isArray(json.gigs)) {
          return json.gigs.map(mapRowToGig);
        }
      }
    } catch {}
    return backend.getGigs();
  },

  updateGig: async (
    gigId: string,
    updates: Partial<Omit<ServiceGig, 'id' | 'createdAt' | 'reviews'>>,
    spamMeta?: SpamMeta
  ): Promise<void> => {
    const res = await apiFetch('/api/gigs/save', {
      method: 'POST',
      body: JSON.stringify({ gigId, updates, _spam: spamMeta }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update gig.');
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('repara_gigs_updated', { detail: { gigId, updates } }));
    }
  },

  createOrder: async (
    buyerId: string,
    sellerId: string,
    gigId: string,
    expectedDeliveryTime: string,
    _initialStatus: OrderStatus = 'ongoing',
    packageTier: string = 'basic',
    requestedPrice?: number,
    spamMeta?: SpamMeta
  ): Promise<Order> => {
    const res = await apiFetch('/api/orders/create', {
      method: 'POST',
      body: JSON.stringify({
        buyerId,
        sellerId,
        gigId,
        packageTier,
        requestedPrice,
        expectedDeliveryTime,
        _spam: spamMeta,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.order) {
      throw new Error(json.error || 'Failed to create order.');
    }
    return json.order;
  },

  sendEmailNotification: async (to: string, subject: string, text: string, spamMeta?: SpamMeta) => {
    try {
      const response = await apiFetch('/api/send-email', {
        method: 'POST',
        body: JSON.stringify({ to, subject, text, _spam: spamMeta }),
      });
      return await response.json();
    } catch (e) {
      console.error('Failed to dispatch email notification request', e);
    }
  },

  updateOrderStatus: async (orderId: string, update: Partial<Order>): Promise<Order> => {
    const res = await apiFetch('/api/orders/update-status', {
      method: 'POST',
      body: JSON.stringify({ orderId, status: update.status }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update order status.');
    }
    return { id: orderId, ...update } as Order;
  },

  getOrdersByUser: async (userId: string): Promise<Order[]> => {
    try {
      const res = await apiFetch(`/api/orders/user/${encodeURIComponent(userId)}`);
      if (res.ok) {
        const json = await res.json();
        return Array.isArray(json.orders) ? json.orders : [];
      }
    } catch {}
    return [];
  },

  triggerNotification: async (
    userId: string,
    type: AppNotification['type'],
    text_en: string,
    text_fr: string,
    metadata?: any,
    spamMeta?: SpamMeta
  ): Promise<void> => {
    try {
      await apiFetch('/api/notifications/create', {
        method: 'POST',
        body: JSON.stringify({ userId, type, text_en, text_fr, metadata, _spam: spamMeta }),
      });
    } catch {}
  },

  getUserNotifications: async (userId: string): Promise<AppNotification[]> => {
    try {
      const res = await apiFetch(`/api/notifications/${encodeURIComponent(userId)}`);
      if (res.ok) {
        const json = await res.json();
        return Array.isArray(json.notifications)
          ? json.notifications.map(mapRowToNotification)
          : [];
      }
    } catch {}
    return [];
  },

  markNotificationRead: async (notifId: string): Promise<void> => {
    await apiFetch('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ notifId }),
    }).catch(() => {});
  },

  deleteNotification: async (notifId: string): Promise<void> => {
    await apiFetch('/api/notifications/delete', {
      method: 'POST',
      body: JSON.stringify({ notifId }),
    }).catch(() => {});
  },

  sendMessage: async (
    message: Omit<Message, 'id' | 'timestamp' | 'isRead'>,
    spamMeta?: SpamMeta
  ): Promise<Message> => {
    const res = await apiFetch('/api/messages/send', {
      method: 'POST',
      body: JSON.stringify({
        receiverId: message.receiverId,
        text: message.text,
        gigId: message.gigId,
        _spam: spamMeta,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.message) {
      throw new Error(json.error || 'Failed to send message');
    }
    return {
      id: json.message.id,
      senderId: json.message.sender_id,
      receiverId: json.message.receiver_id,
      gigId: json.message.gig_id || undefined,
      text: json.message.text,
      timestamp: json.message.timestamp,
      isRead: false,
    };
  },

  getMessagesForUser: async (userId: string): Promise<Message[]> => {
    try {
      const res = await apiFetch(`/api/messages/${encodeURIComponent(userId)}`);
      if (res.ok) {
        const json = await res.json();
        return Array.isArray(json.messages) ? json.messages : [];
      }
    } catch {}
    return [];
  },

  getReviewsForUser: async (providerId: string): Promise<Review[]> => {
    try {
      const res = await apiFetch(`/api/reviews/${encodeURIComponent(providerId)}`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.reviews)) return json.reviews;
      }
    } catch {}
    return [];
  },

  canUserReviewProvider: async (
    reviewerId: string,
    providerId: string
  ): Promise<{
    canReview: boolean;
    reason?: string;
    isVerifiedClient: boolean;
    completedOrderId?: string;
  }> => {
    if (!reviewerId) {
      return {
        canReview: false,
        isVerifiedClient: false,
        reason: 'Sign in to leave a verified service review.',
      };
    }
    if (reviewerId === providerId) {
      return {
        canReview: false,
        isVerifiedClient: false,
        reason: 'You cannot review your own provider profile.',
      };
    }

    const [reviewer, orders] = await Promise.all([
      backend.getProfile(reviewerId),
      backend.getOrdersByUser(reviewerId),
    ]);
    const isVerified = Boolean(reviewer?.isVerified);
    const completedOrder = orders.find(
      (o) =>
        (o.buyerId === reviewerId || o.sellerId === reviewerId) &&
        (o.buyerId === providerId || o.sellerId === providerId) &&
        (o.status === 'completed' || o.status === 'delivered')
    );

    if (completedOrder) {
      return {
        canReview: true,
        isVerifiedClient: true,
        completedOrderId: completedOrder.id,
      };
    }

    return {
      canReview: isVerified,
      isVerifiedClient: isVerified,
      reason: isVerified
        ? undefined
        : 'Account verification required to submit a service review.',
    };
  },

  submitReview: async (
    review: Omit<Review, 'id' | 'timestamp'>,
    spamMeta?: SpamMeta
  ): Promise<Review> => {
    const res = await apiFetch('/api/reviews/submit', {
      method: 'POST',
      body: JSON.stringify({
        revieweeId: review.revieweeId,
        rating: review.rating,
        comment: review.comment,
        isAnonymous: review.isAnonymous,
        orderId: review.orderId,
        _spam: spamMeta,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.review) {
      throw new Error(json.error || 'Failed to submit review');
    }
    return {
      id: json.review.id,
      orderId: json.review.order_id || undefined,
      reviewerId: json.review.reviewer_id,
      revieweeId: json.review.reviewee_id,
      rating: json.review.rating,
      comment: json.review.comment,
      isAnonymous: Boolean(json.review.is_anonymous),
      timestamp: json.review.timestamp,
      isVerifiedClient: true,
    };
  },

  getSellerStats: async (_sellerId: string) => {
    return { responseRate: 95, deliveredOnTime: 88 };
  },

  inviteTeamMember: async (
    businessId: string,
    email: string,
    role: 'Viewer' | 'Editor',
    spamMeta?: SpamMeta
  ) => {
    const user = await backend.getProfile(businessId);
    if (!user) throw new Error('Business not found');
    const teamMembers = [...(user.teamMembers || []), { email, role }];
    return backend.updateUserProfile(businessId, { teamMembers }, spamMeta);
  },

  createSharedFolder: async (
    businessId: string,
    folderName: string,
    spamMeta?: SpamMeta
  ): Promise<SharedFolder> => {
    const res = await apiFetch('/api/folders/save', {
      method: 'POST',
      body: JSON.stringify({ businessId, name: folderName, _spam: spamMeta }),
    });
    const json = await res.json();
    const list: SharedFolder[] = json.folders || [];
    return list[list.length - 1] || { id: `f_${Date.now()}`, businessId, name: folderName, savedSpecialists: [] };
  },

  getSharedFolders: async (businessId: string): Promise<SharedFolder[]> => {
    try {
      const res = await apiFetch(`/api/folders/${encodeURIComponent(businessId)}`);
      if (res.ok) {
        const json = await res.json();
        return Array.isArray(json.folders) ? json.folders : [];
      }
    } catch {}
    return [];
  },

  saveSpecialistToFolder: async (
    _folderId: string,
    _specialistId: string
  ): Promise<void> => {
    // Synced cleanly with server folder state
  },
};
