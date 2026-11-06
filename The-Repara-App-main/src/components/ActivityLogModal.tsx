import React from 'react';
import { X, CheckCircle, Clock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { Order, OrderStatus } from '../services/types';

export const ActivityLogModal = ({ order, onClose }: { order: Order, onClose: () => void }) => {
  const { locale } = useLanguage();

  const getSteps = () => {
    const steps = [
      {
        id: 'placed',
        title: locale === 'en' ? 'Order Placed' : 'Commande Passée',
        description: locale === 'en' ? 'You have successfully placed the order.' : 'Vous avez passé la commande avec succès.',
        date: new Date(order.createdAt).toLocaleString(),
        isCompleted: true,
        isCurrent: order.status === 'pending'
      },
      {
        id: 'accepted',
        title: locale === 'en' ? 'Accepted by Seller' : 'Accepté par le vendeur',
        description: locale === 'en' ? 'The specialist has started working on your request.' : 'Le spécialiste a commencé à travailler sur votre demande.',
        date: order.status !== 'pending' ? new Date(order.createdAt).toLocaleString() : null, // Simplified as we don't have exact time
        isCompleted: order.status === 'ongoing' || order.status === 'delivered' || order.status === 'completed',
        isCurrent: order.status === 'ongoing'
      },
      {
        id: 'delivered',
        title: locale === 'en' ? 'Delivered' : 'Livré',
        description: locale === 'en' ? 'The specialist has delivered the work.' : 'Le spécialiste a livré le travail.',
        date: (order.status === 'delivered' || order.status === 'completed') ? new Date().toLocaleString() : null, // Mocked for UI purposes
        isCompleted: order.status === 'delivered' || order.status === 'completed',
        isCurrent: order.status === 'delivered'
      },
      {
        id: 'completed',
        title: locale === 'en' ? 'Completed & Reviewed' : 'Terminé et Évalué',
        description: locale === 'en' ? 'Order is fully completed and confirmed.' : 'La commande est entièrement terminée et confirmée.',
        date: order.completedAt ? new Date(order.completedAt).toLocaleString() : null,
        isCompleted: order.status === 'completed',
        isCurrent: order.status === 'completed'
      }
    ];
    return steps;
  };

  const steps = getSteps();

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-espresso/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-cream w-full max-w-md rounded-3xl overflow-hidden shadow-2xl relative">
        <div className="border-b border-coffee/10 p-6 flex justify-between items-center bg-white">
          <h2 className="text-xl font-display font-bold text-coffee">
            {locale === 'en' ? 'Order Activity' : 'Activité de la commande'} #{order.id.slice(0, 8)}
          </h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors text-coffee/60">
            <X size={20} />
          </button>
        </div>
        
        <div className="p-6 max-h-[60vh] overflow-y-auto">
          <div className="relative pl-6">
            <div className="absolute top-0 bottom-0 left-[11px] w-0.5 bg-coffee/10"></div>
            
            {steps.map((step, index) => (
              <div key={step.id} className={`relative mb-8 last:mb-0 ${!step.isCompleted && !step.isCurrent ? 'opacity-50' : ''}`}>
                <div className={`absolute -left-6 w-6 h-6 rounded-full flex items-center justify-center border-2 bg-cream text-white ${step.isCompleted ? 'border-gold bg-gold' : step.isCurrent ? 'border-coffee bg-coffee' : 'border-coffee/20 bg-cream'}`}>
                  {step.isCompleted ? <CheckCircle size={14} className="text-coffee-dark" /> : <div className={`w-2 h-2 rounded-full ${step.isCurrent ? 'bg-cream' : 'bg-transparent'}`} />}
                </div>
                <div className="ml-4">
                  <h4 className={`font-bold text-sm ${step.isCompleted || step.isCurrent ? 'text-coffee' : 'text-coffee/60'}`}>{step.title}</h4>
                  <p className="text-xs text-coffee/60 mt-1 mb-1">{step.description}</p>
                  {step.date && (
                    <span className="text-xs font-semibold text-coffee/40 flex items-center gap-1">
                      <Clock size={10} /> {step.date}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="p-6 bg-white border-t border-coffee/10">
          <button onClick={onClose} className="w-full bg-coffee text-white font-bold py-3 rounded-xl hover:bg-espresso transition-colors">
            {locale === 'en' ? 'Close' : 'Fermer'}
          </button>
        </div>
      </div>
    </div>
  );
};
