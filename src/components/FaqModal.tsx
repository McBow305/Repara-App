import React from 'react';
import { X, ChevronDown, ChevronUp } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const FaqModal = ({ onClose }: { onClose: () => void }) => {
  const { locale } = useLanguage();
  const [openIndex, setOpenIndex] = React.useState<number | null>(null);

  const faqs = locale === 'en' ? [
    { q: "How does Repara work?", a: "Repara connects you with vetted professionals for your repair and maintenance needs. Simply post a job or search for a specialist, request a quote, and hire the best fit." },
    { q: "Are the specialists verified?", a: "We run a verification process for our specialists including ID verification and professional certifications where applicable, so you can hire with confidence." },
    { q: "How do I pay for services?", a: "Payments are negotiated and handled directly with the professionals. Repara is strictly a connection platform and does not handle any payment procedures, escrow, or financial services." },
    { q: "What if I am a business?", a: "Our Enterprise dashboard is tailored for businesses, allowing multi-user access, shared folders, invoice tracking, and access to premium 'PRO GIG' vetted specialists." }
  ] : [
    { q: "Comment fonctionne Repara ?", a: "Repara vous connecte avec des professionnels vérifiés pour vos besoins de réparation et d'entretien. Publiez simplement un projet ou recherchez un spécialiste..." },
    { q: "Les spécialistes sont-ils vérifiés ?", a: "Nous effectuons un processus de vérification pour nos spécialistes comprenant la vérification d'identité..." },
    { q: "Comment payer les services ?", a: "Les paiements sont négociés et gérés directement avec les professionnels. Repara est strictement une plateforme de mise en relation et ne gère aucune procédure de paiement ou service financier." },
    { q: "Et si je suis une entreprise ?", a: "Notre tableau de bord Entreprise est conçu pour les entreprises..." }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-espresso/80 backdrop-blur-sm">
      <div className="bg-cream w-full max-w-lg rounded-2xl sm:rounded-[24px] overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between p-4 sm:p-6 border-b border-coffee/10 shrink-0">
          <h2 className="text-lg sm:text-xl font-display font-bold text-coffee">FAQ</h2>
          <button onClick={onClose} className="p-1.5 sm:p-2 text-coffee/60 hover:text-coffee transition-colors rounded-full hover:bg-coffee/5 cursor-pointer" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-3 sm:space-y-4">
          {faqs.map((faq, i) => (
             <div key={i} className="border border-coffee/10 rounded-xl overflow-hidden">
               <button 
                 onClick={() => setOpenIndex(openIndex === i ? null : i)}
                 className="w-full flex items-center justify-between p-4 bg-white hover:bg-cream-alt transition-colors text-left focus:outline-none"
               >
                 <span className="font-bold text-coffee text-sm">{faq.q}</span>
                 {openIndex === i ? <ChevronUp size={16} className="text-coffee/60"/> : <ChevronDown size={16} className="text-coffee/60"/>}
               </button>
               {openIndex === i && (
                 <div className="p-4 bg-coffee/5 border-t border-coffee/10 text-coffee/80 text-sm">
                   {faq.a}
                 </div>
               )}
             </div>
          ))}
        </div>
      </div>
    </div>
  );
};
