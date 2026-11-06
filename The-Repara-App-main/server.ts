import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { Resend } from 'resend';
import rateLimit from 'express-rate-limit';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };

// Firebase Admin relies on Application Default Credentials, which are
// provided automatically on Cloud Run / GCP. For local development, run
// `gcloud auth application-default login` or set GOOGLE_APPLICATION_CREDENTIALS.
if (!getApps().length) {
  initializeApp({ projectId: firebaseConfig.projectId });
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
 * Requires a valid Firebase ID token in `Authorization: Bearer <token>`.
 * This is what stops an anonymous script from burning our Gemini/Resend
 * quota — every AI or email call must come from a signed-in Repara user.
 */
const requireAuth: express.RequestHandler = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      res.status(401).json({ error: 'Missing or malformed Authorization header.' });
      return;
    }
    const decoded = await getAuth().verifyIdToken(token);
    req.uid = decoded.uid;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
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
  const PORT = 3000;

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
  const passwordResetLimiter = rateLimit({ windowMs: 15 * 60_000, max: 5, standardHeaders: true, legacyHeaders: false });
  app.post('/api/request-password-reset', passwordResetLimiter, async (req, res) => {
    const genericOk = () => res.json({ success: true, message: 'If an account exists, a reset SMS has been sent.' });
    try {
      const { username, email } = req.body || {};
      if (!isNonEmptyString(username, 100) && !isNonEmptyString(email, 254)) {
        res.status(400).json({ error: 'Provide a username or email.' });
        return;
      }

      const dbAdmin = getFirestore();
      let snap = null;
      if (isNonEmptyString(email, 254)) {
        const q = await dbAdmin.collection('users').where('email', '==', email).limit(1).get();
        if (!q.empty) snap = q.docs[0];
      }
      if (!snap && isNonEmptyString(username, 100)) {
        const q = await dbAdmin.collection('users').where('username', '==', username).limit(1).get();
        if (!q.empty) snap = q.docs[0];
      }

      if (!snap) {
        genericOk();
        return;
      }

      const privateSnap = await dbAdmin.collection('users').doc(snap.id).collection('private').doc('contact').get();
      const targetPhone = privateSnap.exists ? (privateSnap.data()?.phone || privateSnap.data()?.companyPhone) : null;
      if (!targetPhone) {
        genericOk();
        return;
      }

      console.log(`[Mock SMS] Sending to ${targetPhone}: Repara: Click here to reset your password: https://repara.app/reset?token=mock_token_123`);
      genericOk();
    } catch (e: any) {
      console.error(e);
      // Still don't leak account existence on internal errors.
      genericOk();
    }
  });

  // Notifies the other party on an order status change. Runs server-side
  // with Admin SDK because the caller (buyer or seller) isn't allowed to
  // read the other party's private/contact doc directly — but the server
  // can, once it has verified the caller is actually one of the two
  // parties on this specific order.
  app.post('/api/notify-order-update', requireAuth, emailLimiter, async (req, res) => {
    try {
      const { orderId, status } = req.body || {};
      if (!isNonEmptyString(orderId, 100) || !['delivered', 'completed'].includes(status)) {
        res.status(400).json({ error: 'Invalid payload.' });
        return;
      }

      const dbAdmin = getFirestore();
      const orderSnap = await dbAdmin.collection('orders').doc(orderId).get();
      if (!orderSnap.exists) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const order = orderSnap.data()!;
      if (req.uid !== order.buyerId && req.uid !== order.sellerId) {
        res.status(403).json({ error: 'Not a party to this order.' });
        return;
      }

      const [buyerPub, sellerPub, buyerPriv, sellerPriv] = await Promise.all([
        dbAdmin.collection('users').doc(order.buyerId).get(),
        dbAdmin.collection('users').doc(order.sellerId).get(),
        dbAdmin.collection('users').doc(order.buyerId).collection('private').doc('contact').get(),
        dbAdmin.collection('users').doc(order.sellerId).collection('private').doc('contact').get(),
      ]);

      const buyerName = buyerPub.data()?.username || 'The buyer';
      const sellerName = sellerPub.data()?.username || 'the specialist';
      const buyerEmail = buyerPriv.exists ? buyerPriv.data()?.email : null;
      const sellerEmail = sellerPriv.exists ? sellerPriv.data()?.email : null;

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
      server: { middlewareMode: true },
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
