import { useState, Suspense, lazy } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { Settings, HelpCircle, Star, MessageSquare, X } from 'lucide-react';
import { motion } from 'motion/react';
import { usePageSeo } from '../utils/seo';
import {
  ExpandableButton,
  MagneticButton,
  MorphIcon,
  SlidingTabs,
  SpotlightCard,
} from '../components/MotionPrimitives';

const FaqModal = lazy(() => import('../components/FaqModal').then((m) => ({ default: m.FaqModal })));
const RateAppModal = lazy(() =>
  import('../components/RateAppModal').then((m) => ({ default: m.RateAppModal }))
);
const AiChat = lazy(() => import('../components/AiChat').then((m) => ({ default: m.AiChat })));

export const LandingPage = () => {
  const navigate = useNavigate();
  const { t, locale, setLocale } = useLanguage();

  usePageSeo({
    title:
      locale === 'fr'
        ? 'Repara — Artisans Vérifiés et Dépannage Cameroun'
        : 'Repara — Trusted Artisans & Repair Pros in Cameroon',
    description:
      locale === 'fr'
        ? 'Trouvez des plombiers, électriciens, frigoristes et artisans qualifiés dans les 10 régions du Cameroun. Devis rapides P2P.'
        : 'Hire verified plumbers, electricians, AC technicians, and skilled tradespeople across all 10 regions of Cameroon. Fast direct quotes.',
    canonicalPath: '/',
    locale,
  });

  const [showFaq, setShowFaq] = useState(false);
  const [showRate, setShowRate] = useState(false);
  const [showChat, setShowChat] = useState(false);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: { staggerChildren: 0.06, delayChildren: 0.05 }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { type: "spring" as const, stiffness: 120, damping: 20 }
    }
  };

  return (
    <div className="min-h-screen bg-futuristic flex items-center justify-center p-3 sm:p-6 relative overflow-x-hidden w-full max-w-[100vw]">
      
      {/* Modals */}
      <Suspense fallback={null}>
        {showFaq && <FaqModal onClose={() => setShowFaq(false)} />}
        {showRate && <RateAppModal onClose={() => setShowRate(false)} />}
        {showChat && <AiChat onClose={() => setShowChat(false)} />}
      </Suspense>

      {/* Language Toggle Form Control */}
      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="absolute top-3 right-3 sm:top-6 sm:right-6 z-50"
      >
        <SlidingTabs<'en' | 'fr'>
          layoutId="landingLocalePill"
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
      </motion.div>

      <motion.div 
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="w-full max-w-3xl relative z-10 flex flex-col items-center pt-8 sm:pt-0"
      >
        {/* Futuristic Card Panel with Mouse Spotlight */}
        <SpotlightCard
          variants={itemVariants}
          spotlightColor="rgba(255, 215, 0, 0.14)"
          spotlightSize={360}
          className="w-full bg-coffee-dark/80 backdrop-blur-xl border border-cream/30 rounded-2xl sm:rounded-3xl p-4 sm:p-8 md:p-12 mb-6 sm:mb-8 shadow-2xl"
        >
          
          {/* Decorative Corner Elements */}
          <div className="absolute top-0 left-0 w-10 sm:w-16 h-10 sm:h-16 border-t-2 border-l-2 border-cream/50 rounded-tl-2xl sm:rounded-tl-3xl"></div>
          <div className="absolute top-0 right-0 w-10 sm:w-16 h-10 sm:h-16 border-t-2 border-r-2 border-cream/50 rounded-tr-2xl sm:rounded-tr-3xl"></div>
          <div className="absolute bottom-0 left-0 w-10 sm:w-16 h-10 sm:h-16 border-b-2 border-l-2 border-cream/50 rounded-bl-2xl sm:rounded-bl-3xl"></div>
          <div className="absolute bottom-0 right-0 w-10 sm:w-16 h-10 sm:h-16 border-b-2 border-r-2 border-cream/50 rounded-br-2xl sm:rounded-br-3xl"></div>

          <div className="flex items-center gap-2.5 sm:gap-3 mb-4 sm:mb-6">
            <motion.div whileHover={{ rotate: 180 }} transition={{ duration: 0.5 }} className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 border-gold flex items-center justify-center bg-espresso shadow-[0_0_15px_rgba(255,215,0,0.5)] shrink-0">
               <span className="text-gold font-display font-bold text-lg sm:text-xl drop-shadow-md">R</span>
            </motion.div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-display font-bold text-cream drop-shadow-lg tracking-wide">
              {locale === 'en' ? 'What Is REPARA?' : 'Qu\'est-ce que REPARA ?'}
            </h1>
          </div>

          <p className="text-cream/90 text-sm sm:text-lg mb-6 sm:mb-8 leading-relaxed">
            {locale === 'en' 
              ? 'A freelance marketplace app connecting buyers who need digital services with sellers (freelancers) who offer them — all through pre-packaged services called "Gigs."'
              : 'Une application de place de marché freelance connectant les acheteurs ayant besoin de services avec des vendeurs (freelances), sous forme de services pré-packagés appelés "Gigs".'
            }
          </p>

          <h2 className="text-lg sm:text-xl font-display font-bold text-cream mb-4 sm:mb-6 flex items-center gap-2">
            <Settings className="text-gold shrink-0" size={20} />
            {locale === 'en' ? 'How It Works (In 4 Steps)' : 'Comment ça marche (En 4 Étapes)'}
          </h2>

          <div className="space-y-4 sm:space-y-6 text-cream/80 text-sm sm:text-base">
            <motion.div variants={itemVariants}>
              <h3 className="font-bold text-cream text-base sm:text-lg flex items-center gap-2">
                <span className="bg-coffee border border-cream/30 w-6 h-6 rounded flex items-center justify-center text-xs sm:text-sm font-mono text-gold shrink-0">1</span> 
                {locale === 'en' ? 'Browse or Create Gigs' : 'Parcourir ou Créer des Gigs'}
              </h3>
              <p className="pl-8 text-sm mt-1 leading-relaxed">
                {locale === 'en' ? 'Buy a service: Search for experts. Sell a service: Post your skills with clear pricing and availability.' : 'Achetez un service: Cherchez des experts. Vendez un service: Publiez vos compétences avec prix et disponibilité.'}
              </p>
            </motion.div>
            
            <motion.div variants={itemVariants}>
              <h3 className="font-bold text-cream text-lg flex items-center gap-2">
                <span className="bg-coffee border border-cream/30 w-6 h-6 rounded flex items-center justify-center text-sm font-mono text-gold">2</span> 
                {locale === 'en' ? 'Direct P2P Payment' : 'Paiement Direct P2P'}
              </h3>
              <p className="pl-8 text-sm mt-1 leading-relaxed">
                {locale === 'en' ? 'Select a package, share requirements, and pay via P2P. Repara will NEVER ask for payment of any kind. All payment methods will be discussed directly.' : 'Choisis un paquet, partage tes besoins et paie via P2P. Repara ne demandera JAMAIS de paiement. Tout est discuté directement.'}
              </p>
            </motion.div>
            
            <motion.div variants={itemVariants}>
              <h3 className="font-bold text-cream text-lg flex items-center gap-2">
                <span className="bg-coffee border border-cream/30 w-6 h-6 rounded flex items-center justify-center text-sm font-mono text-gold">3</span> 
                {locale === 'en' ? 'Communicate & Deliver' : 'Communiquer & Livrer'}
              </h3>
              <p className="pl-8 text-sm mt-1 leading-relaxed">
                {locale === 'en' ? 'Chat in-app to share files, ask questions, and track progress. Sellers deliver work by the deadline.' : 'Discutez dans l\'app pour partager des fichiers, poser des questions, et suivre l\'avancement.'}
              </p>
            </motion.div>
            
            <motion.div variants={itemVariants}>
              <h3 className="font-bold text-cream text-lg flex items-center gap-2">
                <span className="bg-coffee border border-cream/30 w-6 h-6 rounded flex items-center justify-center text-sm font-mono text-gold">4</span> 
                {locale === 'en' ? 'Complete & Review' : 'Terminer & Évaluer'}
              </h3>
              <p className="pl-8 text-sm mt-1 leading-relaxed">
                {locale === 'en' ? 'Approve the delivery. Both parties leave reviews to build reputation.' : 'Approuvez la livraison. Les deux parties laissent des avis pour bâtir la réputation.'}
              </p>
            </motion.div>
          </div>
        </SpotlightCard>

        {/* Action Buttons (Magnetic + Spring Press) */}
        <motion.div variants={itemVariants} className="w-full max-w-sm flex flex-col gap-3 sm:gap-4 px-2 sm:px-0">
          <MagneticButton
            type="button"
            onClick={() => navigate('/auth?tab=freelancer')}
            className="w-full bg-gradient-to-r from-coffee to-espresso text-cream border-2 border-cream/30 py-3 sm:py-4 rounded-xl font-display font-bold text-base sm:text-lg hover:border-gold hover:shadow-[0_0_20px_rgba(255,215,0,0.3)] transition-colors cursor-pointer"
          >
            {locale === 'en' ? 'For Freelancer' : 'Pour les Freelances'}
          </MagneticButton>
          
          <MagneticButton
            type="button"
            onClick={() => navigate('/auth?tab=business')}
            className="w-full bg-gradient-to-r from-coffee/80 to-espresso/80 text-cream border-2 border-cream/30 py-3 sm:py-4 rounded-xl font-display font-bold text-base sm:text-lg hover:border-gold hover:shadow-[0_0_20px_rgba(255,215,0,0.3)] transition-colors cursor-pointer"
          >
            {locale === 'en' ? 'For Business' : 'Pour les Entreprises'}
          </MagneticButton>
        </motion.div>

        {/* Expandable Utility Buttons with Icon Morphing */}
        <motion.div variants={itemVariants} className="flex flex-wrap justify-center gap-2 sm:gap-3 mt-6 sm:mt-8 w-full px-2">
          <ExpandableButton
            icon={
              <MorphIcon
                active={showFaq}
                defaultIcon={<HelpCircle size={17} className="shrink-0" />}
                activeIcon={<X size={17} className="shrink-0 text-gold" />}
              />
            }
            label="FAQ"
            onClick={() => setShowFaq(prev => !prev)}
            className="px-3.5 py-2.5 rounded-full bg-coffee/70 backdrop-blur-sm border border-cream/20 text-cream hover:bg-coffee hover:border-gold/40 text-xs sm:text-sm font-medium"
          />
          <ExpandableButton
            icon={
              <MorphIcon
                active={showRate}
                defaultIcon={<Star size={17} className="text-gold shrink-0" />}
                activeIcon={<X size={17} className="text-gold shrink-0" />}
              />
            }
            label={locale === 'en' ? 'Rate this App' : 'Noter l’app'}
            onClick={() => setShowRate(prev => !prev)}
            className="px-3.5 py-2.5 rounded-full bg-coffee/70 backdrop-blur-sm border border-cream/20 text-cream hover:bg-coffee hover:border-gold/40 text-xs sm:text-sm font-medium"
          />
          <ExpandableButton
            icon={
              <MorphIcon
                active={showChat}
                defaultIcon={<MessageSquare size={17} className="shrink-0" />}
                activeIcon={<X size={17} className="text-gold shrink-0" />}
              />
            }
            label={locale === 'en' ? 'Ask Repara' : 'Demander à Repara'}
            onClick={() => setShowChat(prev => !prev)}
            className="px-3.5 py-2.5 rounded-full bg-coffee/70 backdrop-blur-sm border border-cream/20 text-cream hover:bg-coffee hover:border-gold/40 text-xs sm:text-sm font-medium"
          />
        </motion.div>

        <motion.div variants={itemVariants} className="mt-6 sm:mt-8 flex flex-wrap justify-center items-center gap-2 sm:gap-4 text-[11px] sm:text-xs text-cream/70 text-center px-2">
          <button onClick={() => navigate('/legal?tab=terms')} className="hover:text-gold transition-colors">
            {locale === 'en' ? 'Terms & Conditions' : 'Conditions Générales'}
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
            {locale === 'en' ? 'Refund Policy' : 'Remboursements'}
          </button>
          <span>•</span>
          <button onClick={() => navigate('/legal?tab=company')} className="hover:text-gold transition-colors">
            {locale === 'en' ? 'Company Details' : 'Mentions Légales'}
          </button>
        </motion.div>

        <motion.p variants={itemVariants} className="mt-4 text-cream/40 text-xs tracking-widest font-mono">
          REPARA INC • DOUALA & YAOUNDÉ, CAMEROON • ALL RIGHTS RESERVED
        </motion.p>

      </motion.div>
    </div>
  );
};
