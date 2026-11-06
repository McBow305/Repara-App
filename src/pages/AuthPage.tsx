import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { backend } from '../services/backend';
import { Briefcase, User as UserIcon, CheckCircle, Upload, ArrowRight, KeyRound, Eye, EyeOff, ShieldCheck, Smartphone, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export const AuthPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { login } = useAuth();
  const { t, locale, setLocale } = useLanguage();
  
  const initialTab = searchParams.get('tab') || 'freelancer';
  const [roleMode, setRoleMode] = useState<'freelancer' | 'business'>(initialTab as 'freelancer' | 'business');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  
  // Custom Flow States: 'form' | 'otp' | 'businessDocs' | 'forgotPassword'
  const [flowState, setFlowState] = useState<'form' | 'otp' | 'businessDocs' | 'forgotPassword'>('form');
  const [otpValue, setOtpValue] = useState('');
  
  // Dedicated Forgot PIN / Password State Machine
  const [pinResetStep, setPinResetStep] = useState<'request' | 'verify' | 'done'>('request');
  const [pinResetIdentifier, setPinResetIdentifier] = useState('');
  const [pinResetUserId, setPinResetUserId] = useState('');
  const [pinResetMaskedPhone, setPinResetMaskedPhone] = useState('');
  const [pinResetTargetName, setPinResetTargetName] = useState('');
  const [pinResetCode, setPinResetCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [showNewPin, setShowNewPin] = useState(false);
  const [deliveredCodePreview, setDeliveredCodePreview] = useState('');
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Handle Login directly
    if (authMode === 'login') {
      setLoading(true);
      try {
        const creds = roleMode === 'freelancer' 
          ? { username: formData.username, password: formData.password }
          : { email: formData.email, password: formData.password };
        
        if (formData.username === 'OCTOPUS INC' && formData.password === 'OCTOPUS123') {
           const user = await backend.login({ username: 'OCTOPUS INC', password: 'OCTOPUS123' });
           if(user){
             login(user);
             navigate('/admin');
             return;
           }
        }
          
        const user = await backend.login(creds);
        if (user) {
          login(user);
          if (user.role === 'business') navigate('/business-dashboard');
          else if (user.role === 'admin') navigate('/admin');
          else navigate('/marketplace');
        } else {
          setError(locale === 'en' ? 'Invalid credentials' : 'Identifiants invalides');
        }
      } catch (err: any) {
        setError(err.message || (locale === 'en' ? 'An error occurred' : 'Une erreur est survenue'));
      } finally {
        setLoading(false);
      }
      return;
    }

    // Handle Signup flow
    if (authMode === 'signup' && !termsConsent) {
      setError(locale === 'en' ? 'Please agree to the Terms & Conditions and Privacy Policy.' : 'Veuillez accepter les Conditions Générales et la Politique de Confidentialité.');
      return;
    }

    // From Form -> Skip OTP directly to Business Docs or Finalize
    if (flowState === 'form') {
      if (roleMode === 'business') {
        setFlowState('businessDocs');
      } else {
        finalizeRegistration();
      }
      return;
    }
  };

  const handleOtpVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      if (otpValue.length < 5) {
        setError(locale === 'en' ? 'Invalid OTP' : 'OTP invalide');
        return;
      }
      if (roleMode === 'business') {
        setFlowState('businessDocs');
      } else {
        finalizeRegistration();
      }
    }, 1000);
  };

  const handleBusinessDocsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.registrationNumber || !formData.documentUrl || !formData.ceoIdFront || !formData.ceoIdBack) {
      setError(locale === 'en' ? 'Please complete all documents' : 'Veuillez compléter tous les documents');
      return;
    }
    finalizeRegistration();
  };

  const handleRequestPinReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const idf = pinResetIdentifier.trim();
    if (!idf) {
      setError(locale === 'en' ? 'Please enter your username, phone number, or email.' : 'Veuillez saisir votre nom d\'utilisateur, téléphone ou email.');
      return;
    }

    setLoading(true);
    try {
      const res = await backend.requestPinReset(idf);
      setPinResetUserId(res.userId);
      setPinResetTargetName(res.username || idf);
      setPinResetMaskedPhone(res.maskedPhone || res.phone);
      setDeliveredCodePreview(res.code || '');
      setPinResetCode(res.code || ''); // Autofill code for immediate testability
      setPinResetStep('verify');
    } catch (err: any) {
      setError(err.message || (locale === 'en' ? 'Failed to find account. Please check your details.' : 'Compte introuvable. Veuillez vérifier vos informations.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanCode = pinResetCode.trim();
    if (!cleanCode || cleanCode.length < 6) {
      setError(locale === 'en' ? 'Please enter the 6-digit verification code.' : 'Veuillez saisir le code de vérification à 6 chiffres.');
      return;
    }

    const cleanPin = newPin.trim();
    if (cleanPin.length < 4) {
      setError(locale === 'en' ? 'New PIN / password must be at least 4 digits/characters.' : 'Le nouveau code PIN / mot de passe doit comporter au moins 4 caractères.');
      return;
    }

    if (cleanPin !== confirmNewPin.trim()) {
      setError(locale === 'en' ? 'PINs / Passwords do not match.' : 'Les codes PIN / mots de passe ne correspondent pas.');
      return;
    }

    setLoading(true);
    try {
      const res = await backend.verifyAndResetPin(pinResetUserId, cleanCode, cleanPin);
      setPinResetSuccessMsg(res.message || (locale === 'en' ? 'PIN reset successfully!' : 'Code PIN réinitialisé avec succès !'));
      setPinResetStep('done');

      // Pre-fill login credentials so user can log in with their new PIN effortlessly
      setFormData(prev => ({
        ...prev,
        username: pinResetTargetName || pinResetIdentifier,
        email: pinResetIdentifier.includes('@') ? pinResetIdentifier : prev.email,
        password: cleanPin,
      }));
    } catch (err: any) {
      setError(err.message || (locale === 'en' ? 'Verification failed. Please check the code.' : 'Échec de la vérification. Vérifiez le code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleBackToLoginFromReset = () => {
    setFlowState('form');
    setAuthMode('login');
    setPinResetStep('request');
    setError('');
  };

  const handleQuickLoginAfterReset = async () => {
    setLoading(true);
    setError('');
    try {
      const creds = {
        username: formData.username || pinResetTargetName || pinResetIdentifier,
        password: newPin || formData.password,
      };
      const user = await backend.login(creds);
      if (user) {
        login(user);
        if (user.role === 'business') navigate('/business-dashboard');
        else if (user.role === 'admin') navigate('/admin');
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

  const finalizeRegistration = async () => {
    setLoading(true);
    try {
      const user = roleMode === 'freelancer'
        ? await backend.registerUser({
            username: formData.username,
            phone: formData.phone,
            password: formData.password,
            preferredLanguage: locale
          })
        : await backend.registerBusiness({
            companyName: formData.companyName,
            email: formData.email,
            companyPhone: formData.companyPhone,
            password: formData.password,
            hqLocation: 'Douala',
            registrationNumber: formData.registrationNumber,
            documentUrl: formData.documentUrl,
            idImages: { front: formData.ceoIdFront, back: formData.ceoIdBack }
          });
      
      if (user) {
        login(user);
        if (user.role === 'business') navigate('/business-dashboard');
        else navigate('/marketplace');
      }
    } catch(err: any) {
       setError(err.message || (locale === 'en' ? 'An error occurred' : 'Une erreur est survenue'));
    } finally {
      setLoading(false);
    }
  };

  const fakeUpload = (field: keyof typeof formData) => {
    setFormData({ ...formData, [field]: 'uploaded_fake_file.png' });
  };

  return (
    <div className="min-h-screen bg-futuristic flex flex-col items-center justify-center p-3 sm:p-6 relative overflow-x-hidden w-full max-w-[100vw] py-12 sm:py-6">
      <div className="absolute top-3 right-3 sm:top-6 sm:right-6 z-50 flex items-center gap-1.5 sm:gap-2 bg-coffee/80 backdrop-blur-md p-1 rounded-full border border-cream/20">
        <button onClick={() => setLocale('en')} className={`px-2.5 sm:px-3 py-1 rounded-full text-xs sm:text-sm font-medium transition-all ${locale === 'en' ? 'bg-cream text-coffee' : 'text-cream hover:bg-white/10'}`}>EN</button>
        <button onClick={() => setLocale('fr')} className={`px-2.5 sm:px-3 py-1 rounded-full text-xs sm:text-sm font-medium transition-all ${locale === 'fr' ? 'bg-cream text-coffee' : 'text-cream hover:bg-white/10'}`}>FR</button>
      </div>

      <div className={`w-full ${flowState === 'businessDocs' ? 'max-w-2xl' : 'max-w-md'} bg-coffee-dark border border-cream/20 rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.5)] overflow-hidden transition-all duration-300 mx-auto`}>
        
        {authMode === 'login' || flowState === 'form' ? (
          <div className="flex bg-coffee/50">
            <button 
              className={`flex-1 py-3 sm:py-4 px-2 flex items-center justify-center gap-1.5 sm:gap-2 font-display text-xs sm:text-sm font-medium transition-colors ${roleMode === 'freelancer' ? 'bg-coffee-dark text-gold border-t-2 border-gold' : 'text-cream/60 hover:text-cream'}`}
              onClick={() => { setRoleMode('freelancer'); setFlowState('form'); }}
            >
              <UserIcon size={16} className="shrink-0" />
              <span>{locale === 'en' ? 'Standard User' : 'Utilisateur Standard'}</span>
            </button>
            <button 
              className={`flex-1 py-3 sm:py-4 px-2 flex items-center justify-center gap-1.5 sm:gap-2 font-display text-xs sm:text-sm font-medium transition-colors ${roleMode === 'business' ? 'bg-coffee-dark text-gold border-t-2 border-gold' : 'text-cream/60 hover:text-cream'}`}
              onClick={() => { setRoleMode('business'); setFlowState('form'); }}
            >
              <Briefcase size={16} className="shrink-0" />
              <span>{locale === 'en' ? 'For Business' : 'Pour Entreprise'}</span>
            </button>
          </div>
        ) : null}

        <div className="p-4 sm:p-8">
          <div className="text-center mb-6 sm:mb-8">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-cream">
              {flowState === 'forgotPassword'
                ? (locale === 'en' ? 'Reset PIN / Password' : 'Réinitialiser le Code PIN')
                : flowState === 'otp' 
                ? (locale === 'en' ? 'Enter Verification Code' : 'Entrez le code de vérification') 
                : flowState === 'businessDocs'
                ? (locale === 'en' ? 'Business Verification' : 'Vérification de l\'entreprise')
                : authMode === 'login' 
                ? (locale === 'en' ? 'Welcome Back' : 'Bienvenue')
                : (locale === 'en' ? 'Create an Account' : 'Créer un Compte')
              }
            </h2>
            <p className="text-cream/60 text-sm mt-2">
               {flowState === 'forgotPassword'
                 ? (locale === 'en' ? 'Recover access to your account with a secure 6-digit code.' : 'Récupérez l\'accès à votre compte grâce à un code sécurisé à 6 chiffres.')
                 : flowState === 'otp'
                 ? (locale === 'en' ? `An OTP has been sent to your ${roleMode === 'business' ? 'email & phone' : 'phone'}.` : `Un OTP a été envoyé à votre ${roleMode === 'business' ? 'email & téléphone' : 'téléphone'}.`)
                 : flowState === 'businessDocs'
                 ? (locale === 'en' ? 'Please provide required documentation before accessing your workspace.' : 'Veuillez fournir les documents requis avant d\'accéder à l\'espace.')
                 : roleMode === 'freelancer' 
                 ? (locale === 'en' ? 'Access the freelance marketplace' : 'Accédez au marché freelance')
                 : (locale === 'en' ? 'Manage your corporate projects' : 'Gérez vos projets d\'entreprise')
               }
            </p>
          </div>

          {error && (
            <div className="bg-red-500/20 border border-red-500/50 text-red-200 p-3 rounded-lg text-sm mb-6 text-center">
              {error}
            </div>
          )}

          <AnimatePresence mode="wait">
            {flowState === 'form' && (
              <motion.div key="form" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.3 }}>
                <form onSubmit={handleSubmit} className="space-y-4">
                {roleMode === 'freelancer' ? (
                <>
                  <div>
                    <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Username / Email' : 'Nom d\'utilisateur / Email'}</label>
                    <input type="text" required value={formData.username} onChange={e => setFormData({...formData, username: e.target.value})} className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors" />
                  </div>
                  {authMode === 'signup' && (
                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Phone Number' : 'Numéro de Téléphone'}</label>
                      <input type="text" required value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} placeholder="+237 6..." className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors" />
                    </div>
                  )}
                </>
              ) : (
                <>
                  {authMode === 'signup' && (
                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Company Name' : 'Nom de l\'entreprise'}</label>
                      <input type="text" required value={formData.companyName} onChange={e => setFormData({...formData, companyName: e.target.value})} className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors" />
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Email Address' : 'Adresse Email'}</label>
                    <input type="email" required value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors" />
                  </div>
                  {authMode === 'signup' && (
                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Mobile Number' : 'Numéro de Mobile'}</label>
                      <input type="text" required value={formData.companyPhone} onChange={e => setFormData({...formData, companyPhone: e.target.value})} placeholder="+237 6..." className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors" />
                    </div>
                  )}
                </>
              )}

              <div>
                <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Password' : 'Mot de passe'}</label>
                <input type="password" required value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})} className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2.5 text-cream focus:outline-none focus:border-gold transition-colors" />
              </div>

              {authMode === 'login' && (
                <div className="flex justify-between items-center text-sm pt-2">
                  <label className="flex items-center gap-2 text-cream/80 cursor-pointer">
                    <input type="checkbox" className="accent-coffee rounded bg-coffee border-cream/20" />
                    {locale === 'en' ? 'Remember Me' : 'Se souvenir de moi'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setFlowState('forgotPassword');
                      setPinResetStep('request');
                      setPinResetIdentifier(formData.username || formData.email || '');
                      setError('');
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
                      onChange={e => setTermsConsent(e.target.checked)} 
                      className="mt-0.5 accent-gold rounded bg-coffee border-cream/30 shrink-0" 
                    />
                    <span>
                      {locale === 'en' ? (
                        <>
                          I agree to the{' '}
                          <button type="button" onClick={() => navigate('/legal?tab=terms')} className="text-gold underline hover:text-yellow-300 font-semibold">
                            Terms & Conditions
                          </button>
                          ,{' '}
                          <button type="button" onClick={() => navigate('/legal?tab=privacy')} className="text-gold underline hover:text-yellow-300 font-semibold">
                            Privacy Policy
                          </button>
                          , and acknowledge the{' '}
                          <button type="button" onClick={() => navigate('/legal?tab=refund')} className="text-gold underline hover:text-yellow-300 font-semibold">
                            P2P Refund Policy
                          </button>
                          .
                        </>
                      ) : (
                        <>
                          J'accepte les{' '}
                          <button type="button" onClick={() => navigate('/legal?tab=terms')} className="text-gold underline hover:text-yellow-300 font-semibold">
                            Conditions Générales
                          </button>
                          , la{' '}
                          <button type="button" onClick={() => navigate('/legal?tab=privacy')} className="text-gold underline hover:text-yellow-300 font-semibold">
                            Politique de Confidentialité
                          </button>
                          , et la{' '}
                          <button type="button" onClick={() => navigate('/legal?tab=refund')} className="text-gold underline hover:text-yellow-300 font-semibold">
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
                      : 'Repara est une plateforme de mise en relation de gré à gré. Aucun frais de paiement n\'est collecté par la plateforme.'}
                  </p>
                </div>
              )}

              <button type="submit" disabled={loading} className="w-full mt-6 bg-cream text-coffee font-display font-bold py-3 rounded-lg hover:bg-gold transition-colors disabled:opacity-50">
                {loading ? (locale === 'en' ? 'Processing...' : 'Traitement...') : (authMode === 'login' ? t('auth.login') : t('auth.signup'))}
              </button>
            </form>

                <div className="mt-6 text-center text-sm text-cream/60">
                  {authMode === 'login' ? (
                    <p>
                      {locale === 'en' ? "Don't have an account? " : "Pas encore de compte ? "}
                      <button onClick={() => setAuthMode('signup')} className="text-gold font-medium hover:underline">
                        {t('auth.signup')}
                      </button>
                    </p>
                  ) : (
                    <p>
                      {locale === 'en' ? "Already have an account? " : "Déjà un compte ? "}
                      <button onClick={() => setAuthMode('login')} className="text-gold font-medium hover:underline">
                        {t('auth.login')}
                      </button>
                    </p>
                  )}
                </div>
              </motion.div>
            )}

            {flowState === 'businessDocs' && (
              <motion.form key="docs" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} onSubmit={handleBusinessDocsSubmit} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                 <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Company Registration Number' : 'Numéro d\'enregistrement de l\'entreprise'}</label>
                      <input type="text" required value={formData.registrationNumber} onChange={e => setFormData({...formData, registrationNumber: e.target.value})} className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2 text-cream focus:outline-none focus:border-gold transition-colors" />
                    </div>
                    
                    <div>
                       <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Company Documentation' : 'Documentation de l\'entreprise'}</label>
                       <button type="button" onClick={() => fakeUpload('documentUrl')} className={`w-full py-6 border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition-colors ${formData.documentUrl ? 'border-green-500 bg-green-500/10' : 'border-cream/20 hover:border-gold bg-coffee'}`}>
                          {formData.documentUrl ? <span className="text-green-400 font-bold flex items-center gap-2"><CheckCircle size={18} /> Uploaded</span> : <><Upload size={20} className="text-cream/50 mb-2" /><span className="text-sm text-cream/70">Upload PDF</span></>}
                       </button>
                    </div>
                 </div>
                 
                 <div className="space-y-4">
                    <label className="block text-sm font-medium text-cream/80">{locale === 'en' ? 'Photo ID of CEO (Front & Back)' : 'Pièce d\'identité du PDG (Recto & Verso)'}</label>
                    <div className="grid grid-cols-2 gap-4">
                       <button type="button" onClick={() => fakeUpload('ceoIdFront')} className={`py-6 border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition-colors ${formData.ceoIdFront ? 'border-green-500 bg-green-500/10' : 'border-cream/20 hover:border-gold bg-coffee'}`}>
                          {formData.ceoIdFront ? <span className="text-green-400 font-bold flex items-center gap-2 text-xs"><CheckCircle size={14} /> Front OK</span> : <><Upload size={20} className="text-cream/50 mb-2" /><span className="text-xs text-cream/70">Front</span></>}
                       </button>
                       <button type="button" onClick={() => fakeUpload('ceoIdBack')} className={`py-6 border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition-colors ${formData.ceoIdBack ? 'border-green-500 bg-green-500/10' : 'border-cream/20 hover:border-gold bg-coffee'}`}>
                          {formData.ceoIdBack ? <span className="text-green-400 font-bold flex items-center gap-2 text-xs"><CheckCircle size={14} /> Back OK</span> : <><Upload size={20} className="text-cream/50 mb-2" /><span className="text-xs text-cream/70">Back</span></>}
                       </button>
                    </div>
                 </div>
              </div>

              <div className="pt-4 mt-8 border-t border-cream/10">
                 <button type="submit" disabled={loading} className="w-full bg-cream text-coffee font-display font-bold py-3.5 rounded-xl hover:bg-gold transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                   {loading ? (locale === 'en' ? 'Completing Registration...' : 'Finalisation...') : <>{locale === 'en' ? 'Complete Registration' : 'Finaliser l\'inscription'} <ArrowRight size={18}/></>}
                 </button>
              </div>
            </motion.form>
            )}

            {flowState === 'forgotPassword' && (
              <motion.div key="forgotPassword" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.3 }} className="space-y-4">
                
                {/* STEP 1: Request 6-digit Reset Code */}
                {pinResetStep === 'request' && (
                  <form onSubmit={handleRequestPinReset} className="space-y-4">
                    <div className="bg-coffee/40 border border-cream/15 p-4 rounded-xl text-center">
                      <div className="w-12 h-12 mx-auto mb-2 rounded-full bg-gold/15 border border-gold/30 flex items-center justify-center text-gold">
                        <KeyRound size={22} />
                      </div>
                      <p className="text-xs text-cream/70 leading-relaxed">
                        {locale === 'en'
                          ? 'Enter your registered Username, Cameroon Phone Number (+237...), or Email Address to generate a 6-digit PIN reset code.'
                          : 'Saisissez votre nom d\'utilisateur, numéro de téléphone (+237...) ou adresse e-mail pour recevoir un code à 6 chiffres.'}
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">
                        {locale === 'en' ? 'Username, Phone, or Email' : 'Nom d\'utilisateur, Téléphone ou Email'}
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          value={pinResetIdentifier}
                          onChange={e => setPinResetIdentifier(e.target.value)}
                          placeholder={locale === 'en' ? 'e.g. johndoe or +237 671234567' : 'ex. johndoe ou +237 671234567'}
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
                        {loading
                          ? (locale === 'en' ? 'Verifying Account...' : 'Vérification...')
                          : <>{locale === 'en' ? 'Get 6-Digit Reset Code' : 'Obtenir le code à 6 chiffres'} <ArrowRight size={16} /></>}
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

                {/* STEP 2: Verify Code and Set New PIN */}
                {pinResetStep === 'verify' && (
                  <form onSubmit={handleVerifyAndResetPin} className="space-y-4">
                    {/* Simulated SMS notification banner */}
                    <div className="bg-gold/10 border border-gold/40 rounded-xl p-3.5 text-left">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="text-gold shrink-0 mt-0.5" size={18} />
                        <div className="text-xs">
                          <p className="font-semibold text-gold">
                            {locale === 'en' ? 'Verification Code Ready' : 'Code de vérification prêt'}
                          </p>
                          <p className="text-cream/80 mt-0.5">
                            {locale === 'en'
                              ? `A 6-digit code was sent to ${pinResetMaskedPhone || pinResetTargetName}.`
                              : `Un code à 6 chiffres a été envoyé à ${pinResetMaskedPhone || pinResetTargetName}.`}
                          </p>
                          {deliveredCodePreview && (
                            <div className="mt-2 inline-flex items-center gap-2 bg-coffee/80 px-2.5 py-1 rounded border border-gold/30">
                              <span className="text-cream/60">{locale === 'en' ? 'Your Code:' : 'Votre Code :'}</span>
                              <span className="font-mono font-bold tracking-widest text-gold text-sm">{deliveredCodePreview}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-sm font-medium text-cream/80">
                          {locale === 'en' ? '6-Digit Verification Code' : 'Code de vérification (6 chiffres)'}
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
                        onChange={e => setPinResetCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="123456"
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
                          {showNewPin ? <EyeOff size={13} /> : <Eye size={13} />}
                          {showNewPin ? (locale === 'en' ? 'Hide' : 'Masquer') : (locale === 'en' ? 'Show' : 'Afficher')}
                        </button>
                      </div>
                      <input
                        type={showNewPin ? 'text' : 'password'}
                        required
                        value={newPin}
                        onChange={e => setNewPin(e.target.value)}
                        placeholder={locale === 'en' ? 'Minimum 4 digits/characters' : 'Minimum 4 caractères'}
                        className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2 text-cream focus:outline-none focus:border-gold transition-colors text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">
                        {locale === 'en' ? 'Confirm New PIN / Password' : 'Confirmer le nouveau code PIN'}
                      </label>
                      <input
                        type={showNewPin ? 'text' : 'password'}
                        required
                        value={confirmNewPin}
                        onChange={e => setConfirmNewPin(e.target.value)}
                        placeholder={locale === 'en' ? 'Re-type your new PIN' : 'Retapez votre nouveau PIN'}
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
                          ? (locale === 'en' ? 'Updating PIN...' : 'Mise à jour...')
                          : <>{locale === 'en' ? 'Save New PIN & Continue' : 'Enregistrer le nouveau PIN'}</>}
                      </button>

                      <div className="flex justify-between items-center text-xs text-cream/60 pt-1">
                        <button
                          type="button"
                          onClick={() => { setPinResetStep('request'); setError(''); }}
                          className="hover:text-gold transition-colors"
                        >
                          {locale === 'en' ? '← Change Identifier' : '← Changer d\'identifiant'}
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

                {/* STEP 3: Success Confirmation */}
                {pinResetStep === 'done' && (
                  <div className="bg-green-500/10 border border-green-500/40 rounded-xl p-6 text-center space-y-4">
                    <div className="w-14 h-14 mx-auto rounded-full bg-green-500/20 border border-green-500/40 flex items-center justify-center text-green-400">
                      <CheckCircle size={32} />
                    </div>
                    <div>
                      <h4 className="text-lg font-display font-bold text-green-300">
                        {locale === 'en' ? 'PIN Reset Successful!' : 'Code PIN réinitialisé avec succès !'}
                      </h4>
                      <p className="text-xs text-cream/80 mt-1">
                        {pinResetSuccessMsg || (locale === 'en'
                          ? 'Your new PIN has been safely saved. You can now log into Repara.'
                          : 'Votre nouveau code PIN a été enregistré. Vous pouvez maintenant vous connecter.')}
                      </p>
                    </div>

                    <div className="pt-2 flex flex-col gap-2.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleQuickLoginAfterReset}
                        className="w-full bg-gold text-coffee font-display font-bold py-3 rounded-lg hover:bg-yellow-400 transition-colors flex items-center justify-center gap-2 shadow-lg"
                      >
                        {loading
                          ? (locale === 'en' ? 'Logging in...' : 'Connexion...')
                          : <>{locale === 'en' ? 'Log In with New PIN Now' : 'Se connecter avec le nouveau PIN'} <ArrowRight size={16} /></>}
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

              </motion.div>
            )}

          </AnimatePresence>

        </div>
      </div>

      {/* Legal Footer Navigation */}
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

