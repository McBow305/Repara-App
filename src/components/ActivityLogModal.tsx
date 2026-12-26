import React, { useEffect } from 'react';
import { X, CheckCircle, Clock } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext';
import { Order } from '../services/types';

function formatStageTime(iso?: string): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString();
}

export const ActivityLogModal = ({ order, onClose }: { order: Order; onClose: () => void }) => {
  const { locale } = useLanguage();

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const stageRank =
    order.status === 'completed'
      ? 4
      : order.status === 'delivered'
      ? 3
      : order.status === 'ongoing'
      ? 2
      : 1;

  const progressPercent = (stageRank / 4) * 100;

  const orderTitle =
    (locale === 'en' ? order.gigTitleEn : order.gigTitleFr) ||
    order.gigTitleEn ||
    order.gigTitleFr;

  const steps = [
    {
      id: 'placed',
      title: locale === 'en' ? 'Order Placed' : 'Commande Passée',
      description:
        locale === 'en'
          ? 'Your request was sent to the specialist.'
          : 'Votre demande a été envoyée au spécialiste.',
      date: formatStageTime(order.createdAt),
      isCompleted: stageRank >= 1,
      isCurrent: order.status === 'pending',
    },
    {
      id: 'accepted',
      title: locale === 'en' ? 'Accepted by Seller' : 'Accepté par le vendeur',
      description:
        stageRank >= 2
          ? locale === 'en'
            ? 'The specialist accepted your request and started work.'
            : 'Le spécialiste a accepté votre demande et a commencé le travail.'
          : locale === 'en'
          ? 'Waiting for the specialist to accept your request.'
          : 'En attente de l’acceptation du spécialiste.',
      date: stageRank >= 2 ? formatStageTime(order.acceptedAt) : null,
      isCompleted: stageRank >= 2,
      isCurrent: order.status === 'ongoing',
    },
    {
      id: 'delivered',
      title: locale === 'en' ? 'Delivered' : 'Livré',
      description:
        stageRank >= 3
          ? locale === 'en'
            ? 'The specialist marked the work as delivered.'
            : 'Le spécialiste a marqué le travail comme livré.'
          : locale === 'en'
          ? 'Will update automatically once the work is delivered.'
          : 'Se mettra à jour automatiquement dès la livraison.',
      date: stageRank >= 3 ? formatStageTime(order.deliveredAt) : null,
      isCompleted: stageRank >= 3,
      isCurrent: order.status === 'delivered',
    },
    {
      id: 'completed',
      title: locale === 'en' ? 'Completed & Confirmed' : 'Terminé et Confirmé',
      description:
        stageRank >= 4
          ? locale === 'en'
            ? 'Order is fully completed and confirmed by you.'
            : 'La commande est entièrement terminée et confirmée.'
          : locale === 'en'
          ? 'Confirm completion once you are satisfied with the work.'
          : 'Confirmez la fin lorsque vous êtes satisfait du travail.',
      date: stageRank >= 4 ? formatStageTime(order.completedAt) : null,
      isCompleted: stageRank >= 4,
      isCurrent: order.status === 'completed',
    },
  ];

  const activeStep = steps[stageRank - 1];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-espresso/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-cream w-full max-w-md rounded-3xl overflow-hidden shadow-2xl relative"
      >
        <div className="border-b border-coffee/10 p-6 bg-white">
          <div className="flex justify-between items-start gap-3">
            <div className="min-w-0">
              <h2 className="text-xl font-display font-bold text-coffee">
                {locale === 'en' ? 'Progress Sheet' : 'Fiche de progression'} #{order.id.slice(0, 8)}
              </h2>
              {orderTitle && (
                <p className="text-xs text-coffee/65 truncate mt-0.5">{orderTitle}</p>
              )}
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-full transition-colors text-coffee/60 cursor-pointer shrink-0"
              aria-label={locale === 'en' ? 'Close' : 'Fermer'}
            >
              <X size={20} />
            </button>
          </div>

          <div className="mt-4">
            <div className="flex items-center justify-between text-[11px] font-bold text-coffee/70 mb-1.5">
              <span>
                {locale === 'en'
                  ? `Stage ${stageRank} of 4 · ${activeStep.title}`
                  : `Étape ${stageRank} sur 4 · ${activeStep.title}`}
              </span>
              <span className="tabular-nums text-coffee">{Math.round(progressPercent)}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-coffee/10 overflow-hidden">
              <motion.div
                className="h-full rounded-full bg-gold"
                initial={false}
                animate={{ width: `${progressPercent}%` }}
                transition={{ type: 'spring', stiffness: 220, damping: 26 }}
              />
            </div>
          </div>
        </div>

        <div className="p-6 max-h-[60vh] overflow-y-auto">
          <div className="relative pl-6">
            <div className="absolute top-0 bottom-0 left-[11px] w-0.5 bg-coffee/10"></div>

            {steps.map((step) => (
              <div
                key={step.id}
                className={`relative mb-8 last:mb-0 transition-opacity duration-300 ${
                  !step.isCompleted && !step.isCurrent ? 'opacity-50' : ''
                }`}
              >
                <motion.div
                  layout
                  animate={{ scale: step.isCurrent ? 1.08 : 1 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                  className={`absolute -left-6 w-6 h-6 rounded-full flex items-center justify-center border-2 transition-colors duration-300 ${
                    step.isCompleted
                      ? 'border-gold bg-gold'
                      : step.isCurrent
                      ? 'border-coffee bg-coffee'
                      : 'border-coffee/20 bg-cream'
                  }`}
                >
                  {step.isCompleted ? (
                    <CheckCircle size={14} className="text-coffee-dark" />
                  ) : (
                    <div
                      className={`w-2 h-2 rounded-full ${
                        step.isCurrent ? 'bg-cream' : 'bg-transparent'
                      }`}
                    />
                  )}
                </motion.div>
                <div className="ml-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4
                      className={`font-bold text-sm ${
                        step.isCompleted || step.isCurrent ? 'text-coffee' : 'text-coffee/60'
                      }`}
                    >
                      {step.title}
                    </h4>
                    {step.isCurrent && order.status !== 'completed' && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-coffee/10 text-coffee">
                        {locale === 'en' ? 'Current' : 'En cours'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-coffee/65 mt-1 mb-1">{step.description}</p>
                  {step.date && (
                    <span className="text-xs font-semibold text-coffee/45 flex items-center gap-1 tabular-nums">
                      <Clock size={10} /> {step.date}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="p-6 bg-white border-t border-coffee/10">
          <button
            onClick={onClose}
            className="w-full bg-coffee text-white font-bold py-3 rounded-xl hover:bg-espresso transition-colors cursor-pointer"
          >
            {locale === 'en' ? 'Close' : 'Fermer'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};
