import React, { useState, useEffect } from 'react';
import { X, CheckCircle, Phone, Upload, ScanFace, ArrowRight, ShieldCheck, Camera } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { backend } from '../services/backend';

export const VerificationModal = ({ onClose }: { onClose: () => void }) => {
  const { locale } = useLanguage();
  const { user, updateUserContext } = useAuth();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  
  // State for step 1: Phone
  const [phone, setPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');

  // State for step 2: ID
  const [idFront, setIdFront] = useState(false);
  const [idBack, setIdBack] = useState(false);

  // State for step 3: Face scan
  const [scanProgress, setScanProgress] = useState(0);

  useEffect(() => {
    if (step === 3) {
      let currentProgress = 0;
      const interval = setInterval(() => {
        currentProgress += 10;
        setScanProgress(currentProgress);
        if (currentProgress >= 100) {
          clearInterval(interval);
          handleVerify();
        }
      }, 1000); // 10 seconds total (10 * 1000ms = 10s)
      return () => clearInterval(interval);
    }
  }, [step]);

  const handleSendOtp = () => {
    if (!phone) return;
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setOtpSent(true);
    }, 800);
  };

  const handleVerifyOtp = () => {
    if (!otp) return;
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setStep(2);
    }, 800);
  };

  const handleUploadId = () => {
    if (!idFront || !idBack) return;
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setStep(3);
    }, 800);
  };

  const handleVerify = async () => {
    setLoading(true);
    try {
      if (user) {
        const updated = await backend.updateUserProfile(user.id, { verificationLabel: 'pending' });
        updateUserContext(updated);
        setStep(4);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-espresso/90 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-cream w-full max-w-md rounded-3xl overflow-hidden shadow-2xl relative max-h-[92vh] flex flex-col">
        <button onClick={onClose} className="absolute top-4 right-4 p-2 text-coffee/60 hover:text-coffee transition-colors rounded-full hover:bg-coffee/5 z-10">
          <X size={20} />
        </button>
        
        {/* Progress Bar */}
        <div className="w-full bg-coffee/10 h-1.5 flex shrink-0">
           <div className={`h-full bg-gold transition-all duration-500 ease-in-out ${step === 1 ? 'w-1/4' : step === 2 ? 'w-2/4' : step === 3 ? 'w-3/4' : 'w-full'}`}></div>
        </div>

        <div className="p-6 sm:p-8 pb-8 sm:pb-10 flex flex-col min-h-[360px] sm:min-h-[420px] overflow-y-auto">
          {/* Step 1: Phone Verification */}
          {step === 1 && (
            <div className="flex-1 flex flex-col animate-in slide-in-from-right-4 duration-300">
              <div className="w-16 h-16 bg-coffee/5 rounded-2xl flex items-center justify-center mb-6">
                <Phone size={32} className="text-coffee" />
              </div>
              <h2 className="text-2xl font-display font-bold text-coffee mb-2">
                {locale === 'en' ? 'Phone Verification' : 'Vérification par téléphone'}
              </h2>
              <p className="text-coffee/70 text-sm mb-6">
                {locale === 'en' 
                  ? 'We need to verify your phone number to secure your account.' 
                  : 'Nous devons vérifier votre numéro de téléphone.'}
              </p>
              
              {!otpSent ? (
                <div className="flex flex-col gap-4 flex-1">
                  <div>
                    <label className="text-xs font-bold text-coffee/60 uppercase tracking-wider mb-1 block">Phone Number</label>
                    <div className="flex">
                      <span className="bg-coffee/5 border border-r-0 border-coffee/20 px-4 py-3 rounded-l-xl text-coffee/60 font-medium">+237</span>
                      <input 
                        type="tel" 
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="6XXXXXXXX"
                        className="w-full bg-white border border-coffee/20 rounded-r-xl px-4 py-3 focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all text-coffee font-medium"
                      />
                    </div>
                  </div>
                  <div className="mt-auto pt-4">
                    <button 
                      onClick={handleSendOtp}
                      disabled={loading || phone.length < 8}
                      className="w-full bg-coffee text-cream font-bold py-3.5 rounded-xl hover:bg-espresso transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {loading ? <span className="w-5 h-5 border-2 border-cream border-t-transparent rounded-full animate-spin"></span> : locale === 'en' ? 'Send Code' : 'Envoyer le code'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4 flex-1">
                  <div>
                    <label className="text-xs font-bold text-coffee/60 uppercase tracking-wider mb-1 block">Enter 6-digit Code</label>
                    <input 
                      type="text" 
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="••••••"
                      maxLength={6}
                      className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-3 text-center tracking-[0.5em] focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all text-coffee font-mono text-xl"
                    />
                  </div>
                  <div className="mt-auto pt-4">
                    <button 
                      onClick={handleVerifyOtp}
                      disabled={loading || otp.length < 5}
                      className="w-full bg-coffee text-cream font-bold py-3.5 rounded-xl hover:bg-espresso transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {loading ? <span className="w-5 h-5 border-2 border-cream border-t-transparent rounded-full animate-spin"></span> : locale === 'en' ? 'Verify & Continue' : 'Vérifier & Continuer'}
                    </button>
                    <button onClick={() => setOtpSent(false)} className="w-full mt-3 text-sm font-semibold text-coffee/60 hover:text-coffee transition-colors">
                      {locale === 'en' ? 'Back' : 'Retour'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 2: ID Upload */}
          {step === 2 && (
            <div className="flex-1 flex flex-col animate-in slide-in-from-right-4 duration-300">
              <div className="w-16 h-16 bg-coffee/5 rounded-2xl flex items-center justify-center mb-6">
                <ShieldCheck size={32} className="text-coffee" />
              </div>
              <h2 className="text-2xl font-display font-bold text-coffee mb-2">
                {locale === 'en' ? 'Upload ID Card' : 'Télécharger la CNI'}
              </h2>
              <p className="text-coffee/70 text-sm mb-6">
                {locale === 'en' ? 'A valid National ID card is required. Upload clear photos.' : 'Une CNI valide est requise.'}
              </p>

              <div className="flex flex-col gap-4 flex-1">
                {/* Front */}
                <button 
                  onClick={() => setIdFront(true)}
                  className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center relative overflow-hidden transition-all ${idFront ? 'border-green-500 bg-green-500/5' : 'border-coffee/20 bg-white hover:bg-coffee/5 hover:border-coffee/40'}`}
                >
                   {idFront ? (
                     <div className="flex items-center gap-2 text-green-600 font-bold">
                       <CheckCircle size={20} /> Front Uploaded
                     </div>
                   ) : (
                     <>
                        <Upload size={24} className="mb-2 text-coffee/40" />
                        <span className="text-sm font-semibold text-coffee/80">Upload Front of ID</span>
                     </>
                   )}
                </button>

                {/* Back */}
                <button 
                  onClick={() => setIdBack(true)}
                  className={`border-2 border-dashed rounded-xl p-4 flex flex-col items-center justify-center relative overflow-hidden transition-all ${idBack ? 'border-green-500 bg-green-500/5' : 'border-coffee/20 bg-white hover:bg-coffee/5 hover:border-coffee/40'}`}
                >
                   {idBack ? (
                     <div className="flex items-center gap-2 text-green-600 font-bold">
                       <CheckCircle size={20} /> Back Uploaded
                     </div>
                   ) : (
                     <>
                        <Upload size={24} className="mb-2 text-coffee/40" />
                        <span className="text-sm font-semibold text-coffee/80">Upload Back of ID</span>
                     </>
                   )}
                </button>
                
                <div className="mt-auto pt-4">
                  <button 
                    onClick={handleUploadId}
                    disabled={loading || !idFront || !idBack}
                    className="w-full bg-coffee text-cream font-bold py-3.5 rounded-xl hover:bg-espresso transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {loading ? <span className="w-5 h-5 border-2 border-cream border-t-transparent rounded-full animate-spin"></span> : <>Continue <ArrowRight size={18}/></>}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Face Scan */}
          {step === 3 && (
            <div className="flex-1 flex flex-col animate-in slide-in-from-right-4 duration-300">
              <div className="w-16 h-16 bg-coffee/5 rounded-2xl flex items-center justify-center mb-6">
                <ScanFace size={32} className="text-coffee" />
              </div>
              <h2 className="text-2xl font-display font-bold text-coffee mb-2">
                {locale === 'en' ? 'Face Verification' : 'Vérification Faciale'}
              </h2>
              <p className="text-coffee/70 text-sm mb-6">
                {locale === 'en' ? 'Look directly at the camera to verify your identity against your ID.' : 'Regardez directement la caméra.'}
              </p>

              <div className="flex flex-col items-center flex-1">
                 <div className="w-48 h-48 rounded-full border-4 border-coffee/10 relative overflow-hidden bg-coffee/5 flex flex-col items-center justify-center mb-6 shadow-inner">
                    <Camera size={48} className="text-coffee/20 mb-2" />
                    
                    {/* Scanning Line Animation */}
                    <div className="absolute inset-x-0 h-1 bg-gold/50 shadow-[0_0_10px_rgba(234,179,8,0.8)] animate-[scan_2s_ease-in-out_infinite]"></div>
                    
                    {/* Progress overlay */}
                    <div className="absolute inset-0 bg-coffee/10 flex items-center justify-center z-10" style={{ clipPath: `inset(${100 - scanProgress}% 0 0 0)`}}>
                       <div className="bg-coffee/80 text-cream px-3 py-1 rounded-full text-xs font-bold font-mono">
                         {scanProgress}%
                       </div>
                    </div>
                 </div>
                 <p className="font-bold text-coffee animate-pulse text-sm">
                   {locale === 'en' ? 'Scanning face... Please hold still.' : 'Analyse faciale... Ne bougez pas.'}
                 </p>
              </div>
            </div>
          )}

          {/* Step 4: Verification Status */}
          {step === 4 && (
            <div className="flex-1 flex flex-col items-center justify-center text-center animate-in zoom-in-95 duration-500">
              <div className="relative mb-6">
                <div className="w-24 h-24 bg-coffee/10 rounded-full flex items-center justify-center">
                  <ScanFace size={48} className="text-coffee/60" />
                </div>
                <div className="absolute inset-0 rounded-full border border-dashed border-coffee/40 animate-spin-slow"></div>
              </div>
              
              <h2 className="text-3xl font-display font-bold text-coffee mb-3">
                {locale === 'en' ? 'Verification Pending' : 'Vérification en attente'}
              </h2>
              <p className="text-coffee/80 mb-8 max-w-[280px]">
                {locale === 'en' 
                  ? 'Your identity documents have been submitted and are pending admin approval. The Golden Tick will appear once approved.' 
                  : 'Vos documents ont été soumis et sont en attente d\'approbation. La coche dorée apparaîtra une fois approuvée.'}
              </p>
              
              <button 
                onClick={onClose}
                className="w-full bg-coffee text-cream font-bold py-3.5 rounded-xl hover:bg-espresso transition-colors shadow-lg active:scale-95"
              >
                {locale === 'en' ? 'Finish' : 'Terminer'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

