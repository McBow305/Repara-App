import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { backend } from '../services/backend';
import { Briefcase, User as UserIcon, CheckCircle, Upload, ArrowRight } from 'lucide-react';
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
  
  const [forgotPasswordData, setForgotPasswordData] = useState({
    username: '',
    email: '',
    phone: ''
  });
  const [forgotPasswordSuccess, setForgotPasswordSuccess] = useState(false);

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

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    setForgotPasswordSuccess(false);
    try {
      await backend.requestPasswordResetSms(forgotPasswordData.username, forgotPasswordData.email, forgotPasswordData.phone);
      setForgotPasswordSuccess(true);
    } catch (err: any) {
      setError(err.message || (locale === 'en' ? 'An error occurred' : 'Une erreur est survenue'));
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
    <div className="min-h-screen bg-coffee flex flex-col items-center justify-center p-6 relative">
      <div className="absolute top-6 right-6 z-50 flex items-center gap-2 bg-coffee/80 backdrop-blur-md p-1 rounded-full border border-cream/20">
        <button onClick={() => setLocale('en')} className={`px-3 py-1 rounded-full text-sm font-medium transition-all ${locale === 'en' ? 'bg-cream text-coffee' : 'text-cream hover:bg-white/10'}`}>EN</button>
        <button onClick={() => setLocale('fr')} className={`px-3 py-1 rounded-full text-sm font-medium transition-all ${locale === 'fr' ? 'bg-cream text-coffee' : 'text-cream hover:bg-white/10'}`}>FR</button>
      </div>

      <div className={`w-full ${flowState === 'businessDocs' ? 'max-w-2xl' : 'max-w-md'} bg-coffee-dark border border-cream/20 rounded-2xl shadow-[0_10px_40px_rgba(0,0,0,0.5)] overflow-hidden transition-all duration-300`}>
        
        {authMode === 'login' || flowState === 'form' ? (
          <div className="flex bg-coffee/50">
            <button 
              className={`flex-1 py-4 flex items-center justify-center gap-2 font-display font-medium transition-colors ${roleMode === 'freelancer' ? 'bg-coffee-dark text-gold border-t-2 border-gold' : 'text-cream/60 hover:text-cream'}`}
              onClick={() => { setRoleMode('freelancer'); setFlowState('form'); }}
            >
              <UserIcon size={18} />
              {locale === 'en' ? 'Standard User' : 'Utilisateur Standard'}
            </button>
            <button 
              className={`flex-1 py-4 flex items-center justify-center gap-2 font-display font-medium transition-colors ${roleMode === 'business' ? 'bg-coffee-dark text-gold border-t-2 border-gold' : 'text-cream/60 hover:text-cream'}`}
              onClick={() => { setRoleMode('business'); setFlowState('form'); }}
            >
              <Briefcase size={18} />
              {locale === 'en' ? 'For Business' : 'Pour Entreprise'}
            </button>
          </div>
        ) : null}

        <div className="p-8">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-display font-bold text-cream">
              {flowState === 'otp' 
                ? (locale === 'en' ? 'Enter Verification Code' : 'Entrez le code de vérification') 
                : flowState === 'businessDocs'
                ? (locale === 'en' ? 'Business Verification' : 'Vérification de l\'entreprise')
                : authMode === 'login' 
                ? (locale === 'en' ? 'Welcome Back' : 'Bienvenue')
                : (locale === 'en' ? 'Create an Account' : 'Créer un Compte')
              }
            </h2>
            <p className="text-cream/60 text-sm mt-2">
               {flowState === 'otp'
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
              <motion.form key="form" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.3 }} onSubmit={handleSubmit} className="space-y-4">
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
                  <button type="button" onClick={() => { setFlowState('forgotPassword'); setError(''); }} className="text-gold hover:underline">
                    {locale === 'en' ? 'Forgot Password?' : 'Mot de passe oublié ?'}
                  </button>
                </div>
              )}

              <button type="submit" disabled={loading} className="w-full mt-6 bg-cream text-coffee font-display font-bold py-3 rounded-lg hover:bg-gold transition-colors disabled:opacity-50">
                {loading ? (locale === 'en' ? 'Processing...' : 'Traitement...') : (authMode === 'login' ? t('auth.login') : t('auth.signup'))}
              </button>
            </motion.form>
            )}

            {flowState === 'form' && (
              <motion.div key="formLinks" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-6 text-center text-sm text-cream/60">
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
                <div className="text-center mb-6">
                  <h3 className="text-xl font-display font-bold text-cream mb-2">{locale === 'en' ? 'Reset Password' : 'Réinitialiser le mot de passe'}</h3>
                  <p className="text-sm text-cream/70">
                    {locale === 'en' ? 'Enter your details. We will send a reset link to your registered mobile number.' : 'Entrez vos détails. Nous enverrons un lien à votre numéro de mobile enregistré.'}
                  </p>
                </div>
                
                {forgotPasswordSuccess ? (
                  <div className="bg-green-500/10 border border-green-500 rounded-lg p-6 text-center">
                    <CheckCircle className="text-green-500 mx-auto mb-3" size={40} />
                    <p className="text-green-400 font-bold mb-2">
                       {locale === 'en' ? 'Message Sent!' : 'Message envoyé !'}
                    </p>
                    <p className="text-sm text-cream/80 mb-6">
                       {locale === 'en' ? 'Check your mobile phone for the password reset link.' : 'Vérifiez votre téléphone mobile pour le lien de réinitialisation.'}
                    </p>
                    <button type="button" onClick={() => { setFlowState('form'); setForgotPasswordSuccess(false); }} className="text-gold font-medium hover:underline">
                      {locale === 'en' ? 'Back to Login' : 'Retour à la connexion'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Username' : 'Nom d\'utilisateur'}</label>
                      <input type="text" required value={forgotPasswordData.username} onChange={e => setForgotPasswordData({...forgotPasswordData, username: e.target.value})} className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2 text-cream focus:outline-none focus:border-gold transition-colors" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Email Address' : 'Adresse Email'}</label>
                      <input type="email" required value={forgotPasswordData.email} onChange={e => setForgotPasswordData({...forgotPasswordData, email: e.target.value})} className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2 text-cream focus:outline-none focus:border-gold transition-colors" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-cream/80 mb-1">{locale === 'en' ? 'Phone number' : 'Numéro de téléphone'}</label>
                      <input type="text" required value={forgotPasswordData.phone} onChange={e => setForgotPasswordData({...forgotPasswordData, phone: e.target.value})} className="w-full bg-coffee border border-cream/20 rounded-lg px-4 py-2 text-cream focus:outline-none focus:border-gold transition-colors" />
                    </div>
                    
                    <div className="pt-2 flex flex-col gap-4">
                      <button type="submit" disabled={loading} className="w-full bg-cream text-coffee font-display font-bold py-3 rounded-lg hover:bg-gold transition-colors disabled:opacity-50">
                        {loading ? (locale === 'en' ? 'Sending...' : 'Envoi...') : (locale === 'en' ? 'Send Reset Link' : 'Envoyer le lien de réinitialisation')}
                      </button>
                      
                      <div className="text-center text-sm">
                        <button type="button" onClick={() => { setFlowState('form'); setError(''); }} className="text-cream/60 hover:text-gold transition-colors hover:underline">
                          {locale === 'en' ? 'Back to Login' : 'Retour à la connexion'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </motion.div>
            )}

          </AnimatePresence>

        </div>
      </div>
    </div>
  );
};

