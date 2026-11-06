import React, { useState } from 'react';
import { X, Star, Check } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const RatingModal = ({ onClose, onSubmit }: { onClose: () => void, onSubmit: (rating: number, review: string) => void }) => {
  const { locale } = useLanguage();
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [review, setReview] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if(rating === 0) return;
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setSuccess(true);
      setTimeout(() => {
        onSubmit(rating, review);
        onClose();
      }, 1000);
    }, 800);
  };


  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-espresso/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-cream w-full max-w-sm rounded-3xl overflow-hidden shadow-2xl relative max-h-[92vh] overflow-y-auto">
        <button onClick={onClose} className="absolute top-4 right-4 p-2 text-coffee/60 hover:text-coffee transition-colors rounded-full hover:bg-coffee/5 z-10">
          <X size={20} />
        </button>
        
        <form onSubmit={handleSubmit} className="p-6 sm:p-8 flex flex-col items-center mt-4">
          <h2 className="text-2xl font-display font-bold text-coffee mb-2">
            {locale === 'en' ? 'Rate your experience' : 'Évaluez votre expérience'}
          </h2>
          <p className="text-coffee/60 text-sm mb-6 text-center">
            {locale === 'en' ? 'How was the service provided?' : 'Comment s\'est passé le service ?'}
          </p>

          <div className="flex gap-2 mb-6">
            {[1,2,3,4,5].map((star) => (
              <button
                key={star}
                type="button"
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
                onClick={() => setRating(star)}
                className="transition-transform hover:animate-shake active:scale-95"
              >
                <Star 
                  size={36} 
                  className={`${(hoverRating || rating) >= star ? 'text-gold fill-gold' : 'text-coffee/20'} transition-colors duration-200`} 
                />
              </button>
            ))}
          </div>

          <textarea 
            value={review}
            onChange={(e) => setReview(e.target.value)}
            placeholder={locale === 'en' ? 'Write a brief review (optional)...' : 'Laissez un bref avis (optionnel)...'}
            className="w-full bg-white border border-coffee/20 rounded-xl px-4 py-3 text-sm focus:outline-none focus:animate-border-glow transition-shadow text-coffee resize-none mb-6 h-24"
          />
          
          <button 
            type="submit"
            disabled={loading || rating === 0 || success}
            className={`w-full text-cream font-bold py-3.5 rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2 ${success ? 'bg-green-500' : 'bg-coffee hover:bg-espresso'}`}
          >
            {success ? (
              <Check className="animate-in zoom-in duration-300" />
            ) : loading ? (
              <span className="w-5 h-5 border-2 border-cream border-t-transparent rounded-full animate-spin"></span>
            ) : (
              locale === 'en' ? 'Submit Feedback' : 'Soumettre l\'avis'
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
