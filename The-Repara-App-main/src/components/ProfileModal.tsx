import React, { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { X, Camera, Upload, CheckCircle2 } from 'lucide-react';
import { backend } from '../services/backend';
import { useLanguage } from '../context/LanguageContext';
import { VerificationModal } from './VerificationModal';
import { motion, AnimatePresence } from 'motion/react';

interface ProfileModalProps {
  onClose: () => void;
}

export const ProfileModal = ({ onClose }: ProfileModalProps) => {
  const { user, updateUserContext } = useAuth();
  const { locale } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    username: user?.username || '',
    name: user?.role === 'business' ? user.companyName || '' : user?.username || '',
    bio: user?.bio || '',
    profilePic: user?.profilePic || '',
    hqLocation: user?.hqLocation || '',
    websiteUrl: user?.websiteUrl || '',
  });
  
  const [skills, setSkills] = useState<string[]>(user?.skills || []);
  const [skillInput, setSkillInput] = useState('');
  
  const [passwords, setPasswords] = useState({ newPass: '', confirmPass: '' });
  const [passError, setPassError] = useState('');
  
  const [loading, setLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [fileError, setFileError] = useState('');
  const [showVerificationModal, setShowVerificationModal] = useState(false);

  if (!user) return null;

  const handleAddSkill = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = skillInput.trim();
      if (val && !skills.includes(val)) {
        setSkills([...skills, val]);
      }
      setSkillInput('');
    }
  };

  const removeSkill = (sk: string) => {
    setSkills(skills.filter(s => s !== sk));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) { 
        setFileError(locale === 'en' ? 'File too large (Max 2MB)' : 'Fichier trop volumineux (Max 2MB)');
        return;
      }
      setFileError('');
      
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_SIZE = 600;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_SIZE) {
              height *= MAX_SIZE / width;
              width = MAX_SIZE;
            }
          } else {
            if (height > MAX_SIZE) {
              width *= MAX_SIZE / height;
              height = MAX_SIZE;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);

          // Compress to JPEG with 0.8 quality
          const base64String = canvas.toDataURL('image/jpeg', 0.8);
          setFormData({ ...formData, profilePic: base64String });
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwords.newPass || passwords.confirmPass) {
      if (passwords.newPass !== passwords.confirmPass) {
        setPassError(locale === 'en' ? 'Passwords do not match' : 'Les mots de passe ne correspondent pas');
        return;
      }
    }
    
    setPassError('');
    setLoading(true);
    
    try {
      const updateData: any = {
        bio: formData.bio,
        skills: skills,
        profilePic: formData.profilePic,
      };
      
      if (user.role === 'business') {
        updateData.companyName = formData.name;
        updateData.hqLocation = formData.hqLocation;
        updateData.websiteUrl = formData.websiteUrl;
      } else {
        updateData.username = formData.name;
      }

      const updatedUser = await backend.updateUserProfile(user.id, updateData);

      if (passwords.newPass) {
        try {
          await backend.changePassword(passwords.newPass);
        } catch (pwErr: any) {
          if (pwErr?.code === 'auth/requires-recent-login') {
            setPassError(locale === 'en'
              ? 'For your security, please sign out and back in before changing your password.'
              : 'Pour votre sécurité, veuillez vous déconnecter puis vous reconnecter avant de changer votre mot de passe.');
          } else {
            setPassError(locale === 'en' ? 'Could not update password.' : "Impossible de mettre à jour le mot de passe.");
          }
        }
      }

      updateUserContext(updatedUser);
      
      setToastMsg(locale === 'en' ? 'Profile Updated Successfully' : 'Profil mis à jour avec succès');
      setTimeout(() => {
        setToastMsg('');
        onClose();
      }, 1500);
      
    } catch (err) {
      console.error(err);
    } finally {
      if (!toastMsg) setLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-espresso/80 backdrop-blur-sm">
      <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} transition={{ type: "spring", stiffness: 300, damping: 25 }} className="bg-cream w-full max-w-lg rounded-[24px] overflow-hidden shadow-2xl relative max-h-[90vh] flex flex-col">
        
        <AnimatePresence>
          {toastMsg && (
            <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }} className="absolute top-4 left-1/2 -translate-x-1/2 bg-white border-l-4 border-coffee pl-3 pr-4 py-3 rounded shadow-lg z-10 flex items-center gap-2">
              <CheckCircle2 className="text-coffee" size={20} />
              <p className="text-sm font-bold text-coffee">{toastMsg}</p>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center justify-between p-6 border-b border-coffee/10 shrink-0">
          <h2 className="text-xl font-display font-bold text-coffee">
            {locale === 'en' ? 'Profile Settings' : 'Paramètres du Profil'}
          </h2>
          <button onClick={onClose} className="p-2 text-coffee/60 hover:text-coffee transition-colors rounded-full hover:bg-coffee/5">
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">
          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            
            <div className="flex flex-col items-center gap-2">
              <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/png, image/jpeg" className="hidden" />
              <div 
                className="relative group cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
              >
                <img src={formData.profilePic} alt="Avatar" className="w-24 h-24 rounded-full object-cover border-4 border-white shadow-md mx-auto" />
                <div className="absolute inset-0 bg-coffee/50 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Upload className="text-white mb-1" size={20} />
                </div>
              </div>
              <p className="text-xs text-coffee/50 font-medium">{locale === 'en' ? 'Click to change avatar (Max 2MB)' : 'Cliquez pour changer d\'avatar (Max 2MB)'}</p>
              {fileError && <p className="text-xs font-bold text-red-500">{fileError}</p>}
            </div>

            <div>
              <label className="block text-sm font-bold text-coffee mb-1">{user.role === 'business' ? 'Company Name' : 'Username'}</label>
              <input 
                type="text" 
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
                className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all font-medium text-sm"
              />
            </div>
            
            {user.role === 'business' && (
              <>
                <div>
                  <label className="block text-sm font-bold text-coffee mb-1">HQ Location</label>
                  <input 
                    type="text" 
                    value={formData.hqLocation}
                    onChange={e => setFormData({...formData, hqLocation: e.target.value})}
                    className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all font-medium text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-coffee mb-1">Website URL</label>
                  <input 
                    type="url" 
                    value={formData.websiteUrl}
                    onChange={e => setFormData({...formData, websiteUrl: e.target.value})}
                    placeholder="https://example.com"
                    className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all font-medium text-sm"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-bold text-coffee mb-1">Bio</label>
              <textarea 
                rows={3}
                value={formData.bio}
                onChange={e => setFormData({...formData, bio: e.target.value})}
                className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all font-medium text-sm resize-none"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-coffee mb-1">
                {locale === 'en' ? 'Skills (Press Enter to add)' : 'Compétences (Appuyez sur Entrée)'}
              </label>
              <div className="w-full bg-white border border-coffee/20 rounded-xl p-2 flex flex-wrap gap-2 focus-within:border-coffee focus-within:ring-1 focus-within:ring-coffee transition-all">
                {skills.map(sk => (
                  <span key={sk} className="bg-coffee/10 text-coffee font-medium px-2 py-1 rounded-md text-xs flex items-center gap-1">
                    {sk} <button type="button" onClick={() => removeSkill(sk)} className="hover:text-red-500"><X size={12}/></button>
                  </span>
                ))}
                <input 
                  type="text" 
                  value={skillInput}
                  onChange={e => setSkillInput(e.target.value)}
                  onKeyDown={handleAddSkill}
                  placeholder={locale === 'en' ? 'Add skill...' : 'Ajouter...'}
                  className="flex-1 min-w-[100px] outline-none text-sm font-medium text-coffee bg-transparent"
                />
              </div>
            </div>

            <div className="border-t border-coffee/10 pt-4 mt-2">
              <h3 className="text-sm font-bold text-coffee mb-3">{locale === 'en' ? 'Account Verification' : 'Vérification du compte'}</h3>
              
              <div className="bg-coffee/5 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-coffee flex items-center gap-2">
                    {user.verificationLabel === 'verified' && <CheckCircle2 size={16} className="text-gold" />}
                    {user.verificationLabel === 'verified' ? (locale === 'en' ? 'Verified Account' : 'Compte Vérifié') : 
                     user.verificationLabel === 'pending' ? (locale === 'en' ? 'Verification Pending' : 'Vérification en attente') :
                     (locale === 'en' ? 'Not Verified' : 'Non Vérifié')}
                  </p>
                  <p className="text-xs text-coffee/60 mt-1 max-w-[200px]">
                    {user.verificationLabel === 'verified' ? (locale === 'en' ? 'You have the Golden Tick!' : 'Vous avez la coche dorée!') :
                     user.verificationLabel === 'pending' ? (locale === 'en' ? 'Your documents are being reviewed.' : 'Vos documents sont en cours d\'examen.') :
                     (locale === 'en' ? 'Complete the Golden Star Wizard to unlock privileges.' : 'Complétez l\'assistant pour débloquer les privilèges.')}
                  </p>
                </div>
                {user.verificationLabel === 'not verified' && (
                  <button type="button" onClick={() => setShowVerificationModal(true)} className="bg-coffee text-cream text-xs font-bold px-4 py-2 rounded-lg hover:bg-espresso transition-colors">
                    {locale === 'en' ? 'Verify Now' : 'Vérifier'}
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-coffee/10 pt-4 mt-2">
              <h3 className="text-sm font-bold text-coffee mb-3">{locale === 'en' ? 'Security' : 'Sécurité'}</h3>
              <div className="space-y-3">
                <div>
                  <input 
                    type="password" 
                    placeholder={locale === 'en' ? 'New Password' : 'Nouveau mot de passe'}
                    value={passwords.newPass}
                    onChange={e => setPasswords({...passwords, newPass: e.target.value})}
                    className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all text-sm font-medium"
                  />
                </div>
                <div>
                  <input 
                    type="password" 
                    placeholder={locale === 'en' ? 'Confirm New Password' : 'Confirmer le mot de passe'}
                    value={passwords.confirmPass}
                    onChange={e => setPasswords({...passwords, confirmPass: e.target.value})}
                    className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-2.5 text-coffee focus:outline-none focus:border-coffee focus:ring-1 focus:ring-coffee transition-all text-sm font-medium"
                  />
                </div>
                {passError && <p className="text-xs font-bold text-red-500">{passError}</p>}
              </div>
            </div>

            <div className="pt-4 border-t border-coffee/10">
              <button 
                type="submit" 
                disabled={loading}
                className="w-full bg-coffee text-cream font-bold py-3.5 rounded-xl hover:bg-espresso transition-colors disabled:opacity-70 flex justify-center items-center"
              >
                {loading ? <span className="w-5 h-5 border-2 border-cream border-t-transparent rounded-full animate-spin"></span> : (locale === 'en' ? 'Save Changes' : 'Enregistrer')}
              </button>
            </div>
          </form>
        </div>
      </motion.div>
      {showVerificationModal && <VerificationModal onClose={() => setShowVerificationModal(false)} />}
    </motion.div>
  );
};

