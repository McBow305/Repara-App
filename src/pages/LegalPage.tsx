import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { Shield, FileText, Cookie, AlertCircle, ArrowLeft, CheckCircle2, Building, Scale, Lock } from 'lucide-react';
import { motion } from 'motion/react';
import { usePageSeo } from '../utils/seo';

type LegalTab = 'terms' | 'privacy' | 'cookies' | 'refund' | 'company';

export const LegalPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { locale, setLocale } = useLanguage();

  const tabParam = (searchParams.get('tab') as LegalTab) || 'terms';
  const [activeTab, setActiveTab] = useState<LegalTab>(tabParam);

  const seoMap: Record<LegalTab, { title: string; description: string }> = {
    terms: {
      title: 'Terms & Conditions — Repara Cameroon Marketplace',
      description: 'Read Repara platform terms governing direct peer-to-peer services, artisan listings, and user responsibilities across Cameroon.',
    },
    privacy: {
      title: 'Privacy Policy & KYC Protection — Repara',
      description: 'Learn how Repara protects your profile, contact info, and biometric verification records with strict privacy controls.',
    },
    cookies: {
      title: 'Cookie & Session Policy — Repara Marketplace',
      description: 'Understand how Repara uses essential authentication cookies and language preferences without third-party ad tracking.',
    },
    refund: {
      title: 'P2P Refund & Dispute Policy — Repara',
      description: 'Review how peer-to-peer agreements, direct payments, and service resolution disputes work on Repara Cameroon.',
    },
    company: {
      title: 'Company Details & Legal Notice — OCTOPUS INC',
      description: 'Official corporate registration details, compliance disclosures, and contact channels for OCTOPUS INC and Repara App.',
    },
  };

  usePageSeo({
    title: seoMap[activeTab].title,
    description: seoMap[activeTab].description,
    canonicalPath: `/legal?tab=${activeTab}`,
    locale,
  });

  useEffect(() => {
    if (searchParams.get('tab')) {
      setActiveTab(searchParams.get('tab') as LegalTab);
    }
  }, [searchParams]);

  const handleTabChange = (tab: LegalTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  return (
    <div className="min-h-screen bg-cream text-coffee flex flex-col font-sans">
      {/* Top Bar */}
      <header className="bg-white border-b border-coffee/10 sticky top-0 z-40 shadow-sm w-full max-w-[100vw]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <button 
            onClick={() => navigate(-1)}
            className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-coffee hover:text-coffee-dark transition-colors shrink-0"
            aria-label="Go back to previous page"
          >
            <ArrowLeft size={16} />
            <span>{locale === 'en' ? 'Back' : 'Retour'}</span>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Shield className="text-gold shrink-0" size={18} />
            <h1 className="text-sm sm:text-lg font-display font-bold truncate">
              {locale === 'en' ? 'Legal & Trust Center' : 'Centre Légal & Confiance'}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 bg-cream-alt px-2 sm:px-3 py-1 rounded-full border border-coffee/10 text-[10px] sm:text-xs font-bold shrink-0">
            <button 
              onClick={() => setLocale('en')} 
              className={`transition-colors ${locale === 'en' ? 'text-coffee' : 'text-coffee/40'}`}
              aria-label="Switch language to English"
            >
              EN
            </button>
            <span className="text-coffee/20">|</span>
            <button 
              onClick={() => setLocale('fr')} 
              className={`transition-colors ${locale === 'fr' ? 'text-coffee' : 'text-coffee/40'}`}
              aria-label="Changer de langue en français"
            >
              FR
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-6 sm:py-10 flex-1 w-full flex flex-col md:flex-row gap-6 md:gap-8 overflow-x-hidden max-w-[100vw]">
        
        {/* Navigation Sidebar */}
        <aside className="w-full md:w-64 shrink-0">
          <nav className="flex md:flex-col gap-2 bg-white p-3 rounded-2xl border border-coffee/10 shadow-sm overflow-x-auto" aria-label="Legal document tabs">
            <button
              onClick={() => handleTabChange('terms')}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all text-left whitespace-nowrap ${
                activeTab === 'terms' ? 'bg-coffee text-cream shadow-md' : 'text-coffee/70 hover:bg-cream-alt hover:text-coffee'
              }`}
            >
              <Scale size={18} />
              <span>{locale === 'en' ? 'Terms & Conditions' : 'Conditions Générales'}</span>
            </button>

            <button
              onClick={() => handleTabChange('privacy')}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all text-left whitespace-nowrap ${
                activeTab === 'privacy' ? 'bg-coffee text-cream shadow-md' : 'text-coffee/70 hover:bg-cream-alt hover:text-coffee'
              }`}
            >
              <Lock size={18} />
              <span>{locale === 'en' ? 'Privacy Policy' : 'Politique de Confidentialité'}</span>
            </button>

            <button
              onClick={() => handleTabChange('cookies')}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all text-left whitespace-nowrap ${
                activeTab === 'cookies' ? 'bg-coffee text-cream shadow-md' : 'text-coffee/70 hover:bg-cream-alt hover:text-coffee'
              }`}
            >
              <Cookie size={18} />
              <span>{locale === 'en' ? 'Cookie Policy' : 'Gestion des Témoins (Cookies)'}</span>
            </button>

            <button
              onClick={() => handleTabChange('refund')}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all text-left whitespace-nowrap ${
                activeTab === 'refund' ? 'bg-coffee text-cream shadow-md' : 'text-coffee/70 hover:bg-cream-alt hover:text-coffee'
              }`}
            >
              <AlertCircle size={18} />
              <span>{locale === 'en' ? 'Refund & Disputes' : 'Remboursements & Litiges'}</span>
            </button>

            <button
              onClick={() => handleTabChange('company')}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all text-left whitespace-nowrap ${
                activeTab === 'company' ? 'bg-coffee text-cream shadow-md' : 'text-coffee/70 hover:bg-cream-alt hover:text-coffee'
              }`}
            >
              <Building size={18} />
              <span>{locale === 'en' ? 'Company Details' : 'Mentions Légales'}</span>
            </button>
          </nav>

          {/* Quick Notice Card */}
          <div className="mt-6 bg-gold/15 border border-gold/40 p-4 rounded-2xl text-xs text-coffee leading-relaxed">
            <p className="font-bold mb-1 flex items-center gap-1 text-coffee-dark">
              <CheckCircle2 size={14} className="text-coffee" /> {locale === 'en' ? 'P2P Marketplace Notice' : 'Avis Marché P2P'}
            </p>
            <p>
              {locale === 'en' 
                ? 'Repara does not hold funds or charge transaction processing fees. All payments are settled directly between client and service provider.'
                : 'Repara ne détient pas de fonds et ne facture pas de frais de transaction. Tous les paiements sont réglés directement de gré à gré.'}
            </p>
          </div>
        </aside>

        {/* Document Body */}
        <main className="flex-1 bg-white p-8 md:p-12 rounded-3xl border border-coffee/10 shadow-sm leading-relaxed text-sm md:text-base">
          
          {/* TAB 1: TERMS AND CONDITIONS */}
          {activeTab === 'terms' && (
            <article className="space-y-6">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-coffee/50">
                  {locale === 'en' ? 'Last Updated: October 2025 • Governing Law: OHADA & Cameroon' : 'Dernière mise à jour: Octobre 2025 • Droit applicable: OHADA & Cameroun'}
                </span>
                <h2 className="text-2xl md:text-3xl font-display font-bold text-coffee mt-1">
                  {locale === 'en' ? 'Terms & Conditions of Use' : 'Conditions Générales d\'Utilisation (CGU)'}
                </h2>
              </div>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  1. {locale === 'en' ? 'Platform Nature & Intermediary Status' : 'Nature de la Plateforme & Statut d\'Intermédiaire'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'Repara (operated by Repara Technologies / Octopus Inc.) provides a digital communications portal connecting clients seeking repair and maintenance work with independent service providers ("Specialists"). Repara acts strictly as a technology intermediary under Cameroon Law No. 2010/012 on Electronic Commerce. Repara is NOT an employer, general contractor, broker, or employment agency.'
                    : 'Repara (exploité par Repara Technologies / Octopus Inc.) fournit un portail numérique de mise en relation entre des clients et des prestataires indépendants ("Spécialistes"). Repara agit exclusivement en tant qu\'intermédiaire technique au sens de la loi camerounaise n° 2010/012 régissant le commerce électronique. Repara n\'est PAS un employeur, ni un entrepreneur général, ni une agence de placement.'}
                </p>
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  2. {locale === 'en' ? 'Peer-to-Peer (P2P) Direct Payments' : 'Paiements Directs de Gré à Gré (P2P)'}
                </h3>
                <div className="bg-cream-alt p-4 rounded-xl border border-coffee/10 text-coffee">
                  <p className="font-bold text-xs uppercase tracking-wider text-coffee/60 mb-1">
                    {locale === 'en' ? 'Critical Payment Disclosure' : 'Avis Important sur les Paiements'}
                  </p>
                  <p>
                    {locale === 'en' 
                      ? 'Repara does NOT process, store, or escrow financial transactions. Repara will NEVER ask you for bank account details, mobile money PINs, or credit card numbers. All prices and payments (cash on delivery, Orange Money, MTN Mobile Money) are negotiated and completed directly between the client and the specialist upon delivery of work.'
                      : 'Repara NE traite PAS, ne stocke pas et ne met pas sous séquestre de fonds. Repara ne vous demandera JAMAIS vos coordonnées bancaires, codes PIN Mobile Money ou numéros de carte de crédit. Tous les règlements (espèces à la livraison, Orange Money, MTN Mobile Money) sont convenus et effectués directement entre le client et le prestataire.'}
                  </p>
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  3. {locale === 'en' ? 'The "Golden Tick" Verification Badge' : 'La Coche Dorée de Vérification ("Golden Tick")'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'The Golden Tick displayed on specialist profiles signifies that our administrative compliance team has manually reviewed the user\'s uploaded National Identity Card (CNI) or Business Registration Certificate at the date of verification. It does NOT constitute an insurance policy, a performance guarantee, or financial indemnity for offline workmanship. Users are encouraged to verify qualifications and agree on milestone deliverables before releasing payment.'
                    : 'La Coche Dorée affichée sur les profils signifie que notre équipe administrative a examiné la Carte Nationale d\'Identité (CNI) ou le Registre du Commerce soumis par le prestataire au jour de sa vérification. Elle ne constitue ni une police d\'assurance, ni une caution financière, ni une garantie d\'exécution des travaux matériels.'}
                </p>
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  4. {locale === 'en' ? 'Limitation of Liability' : 'Limitation de Responsabilité'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'To the fullest extent permitted under OHADA uniform commercial laws and Cameroon consumer protection statutes, Repara shall not be held liable for property damage, personal injury, service delays, or financial losses arising from contracts agreed upon offline between users.'
                    : 'Dans toute la mesure permise par le droit commercial OHADA et la législation camerounaise sur la protection du consommateur, Repara ne saurait être tenue responsable des dommages matériels, corporels ou financiers résultant des prestations convenues de gré à gré entre utilisateurs.'}
                </p>
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  5. {locale === 'en' ? 'User Code of Conduct & Suspension' : 'Code de Conduite & Suspension de Compte'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'Users agree to provide accurate information and refrain from submitting fraudulent listings, harassing counterparties, or posting illicit gigs. Administration reserves full authority to immediately suspend or permanently delete accounts that violate platform policies.'
                    : 'Les utilisateurs s\'engagent à fournir des informations véridiques et à s\'abstenir de publier de fausses annonces, de harceler d\'autres utilisateurs ou de proposer des activités illicites. L\'administration se réserve le droit de suspendre ou de supprimer immédiatement tout compte en infraction.'}
                </p>
              </section>
            </article>
          )}

          {/* TAB 2: PRIVACY POLICY */}
          {activeTab === 'privacy' && (
            <article className="space-y-6">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-coffee/50">
                  {locale === 'en' ? 'Law No. 2010/012 on Cybersecurity and Cybercrime in Cameroon' : 'Loi n° 2010/012 sur la cybersécurité et la cybercriminalité au Cameroun'}
                </span>
                <h2 className="text-2xl md:text-3xl font-display font-bold text-coffee mt-1">
                  {locale === 'en' ? 'Privacy & Data Protection Policy' : 'Politique de Confidentialité & Protection des Données'}
                </h2>
              </div>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  1. {locale === 'en' ? 'Data Minimization Principle' : 'Principe de Minimisation des Données'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'We only collect data strictly necessary to facilitate connection between repairers and clients: username or enterprise name, contact phone/email for work coordination, and identity verification credentials (CNI or business documentation) if requested for the Golden Tick.'
                    : 'Nous collectons uniquement les données strictement nécessaires au fonctionnement de la mise en relation : nom d\'utilisateur ou raison sociale, numéro de téléphone/email de contact pour la coordination, et pièces d\'identité pour la Coche Dorée.'}
                </p>
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  2. {locale === 'en' ? 'No Advertising Trackers or Data Selling' : 'Aucun Traçage Publicitaire ni Revente de Données'}
                </h3>
                <div className="bg-green-500/10 border border-green-500/30 p-4 rounded-xl text-green-900">
                  <p className="font-bold text-xs uppercase tracking-wider mb-1">
                    {locale === 'en' ? 'Zero Commercial Tracking Guarantee' : 'Garantie Zéro Traçage Commercial'}
                  </p>
                  <p className="text-xs md:text-sm">
                    {locale === 'en' 
                      ? 'Repara does NOT use third-party advertising pixels (such as Meta Pixel or Google Ads tracking) and does NOT sell, rent, or trade your personal information with third-party data brokers under any circumstances.'
                      : 'Repara N\'UTILISE AUCUN pixel de traçage publicitaire tiers (type Meta Pixel ou Google Ads) et ne vend, ne loue ni ne transfère vos données personnelles à des courtiers de données.'}
                  </p>
                </div>
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  3. {locale === 'en' ? 'Storage and Security' : 'Hébergement & Sécurité'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'Data is stored in secure cloud infrastructure with encrypted transport (TLS/HTTPS). Identity documents uploaded for verification are secured in private administrative sub-collections accessible strictly by authorized Octopus Inc administrators.'
                    : 'Les données sont hébergées dans une infrastructure cloud sécurisée avec chiffrement des flux (TLS/HTTPS). Les documents d\'identité soumis sont conservés dans des sous-collections administratives privées strictement restreintes.'}
                </p>
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  4. {locale === 'en' ? 'Your Rights to Access and Deletion' : 'Vos Droits d\'Accès et de Suppression'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'In accordance with applicable regulations, you possess the right to access, rectify, or demand permanent erasure of your account and personal records. You can modify your profile via Profile Settings or request complete erasure by contacting support@repara.app.'
                    : 'Conformément aux réglementations applicables, vous disposez d\'un droit d\'accès, de rectification et d\'effacement complet de vos données. Vous pouvez modifier vos informations dans vos paramètres de profil ou demander la suppression définitive en écrivant à support@repara.app.'}
                </p>
              </section>
            </article>
          )}

          {/* TAB 3: COOKIE POLICY */}
          {activeTab === 'cookies' && (
            <article className="space-y-6">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-coffee/50">
                  {locale === 'en' ? 'Storage & Local Preference Governance' : 'Gouvernance des Témoins & Stockage Local'}
                </span>
                <h2 className="text-2xl md:text-3xl font-display font-bold text-coffee mt-1">
                  {locale === 'en' ? 'Cookie & Local Storage Policy' : 'Politique relative aux Témoins de Connexion'}
                </h2>
              </div>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  1. {locale === 'en' ? 'What We Store in Your Browser' : 'Ce que nous enregistrons dans votre navigateur'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'Repara utilizes solely essential local storage keys to deliver core functionality. We do not place advertising, profiling, or cross-site tracking cookies.'
                    : 'Repara utilise exclusivement des clés de stockage local essentielles au bon fonctionnement du service, sans aucun cookie publicitaire ou de profilage tiers.'}
                </p>
              </section>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs md:text-sm">
                  <thead>
                    <tr className="border-b border-coffee/10 text-coffee/60">
                      <th className="py-2 font-bold">Key / Cookie</th>
                      <th className="py-2 font-bold">Type</th>
                      <th className="py-2 font-bold">Purpose</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-coffee/5">
                      <td className="py-2 font-mono text-coffee">repara_cookie_consent</td>
                      <td className="py-2">Local Storage</td>
                      <td className="py-2 text-coffee/70">Remembers your cookie banner consent preference.</td>
                    </tr>
                    <tr className="border-b border-coffee/5">
                      <td className="py-2 font-mono text-coffee">repara_locale</td>
                      <td className="py-2">Local Storage</td>
                      <td className="py-2 text-coffee/70">Stores selected language (EN or FR) across pages.</td>
                    </tr>
                    <tr className="border-b border-coffee/5">
                      <td className="py-2 font-mono text-coffee">sb-*-auth-token</td>
                      <td className="py-2">Local Storage / Session</td>
                      <td className="py-2 text-coffee/70">Maintains secure user login session with Supabase.</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  2. {locale === 'en' ? 'Managing Your Consent' : 'Gestion de Votre Consentement'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'Because all stored keys are strictly required for security, language preservation, and authentication, refusing all storage will prevent staying logged into your account.'
                    : 'Comme toutes les clés enregistrées sont strictement nécessaires à l\'authentification, la sécurité et la langue choisie, leur blocage total vous empêchera de maintenir une session active.'}
                </p>
              </section>
            </article>
          )}

          {/* TAB 4: REFUND AND DISPUTE POLICY */}
          {activeTab === 'refund' && (
            <article className="space-y-6">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-coffee/50">
                  {locale === 'en' ? 'Direct P2P Model Disclosures' : 'Transparence du Modèle de Gré à Gré'}
                </span>
                <h2 className="text-2xl md:text-3xl font-display font-bold text-coffee mt-1">
                  {locale === 'en' ? 'Refund & Dispute Resolution Policy' : 'Politique de Remboursement & Règlement des Litiges'}
                </h2>
              </div>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  1. {locale === 'en' ? 'No Direct Monetary Refunds by Platform' : 'Absence de Remboursement Monétaire Direct par la Plateforme'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'Because Repara operates on a strictly peer-to-peer (P2P) model where clients pay specialists directly in cash or via mobile money, Repara does not collect transaction fees and does not hold user funds in escrow. Consequently, Repara is unable to issue direct monetary chargebacks or bank reversals.'
                    : 'Étant donné que Repara fonctionne selon un modèle de gré à gré (P2P) où les clients paient directement les prestataires en espèces ou mobile money, Repara n\'encaisse pas les montants des prestations et ne détient pas de fonds sous séquestre. Par conséquent, Repara ne peut procéder à aucun reversement monétaire direct.'}
                </p>
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  2. {locale === 'en' ? 'Recommended Client Payment Practices' : 'Bonnes Pratiques Conseillées aux Clients'}
                </h3>
                <ul className="list-disc pl-5 space-y-2 text-coffee/80">
                  <li>
                    {locale === 'en' 
                      ? 'Inspect all physical repair work thoroughly before making full payment.'
                      : 'Inspectez minutieusement les réparations matérielles avant de verser le solde.'}
                  </li>
                  <li>
                    {locale === 'en' 
                      ? 'For larger construction or renovation projects, agree in writing on milestone payments tied to tangible progress.'
                      : 'Pour les chantiers importants, convenez d\'échéances de paiement échelonnées selon l\'avancement vérifié.'}
                  </li>
                  <li>
                    {locale === 'en' 
                      ? 'Communicate requirements and specifications via the in-app chat for clear evidentiary records.'
                      : 'Échangez vos instructions et devis par la messagerie de l\'application afin de conserver une trace écrite.'}
                  </li>
                </ul>
              </section>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee flex items-center gap-2">
                  3. {locale === 'en' ? 'Administrative Investigation & Sanctions' : 'Enquête Administrative & Sanctions'}
                </h3>
                <p className="text-coffee/80">
                  {locale === 'en' 
                    ? 'If a specialist fails to appear, damages property, or commits fraud, clients must report the order via the in-app support chat. Octopus Inc administrators conduct reviews. If a specialist is found in bad faith, their account is permanently suspended, their Golden Tick revoked, and their phone number flagged across the network.'
                    : 'Si un spécialiste ne se présente pas, dégrade un équipement ou commet une fraude, le client doit signaler l\'incident via le support. Les administrateurs mèneront une enquête. En cas de manquement avéré, le compte est banni, la Coche Dorée révoquée et le numéro blacklisté.'}
                </p>
              </section>
            </article>
          )}

          {/* TAB 5: COMPANY DETAILS */}
          {activeTab === 'company' && (
            <article className="space-y-6">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-coffee/50">
                  {locale === 'en' ? 'Corporate Transparency & Impressum' : 'Mentions Légales & Informations d\'Entreprise'}
                </span>
                <h2 className="text-2xl md:text-3xl font-display font-bold text-coffee mt-1">
                  {locale === 'en' ? 'Business Information & Legal Contact' : 'Informations Légales & Contact Société'}
                </h2>
              </div>

              <div className="bg-cream-alt p-6 rounded-2xl border border-coffee/10 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs font-bold text-coffee/60 uppercase">Operating Brand</p>
                    <p className="text-base font-bold text-coffee">Repara App</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-coffee/60 uppercase">Legal Entity</p>
                    <p className="text-base font-bold text-coffee">Octopus Inc / Repara Technologies S.A.</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-coffee/60 uppercase">Jurisdiction</p>
                    <p className="text-base font-bold text-coffee">Republic of Cameroon (OHADA Zone)</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-coffee/60 uppercase">Operational Centers</p>
                    <p className="text-base font-bold text-coffee">Douala (Littoral) & Yaoundé (Centre)</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-coffee/60 uppercase">Legal Inquiries</p>
                    <p className="text-base font-bold text-coffee font-mono">legal@repara.app</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-coffee/60 uppercase">Support Inquiries</p>
                    <p className="text-base font-bold text-coffee font-mono">support@repara.app</p>
                  </div>
                </div>
              </div>

              <section className="space-y-3">
                <h3 className="text-lg font-bold text-coffee">
                  {locale === 'en' ? 'Hosting & Infrastructure' : 'Hébergement & Infrastructure'}
                </h3>
                <p className="text-coffee/80 text-sm">
                  {locale === 'en' 
                    ? 'Application servers and distributed databases are hosted within Google Cloud Platform (Cloud Run & Cloud Firestore), operating in compliance with international information security standards.'
                    : 'Les serveurs d\'application et bases de données distribuées sont hébergés sur Google Cloud Platform (Cloud Run & Cloud Firestore), garantissant une haute disponibilité et le respect des normes de sécurité.'}
                </p>
              </section>
            </article>
          )}

        </main>
      </div>
    </div>
  );
};
