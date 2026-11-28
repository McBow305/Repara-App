import React, { useState } from 'react';
import { X, Star, CheckCircle, ShieldCheck, UserCheck, AlertCircle, Sparkles } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { backend } from '../services/backend';
import { Review } from '../services/types';
import { motion, AnimatePresence } from 'motion/react';
import { useSpamGuard, HoneypotField } from '../utils/spamProtection';

interface ServiceReviewModalProps {
  providerId: string;
  providerName: string;
  providerPic?: string;
  orderId?: string;
  onClose: () => void;
  onReviewSubmitted: (newReview: Review) => void;
}

export const ServiceReviewModal: React.FC<ServiceReviewModalProps> = ({
  providerId,
  providerName,
  providerPic,
  orderId,
  onClose,
  onReviewSubmitted,
}) => {
  const { locale } = useLanguage();
  const { user } = useAuth();

  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const spam = useSpamGuard({ minDwellMs: 350, cooldownMs: 1200 });

  const starLabels: Record<number, { en: string; fr: string }> = {
    1: { en: 'Needs Improvement', fr: 'À améliorer' },
    2: { en: 'Fair / Below Expectation', fr: 'Passable / En dessous des attentes' },
    3: { en: 'Satisfactory / Good Work', fr: 'Satisfaisant / Bon travail' },
    4: { en: 'Very Good & Professional', fr: 'Très bien & Professionnel' },
    5: { en: 'Exceptional & Highly Recommended', fr: 'Exceptionnel & Hautement recommandé' },
  };

  const activeStar = hoverRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError(locale === 'en' ? 'Please log in to submit a review.' : 'Veuillez vous connecter pour publier un avis.');
      return;
    }

    if (rating < 1) {
      setError(locale === 'en' ? 'Please select a star rating.' : 'Veuillez sélectionner une note.');
      return;
    }

    if (comment.trim().length < 8) {
      setError(
        locale === 'en'
          ? 'Please provide at least 8 characters describing your experience.'
          : 'Veuillez rédiger au moins 8 caractères pour décrire votre expérience.'
      );
      return;
    }

    const spamCheck = spam.validateBeforeSubmit([comment], locale as 'en' | 'fr');
    if (!spamCheck.ok) {
      setError(spamCheck.reason);
      return;
    }

    setError('');
    setLoading(true);

    try {
      const reviewResult = await backend.submitReview(
        {
          reviewerId: user.id,
          revieweeId: providerId,
          orderId: orderId,
          rating,
          comment: comment.trim(),
          isAnonymous,
          isVerifiedClient: Boolean(user.isVerified || orderId),
        },
        spamCheck.spamMeta
      );

      setLoading(false);
      setSuccess(true);

      setTimeout(() => {
        onReviewSubmitted(reviewResult);
        onClose();
      }, 900);
    } catch (err: any) {
      console.warn('Error submitting review:', err);
      setError(
        err.message ||
          (locale === 'en'
            ? 'Failed to post review. Please try again.'
            : 'Impossible de publier l’avis. Veuillez réessayer.')
      );
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso/80 backdrop-blur-sm animate-in fade-in duration-200">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="bg-cream w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl border border-coffee/10 relative"
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          disabled={loading}
          className="absolute top-4 right-4 p-2 text-coffee/60 hover:text-coffee hover:bg-coffee/5 rounded-full transition-colors z-10 disabled:opacity-50"
          aria-label="Close"
        >
          <X size={20} />
        </button>

        {/* Modal Header */}
        <div className="p-6 md:p-8 border-b border-coffee/10 bg-white/60 flex items-center gap-4">
          <img
            src={providerPic || `https://ui-avatars.com/api/?name=${encodeURIComponent(providerName)}&background=5C3A24&color=FAF3E7`}
            alt={providerName}
            className="w-14 h-14 rounded-full object-cover border-2 border-gold/40 shadow-sm shrink-0"
          />
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-coffee/60 uppercase tracking-wider mb-0.5">
              <Sparkles size={13} className="text-gold" />
              <span>{locale === 'en' ? 'Verified Client Feedback' : 'Évaluation Client Vérifié'}</span>
            </div>
            <h2 className="text-xl md:text-2xl font-display font-bold text-coffee leading-tight">
              {locale === 'en' ? `Review ${providerName}` : `Évaluer ${providerName}`}
            </h2>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-6">
          <HoneypotField value={spam.honeypot} onChange={spam.setHoneypot} fieldName="review_hp" />
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-red-700 text-xs">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Star Rating Selector */}
          <div className="text-center space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-coffee/70">
              {locale === 'en' ? 'Your Overall Rating' : 'Votre Note Globale'}
            </label>

            <div className="flex items-center justify-center gap-2 py-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const isSelected = activeStar >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    className="p-1 transition-transform hover:scale-110 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold rounded-lg"
                    aria-label={`${star} stars`}
                  >
                    <Star
                      size={36}
                      className={`transition-colors duration-150 ${
                        isSelected
                          ? 'text-gold fill-gold drop-shadow-[0_2px_8px_rgba(255,215,0,0.35)]'
                          : 'text-coffee/20 hover:text-coffee/40'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="h-5">
              <p className="text-xs font-semibold text-coffee/80 transition-all">
                {starLabels[activeStar]?.[locale] || ''}
              </p>
            </div>
          </div>

          {/* Written Feedback Textarea */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label htmlFor="service-review-comment" className="text-xs font-bold text-coffee/80">
                {locale === 'en' ? 'Detailed Feedback' : 'Commentaire Détaillé'}
              </label>
              <span className="text-[11px] text-coffee/50">
                {comment.length} / 500 {locale === 'en' ? 'characters' : 'caractères'}
              </span>
            </div>

            <textarea
              id="service-review-comment"
              rows={4}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                locale === 'en'
                  ? 'Detail the quality of craftsmanship, responsiveness, punctuality, and job cleanliness...'
                  : 'Détaillez la qualité des travaux, la réactivité, la ponctualité et la propreté du chantier...'
              }
              className="w-full bg-white border border-coffee/20 rounded-2xl px-4 py-3 text-sm text-coffee placeholder:text-coffee/40 focus:outline-none focus:ring-2 focus:ring-gold focus:border-transparent transition-all shadow-inner resize-none"
            />
          </div>

          {/* Verified Badge Guarantee & Anonymous Toggle */}
          <div className="bg-white/80 border border-coffee/10 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-2.5 text-xs text-coffee/80">
              <ShieldCheck size={18} className="text-emerald-600 shrink-0" />
              <span>
                {locale === 'en'
                  ? 'This review will feature an official Verified Client seal confirming authenticity.'
                  : 'Cet avis portera le sceau officiel Client Vérifié confirmant son authenticité.'}
              </span>
            </div>

            <label className="flex items-center gap-3 cursor-pointer pt-2 border-t border-coffee/5">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="w-4 h-4 rounded text-gold focus:ring-gold border-coffee/30 accent-gold"
              />
              <span className="text-xs text-coffee/70 select-none">
                {locale === 'en'
                  ? 'Post as Anonymous (hides your name & photo, preserves Verified badge)'
                  : 'Publier anonymement (masque votre nom & photo, conserve le badge Vérifié)'}
              </span>
            </label>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="flex-1 py-3 px-4 bg-coffee/5 hover:bg-coffee/10 text-coffee font-semibold text-sm rounded-xl transition-colors disabled:opacity-50"
            >
              {locale === 'en' ? 'Cancel' : 'Annuler'}
            </button>

            <button
              type="submit"
              disabled={loading || success}
              className={`flex-1 py-3 px-4 font-bold text-sm rounded-xl text-cream transition-all flex items-center justify-center gap-2 shadow-md ${
                success
                  ? 'bg-emerald-600'
                  : 'bg-coffee hover:bg-espresso active:scale-95 disabled:opacity-50'
              }`}
            >
              {success ? (
                <>
                  <CheckCircle size={18} />
                  <span>{locale === 'en' ? 'Published!' : 'Publié !'}</span>
                </>
              ) : loading ? (
                <div className="w-5 h-5 border-2 border-cream border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <UserCheck size={18} />
                  <span>{locale === 'en' ? 'Submit Review' : 'Publier l’avis'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};
