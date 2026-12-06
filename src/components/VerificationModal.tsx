import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  CheckCircle, 
  Phone, 
  Upload, 
  ScanFace, 
  ArrowRight, 
  ShieldCheck, 
  Camera, 
  RefreshCw, 
  AlertCircle,
  Video,
  Play,
  RotateCcw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { backend } from '../services/backend';
import { useSpamGuard, HoneypotField } from '../utils/spamProtection';

interface VerificationModalProps {
  onClose: () => void;
}

export const VerificationModal = ({ onClose }: VerificationModalProps) => {
  const { locale } = useLanguage();
  const { user, updateUserContext } = useAuth();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const spam = useSpamGuard({ minDwellMs: 300, cooldownMs: 900 });
  
  // State for step 1: Phone
  const [phone, setPhone] = useState(user?.phone || user?.companyPhone || '');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');

  // State for step 2: ID Front & Back
  const [idFrontUrl, setIdFrontUrl] = useState<string>(user?.idImages?.front || '');
  const [idBackUrl, setIdBackUrl] = useState<string>(user?.idImages?.back || '');
  const [activeCameraTarget, setActiveCameraTarget] = useState<'front' | 'back' | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  
  const idFileInputRefFront = useRef<HTMLInputElement>(null);
  const idFileInputRefBack = useRef<HTMLInputElement>(null);
  const idCameraVideoRef = useRef<HTMLVideoElement>(null);

  // State for step 3: Facial Scan Video (5 seconds)
  const [faceCameraStream, setFaceCameraStream] = useState<MediaStream | null>(null);
  const [faceScanRecording, setFaceScanRecording] = useState(false);
  const [faceScanProgress, setFaceScanProgress] = useState(0);
  const [faceScanSecondsLeft, setFaceScanSecondsLeft] = useState(5);
  const [selfieVideoUrl, setSelfieVideoUrl] = useState<string>(user?.selfieVideo || '');
  const [cameraPermissionError, setCameraPermissionError] = useState('');

  const faceVideoRef = useRef<HTMLVideoElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // Cleanup all streams when component unmounts
  useEffect(() => {
    return () => {
      stopCameraStream(cameraStream);
      stopCameraStream(faceCameraStream);
    };
  }, [cameraStream, faceCameraStream]);

  const stopCameraStream = (stream: MediaStream | null) => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }
  };

  // Helper to compress image
  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_DIM = 960;
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > MAX_DIM) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            }
          } else {
            if (height > MAX_DIM) {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          const webp = canvas.toDataURL('image/webp', 0.80);
          resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.75));
        };
        img.onerror = reject;
        img.src = e.target?.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleIdFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, side: 'front' | 'back') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMessage(
        locale === 'en'
          ? 'Only JPG, PNG, or WebP images are accepted for ID upload.'
          : 'Seules les images JPG, PNG ou WebP sont acceptées.'
      );
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage(locale === 'en' ? 'Image must be under 5MB.' : 'Image inférieure à 5 Mo requise.');
      e.target.value = '';
      return;
    }
    try {
      setLoading(true);
      const compressed = await compressImage(file);
      if (side === 'front') {
        setIdFrontUrl(compressed);
      } else {
        setIdBackUrl(compressed);
      }
    } catch (err) {
      console.error('Failed to process ID file:', err);
      setErrorMessage(locale === 'en' ? 'Failed to process image' : 'Échec du traitement de l\'image');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  // Live Camera Capture for ID Photo
  const openIdCamera = async (side: 'front' | 'back') => {
    try {
      setErrorMessage('');
      setActiveCameraTarget(side);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      setCameraStream(stream);
      if (idCameraVideoRef.current) {
        idCameraVideoRef.current.srcObject = stream;
        idCameraVideoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      console.warn('ID camera open error:', err);
      setActiveCameraTarget(null);
      // Fallback: trigger file input which offers native camera on mobile
      if (side === 'front') idFileInputRefFront.current?.click();
      else idFileInputRefBack.current?.click();
    }
  };

  const snapIdPhoto = () => {
    if (!idCameraVideoRef.current) return;
    const video = idCameraVideoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 960;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const webp = canvas.toDataURL('image/webp', 0.82);
    const dataUrl = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.8);

    if (activeCameraTarget === 'front') {
      setIdFrontUrl(dataUrl);
    } else if (activeCameraTarget === 'back') {
      setIdBackUrl(dataUrl);
    }
    closeIdCamera();
  };

  const closeIdCamera = () => {
    stopCameraStream(cameraStream);
    setCameraStream(null);
    setActiveCameraTarget(null);
  };

  // Step 3: Facial Scanner (5 seconds front live camera video)
  const initFaceCamera = async () => {
    try {
      setCameraPermissionError('');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      setFaceCameraStream(stream);
      if (faceVideoRef.current) {
        faceVideoRef.current.srcObject = stream;
        faceVideoRef.current.play().catch(() => {});
      }
    } catch (err: any) {
      console.error('Front camera error:', err);
      setCameraPermissionError(
        locale === 'en'
          ? 'Front camera access is required for 5-second facial verification. Please allow camera permissions.'
          : 'L\'accès à la caméra frontale est requis pour le scan facial de 5 secondes.'
      );
    }
  };

  useEffect(() => {
    if (step === 3 && !selfieVideoUrl) {
      initFaceCamera();
    } else if (step !== 3) {
      stopCameraStream(faceCameraStream);
      setFaceCameraStream(null);
    }
  }, [step]);

  const start5SecondFaceScan = () => {
    if (!faceCameraStream) {
      initFaceCamera();
      return;
    }

    recordedChunksRef.current = [];
    let mimeType = 'video/webm';
    if (!MediaRecorder.isTypeSupported('video/webm')) {
      if (MediaRecorder.isTypeSupported('video/mp4')) {
        mimeType = 'video/mp4';
      } else {
        mimeType = '';
      }
    }

    try {
      const options = mimeType ? { mimeType } : undefined;
      const mediaRecorder = new MediaRecorder(faceCameraStream, options);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: mimeType || 'video/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          setSelfieVideoUrl(reader.result as string);
          stopCameraStream(faceCameraStream);
          setFaceCameraStream(null);
          setFaceScanRecording(false);
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorder.start(250);
      setFaceScanRecording(true);
      setFaceScanProgress(0);
      setFaceScanSecondsLeft(5);

      const totalMs = 5000;
      const intervalMs = 100;
      let elapsedMs = 0;

      const timer = setInterval(() => {
        elapsedMs += intervalMs;
        const progress = Math.min(100, Math.round((elapsedMs / totalMs) * 100));
        setFaceScanProgress(progress);
        const secondsRemaining = Math.max(0, Math.ceil((totalMs - elapsedMs) / 1000));
        setFaceScanSecondsLeft(secondsRemaining);

        if (elapsedMs >= totalMs) {
          clearInterval(timer);
          if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            mediaRecorderRef.current.stop();
          }
        }
      }, intervalMs);

    } catch (e: any) {
      console.error('Failed to start MediaRecorder:', e);
      setCameraPermissionError(e.message || 'MediaRecorder failed');
      setFaceScanRecording(false);
    }
  };

  const retakeFaceScan = () => {
    setSelfieVideoUrl('');
    setFaceScanProgress(0);
    setFaceScanSecondsLeft(5);
    initFaceCamera();
  };

  const handleSendOtp = () => {
    if (!phone) return;
    const spamCheck = spam.validateBeforeSubmit([phone], locale as 'en' | 'fr');
    if (!spamCheck.ok) {
      setErrorMessage(spamCheck.reason);
      return;
    }
    setErrorMessage('');
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setOtpSent(true);
    }, 700);
  };

  const handleVerifyOtp = () => {
    if (!otp) return;
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setStep(2);
    }, 600);
  };

  const handleSubmitVerification = async () => {
    if (!idFrontUrl || !idBackUrl || !selfieVideoUrl || !user) return;
    const spamCheck = spam.validateBeforeSubmit([phone], locale as 'en' | 'fr');
    if (!spamCheck.ok) {
      setErrorMessage(spamCheck.reason);
      return;
    }
    setLoading(true);
    setErrorMessage('');
    try {
      const payload = {
        phone: phone || user.phone,
        idImages: {
          front: idFrontUrl,
          back: idBackUrl,
        },
        selfieVideo: selfieVideoUrl,
        verificationLabel: 'pending' as const,
        isVerified: false,
      };

      const updated = await backend.updateUserProfile(user.id, payload, spamCheck.spamMeta);
      updateUserContext(updated);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('repara_verification_changed', {
            detail: { userId: user.id, status: 'pending', isVerified: false },
          })
        );
      }

      setStep(4);
    } catch (err: any) {
      console.error('Verification submission failed:', err);
      setErrorMessage(err.message || 'Submission failed. Please check network.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-2 sm:p-4 bg-espresso/90 backdrop-blur-md animate-in fade-in duration-200">
      <div className="bg-cream w-full max-w-lg rounded-2xl sm:rounded-[28px] overflow-hidden shadow-2xl relative border border-coffee/15 flex flex-col max-h-[92vh]">
        
        {/* Close Button */}
        <button 
          onClick={onClose} 
          className="absolute top-3 right-3 sm:top-4 sm:right-4 p-1.5 sm:p-2 text-coffee/60 hover:text-coffee transition-colors rounded-full hover:bg-coffee/10 z-20 cursor-pointer"
          aria-label="Close"
        >
          <X size={18} />
        </button>

        {/* Progress Bar */}
        <div className="w-full bg-coffee/10 h-1.5 flex shrink-0">
          <div 
            className={`h-full bg-gold transition-all duration-500 ease-out ${
              step === 1 ? 'w-1/4' : step === 2 ? 'w-2/4' : step === 3 ? 'w-3/4' : 'w-full'
            }`}
          />
        </div>

        {/* Modal Content */}
        <div className="p-4 sm:p-8 flex-1 overflow-y-auto flex flex-col">
          <HoneypotField value={spam.honeypot} onChange={spam.setHoneypot} fieldName="kyc_hp" />
          
          {/* Live ID Camera Modal View */}
          {activeCameraTarget && (
            <div className="fixed inset-0 z-[90] bg-black flex flex-col items-center justify-between p-4 sm:p-6">
              <div className="w-full flex justify-between items-center text-white z-10">
                <span className="font-bold text-sm bg-black/60 px-3 py-1 rounded-full border border-white/20">
                  {locale === 'en' 
                    ? `Align ${activeCameraTarget === 'front' ? 'FRONT' : 'BACK'} of National ID`
                    : `Aligner le ${activeCameraTarget === 'front' ? 'RECTO' : 'VERSO'} de la CNI`}
                </span>
                <button onClick={closeIdCamera} className="p-2 bg-white/20 hover:bg-white/30 rounded-full text-white cursor-pointer">
                  <X size={20} />
                </button>
              </div>

              {/* ID Frame Guide */}
              <div className="relative w-full max-w-md aspect-[1.58/1] rounded-2xl border-2 border-dashed border-gold overflow-hidden my-auto shadow-2xl flex items-center justify-center">
                <video ref={idCameraVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                <div className="absolute inset-0 pointer-events-none border-4 border-black/30 rounded-2xl"></div>
              </div>

              <div className="w-full max-w-md flex items-center justify-center gap-6 pb-6">
                <button
                  type="button"
                  onClick={snapIdPhoto}
                  className="w-18 h-18 rounded-full border-4 border-white bg-gold text-coffee-dark font-bold flex items-center justify-center shadow-lg active:scale-95 transition-transform cursor-pointer"
                  aria-label="Capture photo"
                >
                  <Camera size={28} />
                </button>
              </div>
            </div>
          )}

          {/* STEP 1: Phone Verification */}
          {step === 1 && (
            <div className="flex-1 flex flex-col animate-in slide-in-from-right-4 duration-300">
              <div className="w-14 h-14 bg-coffee/10 rounded-2xl flex items-center justify-center mb-5 text-coffee">
                <Phone size={28} />
              </div>
              <h2 className="text-2xl font-display font-bold text-coffee mb-2">
                {locale === 'en' ? 'Phone Verification' : 'Vérification par Téléphone'}
              </h2>
              <p className="text-coffee/70 text-sm mb-6 leading-relaxed">
                {locale === 'en' 
                  ? 'We verify your Cameroonian phone number to secure contracts and client communication.' 
                  : 'Nous vérifions votre numéro de téléphone camerounais pour sécuriser vos échanges.'}
              </p>
              
              {!otpSent ? (
                <div className="flex flex-col gap-4 flex-1">
                  <div>
                    <label className="text-xs font-bold text-coffee/60 uppercase tracking-wider mb-1.5 block">
                      {locale === 'en' ? 'Cameroon Mobile Number' : 'Numéro de Mobile Cameroun'}
                    </label>
                    <div className="flex shadow-sm">
                      <span className="bg-coffee/10 border border-r-0 border-coffee/20 px-4 py-3 rounded-l-xl text-coffee font-bold text-sm flex items-center">
                        🇨🇲 +237
                      </span>
                      <input 
                        type="tel" 
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="6XXXXXXXX"
                        className="w-full bg-white border border-coffee/20 rounded-r-xl px-4 py-3 focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all text-coffee font-semibold text-sm"
                      />
                    </div>
                  </div>
                  <div className="mt-auto pt-6">
                    <button 
                      onClick={handleSendOtp}
                      disabled={loading || phone.trim().length < 8}
                      className="w-full bg-coffee text-cream font-bold py-3.5 rounded-xl hover:bg-espresso transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-md"
                    >
                      {loading ? (
                        <span className="w-5 h-5 border-2 border-cream border-t-transparent rounded-full animate-spin"></span>
                      ) : (
                        locale === 'en' ? 'Send SMS Code' : 'Envoyer le Code SMS'
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4 flex-1">
                  <div>
                    <label className="text-xs font-bold text-coffee/60 uppercase tracking-wider mb-1.5 block">
                      {locale === 'en' ? 'Enter 6-Digit Code' : 'Entrez le Code à 6 Chiffres'}
                    </label>
                    <input 
                      type="text" 
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="123456"
                      maxLength={6}
                      className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-3.5 text-center tracking-[0.5em] focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all text-coffee font-mono text-xl font-bold"
                    />
                    <p className="text-[11px] text-coffee/50 mt-1.5 text-center">
                      {locale === 'en' ? 'Demo OTP: Enter any 6 digits (e.g. 123456)' : 'Démo: Entrez 6 chiffres au choix'}
                    </p>
                  </div>
                  <div className="mt-auto pt-6">
                    <button 
                      onClick={handleVerifyOtp}
                      disabled={loading || otp.length < 4}
                      className="w-full bg-coffee text-cream font-bold py-3.5 rounded-xl hover:bg-espresso transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-md"
                    >
                      {loading ? (
                        <span className="w-5 h-5 border-2 border-cream border-t-transparent rounded-full animate-spin"></span>
                      ) : (
                        locale === 'en' ? 'Verify & Continue' : 'Vérifier & Continuer'
                      )}
                    </button>
                    <button 
                      onClick={() => setOtpSent(false)} 
                      className="w-full mt-3 text-xs font-semibold text-coffee/60 hover:text-coffee transition-colors cursor-pointer"
                    >
                      {locale === 'en' ? 'Change Phone Number' : 'Modifier le numéro'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: ID Card Upload (Front & Back) - File Manager or Camera */}
          {step === 2 && (
            <div className="flex-1 flex flex-col animate-in slide-in-from-right-4 duration-300">
              <div className="w-14 h-14 bg-coffee/10 rounded-2xl flex items-center justify-center mb-4 text-coffee">
                <ShieldCheck size={28} />
              </div>
              <h2 className="text-2xl font-display font-bold text-coffee mb-1">
                {locale === 'en' ? 'Upload National ID Card' : 'Télécharger la CNI (Carte Nationale d\'Identité)'}
              </h2>
              <p className="text-coffee/70 text-xs sm:text-sm mb-5 leading-relaxed">
                {locale === 'en' 
                  ? 'Upload clear photos of both Front and Back of your National ID card using your file manager or live camera.' 
                  : 'Téléchargez les photos recto et verso de votre CNI par explorateur de fichiers ou par capture photo.'}
              </p>

              {/* Hidden file inputs */}
              <input 
                ref={idFileInputRefFront} 
                type="file" 
                accept="image/*" 
                onChange={(e) => handleIdFileUpload(e, 'front')} 
                className="hidden" 
              />
              <input 
                ref={idFileInputRefBack} 
                type="file" 
                accept="image/*" 
                onChange={(e) => handleIdFileUpload(e, 'back')} 
                className="hidden" 
              />

              <div className="flex flex-col gap-4 flex-1">
                
                {/* ID Front */}
                <div className={`p-4 rounded-2xl border-2 transition-all ${
                  idFrontUrl ? 'border-green-600/40 bg-green-50/50' : 'border-coffee/20 bg-white'
                }`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-coffee uppercase tracking-wider flex items-center gap-1.5">
                      {idFrontUrl ? <CheckCircle size={15} className="text-green-600" /> : <div className="w-2 h-2 rounded-full bg-coffee/40" />}
                      {locale === 'en' ? '1. ID Card — Front' : '1. CNI — Recto'}
                    </span>
                    {idFrontUrl && (
                      <span className="text-[11px] font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                        {locale === 'en' ? 'Front Ready' : 'Recto Prêt'}
                      </span>
                    )}
                  </div>

                  {idFrontUrl ? (
                    <div className="flex items-center gap-3">
                      <img src={idFrontUrl} alt="ID Front" className="w-24 h-16 object-cover rounded-lg border border-coffee/15 shadow-sm" />
                      <div className="flex gap-2">
                        <button 
                          type="button" 
                          onClick={() => idFileInputRefFront.current?.click()}
                          className="text-xs font-semibold bg-coffee/10 hover:bg-coffee/20 text-coffee px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Upload size={12} /> {locale === 'en' ? 'Browse Files' : 'Fichiers'}
                        </button>
                        <button 
                          type="button" 
                          onClick={() => openIdCamera('front')}
                          className="text-xs font-semibold bg-coffee text-cream hover:bg-espresso px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Camera size={12} /> {locale === 'en' ? 'Camera' : 'Caméra'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <button 
                        type="button" 
                        onClick={() => idFileInputRefFront.current?.click()}
                        className="flex-1 py-2.5 px-3 rounded-xl border border-coffee/20 hover:border-coffee/40 bg-cream/40 text-coffee font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Upload size={14} className="text-coffee/60" />
                        {locale === 'en' ? 'Choose from Files' : 'Choisir un fichier'}
                      </button>
                      <button 
                        type="button" 
                        onClick={() => openIdCamera('front')}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-coffee text-cream hover:bg-espresso font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                      >
                        <Camera size={14} className="text-gold" />
                        {locale === 'en' ? 'Take Photo' : 'Prendre une photo'}
                      </button>
                    </div>
                  )}
                </div>

                {/* ID Back */}
                <div className={`p-4 rounded-2xl border-2 transition-all ${
                  idBackUrl ? 'border-green-600/40 bg-green-50/50' : 'border-coffee/20 bg-white'
                }`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-coffee uppercase tracking-wider flex items-center gap-1.5">
                      {idBackUrl ? <CheckCircle size={15} className="text-green-600" /> : <div className="w-2 h-2 rounded-full bg-coffee/40" />}
                      {locale === 'en' ? '2. ID Card — Back' : '2. CNI — Verso'}
                    </span>
                    {idBackUrl && (
                      <span className="text-[11px] font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
                        {locale === 'en' ? 'Back Ready' : 'Verso Prêt'}
                      </span>
                    )}
                  </div>

                  {idBackUrl ? (
                    <div className="flex items-center gap-3">
                      <img src={idBackUrl} alt="ID Back" className="w-24 h-16 object-cover rounded-lg border border-coffee/15 shadow-sm" />
                      <div className="flex gap-2">
                        <button 
                          type="button" 
                          onClick={() => idFileInputRefBack.current?.click()}
                          className="text-xs font-semibold bg-coffee/10 hover:bg-coffee/20 text-coffee px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Upload size={12} /> {locale === 'en' ? 'Browse Files' : 'Fichiers'}
                        </button>
                        <button 
                          type="button" 
                          onClick={() => openIdCamera('back')}
                          className="text-xs font-semibold bg-coffee text-cream hover:bg-espresso px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Camera size={12} /> {locale === 'en' ? 'Camera' : 'Caméra'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <button 
                        type="button" 
                        onClick={() => idFileInputRefBack.current?.click()}
                        className="flex-1 py-2.5 px-3 rounded-xl border border-coffee/20 hover:border-coffee/40 bg-cream/40 text-coffee font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Upload size={14} className="text-coffee/60" />
                        {locale === 'en' ? 'Choose from Files' : 'Choisir un fichier'}
                      </button>
                      <button 
                        type="button" 
                        onClick={() => openIdCamera('back')}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-coffee text-cream hover:bg-espresso font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
                      >
                        <Camera size={14} className="text-gold" />
                        {locale === 'en' ? 'Take Photo' : 'Prendre une photo'}
                      </button>
                    </div>
                  )}
                </div>

                {errorMessage && (
                  <p className="text-xs font-bold text-red-600 flex items-center gap-1">
                    <AlertCircle size={13} /> {errorMessage}
                  </p>
                )}

                <div className="mt-auto pt-6 flex gap-3">
                  <button 
                    type="button" 
                    onClick={() => setStep(1)} 
                    className="py-3 px-4 rounded-xl border border-coffee/20 text-coffee font-bold text-xs hover:bg-coffee/5 transition-colors cursor-pointer"
                  >
                    {locale === 'en' ? 'Back' : 'Retour'}
                  </button>
                  <button 
                    type="button" 
                    onClick={() => setStep(3)}
                    disabled={!idFrontUrl || !idBackUrl || loading}
                    className="flex-1 bg-coffee text-cream font-bold py-3.5 rounded-xl hover:bg-espresso transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-md"
                  >
                    {locale === 'en' ? 'Proceed to Face Scan' : 'Passer au Scan Facial'}
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Live Facial Scanning (5-second camera video recording) */}
          {step === 3 && (
            <div className="flex-1 flex flex-col animate-in slide-in-from-right-4 duration-300">
              <div className="w-14 h-14 bg-coffee/10 rounded-2xl flex items-center justify-center mb-3 text-coffee">
                <ScanFace size={28} />
              </div>
              <h2 className="text-2xl font-display font-bold text-coffee mb-1">
                {locale === 'en' ? 'Facial Scan Verification' : 'Vérification Faciale'}
              </h2>
              <p className="text-coffee/70 text-xs sm:text-sm mb-4 leading-relaxed">
                {locale === 'en' 
                  ? 'Perform a 5-second live front-camera video scan. Note: To protect your biometric privacy, this recording is automatically deleted from our database once approved by admin.' 
                  : 'Enregistrez un scan vidéo de 5 secondes avec la caméra frontale. La vidéo est automatiquement supprimée de la base de données dès acceptation.'}
              </p>

              {cameraPermissionError ? (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs space-y-3 mb-4">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertCircle size={16} className="text-red-600" />
                    {locale === 'en' ? 'Camera Access Required' : 'Accès Caméra Requis'}
                  </p>
                  <p>{cameraPermissionError}</p>
                  <button 
                    type="button" 
                    onClick={initFaceCamera}
                    className="px-3 py-1.5 bg-red-600 text-white rounded-lg font-bold text-xs hover:bg-red-700 transition-colors cursor-pointer"
                  >
                    {locale === 'en' ? 'Retry Camera' : 'Réessayer'}
                  </button>
                </div>
              ) : null}

              {/* Live Scanner Oval / Circular Feed */}
              <div className="flex flex-col items-center justify-center my-auto py-2">
                
                {selfieVideoUrl ? (
                  // Scan Complete Preview
                  <div className="flex flex-col items-center">
                    <div className="w-48 h-48 rounded-full overflow-hidden border-4 border-green-500 shadow-xl relative bg-black flex items-center justify-center mb-3">
                      <video 
                        src={selfieVideoUrl} 
                        controls 
                        autoPlay 
                        loop 
                        playsInline 
                        className="w-full h-full object-cover" 
                      />
                    </div>
                    <div className="flex items-center gap-1.5 text-green-700 font-bold text-xs mb-3">
                      <CheckCircle size={16} />
                      {locale === 'en' ? '5-Second Scan Completed Successfully' : 'Scan de 5s capturé avec succès'}
                    </div>
                    <button 
                      type="button" 
                      onClick={retakeFaceScan}
                      className="text-xs font-semibold text-coffee/80 hover:text-coffee flex items-center gap-1 underline cursor-pointer"
                    >
                      <RotateCcw size={12} /> {locale === 'en' ? 'Retake Video' : 'Reprendre le scan'}
                    </button>
                  </div>
                ) : (
                  // Live Camera Stream Scanner
                  <div className="flex flex-col items-center">
                    <div className="relative w-52 h-52 sm:w-56 sm:h-56 rounded-full border-4 border-coffee/20 overflow-hidden shadow-2xl bg-espresso flex items-center justify-center">
                      
                      <video 
                        ref={faceVideoRef} 
                        autoPlay 
                        playsInline 
                        muted 
                        className="w-full h-full object-cover scale-x-[-1]" 
                      />

                      {/* Oval Face Guide Overlay */}
                      <div className="absolute inset-4 rounded-[50%] border-2 border-dashed border-gold/70 pointer-events-none" />

                      {/* Animated Scanner Laser */}
                      {faceScanRecording && (
                        <div className="absolute inset-x-0 h-1 bg-gold shadow-[0_0_12px_#EAB308] animate-[scan_1.5s_ease-in-out_infinite] pointer-events-none" />
                      )}

                      {/* Circular Countdown Progress Badge */}
                      {faceScanRecording && (
                        <div className="absolute bottom-4 bg-espresso/90 text-gold px-3 py-1 rounded-full text-xs font-bold font-mono border border-gold/40 shadow-lg flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                          <span>{faceScanSecondsLeft}s</span>
                        </div>
                      )}
                    </div>

                    <p className="text-xs font-bold text-coffee mt-4 text-center">
                      {faceScanRecording
                        ? (locale === 'en' ? `Recording... Hold steady (${faceScanSecondsLeft}s)` : `Enregistrement... Ne bougez pas (${faceScanSecondsLeft}s)`)
                        : (locale === 'en' ? 'Position your face in the oval guide and start recording.' : 'Placez votre visage dans l\'ovale et lancez l\'enregistrement.')}
                    </p>

                    {!faceScanRecording && (
                      <button
                        type="button"
                        onClick={start5SecondFaceScan}
                        className="mt-4 px-6 py-2.5 bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 text-coffee-dark font-bold text-xs rounded-xl shadow-[0_0_15px_rgba(255,215,0,0.4)] flex items-center gap-2 cursor-pointer transition-transform active:scale-95"
                      >
                        <Video size={16} />
                        {locale === 'en' ? 'Start 5s Facial Scan' : 'Lancer le scan de 5 secondes'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-auto pt-4 flex gap-3">
                <button 
                  type="button" 
                  onClick={() => setStep(2)} 
                  className="py-3 px-4 rounded-xl border border-coffee/20 text-coffee font-bold text-xs hover:bg-coffee/5 transition-colors cursor-pointer"
                >
                  {locale === 'en' ? 'Back' : 'Retour'}
                </button>
                <button 
                  type="button" 
                  onClick={handleSubmitVerification}
                  disabled={!selfieVideoUrl || loading}
                  className="flex-1 bg-coffee text-cream font-bold py-3.5 rounded-xl hover:bg-espresso transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  {loading ? (
                    <span className="w-5 h-5 border-2 border-cream border-t-transparent rounded-full animate-spin"></span>
                  ) : (
                    <>
                      <ShieldCheck size={16} className="text-gold" />
                      {locale === 'en' ? 'Submit for Golden Tick' : 'Soumettre pour la Coche Dorée'}
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Success & Pending Confirmation */}
          {step === 4 && (
            <div className="flex-1 flex flex-col items-center justify-center text-center animate-in zoom-in-95 duration-500 py-6">
              <div className="relative mb-6">
                <div className="w-20 h-20 bg-gold/20 text-coffee rounded-full flex items-center justify-center shadow-lg border border-gold/40">
                  <ShieldCheck size={40} className="text-coffee" />
                </div>
                <div className="absolute inset-0 rounded-full border-2 border-dashed border-gold animate-spin-slow"></div>
              </div>
              
              <h2 className="text-2xl font-display font-bold text-coffee mb-2">
                {locale === 'en' ? 'Application Submitted!' : 'Dossier Soumis !'}
              </h2>
              <div className="inline-block px-3 py-1 bg-amber-100 text-amber-900 border border-amber-300 rounded-full text-xs font-bold uppercase tracking-wider mb-4">
                {locale === 'en' ? 'Status: Pending Approval' : 'Statut: En Attente'}
              </div>
              <p className="text-coffee/75 text-xs sm:text-sm mb-8 max-w-sm leading-relaxed">
                {locale === 'en' 
                  ? 'Your ID card photos and 5-second facial verification have been submitted. The Golden Tick badge will appear in every dashboard immediately once approved by the admin. Facial scan video is automatically wiped upon approval.' 
                  : 'Vos photos de CNI et votre scan facial de 5 secondes ont été soumis. La coche dorée apparaîtra sur tous les tableaux de bord dès approbation de l\'administrateur. La vidéo sera supprimée de la base de données dès acceptation.'}
              </p>
              
              <button 
                onClick={onClose}
                className="w-full bg-coffee text-cream font-bold py-3.5 rounded-xl hover:bg-espresso transition-colors shadow-lg active:scale-95 cursor-pointer text-sm"
              >
                {locale === 'en' ? 'Done' : 'Terminer'}
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
