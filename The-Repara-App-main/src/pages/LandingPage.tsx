import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import {
  HelpCircle, Star, MessageSquare, ShieldCheck, MapPin, Users, LayoutGrid,
  Paintbrush, Code2, Languages, Megaphone, Video, Briefcase, Wrench, Scissors,
  PartyPopper, GraduationCap, Truck, Car, ArrowRight, CheckCircle2, Search,
  MessageCircle, ClipboardCheck,
} from 'lucide-react';
import { FaqModal } from '../components/FaqModal';
import { RateAppModal } from '../components/RateAppModal';
import { AiChat } from '../components/AiChat';
import { motion, useReducedMotion, type Variants } from 'motion/react';

const DIGITAL_CATEGORIES = [
  { icon: Paintbrush, en: 'Graphic Design', fr: 'Design Graphique' },
  { icon: Code2, en: 'Web & App Dev', fr: 'Dev Web & App' },
  { icon: Languages, en: 'Writing & Translation', fr: 'Rédaction & Traduction' },
  { icon: Megaphone, en: 'Digital Marketing', fr: 'Marketing Digital' },
];

const LOCAL_CATEGORIES = [
  { icon: Wrench, en: 'Home Repair', fr: 'Réparation Domicile' },
  { icon: Scissors, en: 'Tailoring', fr: 'Couture' },
  { icon: PartyPopper, en: 'Events', fr: 'Événements' },
  { icon: Car, en: 'Auto & Moto', fr: 'Auto & Moto' },
];

const FEATURED_TALENT = [
  { name: 'Aïcha Ndjock', role_en: 'Graphic Designer', role_fr: 'Designer Graphique', place: 'Bonapriso, Douala', rating: 4.9, initials: 'AN' },
  { name: 'Junior Mbarga', role_en: 'Plumber', role_fr: 'Plombier', place: 'Bastos, Yaoundé', rating: 4.8, initials: 'JM' },
  { name: 'Solange Fotso', role_en: 'Tailor', role_fr: 'Couturière', place: 'Akwa, Douala', rating: 5.0, initials: 'SF' },
  { name: 'Yannick Talla', role_en: 'Web Developer', role_fr: 'Développeur Web', place: 'Bonanjo, Douala', rating: 4.7, initials: 'YT' },
];

const TESTIMONIALS = [
  {
    quote_en: 'Repara helped me find a plumber in under an hour. He was verified, professional, and fixed everything the same day.',
    quote_fr: 'Repara m\'a aidée à trouver un plombier en moins d\'une heure. Il était vérifié, professionnel, et a tout réparé le jour même.',
    name: 'Marie K.', role_en: 'Client, Bonapriso', role_fr: 'Cliente, Bonapriso',
  },
  {
    quote_en: 'As a graphic designer, Repara gave me real, serious clients — not just window shoppers.',
    quote_fr: 'En tant que designer graphique, Repara m\'a apporté de vrais clients sérieux — pas juste des curieux.',
    name: 'Junior A.', role_en: 'Talent, Yaoundé', role_fr: 'Talent, Yaoundé',
  },
  {
    quote_en: 'I hired an event planner through Repara for my sister\'s wedding. Worth every step of the process.',
    quote_fr: 'J\'ai engagé une organisatrice d\'événements via Repara pour le mariage de ma sœur. Chaque étape en valait la peine.',
    name: 'Solange T.', role_en: 'Client, Douala', role_fr: 'Cliente, Douala',
  },
];

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] } },
};

const stagger: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1 } },
};

export const LandingPage = () => {
  const navigate = useNavigate();
  const { locale, setLocale } = useLanguage();
  const shouldReduceMotion = useReducedMotion();

  const [showFaq, setShowFaq] = useState(false);
  const [showRate, setShowRate] = useState(false);
  const [showChat, setShowChat] = useState(false);

  // With reduced motion, sections should already be in their final state
  // rather than animating in on scroll.
  const reveal = shouldReduceMotion
    ? { initial: 'visible' as const, whileInView: undefined, viewport: undefined }
    : { initial: 'hidden' as const, whileInView: 'visible' as const, viewport: { once: true, margin: '-80px' } };

  return (
    <div className="min-h-screen bg-cream text-espresso overflow-x-hidden">
      {showFaq && <FaqModal onClose={() => setShowFaq(false)} />}
      {showRate && <RateAppModal onClose={() => setShowRate(false)} />}
      {showChat && <AiChat onClose={() => setShowChat(false)} />}

      {/* ---------- Nav ---------- */}
      <header className="sticky top-0 z-40 bg-cream/85 backdrop-blur-md border-b border-coffee/10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-coffee flex items-center justify-center shrink-0">
              <span className="text-gold font-display font-bold text-lg">R</span>
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-espresso">Repara</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:flex items-center gap-1 bg-coffee/5 p-1 rounded-full">
              <button
                onClick={() => setLocale('en')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${locale === 'en' ? 'bg-coffee text-cream' : 'text-coffee/60 hover:text-coffee'}`}
              >
                EN
              </button>
              <button
                onClick={() => setLocale('fr')}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${locale === 'fr' ? 'bg-coffee text-cream' : 'text-coffee/60 hover:text-coffee'}`}
              >
                FR
              </button>
            </div>
            <button
              onClick={() => navigate('/auth')}
              className="text-sm font-semibold text-espresso hover:text-coffee px-3 py-2 transition-colors"
            >
              {locale === 'en' ? 'Log in' : 'Connexion'}
            </button>
            <button
              onClick={() => navigate('/auth?tab=business')}
              className="text-sm font-semibold bg-coffee text-cream px-4 sm:px-5 py-2 rounded-full hover:bg-coffee-dark transition-colors whitespace-nowrap"
            >
              {locale === 'en' ? 'Get Started' : 'Commencer'}
            </button>
          </div>
        </div>
      </header>

      {/* ---------- Hero ---------- */}
      <section className="relative">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(201,151,63,0.12),transparent_45%),radial-gradient(circle_at_85%_10%,rgba(90,56,36,0.08),transparent_40%)]" aria-hidden="true" />
        <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-14 sm:pt-20 pb-16 sm:pb-24 relative grid lg:grid-cols-2 gap-12 lg:gap-8 items-center">
          <motion.div initial="hidden" animate="visible" variants={stagger}>
            <motion.div variants={fadeUp} className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.15em] text-gold uppercase mb-5">
              <MapPin size={14} />
              {locale === 'en' ? 'Douala · Yaoundé · Cameroon' : 'Douala · Yaoundé · Cameroun'}
            </motion.div>

            <motion.h1 variants={fadeUp} className="font-display font-bold text-4xl sm:text-5xl lg:text-6xl leading-[1.08] tracking-tight text-espresso">
              {locale === 'en' ? (
                <>The trusted way to <span className="text-coffee">get it fixed</span>, fast.</>
              ) : (
                <>La manière fiable de <span className="text-coffee">tout faire réparer</span>, rapidement.</>
              )}
            </motion.h1>

            <motion.p variants={fadeUp} className="mt-6 text-lg text-espresso/70 leading-relaxed max-w-lg">
              {locale === 'en'
                ? 'From a broken generator to a new logo — Repara connects you with ID-verified talent and specialists across Cameroon. No payments ever pass through the app.'
                : 'D\'un générateur en panne à un nouveau logo — Repara vous connecte à des talents et spécialistes vérifiés partout au Cameroun. Aucun paiement ne passe jamais par l\'application.'}
            </motion.p>

            <motion.div variants={fadeUp} className="mt-8 flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => navigate('/auth')}
                className="group inline-flex items-center justify-center gap-2 bg-coffee text-cream font-display font-bold text-base px-7 py-3.5 rounded-xl hover:bg-coffee-dark transition-all shadow-lg shadow-coffee/20 hover:shadow-xl hover:shadow-coffee/25 hover:-translate-y-0.5"
              >
                {locale === 'en' ? 'I need help' : "J'ai besoin d'aide"}
                <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" />
              </button>
              <button
                onClick={() => navigate('/auth?tab=freelancer')}
                className="inline-flex items-center justify-center gap-2 bg-transparent border-2 border-coffee/20 text-espresso font-display font-bold text-base px-7 py-3.5 rounded-xl hover:border-coffee hover:bg-coffee/5 transition-all"
              >
                {locale === 'en' ? 'I offer services' : 'Je propose mes services'}
              </button>
            </motion.div>

            <motion.div variants={fadeUp} className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-espresso/60">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={16} className="text-gold" /> {locale === 'en' ? 'ID-verified talent' : 'Talents vérifiés'}</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={16} className="text-gold" /> {locale === 'en' ? 'Direct P2P payment' : 'Paiement direct P2P'}</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={16} className="text-gold" /> {locale === 'en' ? 'Bilingual support' : 'Support bilingue'}</span>
            </motion.div>
          </motion.div>

          {/* Hero visual: layered talent card composition, no stock photography */}
          <motion.div
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.92, rotate: -2 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative h-[380px] sm:h-[440px] hidden lg:block"
          >
            <div className="absolute top-6 left-4 w-64 bg-white rounded-2xl shadow-xl shadow-coffee/10 border border-coffee/5 p-5 rotate-[-4deg]">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-coffee flex items-center justify-center text-cream font-display font-bold text-sm shrink-0">SF</div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-espresso truncate">Solange Fotso</p>
                  <p className="text-xs text-espresso/50 truncate">{locale === 'en' ? 'Tailor · Akwa' : 'Couturière · Akwa'}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 mt-3 text-gold">
                {[...Array(5)].map((_, i) => <Star key={i} size={13} fill="currentColor" />)}
                <span className="text-espresso/50 text-xs ml-1">5.0</span>
              </div>
            </div>

            <div className="absolute top-0 right-0 w-56 bg-coffee rounded-2xl shadow-xl shadow-coffee/20 p-5 rotate-[3deg]">
              <div className="inline-flex items-center gap-1.5 bg-gold/20 text-gold text-[11px] font-bold px-2.5 py-1 rounded-full mb-3">
                <ShieldCheck size={12} /> {locale === 'en' ? 'Verified' : 'Vérifié'}
              </div>
              <p className="font-display font-bold text-cream text-sm">Yannick Talla</p>
              <p className="text-cream/50 text-xs mt-0.5">{locale === 'en' ? 'Web Developer' : 'Développeur Web'}</p>
              <p className="text-cream/40 text-xs mt-2">Bonanjo, Douala</p>
            </div>

            <div className="absolute bottom-8 left-10 w-60 bg-white rounded-2xl shadow-xl shadow-coffee/10 border border-coffee/5 p-5 rotate-[2deg]">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-gold flex items-center justify-center text-espresso font-display font-bold text-sm shrink-0">JM</div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-espresso truncate">Junior Mbarga</p>
                  <p className="text-xs text-espresso/50 truncate">{locale === 'en' ? 'Plumber · Bastos' : 'Plombier · Bastos'}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 mt-3 text-gold">
                {[...Array(5)].map((_, i) => <Star key={i} size={13} fill="currentColor" />)}
                <span className="text-espresso/50 text-xs ml-1">4.8</span>
              </div>
            </div>

            <div className="absolute bottom-0 right-6 bg-gold text-espresso rounded-2xl shadow-xl px-5 py-4 rotate-[-2deg]">
              <p className="font-display font-bold text-2xl leading-none">500+</p>
              <p className="text-xs font-semibold mt-1">{locale === 'en' ? 'Verified specialists' : 'Spécialistes vérifiés'}</p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ---------- Trust strip ---------- */}
      <motion.section {...reveal} variants={stagger} className="border-y border-coffee/10 bg-cream-alt/60">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 grid grid-cols-3 gap-4 sm:gap-8 text-center">
          {[
            { icon: Users, value: '500+', label_en: 'Verified talents', label_fr: 'Talents vérifiés' },
            { icon: LayoutGrid, value: '12+', label_en: 'Categories', label_fr: 'Catégories' },
            { icon: MapPin, value: '2', label_en: 'Cities, growing', label_fr: 'Villes, en croissance' },
          ].map((stat, i) => (
            <motion.div key={i} variants={fadeUp} className="flex flex-col items-center gap-1.5">
              <stat.icon size={20} className="text-gold mb-1" />
              <p className="font-display font-bold text-2xl sm:text-3xl text-espresso">{stat.value}</p>
              <p className="text-xs sm:text-sm text-espresso/60">{locale === 'en' ? stat.label_en : stat.label_fr}</p>
            </motion.div>
          ))}
        </div>
      </motion.section>

      {/* ---------- Categories ---------- */}
      <motion.section {...reveal} variants={stagger} className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
        <motion.div variants={fadeUp} className="text-center max-w-xl mx-auto mb-12">
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-espresso">
            {locale === 'en' ? 'Two categories, one trusted app' : 'Deux catégories, une app de confiance'}
          </h2>
          <p className="mt-3 text-espresso/60">
            {locale === 'en'
              ? 'Whether the job is a logo or a broken generator, Repara has a verified specialist for it.'
              : 'Que ce soit un logo ou un générateur en panne, Repara a le spécialiste vérifié qu\'il vous faut.'}
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 gap-6">
          <motion.div variants={fadeUp} className="bg-white rounded-3xl border border-coffee/10 p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-2 mb-5">
              <Briefcase size={20} className="text-coffee" />
              <h3 className="font-display font-bold text-lg text-espresso">{locale === 'en' ? 'Digital Gigs' : 'Gigs Numériques'}</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {DIGITAL_CATEGORIES.map((cat, i) => (
                <div key={i} className="flex items-center gap-2.5 bg-cream-alt/70 rounded-xl px-3.5 py-3">
                  <cat.icon size={17} className="text-coffee shrink-0" />
                  <span className="text-sm font-medium text-espresso/80 truncate">{locale === 'en' ? cat.en : cat.fr}</span>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div variants={fadeUp} className="bg-white rounded-3xl border border-coffee/10 p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-2 mb-5">
              <Wrench size={20} className="text-coffee" />
              <h3 className="font-display font-bold text-lg text-espresso">{locale === 'en' ? 'Local Services' : 'Services Locaux'}</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {LOCAL_CATEGORIES.map((cat, i) => (
                <div key={i} className="flex items-center gap-2.5 bg-cream-alt/70 rounded-xl px-3.5 py-3">
                  <cat.icon size={17} className="text-coffee shrink-0" />
                  <span className="text-sm font-medium text-espresso/80 truncate">{locale === 'en' ? cat.en : cat.fr}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </motion.section>

      {/* ---------- Featured talent ---------- */}
      <motion.section {...reveal} variants={stagger} className="bg-cream-alt/60 border-y border-coffee/10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <motion.div variants={fadeUp} className="text-center max-w-xl mx-auto mb-12">
            <h2 className="font-display font-bold text-3xl sm:text-4xl text-espresso">
              {locale === 'en' ? 'Meet a few of our specialists' : 'Découvrez quelques-uns de nos spécialistes'}
            </h2>
          </motion.div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {FEATURED_TALENT.map((talent, i) => (
              <motion.div key={i} variants={fadeUp} className="bg-white rounded-2xl border border-coffee/10 p-5 shadow-sm hover:shadow-md hover:-translate-y-1 transition-all">
                <div className="w-12 h-12 rounded-full bg-coffee flex items-center justify-center text-cream font-display font-bold text-sm mb-3">
                  {talent.initials}
                </div>
                <p className="font-display font-bold text-sm text-espresso truncate">{talent.name}</p>
                <p className="text-xs text-espresso/50 mt-0.5 truncate">{locale === 'en' ? talent.role_en : talent.role_fr}</p>
                <p className="text-xs text-espresso/40 mt-1 truncate">{talent.place}</p>
                <div className="flex items-center justify-between mt-3">
                  <div className="flex items-center gap-1 text-gold">
                    <Star size={13} fill="currentColor" />
                    <span className="text-xs font-semibold text-espresso/70">{talent.rating}</span>
                  </div>
                  <ShieldCheck size={15} className="text-gold" />
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* ---------- How it works ---------- */}
      <motion.section {...reveal} variants={stagger} className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
        <motion.div variants={fadeUp} className="text-center max-w-xl mx-auto mb-12">
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-espresso">
            {locale === 'en' ? 'How Repara works' : 'Comment fonctionne Repara'}
          </h2>
        </motion.div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { icon: Search, en: 'Search or post', fr: 'Cherchez ou publiez', desc_en: 'Find a specialist or list your own gig.', desc_fr: 'Trouvez un spécialiste ou publiez votre offre.' },
            { icon: MessageCircle, en: 'Discuss directly', fr: 'Discutez directement', desc_en: 'Chat in-app to agree on scope and price.', desc_fr: 'Discutez dans l\'app pour vous entendre sur le prix.' },
            { icon: Wrench, en: 'Get it done', fr: 'C\'est réparé', desc_en: 'Payment happens person-to-person, never via Repara.', desc_fr: 'Le paiement se fait en personne, jamais via Repara.' },
            { icon: ClipboardCheck, en: 'Rate & build trust', fr: 'Évaluez & bâtissez la confiance', desc_en: 'Leave a review to help the next person.', desc_fr: 'Laissez un avis pour aider la prochaine personne.' },
          ].map((step, i) => (
            <motion.div key={i} variants={fadeUp} className="relative">
              <div className="w-12 h-12 rounded-2xl bg-coffee/10 flex items-center justify-center mb-4">
                <step.icon size={22} className="text-coffee" />
              </div>
              <span className="text-xs font-bold text-gold tracking-widest">0{i + 1}</span>
              <h3 className="font-display font-bold text-base text-espresso mt-1">{locale === 'en' ? step.en : step.fr}</h3>
              <p className="text-sm text-espresso/60 mt-1.5 leading-relaxed">{locale === 'en' ? step.desc_en : step.desc_fr}</p>
            </motion.div>
          ))}
        </div>
      </motion.section>

      {/* ---------- Testimonials ---------- */}
      <motion.section {...reveal} variants={stagger} className="bg-coffee">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <motion.h2 variants={fadeUp} className="font-display font-bold text-3xl sm:text-4xl text-cream text-center max-w-xl mx-auto mb-12">
            {locale === 'en' ? 'What people are saying' : 'Ce que les gens disent'}
          </motion.h2>
          <div className="grid md:grid-cols-3 gap-5">
            {TESTIMONIALS.map((tst, i) => (
              <motion.div key={i} variants={fadeUp} className="bg-coffee-dark/60 border border-cream/10 rounded-2xl p-6">
                <div className="flex text-gold mb-3">
                  {[...Array(5)].map((_, j) => <Star key={j} size={14} fill="currentColor" />)}
                </div>
                <p className="text-cream/85 text-sm leading-relaxed">
                  {locale === 'en' ? tst.quote_en : tst.quote_fr}
                </p>
                <p className="mt-4 font-display font-bold text-sm text-cream">{tst.name}</p>
                <p className="text-xs text-cream/50">{locale === 'en' ? tst.role_en : tst.role_fr}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>

      {/* ---------- Final CTA ---------- */}
      <motion.section {...reveal} variants={fadeUp} className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 text-center">
        <h2 className="font-display font-bold text-3xl sm:text-4xl text-espresso">
          {locale === 'en' ? 'Ready to get it fixed?' : 'Prêt à tout faire réparer ?'}
        </h2>
        <p className="mt-3 text-espresso/60 max-w-md mx-auto">
          {locale === 'en' ? 'Join Repara free — no payment ever passes through the app.' : 'Rejoignez Repara gratuitement — aucun paiement ne passe par l\'application.'}
        </p>
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => navigate('/auth')}
            className="inline-flex items-center justify-center gap-2 bg-coffee text-cream font-display font-bold text-base px-8 py-3.5 rounded-xl hover:bg-coffee-dark transition-all shadow-lg shadow-coffee/20 hover:-translate-y-0.5"
          >
            {locale === 'en' ? 'Find help now' : "Trouvez de l'aide"}
            <ArrowRight size={18} />
          </button>
          <button
            onClick={() => navigate('/auth?tab=freelancer')}
            className="inline-flex items-center justify-center gap-2 bg-transparent border-2 border-coffee/20 text-espresso font-display font-bold text-base px-8 py-3.5 rounded-xl hover:border-coffee hover:bg-coffee/5 transition-all"
          >
            {locale === 'en' ? 'Become a Talent' : 'Devenir un Talent'}
          </button>
        </div>
      </motion.section>

      {/* ---------- Footer ---------- */}
      <footer className="border-t border-coffee/10">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-coffee flex items-center justify-center">
              <span className="text-gold font-display font-bold text-xs">R</span>
            </div>
            <span className="font-display font-bold text-sm text-espresso">Repara</span>
            <span className="text-xs text-espresso/40 ml-2">© {new Date().getFullYear()}</span>
          </div>

          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              onClick={() => setShowFaq(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-coffee/5 text-espresso/70 hover:bg-coffee/10 hover:text-espresso transition-colors text-sm font-medium"
            >
              <HelpCircle size={15} /> FAQ
            </button>
            <button
              onClick={() => setShowRate(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-coffee/5 text-espresso/70 hover:bg-coffee/10 hover:text-espresso transition-colors text-sm font-medium"
            >
              <Star size={15} className="text-gold" /> {locale === 'en' ? 'Rate this App' : "Noter l'App"}
            </button>
            <button
              onClick={() => setShowChat(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-coffee/5 text-espresso/70 hover:bg-coffee/10 hover:text-espresso transition-colors text-sm font-medium"
            >
              <MessageSquare size={15} /> {locale === 'en' ? 'Ask Repara' : 'Demander à Repara'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
