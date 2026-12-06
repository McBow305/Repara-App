import React, { useState, useEffect, useMemo, Suspense, lazy, useCallback } from 'react';
import { Star, ShieldCheck, MessageSquarePlus } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { backend } from '../services/backend';
import { Review } from '../services/types';
import { motion } from 'motion/react';
import { GoldenTick } from './GoldenTick';
import { ReviewsSkeleton } from './Skeletons';
import { OptimizedImage } from './OptimizedImage';

const ServiceReviewModal = lazy(() =>
  import('./ServiceReviewModal').then((m) => ({ default: m.ServiceReviewModal }))
);

interface ServiceReviewsDisplayProps {
  providerId: string;
  providerName: string;
  providerPic?: string;
  onReviewCountChange?: (count: number, average: number) => void;
}

export const ServiceReviewsDisplay: React.FC<ServiceReviewsDisplayProps> = ({
  providerId,
  providerName,
  providerPic,
  onReviewCountChange,
}) => {
  const { locale } = useLanguage();
  const { user } = useAuth();

  const [reviews, setReviews] = useState<Review[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<'all' | '5' | '4' | 'comments'>('all');
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [eligibility, setEligibility] = useState<{
    canReview: boolean;
    reason?: string;
    isVerifiedClient: boolean;
    completedOrderId?: string;
  }>({ canReview: false, isVerifiedClient: false });

  const fetchReviewsData = useCallback(async () => {
    setLoading(true);
    try {
      const [pageData, elig] = await Promise.all([
        backend.getReviewsPage(providerId, 1, 10),
        user
          ? backend.canUserReviewProvider(user.id, providerId)
          : Promise.resolve({
              canReview: false,
              isVerifiedClient: false,
              reason:
                locale === 'en'
                  ? 'Sign in to leave a verified review.'
                  : 'Connectez-vous pour laisser un avis vérifié.',
            }),
      ]);
      setReviews(pageData.items);
      setPage(1);
      setHasMore(pageData.hasMore);
      setEligibility(elig);
    } catch (err) {
      console.warn('Failed to load reviews for provider:', err);
    } finally {
      setLoading(false);
    }
  }, [providerId, user, locale]);

  useEffect(() => {
    fetchReviewsData();
  }, [fetchReviewsData]);

  const handleLoadMoreReviews = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const pageData = await backend.getReviewsPage(providerId, nextPage, 10);
      setReviews((prev) => [...prev, ...pageData.items]);
      setPage(nextPage);
      setHasMore(pageData.hasMore);
    } finally {
      setLoadingMore(false);
    }
  };

  // Compute rating metrics
  const { averageRating, starCounts, totalReviews } = useMemo(() => {
    const total = reviews.length;
    if (total === 0) {
      return { averageRating: 5.0, starCounts: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 }, totalReviews: 0 };
    }

    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;

    reviews.forEach((r) => {
      const rounded = Math.min(5, Math.max(1, Math.round(r.rating)));
      counts[rounded] = (counts[rounded] || 0) + 1;
      sum += r.rating;
    });

    const avg = Number((sum / total).toFixed(1));
    return { averageRating: avg, starCounts: counts, totalReviews: total };
  }, [reviews]);

  useEffect(() => {
    if (onReviewCountChange) {
      onReviewCountChange(totalReviews, averageRating);
    }
  }, [totalReviews, averageRating, onReviewCountChange]);

  // Filtered reviews
  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (activeFilter === '5') return Math.round(r.rating) === 5;
      if (activeFilter === '4') return Math.round(r.rating) === 4;
      if (activeFilter === 'comments') return Boolean(r.comment && r.comment.trim().length > 0);
      return true;
    });
  }, [reviews, activeFilter]);

  const handleReviewAdded = (newReview: Review) => {
    setReviews((prev) => [newReview, ...prev]);
  };

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(locale === 'en' ? 'en-US' : 'fr-FR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Header title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-coffee/10 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h3 className="text-xl font-bold font-display text-coffee">
              {locale === 'en' ? 'Client Reviews & Ratings' : 'Avis & Évaluations Clients'}
            </h3>
            <span className="text-xs font-bold text-coffee/60">
              ({totalReviews})
            </span>
          </div>
          <p className="text-xs text-coffee/60">
            {locale === 'en'
              ? 'Authentic feedback submitted by verified clients and platform members.'
              : 'Évaluations authentiques soumises par des clients vérifiés et membres de la plateforme.'}
          </p>
        </div>

        {/* Action Button to Open Review Modal */}
        <button
          onClick={() => setReviewModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-coffee hover:bg-espresso text-cream text-xs font-bold rounded-xl transition-all shadow-sm active:scale-95 shrink-0"
        >
          <MessageSquarePlus size={16} className="text-gold" />
          <span>{locale === 'en' ? 'Leave a Review' : 'Laisser un avis'}</span>
        </button>
      </div>

      {/* Rating Summary Card */}
      <div className="bg-white rounded-2xl p-6 border border-coffee/10 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        {/* Left: Overall Score */}
        <div className="md:col-span-4 flex flex-col items-center justify-center text-center p-4 bg-cream/50 rounded-xl border border-coffee/5">
          <span className="text-5xl font-display font-extrabold text-coffee leading-none mb-2">
            {averageRating.toFixed(1)}
          </span>

          <div className="flex items-center gap-1 text-gold mb-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                size={18}
                className={averageRating >= star ? 'text-gold fill-gold' : 'text-coffee/20'}
              />
            ))}
          </div>

          <span className="text-xs font-medium text-coffee/70">
            {locale === 'en'
              ? `Based on ${totalReviews} verified ${totalReviews === 1 ? 'review' : 'reviews'}`
              : `Basé sur ${totalReviews} avis ${totalReviews === 1 ? 'vérifié' : 'vérifiés'}`}
          </span>
        </div>

        {/* Right: Star Distribution Bars */}
        <div className="md:col-span-8 space-y-2">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = starCounts[star] || 0;
            const percentage = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;

            return (
              <div key={star} className="flex items-center gap-3 text-xs">
                <span className="w-12 font-semibold text-coffee/70 shrink-0 flex items-center gap-1">
                  {star} <Star size={11} className="fill-gold text-gold" />
                </span>

                <div className="flex-1 h-2.5 bg-coffee/5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gold rounded-full transition-all duration-500"
                    ref={(el) => {
                      if (el) el.style.width = `${percentage}%`;
                    }}
                  />
                </div>

                <span className="w-10 text-right text-coffee/50 font-medium shrink-0">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filter Tabs */}
      {reviews.length > 0 && (
        <div className="flex items-center gap-1.5 p-1 bg-coffee/5 rounded-xl text-xs w-fit overflow-x-auto">
          <button
            onClick={() => setActiveFilter('all')}
            className={`py-1.5 px-3 rounded-lg font-semibold transition-colors ${
              activeFilter === 'all'
                ? 'bg-white text-coffee shadow-sm font-bold'
                : 'text-coffee/70 hover:text-coffee'
            }`}
          >
            {locale === 'en' ? 'All' : 'Tous'} ({totalReviews})
          </button>
          <button
            onClick={() => setActiveFilter('5')}
            className={`py-1.5 px-3 rounded-lg font-semibold transition-colors ${
              activeFilter === '5'
                ? 'bg-white text-coffee shadow-sm font-bold'
                : 'text-coffee/70 hover:text-coffee'
            }`}
          >
            5 ★ ({starCounts[5] || 0})
          </button>
          <button
            onClick={() => setActiveFilter('4')}
            className={`py-1.5 px-3 rounded-lg font-semibold transition-colors ${
              activeFilter === '4'
                ? 'bg-white text-coffee shadow-sm font-bold'
                : 'text-coffee/70 hover:text-coffee'
            }`}
          >
            4 ★ ({starCounts[4] || 0})
          </button>
          <button
            onClick={() => setActiveFilter('comments')}
            className={`py-1.5 px-3 rounded-lg font-semibold transition-colors ${
              activeFilter === 'comments'
                ? 'bg-white text-coffee shadow-sm font-bold'
                : 'text-coffee/70 hover:text-coffee'
            }`}
          >
            {locale === 'en' ? 'With comments' : 'Avec commentaires'}
          </button>
        </div>
      )}

      {/* Reviews List */}
      <div className="space-y-4">
        {loading ? (
          <ReviewsSkeleton />
        ) : filteredReviews.length > 0 ? (
          <>
            {filteredReviews.map((rev) => {
              const isAnon = rev.isAnonymous;
              const displayName = isAnon
                ? locale === 'en'
                  ? 'Anonymous Verified Client'
                  : 'Client Vérifié Anonyme'
                : rev.reviewerName || 'Client';

              return (
                <motion.div
                  key={rev.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-2xl p-5 border border-coffee/10 shadow-sm transition-shadow hover:shadow-md space-y-3"
                >
                  {/* Reviewer Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        <OptimizedImage
                          src={!isAnon ? rev.reviewerPic : undefined}
                          fallbackName={displayName}
                          alt={displayName}
                          className="w-10 h-10 rounded-full object-cover border border-coffee/10"
                          width={40}
                          height={40}
                        />
                        {Boolean(rev.isVerifiedClient) && (
                          <span className="absolute -bottom-1 -right-1 filter drop-shadow">
                            <GoldenTick size={14} />
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-coffee text-sm">{displayName}</span>
                          {rev.isVerifiedClient && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                              <ShieldCheck size={12} className="text-emerald-600" />
                              {locale === 'en' ? 'Verified Client' : 'Client Vérifié'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-coffee/50 mt-0.5">
                          <span>{formatDate(rev.timestamp)}</span>
                          <span>·</span>
                          <span className="text-coffee/60">
                            {locale === 'en' ? 'Verified Hire on Repara' : 'Prestation vérifiée Repara'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Star Score Badge */}
                    <div className="flex items-center gap-1 text-gold bg-cream/60 px-2.5 py-1 rounded-lg border border-coffee/5 shrink-0">
                      <Star size={13} className="fill-gold" />
                      <span className="text-xs font-bold text-coffee">{rev.rating}</span>
                    </div>
                  </div>

                  {/* Review Text */}
                  {rev.comment && (
                    <p className="text-sm text-coffee/85 leading-relaxed pl-13 pt-1 border-t border-coffee/5">
                      "{rev.comment}"
                    </p>
                  )}
                </motion.div>
              );
            })}
            {hasMore && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={handleLoadMoreReviews}
                  disabled={loadingMore}
                  className="px-4 py-2 bg-cream-alt hover:bg-cream text-coffee border border-coffee/15 rounded-xl text-xs font-bold disabled:opacity-50"
                >
                  {loadingMore
                    ? locale === 'en' ? 'Loading...' : 'Chargement...'
                    : locale === 'en' ? 'Load More Reviews' : "Charger plus d'avis"}
                </button>
              </div>
            )}
          </>
        ) : (
          <div className="bg-white/60 border border-dashed border-coffee/20 rounded-2xl p-8 text-center space-y-3">
            <div className="w-12 h-12 bg-cream rounded-full flex items-center justify-center mx-auto text-gold shadow-sm">
              <Star size={24} className="fill-gold/20" />
            </div>
            <h4 className="font-display font-bold text-coffee text-base">
              {locale === 'en' ? 'No reviews matching filter' : 'Aucun avis correspondant au filtre'}
            </h4>
            <p className="text-xs text-coffee/60 max-w-sm mx-auto">
              {locale === 'en'
                ? 'Be the first verified client to share your feedback about work completed with this specialist.'
                : 'Soyez le premier client vérifié à partager votre retour sur les travaux réalisés avec ce spécialiste.'}
            </p>
            <button
              onClick={() => setReviewModalOpen(true)}
              className="py-2 px-4 bg-coffee text-cream text-xs font-bold rounded-xl hover:bg-espresso transition-colors"
            >
              {locale === 'en' ? 'Write the first review' : 'Rédiger le premier avis'}
            </button>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {reviewModalOpen && (
        <Suspense fallback={null}>
          <ServiceReviewModal
            providerId={providerId}
            providerName={providerName}
            providerPic={providerPic}
            orderId={eligibility.completedOrderId}
            onClose={() => setReviewModalOpen(false)}
            onReviewSubmitted={handleReviewAdded}
          />
        </Suspense>
      )}
    </div>
  );
};
