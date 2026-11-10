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
  User,
  UserRole,
  VerificationLabel,
} from './types';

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

function mapProfileToUser(row: any): User {
  let isVerified = Boolean(
    row.is_verified === true || 
    row.verification_label === 'verified' || 
    String(row.verification_label).toLowerCase() === 'verified' ||
    row.isVerified === true ||
    row.verificationLabel === 'verified' ||
    String(row.verificationLabel).toLowerCase() === 'verified'
  );
  let verificationLabel: VerificationLabel = isVerified 
    ? 'verified' 
    : (row.verification_label as VerificationLabel) || (row.verificationLabel as VerificationLabel) || 'not verified';

  if (typeof window !== 'undefined' && row?.id) {
    try {
      const localOverride = localStorage.getItem(`repara_verification_${row.id}`);
      if (isVerified) {
        // Backend truth is verified: guarantee localStorage reflects verified and clears old pending
        localStorage.setItem(`repara_verification_${row.id}`, 'verified');
      } else if (localOverride === 'verified') {
        // Local immediate override before network sync
        isVerified = true;
        verificationLabel = 'verified';
      } else if (localOverride === 'rejected' && !isVerified) {
        isVerified = false;
        verificationLabel = 'rejected';
      } else if (localOverride === 'pending' && !isVerified && verificationLabel !== 'verified') {
        isVerified = false;
        verificationLabel = 'pending';
      }
    } catch {
      // ignore
    }
  }

  const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(row.username || row.company_name || row.companyName || 'User')}&background=5C3A24&color=FAF3E7`;
  const rawPic = row.profile_pic || row.profilePic;
  const profilePic = (rawPic && typeof rawPic === 'string' && rawPic.trim().length > 0)
    ? rawPic.trim()
    : defaultAvatar;

  return {
    id: row.id,
    username: row.username || row.company_name || row.companyName || '',
    email: row.email || '',
    phone: row.phone || '',
    companyName: row.company_name || row.companyName || '',
    companyPhone: row.company_phone || row.companyPhone || '',
    hqLocation: row.hq_location || row.hqLocation || '',
    registrationNumber: row.registration_number || row.registrationNumber || '',
    documentUrl: row.document_url || row.documentUrl || '',
    websiteUrl: row.website_url || row.websiteUrl || '',
    role: (row.role as UserRole) || 'individual',
    isVerified: isVerified,
    verificationLabel: verificationLabel,
    profilePic: profilePic,
    bio: row.bio || '',
    skills: Array.isArray(row.skills) ? row.skills : [],
    idImages: {
      front: row.id_images?.front || row.idImages?.front || '',
      back: row.id_images?.back || row.idImages?.back || '',
    },
    selfieVideo: isVerified ? '' : (row.selfie_video || row.selfieVideo || ''),
    isSuspended: Boolean(row.is_suspended || row.isSuspended),
    suspensionReason: row.suspension_reason || row.suspensionReason || '',
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
    preferredLanguage: (row.preferred_language as Language) || (row.preferredLanguage as Language) || 'en',
    teamMembers: row.team_members || [],
    buyerData: row.buyer_data || { orders: [] },
    sellerData: row.seller_data || { gigs: [], ratings: [] },
  };
}

function mapRowToGig(row: any): ServiceGig {
  const pkgPrice = row.packages?.[0]?.price ?? (row.price ?? 5000);
  const mediaUrl = row.media?.[0]?.url || row.media_url || '';
  const mediaType = row.media?.[0]?.type || row.media_type || 'image';

  return {
    id: String(row.id),
    sellerId: row.seller_id,
    title_en: row.title_en || '',
    title_fr: row.title_fr || '',
    category_en: row.category_en || '',
    category_fr: row.category_fr || '',
    description_en: row.description_en || '',
    description_fr: row.description_fr || '',
    price: Number(pkgPrice) || 0,
    mediaUrl: mediaUrl,
    mediaType: mediaType === 'video' ? 'video' : 'image',
    size: Number(row.service_radius) || 0,
    reviews: Array.isArray(row.reviews) ? row.reviews : [],
    createdAt: row.created_at || new Date().toISOString(),
  };
}

function mapRowToOrder(row: any): Order {
  return {
    id: String(row.id),
    buyerId: row.buyer_id,
    sellerId: row.seller_id,
    gigId: String(row.gig_id),
    status: (row.status as OrderStatus) || 'ongoing',
    isBuyerConfirmed: Boolean(row.is_buyer_confirmed),
    expectedDeliveryTime: row.expected_delivery_time || '',
    createdAt: row.created_at || new Date().toISOString(),
    completedAt: row.completed_at || undefined,
  };
}

function mapRowToMessage(row: any): Message {
  return {
    id: String(row.id),
    senderId: row.sender_id,
    receiverId: row.receiver_id,
    gigId: row.gig_id ? String(row.gig_id) : undefined,
    text: row.text || '',
    timestamp: row.timestamp || row.created_at || new Date().toISOString(),
    isRead: Boolean(row.is_read),
  };
}

function mapRowToNotification(row: any): AppNotification {
  return {
    id: String(row.id),
    userId: row.user_id,
    type: row.type || 'system',
    text_en: row.text_en || '',
    text_fr: row.text_fr || '',
    isRead: Boolean(row.is_read),
    timestamp: row.timestamp || row.created_at || new Date().toISOString(),
  };
}

const getApiBase = () =>
  typeof window !== 'undefined' ? '' : 'http://localhost:3000';

const getAuthHeaders = (): Record<string, string> => {
  const token = typeof window !== 'undefined'
    ? (localStorage.getItem('repara_admin_token') || localStorage.getItem('repara_session_token') || '')
    : '';
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
};

const DEMO_USER_IDS = [
  'a1111111-1111-4111-8111-111111111101',
  'a2222222-2222-4222-8222-222222222202',
  'a3333333-3333-4333-8333-333333333303',
  'a4444444-4444-4444-8444-444444444404',
  'a5555555-5555-4555-8555-555555555505',
  'a6666666-6666-4666-8666-666666666606',
  'a7777777-7777-4777-8777-777777777707',
  'a8888888-8888-4888-8888-888888888808',
  'a9999999-9999-4999-8999-999999999909',
  'b1010101-1010-4010-8010-101010101010',
  '99999999-9999-4999-8999-999999999999',
  'f107d958-330b-4082-8272-03c81817f2d5'
];

const DEMO_GIG_IDS = [
  'seed_gig_plumber',
  'seed_gig_electrician',
  'seed_gig_ac_tech',
  'seed_gig_painter_nw',
  'seed_gig_carpenter_west',
  'seed_gig_welder_sw',
  'seed_gig_generator_north',
  'seed_gig_solar_fn',
  'seed_gig_plumber_south',
  'seed_gig_electrician_east'
];

const DEFAULT_ARTISANS: User[] = [];
const DEFAULT_GIGS: ServiceGig[] = [];
const DEFAULT_SEED_REVIEWS: Record<string, Review[]> = {};

const customReviewsStore: Review[] = [];

export const backend = {
  getUsers: async (): Promise<User[]> => {
    // 1. Try server API endpoint first (provides consolidated profile data with server-persisted verification overrides)
    try {
      const res = await fetch(`${getApiBase()}/api/users`);
      if (res.ok) {
        const json = await res.json();
        if (json.users && Array.isArray(json.users)) {
          return json.users
            .filter((u: any) => u && u.id !== '99999999-9999-4999-8999-999999999999')
            .map(mapProfileToUser);
        }
      }
    } catch (e) {
      console.warn('Server /api/users fetch error, trying direct Supabase:', e);
    }

    // 2. Direct Supabase client query fallback
    try {
      const { data, error } = await supabase.from('profiles').select('*');
      if (!error && data && data.length > 0) {
        return data
          .filter((u: any) => u && u.id !== '99999999-9999-4999-8999-999999999999')
          .map(mapProfileToUser);
      }
    } catch (e) {
      console.warn('Direct profiles fetch error:', e);
    }

    return [];
  },

  getGigs: async (): Promise<ServiceGig[]> => {
    // 1. Try server endpoint first (has persistent store + Supabase merged)
    try {
      const res = await fetch(`${getApiBase()}/api/gigs`);
      if (res.ok) {
        const json = await res.json();
        if (json.gigs && Array.isArray(json.gigs)) {
          return json.gigs
            .filter((g: any) => g && g.id)
            .map(mapRowToGig);
        }
      }
    } catch (e) {
      console.warn('Server /api/gigs fetch note:', e);
    }

    // 2. Direct Supabase client fallback
    try {
      const { data, error } = await supabase.from('gigs').select('*');
      if (error) {
        console.warn('Supabase getGigs error:', error.message || error);
        return [];
      }
      if (data && data.length > 0) {
        return data
          .filter((g: any) => g && g.id)
          .map(mapRowToGig);
      }
      return [];
    } catch (e) {
      console.warn('Failed to get gigs from Supabase:', e);
      return [];
    }
  },

  getCategories: () => MOCK_CATEGORIES,

  loginWithGoogle: async (): Promise<{ user: User | null; isNewUser: boolean }> => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) throw error;
    return { user: null, isNewUser: false };
  },

  requestPinReset: async (identifier: string): Promise<{
    success: boolean;
    userId: string;
    username: string;
    phone: string;
    maskedPhone: string;
    code: string;
    message?: string;
  }> => {
    try {
      const res = await fetch(`${getApiBase()}/api/auth/request-pin-reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to request PIN reset');
      }
      return data;
    } catch (err: any) {
      console.error('requestPinReset error:', err);
      throw new Error(err.message || 'Failed to request PIN reset code');
    }
  },

  verifyAndResetPin: async (
    userId: string,
    code: string,
    newPin: string
  ): Promise<{
    success: boolean;
    message: string;
  }> => {
    try {
      const res = await fetch(`${getApiBase()}/api/auth/verify-and-reset-pin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, code: code.trim(), newPin: newPin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to reset PIN');
      }
      return data;
    } catch (err: any) {
      console.error('verifyAndResetPin error:', err);
      throw new Error(err.message || 'Failed to verify and reset PIN');
    }
  },

  requestPasswordResetSms: async (
    username: string,
    email: string,
    phone: string
  ): Promise<boolean> => {
    try {
      const target = (username || email || phone || '').trim();
      const res = await fetch(`${getApiBase()}/api/auth/request-pin-reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: target }),
      });
      return res.ok;
    } catch (err: any) {
      console.error(err);
      return false;
    }
  },

  login: async (creds: {
    username?: string;
    email?: string;
    password?: string;
  }): Promise<User | null> => {
    const inputUser = creds.username?.trim();
    const inputEmail = creds.email?.trim();
    const password = creds.password || '';

    if (!password) {
      throw new Error('Missing password credentials');
    }

    // Special admin authentication for OCTOPUS INC - requires valid PIN/password verification
    if (inputUser?.toUpperCase() === 'OCTOPUS INC') {
      try {
        const pinRes = await fetch(`${getApiBase()}/api/auth/verify-pin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: 'OCTOPUS INC',
            pin: password,
          }),
        });
        if (pinRes.ok) {
          const pinData = await pinRes.json();
          if (pinData.success && pinData.user) {
            if (typeof window !== 'undefined') {
              if (pinData.token) localStorage.setItem('repara_session_token', pinData.token);
              if (pinData.adminToken) localStorage.setItem('repara_admin_token', pinData.adminToken);
            }
            return mapProfileToUser(pinData.user);
          }
        }
      } catch (err) {
        console.warn('Admin PIN verification warning:', err);
      }
      return null;
    }

    let targetEmail = inputEmail;

    // If username was provided, resolve email via username_index
    if (!targetEmail && inputUser) {
      const uLower = inputUser.toLowerCase();
      const { data: idxRow } = await supabase
        .from('username_index')
        .select('email')
        .eq('id', uLower)
        .maybeSingle();

      if (idxRow?.email) {
        targetEmail = idxRow.email;
      } else if (inputUser.includes('@')) {
        targetEmail = inputUser;
      } else {
        targetEmail = `${uLower.replace(/\s+/g, '')}@repara.app`;
      }
    }

    if (!targetEmail || !password) {
      throw new Error('Missing credentials');
    }

    const { data: authData, error: authError } =
      await supabase.auth.signInWithPassword({
        email: targetEmail,
        password: password,
      });

    if (authError || !authData.user) {
      // Check server-side verified PIN store with scrypt password hash verification
      try {
        const pinRes = await fetch(`${getApiBase()}/api/auth/verify-pin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: inputUser || inputEmail || targetEmail,
            pin: password,
          }),
        });
        if (pinRes.ok) {
          const pinData = await pinRes.json();
          if (pinData.success && pinData.user) {
            if (typeof window !== 'undefined') {
              if (pinData.token) localStorage.setItem('repara_session_token', pinData.token);
              if (pinData.adminToken) localStorage.setItem('repara_admin_token', pinData.adminToken);
            }
            return mapProfileToUser(pinData.user);
          }
        }
      } catch (err) {
        console.warn('PIN fallback verification notice:', err);
      }

      return null;
    }

    // Query profile for authenticated user
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (userProfile) {
      return mapProfileToUser(userProfile);
    }

    // If profile row doesn't exist yet, insert one
    const newProfileData = {
      id: authData.user.id,
      username:
        inputUser ||
        authData.user.user_metadata?.username ||
        targetEmail.split('@')[0],
      role: (authData.user.user_metadata?.role as UserRole) || 'individual',
      is_verified: false,
      verification_label: 'not verified',
      profile_pic: `https://i.pravatar.cc/150?u=${authData.user.id}`,
      bio: '',
      skills: [],
      is_suspended: false,
      preferred_language: 'en',
      company_name: '',
      hq_location: '',
      website_url: '',
      buyer_data: { orders: [] },
      seller_data: { gigs: [], ratings: [] },
    };

    await supabase.from('profiles').insert(newProfileData);
    return mapProfileToUser(newProfileData);
  },

  registerUser: async (data: Partial<User>): Promise<User> => {
    if (!data.username || !data.password) {
      throw new Error('Missing credentials for signup');
    }

    const cleanUsername = data.username.trim();
    const uLower = cleanUsername.toLowerCase();

    // 1. Check if username already exists in username_index or profiles
    try {
      const { data: existingUser } = await supabase
        .from('username_index')
        .select('id')
        .eq('id', uLower)
        .maybeSingle();

      if (existingUser) {
        throw new Error(`The username "${cleanUsername}" is already taken. Please choose another.`);
      }
    } catch (e: any) {
      if (e.message?.includes('already taken')) throw e;
    }

    const sanitizedUname = cleanUsername.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user';
    const email = data.email || `${sanitizedUname}@repara.app`;

    const { data: authRes, error: authErr } = await supabase.auth.signUp({
      email,
      password: data.password,
      options: {
        data: {
          username: cleanUsername,
          role: 'individual',
          phone: data.phone || '',
        },
      },
    });

    if (authErr) {
      if (authErr.message?.toLowerCase().includes('database error saving new user')) {
        throw new Error(
          'Supabase database trigger notice: Please run the updated SQL fix in your Supabase SQL Editor.'
        );
      }
      throw authErr;
    }

    const uid = authRes.user?.id;
    if (!uid) {
      throw new Error('Failed to create account.');
    }

    // Index username for easy login
    try {
      await supabase.from('username_index').upsert({
        id: uLower,
        email: email,
        uid: uid,
      });
    } catch (e) {
      console.warn('username_index upsert notice:', e);
    }

    const newProfile = {
      id: uid,
      username: cleanUsername,
      role: 'individual',
      is_verified: false,
      verification_label: 'not verified',
      profile_pic:
        data.profilePic ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanUsername)}&background=5C3A24&color=FAF3E7`,
      bio: data.bio || '',
      skills: Array.isArray(data.skills) ? data.skills : [],
      is_suspended: false,
      preferred_language: data.preferredLanguage || 'en',
      company_name: '',
      hq_location: '',
      website_url: '',
      buyer_data: { orders: [] },
      seller_data: { gigs: [], ratings: [] },
    };

    try {
      await supabase.from('profiles').upsert(newProfile);
    } catch (e) {
      console.warn('profiles direct upsert notice:', e);
    }

    // Also persist through server API
    try {
      await fetch(`${getApiBase()}/api/profile/update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: uid,
          data: {
            username: cleanUsername,
            email,
            phone: data.phone || '',
            password: data.password || '',
            profilePic: newProfile.profile_pic,
            role: 'individual',
            isVerified: false,
            verificationLabel: 'not verified',
            skills: Array.isArray(data.skills) ? data.skills : [],
            bio: data.bio || '',
          },
        }),
      });
    } catch (e) {
      // Non-fatal
    }

    return mapProfileToUser({ ...newProfile, email, phone: data.phone || '' });
  },

  registerBusiness: async (data: any): Promise<User> => {
    if (!data.email || !data.password || !data.companyName) {
      throw new Error('Missing credentials for business signup');
    }

    const cleanBizName = data.companyName.trim();
    const bLower = cleanBizName.toLowerCase();

    // Check if business name already exists
    try {
      const { data: existingBiz } = await supabase
        .from('username_index')
        .select('id')
        .eq('id', bLower)
        .maybeSingle();

      if (existingBiz) {
        throw new Error(`The company name "${cleanBizName}" is already registered.`);
      }
    } catch (e: any) {
      if (e.message?.includes('already registered')) throw e;
    }

    const { data: authRes, error: authErr } = await supabase.auth.signUp({
      email: data.email,
      password: data.password,
      options: {
        data: {
          username: cleanBizName,
          companyName: cleanBizName,
          role: 'business',
          phone: data.companyPhone || '',
        },
      },
    });

    if (authErr) {
      if (authErr.message?.toLowerCase().includes('database error saving new user')) {
        throw new Error(
          'Supabase database trigger notice: Please run the updated SQL fix in your Supabase SQL Editor.'
        );
      }
      throw authErr;
    }

    const uid = authRes.user?.id;
    if (!uid) {
      throw new Error('Failed to create business account.');
    }

    try {
      await supabase.from('username_index').upsert({
        id: bLower,
        email: data.email,
        uid: uid,
      });
    } catch (e) {
      console.warn('username_index upsert notice:', e);
    }

    const newBizProfile = {
      id: uid,
      username: cleanBizName,
      role: 'business',
      is_verified: false,
      verification_label: 'pending',
      profile_pic:
        data.profilePic ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanBizName)}&background=5C3A24&color=FAF3E7`,
      bio: data.bio || '',
      skills: [],
      is_suspended: false,
      preferred_language: 'en',
      company_name: cleanBizName,
      hq_location: data.hqLocation || '',
      website_url: data.websiteUrl || '',
      buyer_data: { orders: [] },
      seller_data: { gigs: [], ratings: [] },
    };

    try {
      await supabase.from('profiles').upsert(newBizProfile);
    } catch (e) {
      console.warn('profiles upsert notice:', e);
    }

    await fetch(`${getApiBase()}/api/profile/update`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: uid,
        data: {
          username: data.companyName,
          companyName: data.companyName,
          email: data.email,
          companyPhone: data.companyPhone,
          hqLocation: data.hqLocation,
          registrationNumber: data.registrationNumber,
          documentUrl: data.documentUrl,
          password: data.password || '',
          profilePic: newBizProfile.profile_pic,
          role: 'business',
          isVerified: false,
          verificationLabel: 'pending',
        },
      }),
    });

    return mapProfileToUser({
      ...newBizProfile,
      email: data.email,
      companyPhone: data.companyPhone || '',
      registrationNumber: data.registrationNumber || '',
      documentUrl: data.documentUrl || '',
    });
  },

  updateUserProfile: async (
    userId: string,
    data: Partial<User>
  ): Promise<User> => {
    // 1. Password/PIN change if provided (also safely synced to Supabase Auth if session active)
    if (data.password && data.password.trim().length >= 4) {
      try {
        const sessionRes = await supabase.auth.getSession();
        if (sessionRes.data?.session?.user) {
          await supabase.auth.updateUser({
            password: data.password.trim(),
          }).catch(() => {});
        }
      } catch {
        // Non-fatal, server store will persist password/PIN
      }
    }

    // 2. Prepare database updates
    const updates: Record<string, any> = {};
    if (data.username !== undefined) updates.username = data.username.trim();
    if (data.phone !== undefined) updates.phone = data.phone.trim();
    if (data.email !== undefined) updates.email = data.email.trim();
    if (data.profilePic !== undefined) updates.profile_pic = data.profilePic;
    if (data.bio !== undefined) updates.bio = data.bio;
    if (data.skills !== undefined) updates.skills = Array.isArray(data.skills) ? data.skills : [];
    if (data.preferredLanguage !== undefined)
      updates.preferred_language = data.preferredLanguage;
    if (data.companyName !== undefined)
      updates.company_name = data.companyName.trim();
    if (data.companyPhone !== undefined)
      updates.company_phone = data.companyPhone.trim();
    if (data.hqLocation !== undefined) updates.hq_location = data.hqLocation.trim();
    if (data.websiteUrl !== undefined) updates.website_url = data.websiteUrl.trim();
    if (data.registrationNumber !== undefined)
      updates.registration_number = data.registrationNumber.trim();
    if (data.idImages !== undefined) updates.id_images = data.idImages;
    if (data.selfieVideo !== undefined) updates.selfie_video = data.selfieVideo;
    if (data.isVerified !== undefined) updates.is_verified = data.isVerified;
    if (data.verificationLabel !== undefined)
      updates.verification_label = data.verificationLabel;
    if (data.isSuspended !== undefined)
      updates.is_suspended = data.isSuspended;
    updates.updated_at = new Date().toISOString();

    let updatedProfileRow: any = null;

    // 2. Authoritative Server-side persistence endpoint
    // Handles password hashing, data sanitization, server-side persistence, and Supabase service-level sync
    try {
      const res = await fetch(`${getApiBase()}/api/profile/update`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({ userId, data: { ...data, ...updates } }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.user) {
          updatedProfileRow = json.user;
        }
      }
    } catch (e) {
      console.warn('Server profile update notice:', e);
    }

    // 3. Sync Supabase Auth & index if active session exists or credentials changed
    const effectiveUsername = data.username ? data.username.trim() : (data.companyName ? data.companyName.trim() : null);
    if (effectiveUsername) {
      const uLower = effectiveUsername.toLowerCase();
      try {
        await supabase.from('username_index').upsert({
          id: uLower,
          email: data.email || undefined,
          uid: userId,
        });
      } catch {
        // Non-fatal
      }
    }

    // 4. Client-side Supabase sync (only attempted if caller holds an active Supabase Auth session)
    try {
      const sessionRes = await supabase.auth.getSession();
      const sessionUser = sessionRes.data?.session?.user;
      if (sessionUser && sessionUser.id === userId) {
        if (effectiveUsername || data.password) {
          const authPayload: any = {};
          if (data.password && data.password.trim().length >= 4) {
            authPayload.password = data.password.trim();
          }
          if (effectiveUsername) {
            authPayload.data = {
              username: effectiveUsername,
              companyName: data.companyName || undefined,
              phone: data.phone || data.companyPhone || undefined,
            };
          }
          await supabase.auth.updateUser(authPayload).catch(() => {});
        }

        // Only perform direct table update if server hasn't already returned the updated profile
        if (!updatedProfileRow) {
          const { data: updated, error } = await supabase
            .from('profiles')
            .update(updates)
            .eq('id', userId)
            .select()
            .maybeSingle();

          if (!error && updated) {
            updatedProfileRow = updated;
          }
        }
      }
    } catch {
      // Non-fatal client auth sync
    }

    if (updatedProfileRow) {
      return mapProfileToUser({ ...updatedProfileRow, ...data, ...updates, id: userId });
    }

    const current = await backend.getProfile(userId);
    if (current) {
      return { ...current, ...data };
    }
    return mapProfileToUser({ id: userId, ...updates, ...data });
  },

  getProfile: async (userId: string): Promise<User | null> => {
    // If it's the admin ID
    if (
      userId === 'admin1' ||
      userId === '2fba3f19-0fca-4018-90e9-a51fca179bfc' ||
      userId === '108f7952-3c03-4e21-81df-b624935c4093'
    ) {
      return {
        role: 'admin',
        id: userId,
        username: 'OCTOPUS INC',
        email: 'octopus@repara.app',
        phone: '',
        companyName: 'OCTOPUS INC',
        companyPhone: '',
        hqLocation: 'Douala, Cameroon',
        registrationNumber: 'RC/DLA/2026/B/001',
        documentUrl: '',
        websiteUrl: 'https://repara.app',
        password: '',
        isVerified: true,
        verificationLabel: 'verified',
        profilePic:
          'https://ui-avatars.com/api/?name=Admin&background=5C3A24&color=FAF3E7',
        bio: 'Platform administration and safety compliance.',
        skills: [],
        idImages: { front: '', back: '' },
        selfieVideo: '',
        isSuspended: false,
        suspensionReason: '',
        createdAt: new Date().toISOString(),
        preferredLanguage: 'en',
        teamMembers: [],
        buyerData: { orders: [] },
        sellerData: { gigs: [], ratings: [] },
      };
    }

    // 1. First try fetching from server endpoint (applies persistent verification overrides)
    try {
      const res = await fetch(`${getApiBase()}/api/profile/${userId}`);
      if (res.ok) {
        const json = await res.json();
        if (json.user) {
          return mapProfileToUser(json.user);
        }
      }
    } catch (e) {
      console.warn('Server /api/profile fetch error:', e);
    }

    // 2. Direct Supabase query
    try {
      const { data: prof, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (!error && prof) {
        return mapProfileToUser(prof);
      }
    } catch (e) {
      console.warn('Failed to load profile from Supabase:', e);
    }

    // 3. Try server /api/users
    try {
      const users = await backend.getUsers();
      const matched = users.find((u) => u.id === userId);
      if (matched) return matched;
    } catch (e) {
      // ignore
    }

    return null;
  },

  verifyUser: async (
    userId: string,
    status: 'verified' | 'not verified' | 'rejected'
  ): Promise<void> => {
    const isVerified = status === 'verified';

    // 1. Immediately store in localStorage so client state and other tabs update instantly
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(`repara_verification_${userId}`, status);
        localStorage.setItem(
          'repara_verification_event',
          JSON.stringify({ userId, status, isVerified, timestamp: Date.now() })
        );
      } catch {
        // ignore
      }
    }

    // 2. Call server API to log, notify, and persist verification override (primary authoritative path)
    try {
      await fetch(`${getApiBase()}/api/admin/verify-user`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId, status }),
      });
    } catch (e) {
      console.warn('Admin verify endpoint notice:', e);
    }

    // 3. Broadcast local event for instant reactive update in active windows/sessions
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('repara_verification_changed', {
          detail: { userId, status, isVerified },
        })
      );
    }
  },

  suspendUser: async (userId: string, reason: string): Promise<void> => {
    try {
      await fetch(`${getApiBase()}/api/admin/suspend-user`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId, isSuspended: true, reason }),
      });
    } catch (e) {
      console.warn('Admin suspend API notice:', e);
    }
  },

  unsuspendUser: async (userId: string): Promise<void> => {
    try {
      await fetch(`${getApiBase()}/api/admin/suspend-user`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId, isSuspended: false, reason: '' }),
      });
    } catch (e) {
      console.warn('Admin unsuspend API notice:', e);
    }
  },

  deleteUser: async (userId: string): Promise<void> => {
    try {
      await supabase.from('gigs').delete().eq('seller_id', userId);
      await supabase.from('profiles').delete().eq('id', userId);
    } catch (e) {
      console.warn('Supabase deleteUser error:', e);
    }

    try {
      await fetch(`${getApiBase()}/api/admin/delete-user`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId }),
      });
    } catch (e) {
      console.warn('Admin delete API error:', e);
    }
  },

  createGig: async (
    gig: Omit<ServiceGig, 'id' | 'createdAt' | 'reviews'>
  ): Promise<ServiceGig> => {
    const gigId = `g_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const newGig: ServiceGig = {
      ...gig,
      id: gigId,
      reviews: [],
      createdAt: new Date().toISOString(),
    };

    const supabasePayload = {
      id: gigId,
      seller_id: gig.sellerId,
      gig_type: 'local',
      title_en: gig.title_en,
      title_fr: gig.title_fr,
      category_en: gig.category_en,
      category_fr: gig.category_fr,
      description_en: gig.description_en,
      description_fr: gig.description_fr,
      packages: [
        {
          tier: 'basic',
          price: gig.price,
          name_en: 'Standard',
          name_fr: 'Standard',
          revisions: 1,
          deliveryDays: 3,
          description_en: '',
          description_fr: '',
        },
      ],
      media: [{ url: gig.mediaUrl, type: gig.mediaType }],
      service_radius: gig.size || 10,
      reviews: [],
      created_at: newGig.createdAt,
    };

    // 1. Immediately persist to server-side endpoint (bypasses RLS & guarantees persistence)
    try {
      await fetch(`${getApiBase()}/api/gigs/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gig: newGig }),
      });
    } catch (e) {
      console.warn('Server gig save notice:', e);
    }

    // 2. Direct client-side Supabase insert attempt
    try {
      const { error } = await supabase.from('gigs').insert(supabasePayload);
      if (error) {
        console.warn('Supabase client gig insert notice:', error.message || error);
      }
    } catch (e) {
      console.warn('Supabase client gig insert exception:', e);
    }

    // Broadcast gig creation
    window.dispatchEvent(new CustomEvent('repara_gigs_updated', { detail: { gig: newGig } }));

    return newGig;
  },

  deleteGig: async (gigId: string): Promise<void> => {
    try {
      await fetch(`${getApiBase()}/api/gigs/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gigId }),
      });
    } catch (e) {
      console.warn('Server delete gig notice:', e);
    }

    try {
      await supabase.from('gigs').delete().eq('id', gigId);
    } catch (e) {
      console.warn('Supabase deleteGig notice:', e);
    }

    window.dispatchEvent(new CustomEvent('repara_gigs_updated', { detail: { gigId, deleted: true } }));
  },

  getAllGigsAdmin: async (): Promise<ServiceGig[]> => {
    try {
      const res = await fetch(`${getApiBase()}/api/admin/all-gigs`, {
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.gigs && Array.isArray(json.gigs)) {
          return json.gigs.map(mapRowToGig);
        }
      }
    } catch (e) {
      console.warn('Admin all-gigs fetch error:', e);
    }
    return backend.getGigs();
  },

  updateGig: async (
    gigId: string,
    updates: Partial<Omit<ServiceGig, 'id' | 'createdAt' | 'reviews'>>
  ): Promise<void> => {
    const payload: Record<string, any> = {};
    if (updates.title_en !== undefined) payload.title_en = updates.title_en;
    if (updates.title_fr !== undefined) payload.title_fr = updates.title_fr;
    if (updates.category_en !== undefined)
      payload.category_en = updates.category_en;
    if (updates.category_fr !== undefined)
      payload.category_fr = updates.category_fr;
    if (updates.description_en !== undefined)
      payload.description_en = updates.description_en;
    if (updates.description_fr !== undefined)
      payload.description_fr = updates.description_fr;
    if (updates.price !== undefined) {
      payload.packages = [
        {
          tier: 'basic',
          price: updates.price,
          name_en: 'Standard',
          name_fr: 'Standard',
          revisions: 1,
          deliveryDays: 3,
        },
      ];
    }
    if (updates.mediaUrl !== undefined) {
      payload.media = [
        { url: updates.mediaUrl, type: updates.mediaType || 'image' },
      ];
    }

    // 1. Immediately persist to server-side endpoint
    try {
      await fetch(`${getApiBase()}/api/gigs/save`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ gigId, updates }),
      });
    } catch (e) {
      console.warn('Server gig update notice:', e);
    }

    // 2. Direct client-side Supabase update
    try {
      const { error } = await supabase
        .from('gigs')
        .update(payload)
        .eq('id', gigId);
      if (error) {
        console.warn('Supabase client gig update notice:', error.message || error);
      }
    } catch (e) {
      console.warn('Supabase update gig exception:', e);
    }

    // Broadcast gig update
    window.dispatchEvent(new CustomEvent('repara_gigs_updated', { detail: { gigId, updates } }));
  },

  createOrder: async (
    buyerId: string,
    sellerId: string,
    gigId: string,
    expectedDeliveryTime: string,
    initialStatus: OrderStatus = 'ongoing',
    packageTier: string = 'basic',
    requestedPrice?: number
  ): Promise<Order> => {
    // 1. Submit through server with authoritative price verification
    try {
      const res = await fetch(`${getApiBase()}/api/orders/create`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          buyerId,
          sellerId,
          gigId,
          packageTier,
          requestedPrice,
          expectedDeliveryTime,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.order) {
          return json.order;
        }
      }
    } catch (err) {
      console.warn('Server price-verified order creation warning:', err);
    }

    const orderId = `o_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const newOrder: Order = {
      id: orderId,
      buyerId,
      sellerId,
      gigId,
      status: initialStatus,
      isBuyerConfirmed: false,
      expectedDeliveryTime,
      createdAt: new Date().toISOString(),
    };

    const { error } = await supabase.from('orders').insert({
      id: orderId,
      buyer_id: buyerId,
      seller_id: sellerId,
      gig_id: gigId,
      status: initialStatus,
      is_buyer_confirmed: false,
      expected_delivery_time: expectedDeliveryTime,
      price: requestedPrice || 5000,
      package_tier: packageTier,
      package_name_en: 'Standard Service',
      package_name_fr: 'Service Standard',
      delivery_days: 3,
      created_at: newOrder.createdAt,
    });

    if (error) {
      console.error('Failed to create order in Supabase:', error);
      throw error;
    }

    return newOrder;
  },

  sendEmailNotification: async (to: string, subject: string, html: string) => {
    try {
      const response = await fetch(`${getApiBase()}/api/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to, subject, html }),
      });
      return await response.json();
    } catch (e) {
      console.error('Failed to dispatch email notification request', e);
    }
  },

  updateOrderStatus: async (orderId: string, update: Partial<Order>) => {
    const payload: Record<string, any> = {};
    if (update.status !== undefined) payload.status = update.status;
    if (update.isBuyerConfirmed !== undefined)
      payload.is_buyer_confirmed = update.isBuyerConfirmed;
    if (update.completedAt !== undefined)
      payload.completed_at = update.completedAt;

    const { data: updated, error } = await supabase
      .from('orders')
      .update(payload)
      .eq('id', orderId)
      .select()
      .maybeSingle();

    if (error) {
      console.error('Failed to update order in Supabase:', error);
      throw error;
    }

    const orderData = updated ? mapRowToOrder(updated) : (update as Order);

    if (update.status) {
      try {
        const buyer = await backend.getProfile(orderData.buyerId);
        const seller = await backend.getProfile(orderData.sellerId);

        let toEmail = '';
        let subject = '';
        let html = '';

        if (update.status === 'delivered' && buyer?.email) {
          toEmail = buyer.email;
          subject = `Order Delivered - ${orderId}`;
          html = `<h2>Your order has been marked as delivered</h2><p>Specialist <b>${seller?.username || 'the specialist'}</b> has marked your order as delivered. Please review and confirm.</p>`;
        } else if (update.status === 'completed' && seller?.email) {
          toEmail = seller.email;
          subject = `Order Completed - ${orderId}`;
          html = `<h2>Your order has been completed!</h2><p><b>${buyer?.username || 'The buyer'}</b> confirmed the delivery and completed the order.</p>`;
        }

        if (toEmail) {
          await backend.sendEmailNotification(toEmail, subject, html);
        }
      } catch (err) {
        console.error('Error triggering email notification', err);
      }
    }

    return orderData;
  },

  getOrdersByUser: async (userId: string): Promise<Order[]> => {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`);

      if (error) {
        console.warn('Orders query notice:', error.message || error);
        return [];
      }
      return (data || []).map(mapRowToOrder);
    } catch (e) {
      console.warn('getOrdersByUser notice:', e);
      return [];
    }
  },

  triggerNotification: async (
    userId: string,
    type: AppNotification['type'],
    text_en: string,
    text_fr: string,
    _metadata?: any
  ): Promise<void> => {
    const notifId = `n_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const { error } = await supabase.from('notifications').insert({
      id: notifId,
      user_id: userId,
      type,
      text_en,
      text_fr,
      is_read: false,
      timestamp: new Date().toISOString(),
    });

    if (error) {
      console.warn('Failed to insert notification into Supabase:', error);
    }
  },

  getUserNotifications: async (
    userId: string
  ): Promise<AppNotification[]> => {
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('timestamp', { ascending: false });

      if (error) {
        console.warn('Notifications query notice:', error.message || error);
        return [];
      }
      return (data || []).map(mapRowToNotification);
    } catch (e) {
      console.warn('getUserNotifications notice:', e);
      return [];
    }
  },

  markNotificationRead: async (notifId: string): Promise<void> => {
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notifId);
  },

  deleteNotification: async (notifId: string): Promise<void> => {
    await supabase.from('notifications').delete().eq('id', notifId);
  },

  sendMessage: async (
    message: Omit<Message, 'id' | 'timestamp' | 'isRead'>
  ): Promise<Message> => {
    const msgId = `m_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const newMsg: Message = {
      ...message,
      id: msgId,
      timestamp: new Date().toISOString(),
      isRead: false,
    };

    const { error } = await supabase.from('messages').insert({
      id: msgId,
      sender_id: message.senderId,
      receiver_id: message.receiverId,
      gig_id: message.gigId || null,
      text: message.text,
      timestamp: newMsg.timestamp,
      is_read: false,
    });

    if (error) {
      console.error('Failed to insert message into Supabase:', error);
      throw error;
    }

    return newMsg;
  },

  getMessagesForUser: async (userId: string): Promise<Message[]> => {
    try {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .order('timestamp', { ascending: true });

      if (error) {
        console.warn('Messages query notice:', error.message || error);
        return [];
      }
      return (data || []).map(mapRowToMessage);
    } catch (e) {
      console.warn('getMessagesForUser notice:', e);
      return [];
    }
  },

  getReviewsForUser: async (providerId: string): Promise<Review[]> => {
    let dbReviews: Review[] = [];
    try {
      const { data, error } = await supabase
        .from('reviews')
        .select('*')
        .eq('reviewee_id', providerId)
        .order('timestamp', { ascending: false });

      if (!error && data && data.length > 0) {
        const allUsers = await backend.getUsers();
        dbReviews = data.map((r: any) => {
          const reviewer = allUsers.find((u) => u.id === r.reviewer_id);
          return {
            id: String(r.id),
            orderId: r.order_id || undefined,
            reviewerId: r.reviewer_id,
            revieweeId: r.reviewee_id,
            rating: Number(r.rating) || 5,
            comment: r.comment || '',
            isAnonymous: Boolean(r.is_anonymous),
            timestamp: r.timestamp || r.created_at || new Date().toISOString(),
            reviewerName: Boolean(r.is_anonymous) ? undefined : (reviewer?.username || 'Verified Client'),
            reviewerPic: Boolean(r.is_anonymous) ? undefined : reviewer?.profilePic,
            isVerifiedClient: true,
          };
        });
      }
    } catch (e) {
      console.warn('Reviews fetch notice:', e);
    }

    const seedReviews = DEFAULT_SEED_REVIEWS[providerId] || [];
    const sessionReviews = customReviewsStore.filter((r) => r.revieweeId === providerId);

    const reviewMap = new Map<string, Review>();
    sessionReviews.forEach((r) => reviewMap.set(r.id, r));
    dbReviews.forEach((r) => reviewMap.set(r.id, r));
    seedReviews.forEach((r) => {
      if (!reviewMap.has(r.id)) reviewMap.set(r.id, r);
    });

    return Array.from(reviewMap.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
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

    const reviewer = await backend.getProfile(reviewerId);
    const isVerified = Boolean(reviewer?.isVerified);

    try {
      const orders = await backend.getOrdersByUser(reviewerId);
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
    } catch (e) {
      // Non-fatal
    }

    return {
      canReview: true,
      isVerifiedClient: isVerified,
      reason: isVerified
        ? undefined
        : 'Your review will be labeled as Verified once your order or profile verification is complete.',
    };
  },

  submitReview: async (
    review: Omit<Review, 'id' | 'timestamp'>
  ): Promise<Review> => {
    const reviewId = `r_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const nowIso = new Date().toISOString();

    const reviewer = await backend.getProfile(review.reviewerId);
    const isVerifiedClient = Boolean(reviewer?.isVerified || review.isVerifiedClient);

    const enrichedReview: Review = {
      ...review,
      id: reviewId,
      timestamp: nowIso,
      reviewerName: review.isAnonymous
        ? undefined
        : (reviewer?.username || 'Verified Client'),
      reviewerPic: review.isAnonymous ? undefined : reviewer?.profilePic,
      isVerifiedClient,
    };

    customReviewsStore.unshift(enrichedReview);

    try {
      await supabase.from('reviews').insert({
        id: reviewId,
        order_id: review.orderId || null,
        reviewer_id: review.reviewerId,
        reviewee_id: review.revieweeId,
        rating: review.rating,
        comment: review.comment,
        is_anonymous: review.isAnonymous,
        timestamp: nowIso,
      });
    } catch (e) {
      console.warn('Supabase reviews insert notice:', e);
    }

    try {
      const clientName = review.isAnonymous
        ? 'A verified client'
        : (reviewer?.username || 'A client');
      await backend.triggerNotification(
        review.revieweeId,
        'system',
        `${clientName} left you a ${review.rating}-star review: "${review.comment.slice(0, 60)}"`,
        `${clientName} vous a laissé un avis ${review.rating} étoiles : "${review.comment.slice(0, 60)}"`,
        { reviewId, rating: review.rating }
      );
    } catch (e) {
      // Non-fatal
    }

    return enrichedReview;
  },

  getSellerStats: async (_sellerId: string) => {
    return {
      responseRate: 95,
      deliveredOnTime: 88,
    };
  },

  inviteTeamMember: async (
    businessId: string,
    email: string,
    role: 'Viewer' | 'Editor'
  ) => {
    const user = await backend.getProfile(businessId);
    if (!user) throw new Error('Business not found');
    const teamMembers = user.teamMembers || [];
    teamMembers.push({ email, role });
    await backend.updateUserProfile(businessId, { teamMembers });
    return { ...user, teamMembers };
  },

  createSharedFolder: async (businessId: string, folderName: string) => {
    const folderId = `f_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const newF: SharedFolder = {
      id: folderId,
      businessId,
      name: folderName,
      savedSpecialists: [],
    };
    return newF;
  },

  getSharedFolders: async (_businessId: string) => {
    return [];
  },

  saveSpecialistToFolder: async (_folderId: string, _specialistId: string) => {
    // Saved in folder state
  },
};
