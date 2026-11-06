import React, { useEffect, useState, useMemo } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { backend } from '../services/backend';
import { ServiceGig, User, Order, GigPackage } from '../services/types';
import { Search, MapPin, Star, Verified, CheckCircle, Clock, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PredictiveSearch } from '../components/PredictiveSearch';
import { RatingModal } from '../components/RatingModal';
import { ActivityLogModal } from '../components/ActivityLogModal';
import { GigDetailModal } from '../components/GigDetailModal';
import { useNavigate } from 'react-router-dom';

export const BuyerHome = ({ initialQuery }: { initialQuery?: string } = {}) => {
  const { user } = useAuth();
  const { t, locale } = useLanguage();
  const navigate = useNavigate();
  const [gigs, setGigs] = useState<ServiceGig[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingOrderId, setRatingOrderId] = useState<string | null>(null);
  
  const [activityOrder, setActivityOrder] = useState<Order | null>(null);
  
  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);

  // Modals for confirmation to avoid blocked window.confirm
  const [hireConfirmGig, setHireConfirmGig] = useState<ServiceGig | null>(null);
  const [hireConfirmPkg, setHireConfirmPkg] = useState<GigPackage | null>(null);
  const [detailGig, setDetailGig] = useState<ServiceGig | null>(null);
  const [completeOrderConfirm, setCompleteOrderConfirm] = useState<string | null>(null);
  const [authConfirmOpen, setAuthConfirmOpen] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  
  const [animatingGig, setAnimatingGig] = useState<ServiceGig | null>(null);
  const [animationTarget, setAnimationTarget] = useState({ x: 0, y: 0, w: 0, h: 0 });

  useEffect(() => {
    const fetchMarketplace = async () => {
      const g = await backend.getGigs();
      const u = await backend.getUsers();
      if(user) {
        const o = await backend.getOrdersByUser(user.id);
        // Only show buyer's side for this view
        setOrders(o.filter(x => x.buyerId === user.id).reverse());
      }
      setGigs(g);
      setUsers(u);
      setLoading(false);
    };
    fetchMarketplace();

    const interval = setInterval(async () => {
      if(user) {
        const o = await backend.getOrdersByUser(user.id);
        const filtered = o.filter(x => x.buyerId === user.id).reverse();
        setOrders(prev => {
          if (prev.length !== filtered.length) return filtered;
          for (let i = 0; i < prev.length; i++) {
            if (prev[i].status !== filtered[i].status) return filtered;
          }
          return prev;
        });
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [user]);

  const handleWorkCompleted = (orderId: string) => {
    setCompleteOrderConfirm(orderId);
  };

  const executeWorkCompleted = async () => {
    if(!completeOrderConfirm) return;
    await backend.updateOrderStatus(completeOrderConfirm, { status: 'completed', isBuyerConfirmed: true });
    setOrders(orders.map(o => o.id === completeOrderConfirm ? { ...o, status: 'completed', isBuyerConfirmed: true } : o));
    
    setRatingOrderId(completeOrderConfirm);
    setRatingModalOpen(true);
    setCompleteOrderConfirm(null);
  };

  const handleHireService = (gig: ServiceGig, pkg: GigPackage) => {
    if (!user) {
      setAuthConfirmOpen(true);
      return;
    }
    setHireConfirmGig(gig);
    setHireConfirmPkg(pkg);
  };
  
  const executeHireService = async () => {
    const gig = hireConfirmGig;
    const pkg = hireConfirmPkg;
    if(!gig || !pkg || !user) return;
    
    setHireConfirmGig(null);
    setHireConfirmPkg(null);
    
    // Start animation
    const ordersEl = document.getElementById('my-orders-table');
    if (ordersEl) {
        const rect = ordersEl.getBoundingClientRect();
        setAnimationTarget({ x: rect.left, y: rect.top, w: rect.width, h: rect.height });
    } else {
        setAnimationTarget({ x: window.innerWidth / 2, y: window.innerHeight / 2, w: 0, h: 0 });
    }
    
    setAnimatingGig(gig);
    setSelectedSellerId(null);
    
    // Delay actual order creation until animation ends
    setTimeout(async () => {
      // Create new order as 'pending' for handshake, using the chosen package's delivery window
      const expectedDelivery = new Date();
      expectedDelivery.setDate(expectedDelivery.getDate() + (pkg.deliveryDays || 2));
      
      const newOrder = await backend.createOrder(user.id, gig.sellerId, gig.id, expectedDelivery.toISOString(), pkg, 'pending');
      
      // Send notification to seller
      const buyerName = user.username || user.companyName;
      const buyerContact = user.phone || user.email || 'No contact provided';
      
      await backend.triggerNotification(
        gig.sellerId,
        'hire_request',
        `New Hire Request: ${buyerName} wants to hire your service "${gig.title_en}" (${pkg.name_en} - ${pkg.price.toLocaleString()} FCFA).`,
        `Nouvelle demande: ${buyerName} souhaite vous engager pour "${gig.title_fr}" (${pkg.name_fr} - ${pkg.price.toLocaleString()} FCFA).`,
        { 
          orderId: newOrder.id, 
          gigId: gig.id, 
          buyerId: user.id,
          buyerName: buyerName 
        }
      );
      
      setOrders(prev => [newOrder, ...prev]);
      setAnimatingGig(null);
    }, 1200);
  };

  const getSellerInfo = (sellerId: string) => users.find(u => u.id === sellerId);

  const toggleCategory = (cat: string) => {
    setSelectedCategories(prev => 
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    );
  };

  const handleSearch = (query: string, aiCategory?: string) => {
    setSearchQuery(query.toLowerCase());
    if (aiCategory) setSearchCategory(aiCategory.toLowerCase());
  };

  useEffect(() => {
    if (initialQuery) {
      handleSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  const filteredAndSortedGigs = useMemo(() => {
    return gigs.filter(gig => {
      const seller = getSellerInfo(gig.sellerId);
      if (verifiedOnly && !seller?.isVerified) return false;

      if (selectedCategories.length > 0) {
        const enCat = gig.category_en;
        if (!selectedCategories.includes(enCat)) return false;
      }

      const q = searchQuery.toLowerCase();
      if (q) {
        const matchesTitle = gig.title_en.toLowerCase().includes(q) || gig.title_fr.toLowerCase().includes(q);
        const matchesCategory = gig.category_en.toLowerCase().includes(q) || gig.category_fr.toLowerCase().includes(q);
        if (!matchesTitle && !matchesCategory) return false;
      }

      if (searchCategory) {
        const catQ = searchCategory.toLowerCase();
        const matchesCategory = gig.category_en.toLowerCase().includes(catQ) || gig.category_fr.toLowerCase().includes(catQ);
        if (!matchesCategory) return false;
      }

      return true;
    }).sort((a, b) => {
      // Prioritize verified
      const sellerA = getSellerInfo(a.sellerId);
      const sellerB = getSellerInfo(b.sellerId);
      if (sellerA?.isVerified && !sellerB?.isVerified) return -1;
      if (!sellerA?.isVerified && sellerB?.isVerified) return 1;
      return 0; // maintain original order if both are same
    });
  }, [gigs, users, verifiedOnly, selectedCategories, searchQuery, searchCategory]);


  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ staggerChildren: 0.1, duration: 0.4 }}
      className="w-full max-w-7xl mx-auto px-4 py-8 flex flex-col md:flex-row gap-8"
    >
      
      {/* Left Sidebar Filters */}
      <aside className="w-full md:w-64 shrink-0 space-y-6">
        <div className="bg-white rounded-2xl p-6 shadow-[0_4px_20px_rgba(75,48,39,0.05)] border border-coffee/5">
          <h3 className="font-display font-bold text-lg mb-4">{locale === 'en' ? 'Categories' : 'Catégories'}</h3>
          <ul className="space-y-3 text-sm">
            {[
              { id: 'Plumber', en: 'Plumber', fr: 'Plombier' },
              { id: 'Electrician', en: 'Electrician', fr: 'Électricien' },
              { id: 'AC Technician', en: 'AC Technician', fr: 'Technicien Climatisation' },
              { id: 'Cleaner', en: 'Cleaner', fr: 'Nettoyeur' },
              { id: 'General Helper', en: 'General Helper', fr: 'Aide Générale' }
            ].map(cat => (
              <li key={cat.id}>
                <label className="flex items-center gap-3 cursor-pointer group">
                  <input 
                    type="checkbox" 
                    checked={selectedCategories.includes(cat.id)}
                    onChange={() => toggleCategory(cat.id)}
                    className="accent-coffee w-4 h-4 rounded border-coffee/20" 
                  />
                  <span className="text-coffee/80 group-hover:text-coffee transition-colors">{locale === 'en' ? cat.en : cat.fr}</span>
                </label>
              </li>
            ))}
          </ul>

          <div className="mt-8">
             <h3 className="font-display font-bold text-lg mb-4">{locale === 'en' ? 'Trust & Safety' : 'Confiance & Sécurité'}</h3>
             <label className="flex items-center gap-3 cursor-pointer group">
                  <input 
                    type="checkbox" 
                    checked={verifiedOnly}
                    onChange={(e) => setVerifiedOnly(e.target.checked)}
                    className="accent-gold w-4 h-4 rounded border-coffee/20" 
                  />
                  <span className="text-coffee/80 font-medium flex items-center gap-1">
                    <Verified size={16} className="text-gold" />
                    {locale === 'en' ? 'Verified Specialists' : 'Spécialistes Vérifiés'}
                  </span>
             </label>
          </div>
        </div>

        {/* My Orders Mini-dashboard for handshake */}
        <div id="my-orders-table" className="bg-white rounded-2xl p-6 shadow-[0_4px_20px_rgba(75,48,39,0.05)] border border-coffee/5 relative">
           <h3 className="font-display font-bold text-lg mb-4 flex items-center gap-2">
             <Clock size={18} /> {locale === 'en' ? 'My Orders' : 'Mes Commandes'}
           </h3>
           {orders.length === 0 && <p className="text-sm text-coffee/50">No active orders.</p>}
           <div className="space-y-4">
             {orders.map(order => (
               <div key={order.id} className="border border-coffee/10 rounded-xl p-3 text-sm relative group cursor-pointer hover:bg-cream-alt transition-colors" onClick={() => setActivityOrder(order)}>
                  <h4 className="font-bold text-coffee mb-1">Order #{order.id.slice(0,5)}</h4>
                  <div className="flex justify-between items-center mb-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${order.status === 'completed' ? 'bg-coffee text-cream' : 'bg-cream border border-coffee text-coffee'}`}>
                      {order.status === 'completed' ? 'Completed' : 'Ongoing'}
                    </span>
                    <span className="text-xs text-coffee/50 font-medium group-hover:text-coffee transition-colors">
                      {locale === 'en' ? 'Activity' : 'Activité'} &rarr;
                    </span>
                  </div>
                  {order.status !== 'completed' && (
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleWorkCompleted(order.id); }}
                      className="w-full bg-coffee text-white py-1.5 rounded-lg font-medium hover:bg-espresso transition-colors shadow-sm relative z-10"
                    >
                      {locale === 'en' ? 'Work Completed' : 'Travail Terminé'}
                    </button>
                  )}
               </div>
             ))}
           </div>
        </div>
      </aside>

      {/* Main Grid */}
      <div className="flex-1">
        
        {/* Search Hero Area */}
        <div className="bg-coffee-dark text-cream rounded-3xl p-8 mb-8 relative overflow-hidden shadow-xl">
          <div className="absolute top-0 right-0 w-64 h-64 bg-gold/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
          <div className="relative z-10 max-w-xl">
             <h2 className="text-3xl font-display font-bold mb-3">
               {locale === 'en' ? 'Find the right specialist for your problem.' : 'Trouvez le bon spécialiste pour votre problème.'}
             </h2>
             <p className="text-cream/80 mb-6">
               {locale === 'en' ? 'AI-powered match-making for blue-collar services in Cameroon.' : 'Mise en relation intelligente pour les services techniques au Cameroun.'}
             </p>
             <div className="bg-white rounded-xl shadow-lg">
                <PredictiveSearch onSearch={handleSearch} suggestionSource={gigs} />
             </div>
          </div>
        </div>

        {/* Gigs Grid */}
        <motion.div 
          initial="hidden" animate="show"
          variants={{ show: { transition: { staggerChildren: 0.1 } } }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {loading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl overflow-hidden border border-coffee/10 animate-pulse flex flex-col">
                <div className="h-48 bg-coffee/10 w-full"></div>
                <div className="p-5 space-y-4">
                  <div className="flex gap-3 items-center">
                    <div className="w-8 h-8 rounded-full bg-coffee/10"></div>
                    <div className="h-4 w-24 bg-coffee/10 rounded-full"></div>
                  </div>
                  <div className="h-6 w-3/4 bg-coffee/10 rounded"></div>
                  <div className="space-y-2 pt-2">
                    <div className="h-4 w-1/2 bg-coffee/10 rounded"></div>
                  </div>
                  <div className="pt-4 border-t border-coffee/5 mt-auto flex justify-between">
                    <div className="h-8 w-24 bg-coffee/10 rounded-lg"></div>
                    <div className="h-8 w-32 bg-coffee/10 rounded-lg"></div>
                  </div>
                </div>
              </div>
            ))
          ) : filteredAndSortedGigs.length === 0 ? (
            <div className="col-span-full py-12 text-center text-coffee/50">
              {locale === 'en' ? 'No specialists found. Try another search.' : 'Aucun spécialiste trouvé. Essayez une autre recherche.'}
            </div>
          ) : (
          <AnimatePresence>
          {filteredAndSortedGigs.map(gig => {
            const seller = getSellerInfo(gig.sellerId);
            return (
              <motion.div 
                layout
                initial={{ opacity: 0, y: 20 }} 
                animate={{ opacity: 1, y: 0 }} 
                exit={{ opacity: 0, scale: 0.9 }}
                whileHover={{ y: -4, transition: { duration: 0.3, ease: "easeOut" } }}
                key={gig.id} 
                className="bg-white rounded-2xl overflow-hidden border border-coffee/10 hover:shadow-[0_12px_40px_rgba(75,48,39,0.1)] transition-shadow group flex flex-col"
              >
                <div className="relative h-48 overflow-hidden bg-coffee/5">
                  <motion.img 
                    whileHover={{ scale: 1.05 }} transition={{ duration: 0.4 }}
                    src={gig.media?.[0]?.url} alt={gig.title_en} className="w-full h-full object-cover" 
                  />
                  <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-bold text-coffee flex items-center gap-1 shadow-sm">
                    {gig.packages.length > 1
                      ? (locale === 'en' ? 'From ' : 'Dès ')
                      : ''}
                    {Math.min(...gig.packages.map(p => p.price)).toLocaleString()} FCFA
                  </div>
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  {/* Seller Info */}
                  <div className="flex items-center gap-3 mb-3 cursor-pointer" onClick={() => setSelectedSellerId(gig.sellerId)}>
                    <div className="relative">
                       <img src={seller?.profilePic || 'https://via.placeholder.com/40'} alt="Seller" className="w-8 h-8 rounded-full object-cover" />
                       {seller?.isVerified && (
                          <Verified className="absolute -bottom-1 -right-1 text-gold fill-coffee-dark" size={14} />
                       )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold leading-tight text-coffee group-hover:text-gold transition-colors">{seller?.username}</p>
                      <p className="text-xs text-coffee/60 flex items-center gap-1">
                        <MapPin size={10} /> Douala
                      </p>
                    </div>
                  </div>
                  
                  {/* Gig Info */}
                  <h4 className="font-medium text-coffee mb-2 line-clamp-2">
                    {locale === 'en' ? gig.title_en : gig.title_fr}
                  </h4>
                  
                  <div className="mt-auto pt-4 border-t border-coffee/5 flex flex-col gap-3">
                     <div className="flex items-center justify-between">
                       <div className="flex items-center gap-1 text-gold">
                         <Star size={14} className="fill-gold" />
                         <span className="text-sm font-bold text-coffee">4.8</span>
                         <span className="text-xs text-coffee/50">(42)</span>
                       </div>
                       <span className="font-bold text-coffee">
                         {gig.packages.length > 1 && (locale === 'en' ? 'From ' : 'Dès ')}
                         {Math.min(...gig.packages.map(p => p.price)).toLocaleString()} FCFA
                       </span>
                     </div>
                     <motion.button 
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setDetailGig(gig)} 
                        className="w-full py-3 bg-gold text-coffee-dark font-bold text-sm rounded-xl hover:bg-yellow-400 shadow-[0_0_15px_rgba(255,215,0,0.3)] transition-colors"
                     >
                        {locale === 'en' ? 'View & Book' : 'Voir & Réserver'}
                     </motion.button>
                  </div>
                </div>
              </motion.div>
            );
          })}
          </AnimatePresence>
          )}
        </motion.div>
      </div>

      <AnimatePresence>
      {selectedSellerId && (() => {
        const seller = getSellerInfo(selectedSellerId);
        const sellerServices = gigs.filter(g => g.sellerId === selectedSellerId);
        
        return (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-coffee/80 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} transition={{ type: "spring", damping: 25 }}
              className="bg-cream w-full max-w-3xl rounded-[32px] overflow-hidden shadow-2xl flex flex-col relative max-h-[90vh]"
            >
              <button 
                onClick={() => setSelectedSellerId(null)}
                className="absolute top-4 right-4 p-2 bg-black/50 text-white hover:bg-black/70 rounded-full transition-colors z-10"
              >
                <X size={20} />
              </button>
              
              <div className="h-48 relative shrink-0">
                <img src="https://images.unsplash.com/photo-1542013936693-884638332954?auto=format&fit=crop&q=80&w=1000" alt="Cover" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-coffee-dark/90 via-coffee-dark/40 to-transparent"></div>
              </div>

              <div className="p-8 overflow-y-auto w-full relative">
                 <div className="-mt-20 flex flex-col items-start mb-8 relative z-10">
                   <img src={seller?.profilePic || 'https://via.placeholder.com/120'} alt="Seller" className="w-24 h-24 rounded-full object-cover border-4 border-cream shadow-md mb-4" />
                   <div className="flex items-center gap-2 mb-1">
                     <h2 className="text-3xl font-display font-bold text-coffee">{seller?.username || seller?.companyName}</h2>
                     {seller?.isVerified && <Verified size={24} className="text-gold fill-coffee" />}
                   </div>
                   <p className="text-coffee/80 max-w-xl text-sm mb-4 leading-relaxed">
                     {seller?.bio || (locale === 'en' ? 'Experienced professional ready to help you with your tasks.' : 'Professionnel expérimenté prêt à vous aider dans vos tâches.')}
                   </p>
                   {seller?.skills && seller.skills.length > 0 && (
                     <div className="flex gap-2 flex-wrap mb-4">
                       {seller.skills.map((skill, i) => (
                         <span key={i} className="px-3 py-1 bg-coffee/10 text-coffee border border-coffee/20 text-xs font-bold rounded-full">{skill}</span>
                       ))}
                     </div>
                   )}
                 </div>

                 <h3 className="text-xl font-bold font-display text-coffee mb-6">
                   {locale === 'en' ? 'Available Services' : 'Services Disponibles'}
                 </h3>

                 <div className="space-y-4">
                   {sellerServices.map(gig => (
                     <div key={gig.id} className="bg-white rounded-2xl flex flex-col sm:flex-row overflow-hidden border border-coffee/10 shadow-sm transition-all hover:shadow-md">
                        <img src={gig.media?.[0]?.url} alt={gig.title_en} className="w-full sm:w-48 h-32 object-cover shrink-0" />
                        <div className="p-5 flex flex-col flex-1 justify-between">
                          <div>
                            <div className="flex justify-between items-start mb-2">
                              <h4 className="font-bold text-coffee text-lg leading-tight line-clamp-2">
                                {locale === 'en' ? gig.title_en : gig.title_fr}
                              </h4>
                              <span className="font-bold text-coffee text-lg shrink-0 ml-4">
                                {gig.packages.length > 1 && (locale === 'en' ? 'From ' : 'Dès ')}
                                {Math.min(...gig.packages.map(p => p.price)).toLocaleString()} FCFA
                              </span>
                            </div>
                            <p className="text-sm text-coffee/60 line-clamp-2 mb-4">{locale === 'en' ? gig.description_en : gig.description_fr}</p>
                          </div>
                          
                          <div className="flex items-center justify-between mt-auto">
                            <span className="text-xs font-bold text-coffee/50 px-2 py-1 bg-coffee/5 rounded">
                              {locale === 'en' ? gig.category_en : gig.category_fr}
                            </span>
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                setDetailGig(gig);
                              }}
                              className="px-5 py-2 bg-gold text-coffee-dark font-bold text-sm rounded-lg hover:bg-yellow-400 shadow-[0_0_10px_rgba(255,215,0,0.3)] transition-colors"
                            >
                              {locale === 'en' ? 'View & Book' : 'Voir & Réserver'}
                            </button>
                          </div>
                        </div>
                     </div>
                   ))}
                   {sellerServices.length === 0 && (
                     <p className="text-coffee/50 text-sm">{locale === 'en' ? 'No services available right now.' : 'Aucun service disponible pour le moment.'}</p>
                   )}
                 </div>
              </div>
            </motion.div>
          </motion.div>
        );
      })()}
      </AnimatePresence>

      {ratingModalOpen && (
        <RatingModal 
          onClose={() => {
            setRatingModalOpen(false);
            setRatingOrderId(null);
          }} 
          onSubmit={(rating, review) => {
            console.log("Submitted Rating:", rating, review, "for order", ratingOrderId);
          }} 
        />
      )}

      {detailGig && (
        <GigDetailModal
          gig={detailGig}
          seller={getSellerInfo(detailGig.sellerId) || null}
          onClose={() => setDetailGig(null)}
          onBook={(gig, pkg) => {
            setDetailGig(null);
            handleHireService(gig, pkg);
          }}
        />
      )}

      {/* Modals */}
      {activityOrder && (
        <ActivityLogModal 
          order={activityOrder} 
          onClose={() => setActivityOrder(null)} 
        />
      )}

      {authConfirmOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl relative border-2 border-coffee/10">
            <h2 className="text-xl font-bold font-display text-coffee mb-2">
              {locale === 'en' ? 'Login Required' : 'Connexion Requise'}
            </h2>
            <p className="text-coffee/70 text-sm mb-6">
              {locale === 'en' ? 'You must be logged in to place an order. Go to login?' : 'Vous devez être connecté pour passer une commande. Aller à la connexion ?'}
            </p>
            <div className="flex gap-4">
              <button 
                onClick={() => setAuthConfirmOpen(false)}
                className="flex-1 py-2 bg-coffee/5 hover:bg-coffee/10 text-coffee font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Cancel' : 'Annuler'}
              </button>
              <button 
                onClick={() => navigate('/auth')}
                className="flex-1 py-2 bg-coffee hover:bg-coffee-dark text-cream font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Login' : 'Connexion'}
              </button>
            </div>
          </div>
        </div>
      )}

      {hireConfirmGig && hireConfirmPkg && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl relative border-2 border-coffee/10">
            <h2 className="text-xl font-bold font-display text-coffee mb-2">
              {locale === 'en' ? 'Confirm Hire' : 'Confirmer l\'embauche'}
            </h2>
            <p className="text-coffee/70 text-sm mb-2">
              {locale === 'en'
                ? `Request to hire ${hireConfirmGig.title_en}? The seller will receive your contact information.`
                : `Demander à engager ${hireConfirmGig.title_fr} ? Le vendeur recevra vos coordonnées.`}
            </p>
            <p className="text-coffee font-bold text-sm mb-6">
              {locale === 'en' ? hireConfirmPkg.name_en : hireConfirmPkg.name_fr} — {hireConfirmPkg.price.toLocaleString()} FCFA
            </p>
            <div className="flex gap-4">
              <button 
                onClick={() => { setHireConfirmGig(null); setHireConfirmPkg(null); }}
                className="flex-1 py-2 bg-coffee/5 hover:bg-coffee/10 text-coffee font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Cancel' : 'Annuler'}
              </button>
              <button 
                onClick={executeHireService}
                className="flex-1 py-2 bg-gold hover:bg-gold/80 text-coffee-dark font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Confirm' : 'Confirmer'}
              </button>
            </div>
          </div>
        </div>
      )}

      {completeOrderConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-2xl relative border-2 border-coffee/10">
            <h2 className="text-xl font-bold font-display text-coffee mb-2">
              {locale === 'en' ? 'Complete Order' : 'Terminer la commande'}
            </h2>
            <p className="text-coffee/70 text-sm mb-6">
              {locale === 'en' ? 'Has the specialist finished the work to your satisfaction?' : 'Le spécialiste a-t-il terminé le travail à votre satisfaction ?'}
            </p>
            <div className="flex gap-4">
              <button 
                onClick={() => setCompleteOrderConfirm(null)}
                className="flex-1 py-2 bg-coffee/5 hover:bg-coffee/10 text-coffee font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Not yet' : 'Pas encore'}
              </button>
              <button 
                onClick={executeWorkCompleted}
                className="flex-1 py-2 bg-green-500 hover:bg-green-600 text-white font-bold rounded-xl transition-colors text-sm"
              >
                {locale === 'en' ? 'Yes, completed' : 'Oui, terminé'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cinematic Animation Layer */}
      <AnimatePresence>
        {animatingGig && (
          <motion.div
            initial={{
              position: 'fixed',
              top: '50%',
              left: '50%',
              x: '-50%',
              y: '-50%',
              width: '320px',
              height: '180px',
              scale: 1,
              rotateX: 0,
              rotateZ: 0,
              opacity: 1,
            }}
            animate={{
              top: animationTarget.y + animationTarget.h / 2,
              left: animationTarget.x + animationTarget.w / 2,
              scale: 0.1,
              rotateX: [0, 80, 160],
              rotateZ: [0, -10, -20],
              opacity: [1, 1, 0],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: [0.25, 0.1, 0.25, 1] }}
            className="z-[9999] pointer-events-none origin-center"
          >
            <div className="w-full h-full bg-cream border-2 border-gold rounded-xl shadow-2xl overflow-hidden flex flex-col">
              <div className="bg-gold text-coffee-dark font-bold text-center py-2 text-lg shrink-0">
                {locale === 'en' ? 'New Contract' : 'Nouveau Contrat'}
              </div>
              <div className="p-4 flex-1 flex flex-col justify-center items-center text-center bg-cream-alt">
                <p className="font-bold text-coffee text-xl mb-2">{animatingGig.title_en}</p>
                <div className="w-16 h-1 bg-gold/50 rounded-full"></div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
