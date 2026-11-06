import { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, query, where, writeBatch } from 'firebase/firestore';
import { db, auth } from './firebase';
import { AppNotification, GigPackage, Message, Order, OrderStatus, Review, ServiceGig, SharedFolder, User } from './types';
import { GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, updatePassword } from 'firebase/auth';
import { authedFetch } from './apiClient';

const MOCK_CATEGORIES = {
  en: ['Plumber', 'Electrician', 'Carpenter', 'Mechanic (Auto/Bike)', 'AC Technician', 'Painter', 'Tiler', 'Tailor', 'General Helper', 'Hairdresser', 'Mason'],
  fr: ['Plombier', 'Électricien', 'Charpentier', 'Mécanicien (Auto/Moto)', 'Technicien Climatisation', 'Peintre', 'Carreleur', 'Tailleur', 'Aide Général', 'Coiffeur', 'Maçon']
};

// Fields that contain PII / KYC material and must never live on the public
// users/{id} document (readable by any signed-in user). They live instead in
// users/{id}/private/contact, which only the owner or an admin can read —
// enforced by firestore.rules, not just by convention here.
const PRIVATE_FIELDS = [
  'phone', 'email', 'companyPhone', 'registrationNumber', 'documentUrl',
  'idImages', 'selfieVideo', 'teamMembers', 'suspensionReason',
] as const;

type PrivateField = typeof PRIVATE_FIELDS[number];

const privateDocRef = (userId: string) => doc(db, 'users', userId, 'private', 'contact');

const splitUserFields = (data: Partial<User>) => {
  const publicData: Record<string, any> = {};
  const privateData: Record<string, any> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if ((PRIVATE_FIELDS as readonly string[]).includes(key)) {
      privateData[key] = value;
    } else {
      publicData[key] = value;
    }
  }
  return { publicData, privateData };
};

// Merges a public profile with its private/contact doc. Only ever call this
// for the signed-in user's own id, or from an admin-only code path — the
// Firestore rules will reject the private read otherwise anyway.
const mergeWithPrivate = async (userId: string, publicData: User): Promise<User> => {
  try {
    const snap = await getDoc(privateDocRef(userId));
    return snap.exists() ? { ...publicData, ...(snap.data() as Partial<User>) } : publicData;
  } catch {
    // Not authorized to read private data for this user (e.g. viewing
    // someone else's public profile) — return the public shape as-is.
    return publicData;
  }
};

export const backend = {
  // Public directory listing only (no phone/email/KYC fields) - safe for
  // any signed-in user to see when browsing talent.
  getUsers: async (): Promise<User[]> => {
    const q = collection(db, 'users');
    const snapshot = await getDocs(q);
    return snapshot.docs.map(d => d.data() as User);
  },

  // Admin-only: pulls the public doc + private/contact doc for every user,
  // for the admin user list and verification review screens. Firestore
  // rules independently enforce that only an admin's session can actually
  // read each private/contact subdocument.
  getUsersForAdmin: async (): Promise<User[]> => {
    const q = collection(db, 'users');
    const snapshot = await getDocs(q);
    return Promise.all(snapshot.docs.map(d => mergeWithPrivate(d.id, d.data() as User)));
  },

  getGigs: async (): Promise<ServiceGig[]> => {
    const q = collection(db, 'gigs');
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => doc.data() as ServiceGig);
  },

  getCategories: () => MOCK_CATEGORIES,

  loginWithGoogle: async (): Promise<{ user: User | null; isNewUser: boolean }> => {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    const userDocRef = doc(db, 'users', result.user.uid);
    const userDoc = await getDoc(userDocRef);
    if (userDoc.exists()) {
      const merged = await mergeWithPrivate(result.user.uid, userDoc.data() as User);
      return { user: merged, isNewUser: false };
    }
    return { user: null, isNewUser: true };
  },

  // Looks up the account and triggers the reset SMS entirely server-side
  // (via Admin SDK), so the client never needs read access to another
  // user's phone number before it's even signed in.
  requestPasswordResetSms: async (username: string, email: string, phone: string): Promise<boolean> => {
    try {
      const response = await fetch('/api/request-password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, phone }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to send SMS.');
      }
      return true;
    } catch (err: any) {
      console.error(err);
      throw new Error(err.message || 'Failed to send password reset SMS');
    }
  },

  login: async (creds: { username?: string, email?: string, password?: string }): Promise<User | null> => {
    const email = creds.email || `${creds.username?.replace(/\s+/g, '').toLowerCase()}@octopus.inc`;
    if (!email || !creds.password) throw new Error("Missing credentials");
    try {
      const result = await signInWithEmailAndPassword(auth, email, creds.password);
      const userRef = doc(db, 'users', result.user.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        return mergeWithPrivate(result.user.uid, snap.data() as User);
      }
      return null;
    } catch (err: any) {
      if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
        return null;
      }
      throw err;
    }
  },

  registerUser: async (data: Partial<User> & { password?: string }): Promise<User> => {
    let uid = auth.currentUser?.uid;
    let fallbackEmail = '';

    if (!uid) {
      if (!data.username || !data.password) throw new Error("Missing credentials for signup");
      fallbackEmail = `${data.username.replace(/\s+/g, '').toLowerCase()}@octopus.inc`;
      const result = await createUserWithEmailAndPassword(auth, fallbackEmail, data.password);
      uid = result.user.uid;
    }

    const fullUser: User = {
      id: uid,
      username: data.username || auth.currentUser?.displayName || '',
      email: auth.currentUser?.email || fallbackEmail || '',
      phone: data.phone || '',
      companyName: '',
      companyPhone: '',
      hqLocation: '',
      registrationNumber: '',
      documentUrl: '',
      websiteUrl: '',
      role: 'individual',
      isVerified: false,
      verificationLabel: 'not verified',
      profilePic: auth.currentUser?.photoURL || 'https://i.pravatar.cc/150?u=' + uid,
      bio: '',
      skills: [],
      idImages: { front: '', back: '' },
      selfieVideo: '',
      isSuspended: false,
      suspensionReason: '',
      createdAt: new Date().toISOString(),
      preferredLanguage: data.preferredLanguage || 'en',
      teamMembers: [],
      buyerData: { orders: [] },
      sellerData: { gigs: [], ratings: [] },
    };

    const { publicData, privateData } = splitUserFields(fullUser);
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), publicData);
    batch.set(privateDocRef(uid), privateData);
    await batch.commit();

    return fullUser;
  },

  updateUserProfile: async (userId: string, data: Partial<User>): Promise<User> => {
    const { publicData, privateData } = splitUserFields(data);
    const batch = writeBatch(db);
    if (Object.keys(publicData).length) batch.update(doc(db, 'users', userId), publicData);
    if (Object.keys(privateData).length) batch.set(privateDocRef(userId), privateData, { merge: true });
    await batch.commit();

    const publicSnap = await getDoc(doc(db, 'users', userId));
    return mergeWithPrivate(userId, publicSnap.data() as User);
  },

  // Passwords are never stored in Firestore - Firebase Auth is the single
  // source of truth for credentials. This updates the Auth record directly.
  // Firebase requires a recent login for this; if the session is stale it
  // throws 'auth/requires-recent-login' and the caller should prompt a
  // fresh sign-in before retrying.
  changePassword: async (newPassword: string): Promise<void> => {
    if (!auth.currentUser) throw new Error('Not signed in.');
    await updatePassword(auth.currentUser, newPassword);
  },

  // Public talent-profile view (as seen by other users) — public fields only.
  getProfile: async (userId: string): Promise<User | null> => {
    const userRef = doc(db, 'users', userId);
    const snap = await getDoc(userRef);
    return snap.exists() ? snap.data() as User : null;
  },

  // Admin-only: full profile including private/contact, for the
  // verification review screen.
  getUserForReview: async (userId: string): Promise<User | null> => {
    const userRef = doc(db, 'users', userId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return null;
    return mergeWithPrivate(userId, snap.data() as User);
  },

  suspendUser: async (userId: string, reason: string): Promise<void> => {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', userId), { isSuspended: true });
    batch.set(privateDocRef(userId), { suspensionReason: reason }, { merge: true });
    await batch.commit();
  },

  unsuspendUser: async (userId: string): Promise<void> => {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', userId), { isSuspended: false });
    batch.set(privateDocRef(userId), { suspensionReason: '' }, { merge: true });
    await batch.commit();
  },

  deleteUser: async (userId: string): Promise<void> => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', userId));
    batch.delete(privateDocRef(userId));
    await batch.commit();
  },

  registerBusiness: async (data: any): Promise<User> => {
    let uid = auth.currentUser?.uid;

    if (!uid) {
      if (!data.email || !data.password) throw new Error("Missing credentials for signup");
      const result = await createUserWithEmailAndPassword(auth, data.email, data.password);
      uid = result.user.uid;
    }

    const fullBiz: User = {
      id: uid,
      username: data.companyName,
      email: auth.currentUser?.email || data.email,
      phone: '',
      companyName: data.companyName,
      companyPhone: data.companyPhone,
      hqLocation: data.hqLocation,
      registrationNumber: data.registrationNumber,
      documentUrl: data.documentUrl,
      websiteUrl: '',
      role: 'business',
      isVerified: false,
      verificationLabel: 'pending',
      profilePic: auth.currentUser?.photoURL || 'https://ui-avatars.com/api/?name=' + encodeURIComponent(data.companyName || 'B'),
      bio: '',
      skills: [],
      idImages: { front: data.idImages?.front || '', back: data.idImages?.back || '' },
      selfieVideo: '',
      isSuspended: false,
      suspensionReason: '',
      createdAt: new Date().toISOString(),
      preferredLanguage: 'en',
      teamMembers: [],
      buyerData: { orders: [] },
      sellerData: { gigs: [], ratings: [] },
    };

    const { publicData, privateData } = splitUserFields(fullBiz);
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid), publicData);
    batch.set(privateDocRef(uid), privateData);
    await batch.commit();

    return fullBiz;
  },

  verifyUser: async (userId: string, status: 'verified' | 'not verified'): Promise<void> => {
    await updateDoc(doc(db, 'users', userId), { verificationLabel: status, isVerified: status === 'verified' });
  },

  createGig: async (gig: Omit<ServiceGig, 'id' | 'createdAt' | 'reviews'>) => {
    const gigId = "g_" + Date.now().toString() + Math.floor(Math.random()*1000);
    const newGig: ServiceGig = {
      ...gig,
      id: gigId,
      reviews: [],
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'gigs', gigId), newGig);
    return newGig;
  },

  deleteGig: async (gigId: string) => {
    await deleteDoc(doc(db, 'gigs', gigId));
  },

  updateGig: async (gigId: string, updates: Partial<Omit<ServiceGig, 'id' | 'createdAt' | 'reviews'>>) => {
    await updateDoc(doc(db, 'gigs', gigId), updates as any);
  },

  createOrder: async (buyerId: string, sellerId: string, gigId: string, expectedDeliveryTime: string, pkg: GigPackage, initialStatus: OrderStatus = 'ongoing') => {
    const orderId = "o_" + Date.now().toString() + Math.floor(Math.random()*1000);
    const newOrder: Order = {
      id: orderId,
      buyerId,
      sellerId,
      gigId,
      packageTier: pkg.tier,
      packageName_en: pkg.name_en,
      packageName_fr: pkg.name_fr,
      price: pkg.price,
      deliveryDays: pkg.deliveryDays,
      status: initialStatus,
      isBuyerConfirmed: false,
      expectedDeliveryTime,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'orders', orderId), newOrder);
    return newOrder;
  },

  sendEmailNotification: async (to: string, subject: string, html: string) => {
    try {
      const response = await authedFetch('/api/send-email', {
        method: 'POST',
        body: JSON.stringify({ to, subject, html }),
      });
      if (!response.ok) {
        console.error('Failed to send email:', response.statusText);
      }
      return await response.json();
    } catch (e) {
      console.error('Failed to dispatch email notification request', e);
    }
  },

  updateOrderStatus: async (orderId: string, update: Partial<Order>) => {
    await updateDoc(doc(db, 'orders', orderId), update as any);
    const updated = await getDoc(doc(db, 'orders', orderId));
    const orderData = updated.data() as Order;

    if (update.status === 'delivered' || update.status === 'completed') {
       // The other party's email lives in their private/contact doc, which
       // this client can't read (it's not the owner). The status-change
       // notification email is sent server-side instead, where Admin SDK
       // can look it up after verifying this caller is actually a party
       // to the order.
       try {
         await authedFetch('/api/notify-order-update', {
           method: 'POST',
           body: JSON.stringify({ orderId, status: update.status }),
         });
       } catch (err) {
         console.error('Error triggering email notification', err);
       }
    }

    return orderData;
  },

  getOrdersByUser: async (userId: string) => {
    // Requires composite index locally, for ease let's query both and merge or just query all (since it's a small mock app turned real app). Ideally we use two queries
    const q1 = collection(db, 'orders');
    const qBuyer = query(q1, where('buyerId', '==', userId));
    const qSeller = query(q1, where('sellerId', '==', userId));
    const [buyerSnaps, sellerSnaps] = await Promise.all([getDocs(qBuyer), getDocs(qSeller)]);

    const ordersMap = new Map();
    buyerSnaps.forEach(d => ordersMap.set(d.id, d.data() as Order));
    sellerSnaps.forEach(d => ordersMap.set(d.id, d.data() as Order));

    return Array.from(ordersMap.values());
  },

  triggerNotification: async (userId: string, type: AppNotification['type'], text_en: string, text_fr: string, metadata?: any) => {
    const notifId = "n_" + Date.now().toString() + Math.floor(Math.random()*1000);
    const newNotif: AppNotification = {
      id: notifId,
      userId,
      type,
      text_en,
      text_fr,
      isRead: false,
      timestamp: new Date().toISOString(),
      metadata: metadata || null,
    };
    await setDoc(doc(db, 'notifications', notifId), newNotif);
  },

  getUserNotifications: async (userId: string) => {
    const q = query(collection(db, 'notifications'), where('userId', '==', userId));
    const snapshot = await getDocs(q);
    const notifs = snapshot.docs.map(doc => doc.data() as AppNotification);
    return notifs.sort((a,b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  },

  markNotificationRead: async (notifId: string) => {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  },

  deleteNotification: async (notifId: string) => {
    await deleteDoc(doc(db, 'notifications', notifId));
  },

  sendMessage: async (message: Omit<Message, 'id' | 'timestamp' | 'isRead'>) => {
    const msgId = "m_" + Date.now().toString() + Math.floor(Math.random()*1000);
    const newMsg: Message = {
      ...message,
      id: msgId,
      timestamp: new Date().toISOString(),
      isRead: false
    };
    await setDoc(doc(db, 'messages', msgId), newMsg);
    return newMsg;
  },

  getMessagesForUser: async (userId: string) => {
    const qMsg = collection(db, 'messages');
    const qSender = query(qMsg, where('senderId', '==', userId));
    const qReceiver = query(qMsg, where('receiverId', '==', userId));
    const [senderSnaps, receiverSnaps] = await Promise.all([getDocs(qSender), getDocs(qReceiver)]);

    const msgsMap = new Map();
    senderSnaps.forEach(d => msgsMap.set(d.id, d.data() as Message));
    receiverSnaps.forEach(d => msgsMap.set(d.id, d.data() as Message));
    return Array.from(msgsMap.values()).sort((a,b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  },

  submitReview: async (review: Omit<Review, 'id' | 'timestamp'>) => {
    const reviewId = "r_" + Date.now().toString() + Math.floor(Math.random()*1000);
    const newReview: Review = {
      ...review,
      id: reviewId,
      timestamp: new Date().toISOString()
    };
    await setDoc(doc(db, 'reviews', reviewId), newReview);
  },

  getSellerStats: async (sellerId: string) => {
    return {
      responseRate: 95,
      deliveredOnTime: 88,
    };
  },

  inviteTeamMember: async (businessId: string, email: string, role: 'Viewer' | 'Editor') => {
    const privRef = privateDocRef(businessId);
    const snap = await getDoc(privRef);
    const existing = snap.exists() ? (snap.data().teamMembers || []) : [];
    const teamMembers = [...existing, { email, role }];
    await setDoc(privRef, { teamMembers }, { merge: true });
    return teamMembers;
  },

  createSharedFolder: async (businessId: string, folderName: string) => {
    const folderId = "f_" + Date.now().toString() + Math.floor(Math.random()*1000);
    const newF: SharedFolder = {
      id: folderId,
      businessId,
      name: folderName,
      savedSpecialists: []
    };
    await setDoc(doc(db, 'folders', folderId), newF);
    return newF;
  },

  getSharedFolders: async (businessId: string) => {
    const q = query(collection(db, 'folders'), where('businessId', '==', businessId));
    const sn = await getDocs(q);
    return sn.docs.map(d => d.data() as SharedFolder);
  },

  saveSpecialistToFolder: async (folderId: string, specialistId: string) => {
    const fRef = doc(db, 'folders', folderId);
    const sn = await getDoc(fRef);
    if(sn.exists()) {
      const data = sn.data() as SharedFolder;
      if (!data.savedSpecialists.includes(specialistId)) {
        await updateDoc(fRef, { savedSpecialists: [...data.savedSpecialists, specialistId] });
      }
    }
  }
};
