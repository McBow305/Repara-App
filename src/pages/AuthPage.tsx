import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { backend, LoginOutcome } from '../services/backend';
import {
  Briefcase,
  User as UserIcon,
  CheckCircle,
  Upload,
  ArrowRight,
  KeyRound,
  Eye,
  EyeOff,
  ShieldCheck,
  Smartphone,
  RefreshCw,
} from 'lucide-react';
import { motion } from 'motion/react';
import { HoneypotField, useSpamGuard } from '../utils/spamProtection';
import { usePageSeo } from '../utils/seo';
import {
  DirectionalSlide,
  MagneticButton,
  MorphIcon,
  SlidingTabs,
  SpotlightCard,
} from '../components/MotionPrimitives';

export const AuthPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { login } = useAuth();
  const { t, locale, setLocale } = useLanguage();

  const initialTab = searchParams.get('tab') || 'freelancer';
  const [roleMode, setRoleMode] = useState<'freelancer' | 'business'>(
    initialTab as 'freelancer' | 'business'
  );
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [flowState, setFlowState] = useState<'form' | 'businessDocs' | 'forgotPassword' | 'adminSetup'>('form');
  const [slideDirection, setSlideDirection] = useState(1);
  const [showAuthPassword, setShowAuthPassword] = useState(false);

  const changeFlowState = (next: 'form' | 'businessDocs' | 'forgotPassword' | 'adminSetup', dir?: number) => {
    const order = { form: 0, businessDocs: 1, forgotPassword: 1, adminSetup: 1 };
    setSlideDirection(dir ?? (order[next] >= order[flowState] ? 1 : -1));
    setFlowState(next);
  };

  const changeAuthMode = (next: 'login' | 'signup') => {
    setSlideDirection(next === 'signup' ? 1 : -1);
    setAuthMode(next);
  };

  const changeRoleMode = (next: 'freelancer' | 'business') => {
    setSlideDirection(next === 'business' ? 1 : -1);
    setRoleMode(next);
    setFlowState('form');
  };

  // Dynamic SEO Meta Titles & Descriptions
  const seoTitle =
    flowState === 'adminSetup'
      ? 'Admin Setup — Repara'
      : flowState === 'forgotPassword'
      ? 'Reset Your Account PIN — Repara Cameroon'
      : authMode === 'signup'
      ? 'Create a Repara Account — Pros & Businesses'
      : 'Sign In to Repara — Trusted Pros in Cameroon';

  const seoDescription =
    locale === 'fr'
      ? 'Connectez-vous ou créez votre compte Repara pour trouver ou proposer des services de réparation vérifiés partout au Cameroun.'
      : 'Sign in or create your Repara account to connect with verified plumbers, electricians, and skilled artisans across Cameroon.';

  usePageSeo({
    title: seoTitle,
    description: seoDescription,
    canonicalPath: '/auth',
    locale,
  });

  // Anti-spam guard across all auth forms
  const spamGuard = useSpamGuard({ minDwellMs: 350, cooldownMs: 900 });

  // First-run Admin Setup state (used only if no admin password is configured on server yet)
  const [adminConfigured, setAdminConfigured] = useState(true);
  const [setupUsername, setSetupUsername] = useState('OCTOPUS INC');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');

  // Forgot PIN / Password state
  const [pinResetStep, setPinResetStep] = useState<'request' | 'verify' | 'done'>('request');
  const [pinResetIdentifier, setPinResetIdentifier] = useState('');
  const [pinResetUserId, setPinResetUserId] = useState('');
  const [pinResetMaskedContact, setPinResetMaskedContact] = useState('');
  const [pinResetTargetName, setPinResetTargetName] = useState('');
  const [pinResetCode, setPinResetCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [showNewPin, setShowNewPin] = useState(false);
  const [pinResetSuccessMsg, setPinResetSuccessMsg] = useState('');

  const [formData, setFormData] = useState({
    username: '',
    phone: '',
    password: '',
    companyName: '',
    email: '',
    companyPhone: '',
    registrationNumber: '',
    documentUrl: '',
    ceoIdFront: '',
    ceoIdBack: '',
  });

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [termsConsent, setTermsConsent] = useState(false);

  useEffect(() => {
    if (searchParams.get('tab') === 'business') {
      setRoleMode('business');
    } else {
      setRoleMode('freelancer');
    }
  }, [searchParams]);

  useEffect(() => {
    backend
      .getAdminSetupStatus()
      .then((s) => setAdminConfigured(Boolean(s.adminConfigured)))
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const spamCheck = spamGuard.validateBeforeSubmit(
      [formData.username, formData.companyName, formData.email],
      locale
    );
    if (!spamCheck.ok) {
      setError(spamCheck.reason);
      return;
    }

    if (authMode === 'login') {
      setLoading(true);
      try {
        const creds =
          roleMode === 'freelancer'
            ? { username: formData.username, password: formData.password }
            : { email: formData.email, password: formData.password };

        const outcome = await backend.loginWithDetails(creds, spamCheck.spamMeta);

        if (outcome.user) {
          login(outcome.user);
          if (outcome.user.role === 'admin') navigate('/admin');
          else if (outcome.user.role === 'business') navigate('/business-dashboard');
          else navigate('/marketplace');
        } else {
          setError(locale === 'en' ? 'Invalid credentials' : 'Identifiants invalides');
        }
      } catch (err: any) {
        if (err?.requiresAdminSetup) {
          setFlowState('adminSetup');
          setSetupUsername(formData.username.trim() || 'OCTOPUS INC');
          setError('');
          spamGuard.resetTimer();
        } else {
          setError(err.message || (locale === 'en' ? 'An error occurred' : 'Une erreur est survenue'));
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    if (authMode === 'signup' && !termsConsent) {
      setError(
        locale === 'en'
          ? 'Please agree to the Terms & Conditions and Privacy Policy.'
          : 'Veuillez accepter les Conditions Générales et la Politique de Confidentialité.'
      );
      return;
    }

    if (flowState === 'form') {
      if (roleMode === 'business') {
        setFlowState('businessDocs');
        spamGuard.resetTimer();
      } else {
        finalizeRegistration(spamCheck.spamMeta);
      }
    }
  };

  const handleAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const spamCheck = spamGuard.validateBeforeSubmit([setupUsername], locale);
    if (!spamCheck.ok) {
      setError(spamCheck.reason);
      return;
    }
    if (!setupUsername.trim()) {
      setError(locale === 'en' ? 'Admin username is required.' : 'Nom d’utilisateur requis.');
      return;
    }
    if (setupPassword.trim().length < 6) {
      setError(
        locale === 'en'
          ? 'Admin password must be at least 6 characters.'
          : 'Le mot de passe admin doit contenir au moins 6 caractères.'
      );
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setError(locale === 'en' ? 'Passwords do not match.' : 'Les mots de passe ne correspondent pas.');
      return;
    }
    setLoading(true);
    try {
      const outcome = await backend.setupAdminAccount(setupUsername, setupPassword.trim(), spamCheck.spamMeta);
      setAdminConfigured(true);
      login(outcome.user);
      navigate('/admin');
    } catch (err: any) {
      setError(err.message || 'Unable to set up admin password.');
    } finally {
      setLoading(false);
    }
  };

  const handleBusinessDocsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const spamCheck = spamGuard.validateBeforeSubmit([formData.registrationNumber], locale);
    if (!spamCheck.ok) {
      setError(spamCheck.reason);
      return;
    }
    if (
      !formData.registrationNumber ||
      !formData.documentUrl ||
      !formData.ceoIdFront ||
      !formData.ceoIdBack
    ) {
      setError(
        locale === 'en'
          ? 'Please complete all documents'
          : 'Veuillez compléter tous les documents'
      );
      return;
    }
    finalizeRegistration(spamCheck.spamMeta);
  };

  const handleRequestPinReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const spamCheck = spamGuard.validateBeforeSubmit([pinResetIdentifier], locale);
    if (!spamCheck.ok) {
      setError(spamCheck.reason);
      return;
    }

    const idf = pinResetIdentifier.trim();
    if (!idf) {
      setError(
        locale === 'en'
          ? 'Please enter your username, phone number, or email.'
          : "Veuillez saisir votre nom d'utilisateur, téléphone ou email."
      );
      return;
    }

    setLoading(true);
    try {
      const res = await backend.requestPinReset(idf, spamCheck.spamMeta);
      setPinResetUserId(res.userId);
      setPinResetTargetName(res.username || idf);
      setPinResetMaskedContact(res.maskedContact || res.maskedPhone || '••••');
      setPinResetCode('');
      setPinResetStep('verify');
      spamGuard.resetTimer();
    } catch (err: any) {
      setError(
        err.message ||
          (locale === 'en'
            ? 'Failed to find account. Please check your details.'
            : 'Compte introuvable. Veuillez vérifier vos informations.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const spamCheck = spamGuard.validateBeforeSubmit([], locale);
    if (!spamCheck.ok) {
      setError(spamCheck.reason);
      return;
    }

    const cleanCode = pinResetCode.trim();
    if (!cleanCode || cleanCode.length < 6) {
      setError(
        locale === 'en'
          ? 'Please enter the 6-digit verification code.'
          : 'Veuillez saisir le code de vérification à 6 chiffres.'
      );
      return;
    }

    const cleanPin = newPin.trim();
    if (cleanPin.length < 4) {
      setError(
        locale === 'en'
          ? 'New PIN / password must be at least 4 digits/characters.'
          : 'Le nouveau code PIN / mot de passe doit comporter au moins 4 caractères.'
      );
      return;
    }

    if (cleanPin !== confirmNewPin.trim()) {
      setError(
        locale === 'en'
          ? 'PINs / Passwords do not match.'
          : 'Les codes PIN / mots de passe ne correspondent pas.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await backend.verifyAndResetPin(
        pinResetUserId,
        cleanCode,
        cleanPin,
        spamCheck.spamMeta
      );
      setPinResetSuccessMsg(
        res.message ||
          (locale === 'en' ? 'PIN reset successfully!' : 'Code PIN réinitialisé avec succès !')
      );
      setPinResetStep('done');
      setFormData((prev) => ({
        ...prev,
        username: pinResetTargetName || pinResetIdentifier,
        email: pinResetIdentifier.includes('@') ? pinResetIdentifier : prev.email,
        password: cleanPin,
      }));
    } catch (err: any) {
      setError(
        err.message ||
          (locale === 'en'
            ? 'Verification failed. Please check the code.'
            : 'Échec de la vérification. Vérifiez le code.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleBackToLoginFromReset = () => {
    setFlowState('form');
    setAuthMode('login');
    setPinResetStep('request');
    setError('');
    spamGuard.resetTimer();
  };

  const handleQuickLoginAfterReset = async () => {
    setLoading(true);
    setError('');
    try {
      const creds = {
        username: formData.username || pinResetTargetName || pinResetIdentifier,
        password: newPin || formData.password,
      };
      const outcome = await backend.loginWithDetails(creds, spamGuard.getSpamPayload());
      if (outcome.user) {
        login(outcome.user);
        if (outcome.user.role === 'business') navigate('/business-dashboard');
        else if (outcome.user.role === 'admin') navigate('/admin');
        else navigate('/marketplace');
      } else {
        handleBackToLoginFromReset();
      }
    } catch {
      handleBackToLoginFromReset();
    } finally {
      setLoading(false);
    }
  };

  const finalizeRegistration = async (spamMeta?: any) => {
    setLoading(true);
    try {
      const user =
        roleMode === 'freelancer'
          ? await backend.registerUser({
              username: formData.username,
              phone: formData.phone,
              email: formData.email || undefined,
              password: formData.password,
              preferredLanguage: locale,
              _spam: spamMeta,
            })
          : await backend.registerBusiness({
              companyName: formData.companyName,
              email: formData.email,
              companyPhone: formData.companyPhone,
              password: formData.password,
              hqLocation: 'Douala',
              registrationNumber: formData.registrationNumber,
              documentUrl: formData.documentUrl,
              idImages: { front: formData.ceoIdFront, back: formData.ceoIdBack },
              preferredLanguage: locale,
              _spam: spamMeta,
            });

      if (user) {
        login(user);
        if (user.role === 'business') navigate('/business-dashboard');
        else navigate('/marketplace');
      }
    } catch (err: any) {
      setError(
        err.message || (locale === 'en' ? 'An error occurred' : 'Une erreur est survenue')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDocumentSelection = (
    field: 'documentUrl' | 'ceoIdFront' | 'ceoIdBack',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedImages = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const allowedDocs = [...allowedImages, 'application/pdf'];
    const allowed = field === 'documentUrl' ? allowedDocs : allowedImages;
    if (!allowed.includes(file.type)) {
      setError(
        locale === 'en'
          ? field === 'documentUrl'
            ? 'Only JPG, PNG, WebP, or PDF documents are permitted.'
            : 'Only JPG, PNG, or WebP ID photos are permitted.'
          : field === 'documentUrl'
          ? 'Seuls les fichiers JPG, PNG, WebP ou PDF sont autorisés.'
          : 'Seules les photos JPG, PNG ou WebP sont autorisées.'
      );
      e.target.value = '';
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError(locale === 'en' ? 'File must be under 3MB' : 'Fichier inférieur à 3 Mo requis');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      setFormData((prev) => ({ ...prev, [field]: res }));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="min-h-screen bg-futuristic flex flex-col items-center justify-center p-3 sm:p-6 relative overflow-x-hidden w-full max-w-[100vw] py-12 sm:py-6">
      <div className="absolute top-3 right-3 sm:top-6 sm:right-6 z-50">
        <SlidingTabs<'en' | 'fr'>
          layoutId="authLocalePill"
          value={locale}
          onChange={setLocale}
          items={[
            { value: 'en', label: 'EN', ariaLabel: 'English' },
            { value: 'fr', label: 'FR', ariaLabel: 'Français' },
          ]}
          containerClassName="gap-1 bg-coffee/80 backdrop-blur-md p-1 rounded-full border border-cream/20"
          tabClassName="px-2.5 sm:px-3 py-1 rounded-full text-xs sm:text-sm font-medium"
          activeTabClassName="text-coffee font-bold"
          inactiveTabClassName="text-cream hover:text-gold"
          indicatorClassName="bg-cream rounded-full shadow-sm"
        />
      </div>

      <SpotlightCard
        spotlightColor="rgba(255, 215, 0, 0.1)"
        spotlightSize={320}
        className={`w-full ${
          flowState === 'businessDocs' ? 'max-w-2xl' : 'max-w-md'
        } bg-coffee-dark border border-cream/20 rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.5)] transition-[max-width] duration-300 mx-auto`}
      >
        {(authMode === 'login' || flowState === 'form') && flowState !== 'adminSetup' && (
          <SlidingTabs<'freelancer' | 'business'>
            layoutId="authRoleTab"
            value={roleMode}
            onChange={changeRoleMode}
            items={[
              {
                value: 'freelancer',
                label: (
                  <>
                    <UserIcon size={16} className="shrink-0" />
                    <span>{locale === 'en' ? 'Standard User' : 'Utilisateur Standard'}</span>
                  </>
                ),
              },
              {
                value: 'business',
                label: (
                  <>
                    <Briefcase size={16} className="shrink-0" />
                    <span>{locale === 'en' ? 'For Business' : 'Pour Entreprise'}</span>
                  </>
                ),
              },
            ]}
            containerClassName="bg-coffee/50 w-full"
            tabClassName="flex-1 py-3 sm:py-4 px-2 font-display text-xs sm:text-sm font-medium"
            activeTabClassName="text-gold"
            inactiveTabClassName="text-cream/60 hover:text-cream"
            indicatorClassName="bg-coffee-dark border-t-2 border-gold"
          />
        )}

        <div className="p-4 sm:p-8 relative z-10">
          <div className="text-center mb-6 sm:mb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-cream">
              {flowState === 'adminSetup'
                ? locale === 'en'
                  ? 'First-Time Admin Setup'
                  : 'Configuration Admin Initiale'
                : flowState === 'forgotPassword'
                ? locale === 'en'
                  ? 'Reset PIN / Password'
                  : 'Réinitialiser le Code PIN'
                : flowState === 'businessDocs'
                ? locale === 'en'
                  ? 'Business Verification'
                  : "Vérification de l'entreprise"
                : authMode === 'login'
                ? locale === 'en'
                  ? 'Welcome Back'
                  : 'Bienvenue'
                : locale === 'en'
                ? 'Create an Account'
                : 'Créer un Compte'}
            </h2>
            <p className="text-cream/60 text-sm mt-2">
              {flowState === 'adminSetup'
                ? locale === 'en'
                  ? 'Claim administrator access by choosing your admin username and password.'
                  : 'Définissez le nom d’utilisateur et le mot de passe administrateur.'
                : flowState === 'forgotPassword'
                ? locale === 'en'
                  ? 'Recover access to your account with a secure 6-digit code.'
                  : "Récupérez l'accès à votre compte grâce à un code sécurisé à 6 chiffres."
                : flowState === 'businessDocs'
                ? locale === 'en'
                  ? 'Please provide required documentation before accessing your workspace.'
                  : "Veuillez fournir les documents requis avant d'accéder à l'espace."
                : roleMode === 'freelancer'
                ? locale === 'en'
                  ? 'Access the freelance marketplace'
                  : 'Accédez au marché freelance'
                : locale === 'en'
                ? 'Manage your corporate projects'
                : "Gérez vos projets d'entreprise"}
            </p>
          </div>

          {error && (
            <div className="bg-red-500/20 border border-red-500/50 text-red-200 p-3 rounded-lg text-sm mb-6 text-center">
              {error}
            </div>
          )}

          <DirectionalSlide
            slideKey={`${flowState}-${authMode}-${roleMode}-${pinResetStep}`}
            direction={slideDirection}
            distance={30}
          >
            {flowState === 'form' && (
              <div>
                <form onSubmit={handleSubmit} className="space-y-4 relative">
                  <HoneypotField value={spamGuard.honeypot} onChange={spamGuard.setHoneypot} />

                  {roleMode === 'freelancer' ? (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-cream/80 mb-1">
                          {locale === 'en' ? 'Username / Email' : "Nom d'utilisateur / Email"}
                        </label>
                        <input
                          type="text"
                          required
                          value={formData.username}
                          onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                          className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors"
                        />
                      </div>
                      {authMode === 'signup' && (
                        <>
                          <div>
                            <label className="block text-sm font-medium text-cream/80 mb-1">
                              {locale === 'en' ? 'Email Address' : 'Adresse Email'}
                            </label>
                            <input
                              type="email"
                              required
                              value={formData.email}
                              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                              placeholder="name@example.com"
                              className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-cream/80 mb-1">
                              {locale === 'en' ? 'Phone Number' : 'Numéro de Téléphone'}
                            </label>
                            <input
                              type="text"
                              required
                              value={formData.phone}
                              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                              placeholder="+237 6..."
                              className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors"
                            />
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      {authMode === 'signup' && (
                        <div>
                          <label className="block text-sm font-medium text-cream/80 mb-1">
                            {locale === 'en' ? 'Company Name' : "Nom de l'entreprise"}
                          </label>
                          <input
                            type="text"
                            required
                            value={formData.companyName}
                            onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                            className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block text-sm font-medium text-cream/80 mb-1">
                          {locale === 'en' ? 'Email Address' : 'Adresse Email'}
                        </label>
                        <input
                          type="email"
                          required
                          value={formData.email}
                          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                          className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors"
                        />
                      </div>
                      {authMode === 'signup' && (
                        <div>
                          <label className="block text-sm font-medium text-cream/80 mb-1">
                            {locale === 'en' ? 'Mobile Number' : 'Numéro de Mobile'}
                          </label>
                          <input
                            type="text"
                            required
                            value={formData.companyPhone}
                            onChange={(e) => setFormData({ ...formData, companyPhone: e.target.value })}
                            placeholder="+237 6..."
                            className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors"
                          />
                        </div>
                      )}
                    </>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-cream/80 mb-1">
                      {locale === 'en' ? 'Password / PIN' : 'Mot de passe / PIN'}
                    </label>
                    <div className="relative">
                      <input
                        type={showAuthPassword ? 'text' : 'password'}
                        required
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className="w-full bg-coffee border border-cream/20 rounded-lg pl-4 pr-11 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAuthPassword(prev => !prev)}
                        aria-label={showAuthPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-cream/55 hover:text-gold transition-colors cursor-pointer"
                      >
                        <MorphIcon
                          active={showAuthPassword}
                          defaultIcon={<Eye size={17} />}
                          activeIcon={<EyeOff size={17} />}
                        />
                      </button>
                    </div>
                  </div>

                  {authMode === 'login' && (
                    <div
                      className={`flex ${
                        !adminConfigured ? 'justify-between' : 'justify-end'
                      } items-center text-sm pt-2`}
                    >
                      {!adminConfigured && (
                        <button
                          type="button"
                          onClick={() => {
                            changeFlowState('adminSetup', 1);
                            setError('');
                            spamGuard.resetTimer();
                          }}
                          className="text-cream/75 hover:text-gold text-xs font-medium flex items-center gap-1"
                        >
                          <ShieldCheck size={13} />{' '}
                          {locale === 'en' ? 'Admin Setup' : 'Config. Admin'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          changeFlowState('forgotPassword', 1);
                          setPinResetStep('request');
                          setPinResetIdentifier(formData.username || formData.email || '');
                          setError('');
                          spamGuard.resetTimer();
                        }}
                        className="text-gold hover:underline text-xs sm:text-sm font-medium"
                      >
                        {locale === 'en' ? 'Forgot PIN / Password?' : 'Code PIN / Mot de passe oublié ?'}
                      </button>
                    </div>
                  )}

                  {authMode === 'signup' && (
                    <div className="pt-2 space-y-2">
                      <label className="flex items-start gap-2.5 text-xs text-cream/90 cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={termsConsent}
                          onChange={(e) => setTermsConsent(e.target.checked)}
                          className="mt-0.5 accent-gold rounded bg-coffee border-cream/30 shrink-0"
                        />
                        <span>
                          {locale === 'en' ? (
                            <>
                              I agree to the{' '}
                              <button
                                type="button"
                                onClick={() => navigate('/legal?tab=terms')}
                                className="text-gold underline hover:text-yellow-300 font-semibold"
                              >
                                Terms &amp; Conditions
                              </button>
                              ,{' '}
                              <button
                                type="button"
                                onClick={() => navigate('/legal?tab=privacy')}
                                className="text-gold underline hover:text-yellow-300 font-semibold"
                              >
                                Privacy Policy
                              </button>
                              , and acknowledge the{' '}
                              <button
                                type="button"
                                onClick={() => navigate('/legal?tab=refund')}
                                className="text-gold underline hover:text-yellow-300 font-semibold"
                              >
                                P2P Refund Policy
                              </button>
                              .
                            </>
                          ) : (
                            <>
                              J&apos;accepte les{' '}
                              <button
                                type="button"
                                onClick={() => navigate('/legal?tab=terms')}
                                className="text-gold underline hover:text-yellow-300 font-semibold"
                              >
                                Conditions Générales
                              </button>
                              , la{' '}
                              <button
                                type="button"
                                onClick={() => navigate('/legal?tab=privacy')}
                                className="text-gold underline hover:text-yellow-300 font-semibold"
                              >
                                Politique de Confidentialité
                              </button>
                              , et la{' '}
                              <button
                                type="button"
                                onClick={() => navigate('/legal?tab=refund')}
                                className="text-gold underline hover:text-yellow-300 font-semibold"
                              >
                                Politique de Remboursement P2P
                              </button>
                              .
                            </>
                          )}
                        </span>
                      </label>
                      <p className="text-[11px] text-cream/50 pl-5">
                        {locale === 'en'
                          ? 'Repara is a direct peer-to-peer matchmaking platform. Repara never collects payment fees or holds customer funds.'
                          : "Repara est une plateforme de mise en relation de gré à gré. Aucun frais de paiement n'est collecté."}
                      </p>
                    </div>
                  )}

                  <MagneticButton
                    type="submit"
                    disabled={loading}
                    className="w-full mt-6 bg-cream text-coffee font-display font-bold py-3 rounded-lg hover:bg-gold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {loading
                      ? locale === 'en'
                        ? 'Processing...'
                        : 'Traitement...'
                      : authMode === 'login'
                      ? t('auth.login')
                      : t('auth.signup')}
                  </MagneticButton>
                </form>

                <div className="mt-6 text-center text-sm text-cream/60">
                  {authMode === 'login' ? (
                    <p>
                      {locale === 'en' ? "Don't have an account? " : 'Pas encore de compte ? '}
                      <button
                        onClick={() => {
                          changeAuthMode('signup');
                          spamGuard.resetTimer();
                        }}
                        className="text-gold font-medium hover:underline cursor-pointer"
                      >
                        {t('auth.signup')}
                      </button>
                    </p>
                  ) : (
                    <p>
                      {locale === 'en' ? 'Already have an account? ' : 'Déjà un compte ? '}
                      <button
                        onClick={() => {
                          changeAuthMode('login');
                          spamGuard.resetTimer();
                        }}
                        className="text-gold font-medium hover:underline cursor-pointer"
                      >
                        {t('auth.login')}
                      </button>
                    </p>
                  )}
                </div>
              </div>
            )}

            {flowState === 'adminSetup' && (
              <motion.form
                key="adminSetup"
                onSubmit={handleAdminSetupSubmit}
                className="space-y-4 relative"
              >
                <HoneypotField value={spamGuard.honeypot} onChange={spamGuard.setHoneypot} />
                <div>
                  <label className="block text-sm font-medium text-cream/80 mb-1">
                    {locale === 'en' ? 'Admin Username' : 'Nom d’utilisateur Admin'}
                  </label>
                  <input
                    type="text"
                    required
                    value={setupUsername}
                    onChange={(e) => setSetupUsername(e.target.value)}
                    className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-cream/80 mb-1">
                    {locale === 'en' ? 'Admin Password' : 'Mot de passe Admin'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder={locale === 'en' ? 'Minimum 6 characters' : 'Minimum 6 caractères'}
                    className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-cream/80 mb-1">
                    {locale === 'en' ? 'Confirm Admin Password' : 'Confirmer le mot de passe'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={setupConfirmPassword}
                    onChange={(e) => setSetupConfirmPassword(e.target.value)}
                    className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-cream text-coffee font-display font-bold py-3 rounded-lg hover:bg-gold transition-colors disabled:opacity-50"
                >
                  {loading
                    ? locale === 'en'
                      ? 'Saving...'
                      : 'Enregistrement...'
                    : locale === 'en'
                    ? 'Save Admin Password & Sign In'
                    : 'Enregistrer et se connecter'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    changeFlowState('form', -1);
                    setError('');
                    spamGuard.resetTimer();
                  }}
                  className="w-full text-xs text-cream/60 hover:text-gold pt-1 cursor-pointer"
                >
                  {locale === 'en' ? '← Back to Login' : '← Retour à la connexion'}
                </button>
              </motion.form>
            )}

            {flowState === 'businessDocs' && (
              <form
                onSubmit={handleBusinessDocsSubmit}
                className="space-y-6 relative"
              >
                <HoneypotField value={spamGuard.honeypot} onChange={spamGuard.setHoneypot} />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">
                        {locale === 'en'
                          ? 'Company Registration Number'
                          : "Numéro d'enregistrement de l'entreprise"}
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.registrationNumber}
                        onChange={(e) =>
                          setFormData({ ...formData, registrationNumber: e.target.value })
                        }
                        className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2 text-cream focus:outline-none focus:border-gold transition-colors"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">
                        {locale === 'en' ? 'Company Documentation' : "Documentation de l'entreprise"}
                      </label>
                      <label
                        className={`w-full py-6 border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors ${
                          formData.documentUrl
                            ? 'border-green-500 bg-green-500/10'
                            : 'border-cream/20 hover:border-gold bg-coffee'
                        }`}
                      >
                        <input
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => handleDocumentSelection('documentUrl', e)}
                        />
                        {formData.documentUrl ? (
                          <span className="text-green-400 font-bold flex items-center gap-2">
                            <CheckCircle size={18} /> Attached
                          </span>
                        ) : (
                          <>
                            <Upload size={20} className="text-cream/50 mb-2" />
                            <span className="text-sm text-cream/70">Upload Registration Doc</span>
                          </>
                        )}
                      </label>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <label className="block text-sm font-medium text-cream/80">
                      {locale === 'en'
                        ? 'Photo ID of CEO (Front & Back)'
                        : "Pièce d'identité du PDG (Recto & Verso)"}
                    </label>
                    <div className="grid grid-cols-2 gap-4">
                      <label
                        className={`py-6 border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors ${
                          formData.ceoIdFront
                            ? 'border-green-500 bg-green-500/10'
                            : 'border-cream/20 hover:border-gold bg-coffee'
                        }`}
                      >
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleDocumentSelection('ceoIdFront', e)}
                        />
                        {formData.ceoIdFront ? (
                          <span className="text-green-400 font-bold flex items-center gap-2 text-xs">
                            <CheckCircle size={14} /> Front OK
                          </span>
                        ) : (
                          <>
                            <Upload size={20} className="text-cream/50 mb-2" />
                            <span className="text-xs text-cream/70">Front</span>
                          </>
                        )}
                      </label>
                      <label
                        className={`py-6 border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors ${
                          formData.ceoIdBack
                            ? 'border-green-500 bg-green-500/10'
                            : 'border-cream/20 hover:border-gold bg-coffee'
                        }`}
                      >
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleDocumentSelection('ceoIdBack', e)}
                        />
                        {formData.ceoIdBack ? (
                          <span className="text-green-400 font-bold flex items-center gap-2 text-xs">
                            <CheckCircle size={14} /> Back OK
                          </span>
                        ) : (
                          <>
                            <Upload size={20} className="text-cream/50 mb-2" />
                            <span className="text-xs text-cream/70">Back</span>
                          </>
                        )}
                      </label>
                    </div>
                  </div>
                </div>

                <div className="pt-4 mt-8 border-t border-cream/10">
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-cream text-coffee font-display font-bold py-3.5 rounded-xl hover:bg-gold transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      locale === 'en' ? (
                        'Completing Registration...'
                      ) : (
                        'Finalisation...'
                      )
                    ) : (
                      <>
                        {locale === 'en' ? 'Complete Registration' : "Finaliser l'inscription"}{' '}
                        <ArrowRight size={18} />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

            {flowState === 'forgotPassword' && (
              <div className="space-y-4">
                {pinResetStep === 'request' && (
                  <form onSubmit={handleRequestPinReset} className="space-y-4 relative">
                    <HoneypotField value={spamGuard.honeypot} onChange={spamGuard.setHoneypot} />

                    <div className="bg-coffee/40 border border-cream/15 p-4 rounded-xl text-center">
                      <div className="w-12 h-12 mx-auto mb-2 rounded-full bg-gold/15 border border-gold/30 flex items-center justify-center text-gold">
                        <KeyRound size={22} />
                      </div>
                      <p className="text-xs text-cream/70 leading-relaxed">
                        {locale === 'en'
                          ? 'Enter your registered Username, Phone Number (+237...), or Email Address to receive a 6-digit reset code.'
                          : "Saisissez votre nom d'utilisateur, numéro de téléphone ou e-mail pour recevoir un code à 6 chiffres."}
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">
                        {locale === 'en'
                          ? 'Username, Phone, or Email'
                          : "Nom d'utilisateur, Téléphone ou Email"}
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          value={pinResetIdentifier}
                          onChange={(e) => setPinResetIdentifier(e.target.value)}
                          placeholder={
                            locale === 'en'
                              ? 'e.g. johndoe or email@example.com'
                              : 'ex. johndoe ou email@example.com'
                          }
                          className="w-full bg-coffee border border-cream/20 rounded-lg pl-10 pr-4 py-2.5 text-cream placeholder-cream/30 focus:outline-none focus:border-gold transition-colors text-sm"
                        />
                        <Smartphone size={16} className="absolute left-3.5 top-3.5 text-cream/40" />
                      </div>
                    </div>

                    <div className="pt-2 flex flex-col gap-3">
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-cream text-coffee font-display font-bold py-3 rounded-lg hover:bg-gold transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg"
                      >
                        {loading ? (
                          locale === 'en' ? (
                            'Verifying Account...'
                          ) : (
                            'Vérification...'
                          )
                        ) : (
                          <>
                            {locale === 'en' ? 'Send 6-Digit Reset Code' : 'Envoyer le code à 6 chiffres'}{' '}
                            <ArrowRight size={16} />
                          </>
                        )}
                      </button>

                      <div className="text-center text-sm">
                        <button
                          type="button"
                          onClick={handleBackToLoginFromReset}
                          className="text-cream/60 hover:text-gold transition-colors hover:underline"
                        >
                          {locale === 'en' ? '← Back to Login' : '← Retour à la connexion'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {pinResetStep === 'verify' && (
                  <form onSubmit={handleVerifyAndResetPin} className="space-y-4 relative">
                    <HoneypotField value={spamGuard.honeypot} onChange={spamGuard.setHoneypot} />

                    <div className="bg-gold/10 border border-gold/40 rounded-xl p-3.5 text-left">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="text-gold shrink-0 mt-0.5" size={18} />
                        <div className="text-xs">
                          <p className="font-semibold text-gold">
                            {locale === 'en'
                              ? 'Verification Code Dispatched'
                              : 'Code de vérification envoyé'}
                          </p>
                          <p className="text-cream/80 mt-0.5">
                            {locale === 'en'
                              ? `Check your registered contact (${pinResetMaskedContact || pinResetTargetName}) for the 6-digit code. It expires in 15 minutes.`
                              : `Vérifiez votre contact enregistré (${pinResetMaskedContact || pinResetTargetName}). Le code expire dans 15 minutes.`}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-sm font-medium text-cream/80">
                          {locale === 'en'
                            ? '6-Digit Verification Code'
                            : 'Code de vérification (6 chiffres)'}
                        </label>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={(e) => handleRequestPinReset(e)}
                          className="text-xs text-gold/80 hover:text-gold flex items-center gap-1 hover:underline"
                        >
                          <RefreshCw size={11} /> {locale === 'en' ? 'Resend' : 'Renvoyer'}
                        </button>
                      </div>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={pinResetCode}
                        onChange={(e) => setPinResetCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="000000"
                        className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream text-center font-mono text-lg tracking-widest focus:outline-none focus:border-gold transition-colors"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-sm font-medium text-cream/80">
                          {locale === 'en' ? 'New PIN / Password' : 'Nouveau code PIN / Mot de passe'}
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowNewPin(!showNewPin)}
                          className="text-xs text-cream/50 hover:text-gold flex items-center gap-1"
                        >
                          <MorphIcon
                            active={showNewPin}
                            defaultIcon={<Eye size={13} />}
                            activeIcon={<EyeOff size={13} />}
                          />
                          {showNewPin
                            ? locale === 'en'
                              ? 'Hide'
                              : 'Masquer'
                            : locale === 'en'
                            ? 'Show'
                            : 'Afficher'}
                        </button>
                      </div>
                      <input
                        type={showNewPin ? 'text' : 'password'}
                        required
                        value={newPin}
                        onChange={(e) => setNewPin(e.target.value)}
                        placeholder={
                          locale === 'en' ? 'Minimum 4 digits/characters' : 'Minimum 4 caractères'
                        }
                        className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2 text-cream focus:outline-none focus:border-gold transition-colors text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">
                        {locale === 'en'
                          ? 'Confirm New PIN / Password'
                          : 'Confirmer le nouveau code PIN'}
                      </label>
                      <input
                        type={showNewPin ? 'text' : 'password'}
                        required
                        value={confirmNewPin}
                        onChange={(e) => setConfirmNewPin(e.target.value)}
                        placeholder={
                          locale === 'en' ? 'Re-type your new PIN' : 'Retapez votre nouveau PIN'
                        }
                        className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2 text-cream focus:outline-none focus:border-gold transition-colors text-sm"
                      />
                    </div>

                    <div className="pt-2 flex flex-col gap-3">
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-cream text-coffee font-display font-bold py-3 rounded-lg hover:bg-gold transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg"
                      >
                        {loading
                          ? locale === 'en'
                            ? 'Updating PIN...'
                            : 'Mise à jour...'
                          : locale === 'en'
                          ? 'Save New PIN & Continue'
                          : 'Enregistrer le nouveau PIN'}
                      </button>

                      <div className="flex justify-between items-center text-xs text-cream/60 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPinResetStep('request');
                            setError('');
                          }}
                          className="hover:text-gold transition-colors"
                        >
                          {locale === 'en' ? '← Change Identifier' : "← Changer d'identifiant"}
                        </button>
                        <button
                          type="button"
                          onClick={handleBackToLoginFromReset}
                          className="hover:text-gold transition-colors hover:underline"
                        >
                          {locale === 'en' ? 'Back to Login' : 'Retour à la connexion'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {pinResetStep === 'done' && (
                  <div className="bg-green-500/10 border border-green-500/40 rounded-xl p-6 text-center space-y-4">
                    <div className="w-14 h-14 mx-auto rounded-full bg-green-500/20 border border-green-500/40 flex items-center justify-center text-green-400">
                      <CheckCircle size={32} />
                    </div>
                    <div>
                      <h4 className="text-lg font-display font-bold text-green-300">
                        {locale === 'en'
                          ? 'PIN Reset Successful!'
                          : 'Code PIN réinitialisé avec succès !'}
                      </h4>
                      <p className="text-xs text-cream/80 mt-1">
                        {pinResetSuccessMsg ||
                          (locale === 'en'
                            ? 'Your new PIN has been safely saved. You can now log into Repara.'
                            : 'Votre nouveau code PIN a été enregistré.')}
                      </p>
                    </div>

                    <div className="pt-2 flex flex-col gap-2.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleQuickLoginAfterReset}
                        className="w-full bg-gold text-coffee font-display font-bold py-3 rounded-lg hover:bg-yellow-400 transition-colors flex items-center justify-center gap-2 shadow-lg"
                      >
                        {loading ? (
                          locale === 'en' ? (
                            'Logging in...'
                          ) : (
                            'Connexion...'
                          )
                        ) : (
                          <>
                            {locale === 'en'
                              ? 'Log In with New PIN Now'
                              : 'Se connecter avec le nouveau PIN'}{' '}
                            <ArrowRight size={16} />
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleBackToLoginFromReset}
                        className="text-xs text-cream/60 hover:text-gold transition-colors hover:underline"
                      >
                        {locale === 'en' ? 'Go to Login Form' : 'Aller au formulaire de connexion'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </DirectionalSlide>
        </div>
      </SpotlightCard>

      <footer className="mt-6 flex flex-wrap justify-center items-center gap-4 text-xs text-cream/60">
        <button onClick={() => navigate('/legal?tab=terms')} className="hover:text-gold transition-colors">
          {locale === 'en' ? 'Terms of Service' : 'Conditions Générales'}
        </button>
        <span>•</span>
        <button onClick={() => navigate('/legal?tab=privacy')} className="hover:text-gold transition-colors">
          {locale === 'en' ? 'Privacy Policy' : 'Confidentialité'}
        </button>
        <span>•</span>
        <button onClick={() => navigate('/legal?tab=cookies')} className="hover:text-gold transition-colors">
          {locale === 'en' ? 'Cookie Policy' : 'Gestion des Témoins'}
        </button>
        <span>•</span>
        <button onClick={() => navigate('/legal?tab=refund')} className="hover:text-gold transition-colors">
          {locale === 'en' ? 'Refund & Disputes' : 'Remboursements'}
        </button>
        <span>•</span>
        <button onClick={() => navigate('/legal?tab=company')} className="hover:text-gold transition-colors">
          {locale === 'en' ? 'Company Details' : 'Mentions Légales'}
        </button>
      </footer>
    </div>
  );
};
