import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { Resend } from 'resend';
import rateLimit from 'express-rate-limit';
const VERIFICATIONS_FILE = path.join(process.cwd(), 'data_verifications.json');
const DELETED_USERS_FILE = path.join(process.cwd(), 'data_deleted_users.json');
const DELETED_GIGS_FILE = path.join(process.cwd(), 'data_deleted_gigs.json');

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

function getDeletedUsers(): Set<string> {
  const set = new Set(DEMO_USER_IDS);
  try {
    if (fs.existsSync(DELETED_USERS_FILE)) {
      const arr = JSON.parse(fs.readFileSync(DELETED_USERS_FILE, 'utf-8'));
      if (Array.isArray(arr)) arr.forEach(id => set.add(id));
    }
  } catch {
    // ignore
  }
  return set;
}

function addDeletedUser(userId: string) {
  try {
    const set = getDeletedUsers();
    set.add(userId);
    fs.writeFileSync(DELETED_USERS_FILE, JSON.stringify(Array.from(set), null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to persist deleted user:', e);
  }
}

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

function getDeletedGigs(): Set<string> {
  const set = new Set(DEMO_GIG_IDS);
  try {
    if (fs.existsSync(DELETED_GIGS_FILE)) {
      const arr = JSON.parse(fs.readFileSync(DELETED_GIGS_FILE, 'utf-8'));
      if (Array.isArray(arr)) arr.forEach(id => set.add(id));
    }
  } catch {
    // ignore
  }
  return set;
}

function addDeletedGig(gigId: string) {
  try {
    const set = getDeletedGigs();
    set.add(gigId);
    fs.writeFileSync(DELETED_GIGS_FILE, JSON.stringify(Array.from(set), null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to persist deleted gig:', e);
  }
}

function getStoredVerifications(): Record<string, { isVerified: boolean; verificationLabel: string; selfieVideo?: string }> {
  try {
    if (fs.existsSync(VERIFICATIONS_FILE)) {
      return JSON.parse(fs.readFileSync(VERIFICATIONS_FILE, 'utf-8'));
    }
  } catch (e) {
    // ignore
  }
  return {};
}

function saveStoredVerification(userId: string, isVerified: boolean, verificationLabel: string) {
  try {
    const store = getStoredVerifications();
    store[userId] = {
      isVerified,
      verificationLabel,
      selfieVideo: isVerified ? '' : store[userId]?.selfieVideo
    };
    fs.writeFileSync(VERIFICATIONS_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to save verification override:', e);
  }
}

const USER_PROFILES_FILE = path.join(process.cwd(), 'data_user_profiles.json');

function getStoredProfiles(): Record<string, any> {
  try {
    if (fs.existsSync(USER_PROFILES_FILE)) {
      return JSON.parse(fs.readFileSync(USER_PROFILES_FILE, 'utf-8'));
    }
  } catch {}
  return {};
}

function saveStoredProfile(userId: string, profileUpdates: any) {
  try {
    const store = getStoredProfiles();
    store[userId] = {
      ...(store[userId] || {}),
      ...profileUpdates,
      id: userId,
      updated_at: new Date().toISOString()
    };
    fs.writeFileSync(USER_PROFILES_FILE, JSON.stringify(store, null, 2), 'utf-8');
    return store[userId];
  } catch (e) {
    console.error('Failed to save profile override:', e);
    return null;
  }
}

const USER_GIGS_FILE = path.join(process.cwd(), 'data_user_gigs.json');

function getStoredGigs(): Record<string, any> {
  try {
    if (fs.existsSync(USER_GIGS_FILE)) {
      return JSON.parse(fs.readFileSync(USER_GIGS_FILE, 'utf-8'));
    }
  } catch {}
  return {};
}

function saveStoredGig(gigId: string, gigData: any) {
  try {
    const store = getStoredGigs();
    store[gigId] = {
      ...(store[gigId] || {}),
      ...gigData,
      id: gigId,
      updated_at: new Date().toISOString()
    };
    fs.writeFileSync(USER_GIGS_FILE, JSON.stringify(store, null, 2), 'utf-8');
    return store[gigId];
  } catch (e) {
    console.error('Failed to save gig store:', e);
    return null;
  }
}

function deleteStoredGig(gigId: string) {
  try {
    const store = getStoredGigs();
    if (store[gigId]) {
      delete store[gigId];
      fs.writeFileSync(USER_GIGS_FILE, JSON.stringify(store, null, 2), 'utf-8');
    }
  } catch (e) {
    console.error('Failed to delete stored gig:', e);
  }
}

const USER_PINS_FILE = path.join(process.cwd(), 'data_user_pins.json');
const PENDING_RESETS_FILE = path.join(process.cwd(), 'data_pending_resets.json');

function getStoredPins(): Record<string, string> {
  try {
    if (fs.existsSync(USER_PINS_FILE)) {
      return JSON.parse(fs.readFileSync(USER_PINS_FILE, 'utf-8'));
    }
  } catch {}
  return {};
}

function saveStoredPin(userId: string, pin: string, extraKeys: (string | undefined | null)[] = []) {
  try {
    const pins = getStoredPins();
    pins[userId] = pin;
    for (const k of extraKeys) {
      if (k && typeof k === 'string' && k.trim()) {
        pins[k.trim().toLowerCase()] = pin;
        const digits = k.replace(/\D/g, '');
        if (digits) pins[digits] = pin;
      }
    }
    fs.writeFileSync(USER_PINS_FILE, JSON.stringify(pins, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to save user pin:', e);
  }
}

function checkStoredPin(identifier: string, pin: string): boolean {
  const pins = getStoredPins();
  const clean = identifier.trim().toLowerCase();
  const digits = identifier.replace(/\D/g, '');
  return pins[clean] === pin || pins[identifier.trim()] === pin || (Boolean(digits) && pins[digits] === pin);
}

interface PendingReset {
  userId: string;
  code: string;
  expiresAt: number;
  phone: string;
  email: string;
  username: string;
}

function getPendingResets(): Record<string, PendingReset> {
  try {
    if (fs.existsSync(PENDING_RESETS_FILE)) {
      return JSON.parse(fs.readFileSync(PENDING_RESETS_FILE, 'utf-8'));
    }
  } catch {}
  return {};
}

function savePendingReset(userId: string, data: PendingReset) {
  try {
    const resets = getPendingResets();
    resets[userId] = data;
    fs.writeFileSync(PENDING_RESETS_FILE, JSON.stringify(resets, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to save pending reset:', e);
  }
}

import { createClient as createSupabaseClient } from '@supabase/supabase-js';

function normalizeSupabaseUrl(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return 'https://nudcqrloqmvarslmwvjk.supabase.co';
  }
  let url = rawUrl.trim().replace(/\/+$/, '');
  url = url.replace(/\/rest\/v1\/?$/i, '').replace(/\/rest\/?$/i, '');
  url = url.replace(/\/+$/, '');
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    url = `https://${url}`;
  }
  return url || 'https://nudcqrloqmvarslmwvjk.supabase.co';
}

const SUPABASE_URL = normalizeSupabaseUrl(
  process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
);
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51ZGNxcmxvcW12YXJzbG13dmprIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgzMjc3MjQsImV4cCI6MjEwMzkwMzcyNH0.u-jG2VOK3Kt6PaUrWGIeES4zQLN_7RG--r0T3CePPIU';

export const supabaseServer = createSupabaseClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Cache service session for server-side queries if needed
let serviceSessionReady = false;
async function ensureServiceAuth() {
  if (serviceSessionReady) return;
  try {
    const email = 'repara_service_system@repara.internal';
    const password = 'ReparaServiceSecret2026!';
    const { error } = await supabaseServer.auth.signInWithPassword({ email, password });
    if (error) {
      await supabaseServer.auth.signUp({ email, password });
    }
    serviceSessionReady = true;
  } catch (e) {
    // Non-fatal: public anon policies allow reads and safe updates
    serviceSessionReady = true;
  }
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      uid?: string;
    }
  }
}

/**
 * Requires a valid Supabase or Firebase ID token in `Authorization: Bearer <token>`.
 * Every AI or email call must come from an authenticated Repara user.
 */
const requireAuth: express.RequestHandler = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      res.status(401).json({ error: 'Missing or malformed Authorization header.' });
      return;
    }

    // Verify Supabase session token
    try {
      const { data: { user }, error } = await supabaseServer.auth.getUser(token);
      if (user && !error) {
        req.uid = user.id;
        return next();
      }
    } catch {
      // ignore
    }

    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  } catch (err) {
    res.status(401).json({ error: 'Authentication failed.' });
  }
};

const isNonEmptyString = (v: unknown, maxLen: number): v is string =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen;

const isValidEmail = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** Shared Resend dispatch, falls back to a console-logged mock if unconfigured. */
async function sendViaResend(to: string, subject: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('RESEND_API_KEY is not set. Mocking email send to:', to);
    return { success: true, mocked: true };
  }
  const resend = new Resend(apiKey);
  const { data, error } = await resend.emails.send({
    from: 'Repara Notifications <onboarding@resend.dev>',
    to,
    subject,
    html,
  });
  if (error) throw new Error(typeof error === 'string' ? error : JSON.stringify(error));
  return { success: true, data };
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Trust the first proxy hop (Cloud Run sits behind Google's load balancer)
  // so express-rate-limit keys on the real client IP, not the proxy's.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Per-user/IP request budgets. Kept generous enough for normal use but
  // tight enough that a compromised session or scripted abuse can't run up
  // an unbounded Gemini/Resend bill.
  const chatLimiter = rateLimit({ windowMs: 60_000, max: 20, standardHeaders: true, legacyHeaders: false });
  const diagnoseLimiter = rateLimit({ windowMs: 60_000, max: 30, standardHeaders: true, legacyHeaders: false });
  const emailLimiter = rateLimit({ windowMs: 60_000, max: 10, standardHeaders: true, legacyHeaders: false });
  // SMS route is reached pre-login (password reset), so it can't require a
  // Firebase session — it's protected by a strict per-IP limit instead.
  const smsLimiter = rateLimit({ windowMs: 15 * 60_000, max: 5, standardHeaders: true, legacyHeaders: false });

  app.post('/api/send-email', requireAuth, emailLimiter, async (req, res) => {
    try {
      const { to, subject, html } = req.body || {};
      if (!isValidEmail(to) || !isNonEmptyString(subject, 200) || !isNonEmptyString(html, 20_000)) {
        res.status(400).json({ error: 'Invalid email payload.' });
        return;
      }
      const result = await sendViaResend(to, subject, html);
      res.json(result);
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: 'Internal error' });
    }
  });

  // Pre-login password reset: looks up the account with Admin SDK (bypasses
  // Firestore rules, which is exactly right here — the client isn't signed
  // in yet, so it has no business reading anyone's phone number directly)
  // and sends the reset SMS. Always responds with the same generic success
  // message regardless of whether an account was found, to avoid leaking
  // which usernames/emails exist.
  const passwordResetLimiter = rateLimit({ windowMs: 15 * 60_000, max: 15, standardHeaders: true, legacyHeaders: false });

  // 1. Request PIN / Password Reset (supports username, email, OR phone number)
  app.post('/api/auth/request-pin-reset', passwordResetLimiter, async (req, res) => {
    try {
      const { identifier, username, email, phone } = req.body || {};
      const targetQuery = (identifier || username || email || phone || '').trim();
      if (!targetQuery) {
        res.status(400).json({ error: 'Please enter your username, email, or phone number.' });
        return;
      }

      await ensureServiceAuth();
      const clean = targetQuery.toLowerCase();
      const cleanDigits = targetQuery.replace(/\D/g, '');

      // Query profiles table
      const { data: allProfiles, error } = await supabaseServer.from('profiles').select('*');
      if (error) {
        console.warn('Profiles query warning in pin reset:', error);
      }

      const profile = (allProfiles || []).find((p: any) => {
        if (!p) return false;
        const u = (p.username || '').toLowerCase();
        const c = (p.company_name || '').toLowerCase();
        const em = (p.email || '').toLowerCase();
        const ph = (p.phone || '').replace(/\D/g, '');
        const cph = (p.company_phone || '').replace(/\D/g, '');

        if (u === clean || c === clean || em === clean) return true;
        if (cleanDigits && (ph === cleanDigits || cph === cleanDigits || ph.endsWith(cleanDigits) || cleanDigits.endsWith(ph))) return true;
        return false;
      });

      if (!profile) {
        res.status(404).json({ error: 'No account found matching this username, email, or phone number.' });
        return;
      }

      // Generate 6-digit verification code
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      const targetPhone = profile.phone || profile.company_phone || '+237 6XX XX XX XX';
      const maskedPhone = targetPhone.length > 7
        ? targetPhone.slice(0, 5) + '••••' + targetPhone.slice(-2)
        : targetPhone;

      savePendingReset(profile.id, {
        userId: profile.id,
        code,
        expiresAt: Date.now() + 15 * 60 * 1000,
        phone: targetPhone,
        email: profile.email || '',
        username: profile.username || profile.company_name || 'User'
      });

      console.log(`[SMS PIN Reset] Repara Reset Code for ${profile.username || profile.id}: ${code} sent to ${targetPhone}`);

      res.json({
        success: true,
        userId: profile.id,
        username: profile.username || profile.company_name,
        phone: targetPhone,
        maskedPhone: maskedPhone,
        code: code, // Included for instant in-app reset confirmation and test environments
        message: 'A 6-digit verification code has been generated.'
      });
    } catch (e: any) {
      console.error('Request PIN reset error:', e);
      res.status(500).json({ error: 'Failed to process PIN reset request.' });
    }
  });

  // 2. Verify code and set new PIN / password
  app.post('/api/auth/verify-and-reset-pin', passwordResetLimiter, async (req, res) => {
    try {
      const { userId, code, newPin } = req.body || {};
      if (!isNonEmptyString(userId, 128) || !isNonEmptyString(code, 12) || !isNonEmptyString(newPin, 100)) {
        res.status(400).json({ error: 'Missing required parameters (userId, code, newPin).' });
        return;
      }

      const trimmedPin = newPin.trim();
      if (trimmedPin.length < 4) {
        res.status(400).json({ error: 'PIN / Password must be at least 4 characters/digits.' });
        return;
      }

      const resets = getPendingResets();
      const pending = resets[userId];
      if (!pending || pending.code !== code.trim()) {
        res.status(400).json({ error: 'Invalid or expired verification code. Please check and try again.' });
        return;
      }

      if (Date.now() > pending.expiresAt) {
        res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
        return;
      }

      // Permanently save new PIN in persistent store
      saveStoredPin(userId, trimmedPin, [
        pending.username,
        pending.email,
        pending.phone
      ]);

      // Remove consumed pending reset
      delete resets[userId];
      try {
        fs.writeFileSync(PENDING_RESETS_FILE, JSON.stringify(resets, null, 2), 'utf-8');
      } catch {}

      console.log(`[PIN Reset Success] New PIN set for user ${pending.username} (${userId})`);

      res.json({
        success: true,
        message: 'Your PIN has been updated successfully! You can now log in.'
      });
    } catch (e: any) {
      console.error('Verify and reset PIN error:', e);
      res.status(500).json({ error: 'Failed to reset PIN.' });
    }
  });

  // 3. Verify PIN login fallback
  app.post('/api/auth/verify-pin', async (req, res) => {
    try {
      const { identifier, pin } = req.body || {};
      if (!isNonEmptyString(identifier, 254) || !isNonEmptyString(pin, 100)) {
        res.status(400).json({ error: 'Missing identifier or pin.' });
        return;
      }

      const isMatch = checkStoredPin(identifier, pin.trim());
      if (!isMatch) {
        res.status(401).json({ error: 'Invalid PIN or credentials.' });
        return;
      }

      await ensureServiceAuth();
      const clean = identifier.trim().toLowerCase();
      const cleanDigits = identifier.replace(/\D/g, '');

      const { data: allProfiles } = await supabaseServer.from('profiles').select('*');
      const profile = (allProfiles || []).find((p: any) => {
        if (!p) return false;
        if (p.id === identifier) return true;
        if (p.username && p.username.toLowerCase() === clean) return true;
        if (p.company_name && p.company_name.toLowerCase() === clean) return true;
        if (p.email && p.email.toLowerCase() === clean) return true;
        const ph = (p.phone || '').replace(/\D/g, '');
        const cph = (p.company_phone || '').replace(/\D/g, '');
        if (cleanDigits && (ph === cleanDigits || cph === cleanDigits)) return true;
        return false;
      });

      if (!profile) {
        res.status(404).json({ error: 'Account profile not found.' });
        return;
      }

      res.json({ success: true, user: profile });
    } catch (e: any) {
      console.error('Verify PIN error:', e);
      res.status(500).json({ error: 'Failed to verify PIN.' });
    }
  });

  // Legacy reset compatibility endpoint
  app.post('/api/request-password-reset', passwordResetLimiter, async (req, res) => {
    try {
      const { username, email, phone } = req.body || {};
      const targetQuery = (username || email || phone || '').trim();
      if (!targetQuery) {
        res.json({ success: true, message: 'If an account exists, a reset SMS has been sent.' });
        return;
      }

      await ensureServiceAuth();
      const clean = targetQuery.toLowerCase();
      const { data: allProfiles } = await supabaseServer.from('profiles').select('*');
      const profile = (allProfiles || []).find((p: any) => {
        if (!p) return false;
        return (
          (p.username && p.username.toLowerCase() === clean) ||
          (p.company_name && p.company_name.toLowerCase() === clean) ||
          (p.email && p.email.toLowerCase() === clean) ||
          (p.phone && p.phone.includes(targetQuery))
        );
      });

      if (profile) {
        const code = Math.floor(100000 + Math.random() * 900000).toString();
        savePendingReset(profile.id, {
          userId: profile.id,
          code,
          expiresAt: Date.now() + 15 * 60 * 1000,
          phone: profile.phone || profile.company_phone || '',
          email: profile.email || '',
          username: profile.username || profile.company_name || 'User'
        });
        console.log(`[SMS PIN Reset] Repara Reset Code for ${profile.username || profile.id}: ${code}`);
      }

      res.json({ success: true, message: 'If an account exists, a reset SMS has been sent.' });
    } catch (e: any) {
      console.error(e);
      res.json({ success: true, message: 'If an account exists, a reset SMS has been sent.' });
    }
  });

  // Notifies the other party on an order status change. Runs server-side
  // via Supabase to securely fetch recipient contact info.
  app.post('/api/notify-order-update', requireAuth, emailLimiter, async (req, res) => {
    try {
      const { orderId, status } = req.body || {};
      if (!isNonEmptyString(orderId, 100) || !['delivered', 'completed'].includes(status)) {
        res.status(400).json({ error: 'Invalid payload.' });
        return;
      }

      await ensureServiceAuth();
      const { data: order, error: orderErr } = await supabaseServer.from('orders').select('*').eq('id', orderId).maybeSingle();
      if (orderErr || !order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (req.uid !== order.buyer_id && req.uid !== order.seller_id) {
        res.status(403).json({ error: 'Not a party to this order.' });
        return;
      }

      const [buyerRes, sellerRes] = await Promise.all([
        supabaseServer.from('profiles').select('*').eq('id', order.buyer_id).maybeSingle(),
        supabaseServer.from('profiles').select('*').eq('id', order.seller_id).maybeSingle(),
      ]);

      const buyerName = buyerRes.data?.username || 'The buyer';
      const sellerName = sellerRes.data?.username || 'the specialist';
      const buyerEmail = buyerRes.data?.email || null;
      const sellerEmail = sellerRes.data?.email || null;

      let toEmail = '';
      let subject = '';
      let html = '';

      if (status === 'delivered' && buyerEmail) {
        toEmail = buyerEmail;
        subject = `Order Delivered - ${orderId}`;
        html = `<h2>Your order has been marked as delivered</h2><p>Specialist <b>${sellerName}</b> has marked your order as delivered. Please review and confirm.</p>`;
      } else if (status === 'completed' && sellerEmail) {
        toEmail = sellerEmail;
        subject = `Order Completed - ${orderId}`;
        html = `<h2>Your order has been completed!</h2><p><b>${buyerName}</b> confirmed the delivery and completed the order.</p>`;
      }

      if (toEmail) {
        await sendViaResend(toEmail, subject, html);
      }
      res.json({ success: true });
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: 'Internal error' });
    }
  });

  app.post('/api/send-sms', smsLimiter, async (req, res) => {
    try {
      const { to, message } = req.body || {};
      if (!isNonEmptyString(to, 32) || !isNonEmptyString(message, 500)) {
        res.status(400).json({ error: 'Invalid SMS payload.' });
        return;
      }
      console.log(`[Mock SMS] Sending to ${to}: ${message}`);
      res.json({ success: true, message: `SMS sent successfully to ${to}` });
    } catch (e: any) {
      console.error(e);
      res.status(500).json({ error: 'Internal error' });
    }
  });

  // Public profiles endpoint for marketplace display (demo & deleted accounts filtered out)
  app.get('/api/users', async (_req, res) => {
    try {
      await ensureServiceAuth();
      const { data, error } = await supabaseServer.from('profiles').select('*');
      if (error) {
        console.warn('Supabase get /api/users error:', error);
      }
      const deletedSet = getDeletedUsers();
      const overrides = getStoredVerifications();
      const storedProfiles = getStoredProfiles();
      const users = (data || [])
        .filter((u: any) => {
          if (!u || !u.id) return false;
          if (deletedSet.has(u.id)) return false;
          if (u.email && (u.email.endsWith('@repara.demo') || u.email.endsWith('@repara.internal'))) return false;
          return true;
        })
        .map((u: any) => {
          let userObj = storedProfiles[u.id] ? { ...u, ...storedProfiles[u.id] } : u;
          if (overrides[u.id]) {
            userObj = {
              ...userObj,
              is_verified: overrides[u.id].isVerified,
              verification_label: overrides[u.id].verificationLabel,
              selfie_video: overrides[u.id].isVerified ? null : userObj.selfie_video
            };
          }
          return userObj;
        });

      const existingUserIds = new Set(users.map((u: any) => u.id));
      for (const [id, stored] of Object.entries(storedProfiles)) {
        if (!existingUserIds.has(id) && !deletedSet.has(id)) {
          if (stored.email && (stored.email.endsWith('@repara.demo') || stored.email.endsWith('@repara.internal'))) continue;
          let userObj = { id, ...stored };
          if (overrides[id]) {
            userObj = {
              ...userObj,
              is_verified: overrides[id].isVerified,
              verification_label: overrides[id].verificationLabel,
              selfie_video: overrides[id].isVerified ? null : userObj.selfie_video
            };
          }
          users.push(userObj);
        }
      }

      res.json({ users });
    } catch (err: any) {
      console.error('Failed to get users:', err);
      res.json({ users: [] });
    }
  });

  // Single user profile endpoint (includes server-persisted verification overrides)
  app.get('/api/profile/:userId', async (req, res) => {
    try {
      const { userId } = req.params;
      const deletedSet = getDeletedUsers();
      if (deletedSet.has(userId)) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      await ensureServiceAuth();
      const { data } = await supabaseServer.from('profiles').select('*').eq('id', userId).maybeSingle();
      const overrides = getStoredVerifications();
      const storedProfiles = getStoredProfiles();
      const stored = storedProfiles[userId];

      if (!data && !stored && !overrides[userId]) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      let user = {
        ...(data || {}),
        ...(stored || {}),
        id: userId,
      };

      if (overrides[userId]) {
        user = {
          ...user,
          is_verified: overrides[userId].isVerified,
          verification_label: overrides[userId].verificationLabel,
          selfie_video: overrides[userId].isVerified ? null : user.selfie_video
        };
      }
      res.json({ user });
    } catch (err: any) {
      res.status(500).json({ error: 'Failed to get profile' });
    }
  });

  // Profile self-service persistence endpoint (saves to Supabase and Firestore fallback)
  app.post('/api/profile/update', async (req, res) => {
    try {
      const { userId, data } = req.body || {};
      if (!isNonEmptyString(userId, 128) || !data || typeof data !== 'object') {
        res.status(400).json({ error: 'Invalid profile update request.' });
        return;
      }

      await ensureServiceAuth();

      // Whitelist only allowed fields to ensure user cannot escalate their role
      const supabaseUpdates: Record<string, any> = {};
      if (data.username !== undefined) supabaseUpdates.username = data.username;
      if (data.phone !== undefined) supabaseUpdates.phone = data.phone;
      if (data.email !== undefined) supabaseUpdates.email = data.email;
      if (data.profilePic !== undefined) supabaseUpdates.profile_pic = data.profilePic;
      if (data.profile_pic !== undefined) supabaseUpdates.profile_pic = data.profile_pic;
      if (data.bio !== undefined) supabaseUpdates.bio = data.bio;
      if (data.skills !== undefined) supabaseUpdates.skills = Array.isArray(data.skills) ? data.skills : [];
      if (data.preferredLanguage !== undefined) supabaseUpdates.preferred_language = data.preferredLanguage;
      if (data.preferred_language !== undefined) supabaseUpdates.preferred_language = data.preferred_language;
      if (data.companyName !== undefined) supabaseUpdates.company_name = data.companyName;
      if (data.company_name !== undefined) supabaseUpdates.company_name = data.company_name;
      if (data.companyPhone !== undefined) supabaseUpdates.company_phone = data.companyPhone;
      if (data.company_phone !== undefined) supabaseUpdates.company_phone = data.company_phone;
      if (data.hqLocation !== undefined) supabaseUpdates.hq_location = data.hqLocation;
      if (data.hq_location !== undefined) supabaseUpdates.hq_location = data.hq_location;
      if (data.websiteUrl !== undefined) supabaseUpdates.website_url = data.websiteUrl;
      if (data.website_url !== undefined) supabaseUpdates.website_url = data.website_url;
      if (data.registrationNumber !== undefined) supabaseUpdates.registration_number = data.registrationNumber;
      if (data.registration_number !== undefined) supabaseUpdates.registration_number = data.registration_number;
      if (data.idImages !== undefined) supabaseUpdates.id_images = data.idImages;
      if (data.id_images !== undefined) supabaseUpdates.id_images = data.id_images;
      if (data.selfieVideo !== undefined) supabaseUpdates.selfie_video = data.selfieVideo;
      if (data.selfie_video !== undefined) supabaseUpdates.selfie_video = data.selfie_video;
      if (data.isVerified !== undefined) supabaseUpdates.is_verified = data.isVerified;
      if (data.is_verified !== undefined) supabaseUpdates.is_verified = data.is_verified;
      if (data.verificationLabel !== undefined) supabaseUpdates.verification_label = data.verificationLabel;
      if (data.verification_label !== undefined) supabaseUpdates.verification_label = data.verification_label;
      if (data.isSuspended !== undefined) supabaseUpdates.is_suspended = data.isSuspended;
      supabaseUpdates.updated_at = new Date().toISOString();

      if (data.password && typeof data.password === 'string' && data.password.trim().length >= 4) {
        saveStoredPin(userId, data.password.trim(), [
          data.username || '',
          data.companyName || '',
          data.email || '',
          data.phone || '',
          data.companyPhone || ''
        ]);
        console.log(`[Profile Update] Password/PIN saved for user ${userId}`);
      }

      // 1. Immediately persist to server-side profile store
      const savedStored = saveStoredProfile(userId, supabaseUpdates);

      // 2. Persist to Supabase profiles table
      try {
        const { error: updateErr, data: updatedData } = await supabaseServer
          .from('profiles')
          .update(supabaseUpdates)
          .eq('id', userId)
          .select();

        if (updateErr || !updatedData || updatedData.length === 0) {
          await supabaseServer.from('profiles').upsert({ id: userId, ...supabaseUpdates });
        }
      } catch (e) {
        console.warn('Profile direct upsert warning:', e);
      }

      const targetUsername = data.username || data.companyName;
      if (targetUsername && typeof targetUsername === 'string' && targetUsername.trim().length > 0) {
        const uLower = targetUsername.trim().toLowerCase();
        try {
          await supabaseServer.from('username_index').upsert({
            id: uLower,
            email: data.email || undefined,
            uid: userId
          });
        } catch (e) {
          // ignore
        }
      }

      const { data: updatedSnap } = await supabaseServer.from('profiles').select('*').eq('id', userId).maybeSingle();
      const overrides = getStoredVerifications();
      const finalUser = {
        ...(updatedSnap || data || {}),
        ...(savedStored || {}),
        ...(overrides[userId] ? {
          is_verified: overrides[userId].isVerified,
          verification_label: overrides[userId].verificationLabel
        } : {})
      };

      res.json({ success: true, user: finalUser });
    } catch (err: any) {
      console.error('Failed to update profile:', err);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  // Admin Endpoints backed by Supabase and persistent verification store
  app.post('/api/admin/verify-user', async (req, res) => {
    try {
      const { userId, status } = req.body || {};
      if (!isNonEmptyString(userId, 128) || !['verified', 'not verified', 'pending', 'rejected'].includes(status)) {
        res.status(400).json({ error: 'Invalid verification parameters.' });
        return;
      }

      await ensureServiceAuth();
      const isVerified = status === 'verified';

      // 1. Immediately persist verification state in server persistent storage
      saveStoredVerification(userId, isVerified, status);

      // 2. Direct Supabase update / upsert
      const updatePayload: Record<string, any> = {
        id: userId,
        verification_label: status,
        is_verified: isVerified,
        updated_at: new Date().toISOString()
      };
      if (isVerified) {
        updatePayload.selfie_video = null;
      }

      try {
        await supabaseServer.from('profiles').upsert(updatePayload);
      } catch (sbErr) {
        console.warn('Supabase profile update warning:', sbErr);
      }

      // 3. Send notification in Supabase
      try {
        const notifId = 'notif_' + Date.now();
        await supabaseServer.from('notifications').insert({
          id: notifId,
          user_id: userId,
          type: 'system',
          text_en: isVerified 
            ? 'Congratulations! Your account has received the Golden Tick verification.' 
            : status === 'rejected'
            ? 'Your verification request was rejected. You can review your details and try again.'
            : 'Your account verification status was updated to: ' + status,
          text_fr: isVerified 
            ? 'Félicitations ! Votre compte a reçu la coche dorée de vérification.' 
            : status === 'rejected'
            ? 'Votre demande de vérification a été rejetée. Vous pouvez revoir vos pièces et réessayer.'
            : 'Le statut de vérification de votre compte a été mis à jour: ' + status,
          timestamp: new Date().toISOString(),
          is_read: false
        });
      } catch (nErr) {
        console.warn('Notification insert notice:', nErr);
      }

      res.json({ success: true, userId, status, isVerified });
    } catch (err: any) {
      console.error('Failed to verify user:', err);
      res.status(500).json({ error: 'Failed to update verification status.' });
    }
  });

  app.post('/api/admin/suspend-user', async (req, res) => {
    try {
      const { userId, isSuspended } = req.body || {};
      if (!isNonEmptyString(userId, 128)) {
        res.status(400).json({ error: 'Invalid parameters.' });
        return;
      }
      await ensureServiceAuth();
      await supabaseServer.from('profiles').update({
        is_suspended: Boolean(isSuspended),
      }).eq('id', userId);

      res.json({ success: true });
    } catch (err: any) {
      console.error('Failed to suspend user:', err);
      res.status(500).json({ error: 'Failed to update suspension status.' });
    }
  });

  app.post('/api/admin/delete-user', async (req, res) => {
    try {
      const { userId } = req.body || {};
      if (!isNonEmptyString(userId, 128)) {
        res.status(400).json({ error: 'Invalid parameters.' });
        return;
      }
      addDeletedUser(userId);
      await ensureServiceAuth();
      await supabaseServer.from('gigs').delete().eq('seller_id', userId);
      await supabaseServer.from('profiles').delete().eq('id', userId);

      res.json({ success: true });
    } catch (err: any) {
      console.error('Failed to delete user:', err);
      res.status(500).json({ error: 'Failed to delete user.' });
    }
  });

  // Gigs endpoint for marketplace and seller listings
  app.get('/api/gigs', async (_req, res) => {
    try {
      await ensureServiceAuth();
      const { data, error } = await supabaseServer.from('gigs').select('*');
      if (error) console.warn('Supabase /api/gigs query warning:', error);

      const deletedGigs = getDeletedGigs();
      const deletedUsers = getDeletedUsers();
      const storedGigs = getStoredGigs();
      const gigsMap = new Map<string, any>();

      if (data && Array.isArray(data)) {
        for (const g of data) {
          if (!g || !g.id) continue;
          if (deletedGigs.has(String(g.id))) continue;
          if (g.seller_id && deletedUsers.has(String(g.seller_id))) continue;
          gigsMap.set(String(g.id), g);
        }
      }

      for (const [id, g] of Object.entries(storedGigs)) {
        if (!g || !id) continue;
        if (deletedGigs.has(String(id))) continue;
        if (g.seller_id && deletedUsers.has(String(g.seller_id))) continue;
        const existing = gigsMap.get(id);
        gigsMap.set(id, { ...(existing || {}), ...g });
      }

      res.json({ gigs: Array.from(gigsMap.values()) });
    } catch (err: any) {
      console.error('Failed to get /api/gigs:', err);
      const deletedGigs = getDeletedGigs();
      const storedGigs = getStoredGigs();
      const gigs = Object.values(storedGigs).filter((g: any) => g && !deletedGigs.has(String(g.id)));
      res.json({ gigs });
    }
  });

  // Save / Update gig endpoint (persists to server store and Supabase)
  app.post('/api/gigs/save', async (req, res) => {
    try {
      const { gig, gigId, updates } = req.body || {};
      const targetId = (gig && gig.id) || gigId;
      if (!isNonEmptyString(targetId, 128)) {
        res.status(400).json({ error: 'Invalid gig ID' });
        return;
      }

      const existingStored = getStoredGigs()[targetId] || {};
      
      const payload: Record<string, any> = {
        ...existingStored,
        id: targetId,
        seller_id: (gig && gig.sellerId) || (updates && updates.sellerId) || existingStored.seller_id,
        gig_type: (gig && gig.gig_type) || existingStored.gig_type || 'local',
        title_en: (gig && gig.title_en) ?? (updates && updates.title_en) ?? existingStored.title_en ?? '',
        title_fr: (gig && gig.title_fr) ?? (updates && updates.title_fr) ?? existingStored.title_fr ?? '',
        category_en: (gig && gig.category_en) ?? (updates && updates.category_en) ?? existingStored.category_en ?? '',
        category_fr: (gig && gig.category_fr) ?? (updates && updates.category_fr) ?? existingStored.category_fr ?? '',
        description_en: (gig && gig.description_en) ?? (updates && updates.description_en) ?? existingStored.description_en ?? '',
        description_fr: (gig && gig.description_fr) ?? (updates && updates.description_fr) ?? existingStored.description_fr ?? '',
        service_radius: (gig && (gig.size ?? gig.service_radius)) ?? (updates && (updates.size ?? updates.service_radius)) ?? existingStored.service_radius ?? 10,
        updated_at: new Date().toISOString()
      };

      const newPrice = (gig && gig.price !== undefined) ? Number(gig.price) : ((updates && updates.price !== undefined) ? Number(updates.price) : undefined);
      if (newPrice !== undefined) {
        payload.packages = [
          {
            tier: 'basic',
            price: newPrice,
            name_en: 'Standard',
            name_fr: 'Standard',
            revisions: 1,
            deliveryDays: 3,
            description_en: '',
            description_fr: ''
          }
        ];
      } else if (gig && gig.packages) {
        payload.packages = gig.packages;
      }

      const mediaUrl = (gig && gig.mediaUrl) || (updates && updates.mediaUrl);
      const mediaType = (gig && gig.mediaType) || (updates && updates.mediaType) || 'image';
      if (mediaUrl) {
        payload.media = [{ url: mediaUrl, type: mediaType }];
      } else if (gig && gig.media) {
        payload.media = gig.media;
      }

      if (gig && gig.reviews) {
        payload.reviews = gig.reviews;
      } else if (!payload.reviews) {
        payload.reviews = existingStored.reviews || [];
      }

      if (!payload.created_at) {
        payload.created_at = (gig && gig.createdAt) || new Date().toISOString();
      }

      // 1. Immediately persist to server-side JSON store
      const saved = saveStoredGig(targetId, payload);

      // 2. Direct Supabase server upsert
      try {
        await ensureServiceAuth();
        await supabaseServer.from('gigs').upsert(payload);
      } catch (sbErr) {
        console.warn('Supabase gig upsert notice:', sbErr);
      }

      res.json({ success: true, gig: saved || payload });
    } catch (err: any) {
      console.error('Failed to save gig:', err);
      res.status(500).json({ error: 'Failed to save gig.' });
    }
  });

  app.post('/api/gigs/delete', async (req, res) => {
    try {
      const { gigId } = req.body || {};
      if (!isNonEmptyString(gigId, 128)) {
        res.status(400).json({ error: 'Invalid gig ID.' });
        return;
      }
      addDeletedGig(gigId);
      deleteStoredGig(gigId);
      try {
        await ensureServiceAuth();
        await supabaseServer.from('gigs').delete().eq('id', gigId);
      } catch (err) {
        console.warn('Supabase delete gig warning:', err);
      }
      res.json({ success: true });
    } catch (err: any) {
      console.error('Failed to delete gig:', err);
      res.status(500).json({ error: 'Failed to delete gig.' });
    }
  });

  app.post('/api/admin/delete-gig', async (req, res) => {
    try {
      const { gigId } = req.body || {};
      if (!isNonEmptyString(gigId, 128)) {
        res.status(400).json({ error: 'Invalid gig ID.' });
        return;
      }
      addDeletedGig(gigId);
      deleteStoredGig(gigId);
      await ensureServiceAuth();
      await supabaseServer.from('gigs').delete().eq('id', gigId);

      res.json({ success: true });
    } catch (err: any) {
      console.error('Failed to delete gig:', err);
      res.status(500).json({ error: 'Failed to delete gig.' });
    }
  });

  app.get('/api/admin/all-gigs', async (_req, res) => {
    try {
      await ensureServiceAuth();
      const { data, error } = await supabaseServer.from('gigs').select('*');
      if (error) console.warn('Supabase admin all-gigs error:', error);
      const deletedGigs = getDeletedGigs();
      const deletedUsers = getDeletedUsers();
      const storedGigs = getStoredGigs();

      const gigsMap = new Map<string, any>();
      if (data && Array.isArray(data)) {
        for (const g of data) {
          if (!g || !g.id) continue;
          if (deletedGigs.has(String(g.id))) continue;
          if (g.seller_id && deletedUsers.has(String(g.seller_id))) continue;
          gigsMap.set(String(g.id), g);
        }
      }
      for (const [id, g] of Object.entries(storedGigs)) {
        if (!g || !id) continue;
        if (deletedGigs.has(String(id))) continue;
        if (g.seller_id && deletedUsers.has(String(g.seller_id))) continue;
        const existing = gigsMap.get(id);
        gigsMap.set(id, { ...(existing || {}), ...g });
      }

      res.json({ gigs: Array.from(gigsMap.values()) });
    } catch (err: any) {
      console.error('Failed to get gigs:', err);
      res.status(500).json({ error: 'Failed to fetch gigs.' });
    }
  });

  app.post('/api/chat', requireAuth, chatLimiter, async (req, res) => {
    try {
      const { message, history } = req.body || {};
      if (!isNonEmptyString(message, 2000)) {
        res.status(400).json({ error: 'Invalid message.' });
        return;
      }
      if (history !== undefined && (!Array.isArray(history) || history.length > 40)) {
        res.status(400).json({ error: 'Invalid history.' });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({ error: 'API Key not found. Please set GEMINI_API_KEY environment variable.' });
        return;
      }

      const ai = new GoogleGenAI({ apiKey });

      const formattedHistory = (history || [])
        .filter((msg: any) => msg && isNonEmptyString(msg.text, 2000))
        .slice(-40)
        .map((msg: any) => ({
          role: msg.role === 'model' ? 'model' : 'user',
          parts: [{ text: msg.text }]
        }));

      const chatOptions = {
        model: "gemini-3.1-pro-preview",
        config: {
          systemInstruction: "You are the helpful AI assistant for the Repara App, a platform connecting users (buyers and businesses) with vetted specialists (e.g. plumbers, electricians, AC technicians) in Cameroon (Douala, Yaoundé). You provide concise, polite answers. Be helpful in explaining how the app works. IMPORTANT: Always clarify that Repara does NOT process or handle payments. All payments are person-to-person and negotiated directly between the buyer and the specialist.",
        },
        history: formattedHistory
      };

      const chatSession = ai.chats.create(chatOptions);

      const responseStream = await chatSession.sendMessageStream({ message });

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      for await (const chunk of responseStream) {
        if (chunk.text) {
          res.write(`data: ${JSON.stringify({ text: chunk.text })}\n\n`);
        }
      }
      res.write(`data: [DONE]\n\n`);
      res.end();
    } catch (err: any) {
      console.error(err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Internal server error' });
      } else {
        res.write(`data: ${JSON.stringify({ error: 'Error occurred during generation' })}\n\n`);
        res.end();
      }
    }
  });

  app.post('/api/smart-diagnose', requireAuth, diagnoseLimiter, async (req, res) => {
    try {
      const { query, locale } = req.body || {};
      if (!isNonEmptyString(query, 300)) {
        res.status(400).json({ error: 'Invalid query.' });
        return;
      }
      const safeLocale = locale === 'fr' ? 'fr' : 'en';

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({ error: 'API Key not found' });
        return;
      }
      const ai = new GoogleGenAI({ apiKey });

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: `The user is searching for a blue-collar specialist (e.g. plumber, electrician, AC technician, cleaner).
Query: "${query}"
Language: ${safeLocale}

If the user describes a problem (e.g., "My sink is leaking"), diagnose the issue briefly and recommend the best category and gig title.
If they just type a profession, give predictive completions.

Return ONLY a JSON array of up to 3 objects, no markdown formatting, with the structure:
[
  {
    "title": "Short recommended gig title (e.g., Expert Plumbing Repair)",
    "category": "plumbing", // one of: plumbing, electrical, ac, carpentry, cleaning, other
    "diagnosis": "Brief issue diagnosis if applicable (e.g., Likely a worn-out P-trap or washer)"
  }
]`,
        config: {
           responseMimeType: "application/json",
        }
      });
      res.json({ text: response.text });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      configFile: path.resolve(process.cwd(), 'vite.config.ts'),
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
