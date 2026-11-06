import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { backend } from '../services/backend';
import { Order, ServiceGig } from '../services/types';
import { Plus, Edit2, Trash2, Clock, CheckCircle, TrendingUp, FileDown, Share2 } from 'lucide-react';
import { CreateGigModal } from '../components/CreateGigModal';
import { VerificationModal } from '../components/VerificationModal';
import { RatingModal } from '../components/RatingModal';
import { motion, AnimatePresence } from 'motion/react';

export const SellerDashboard = () => {
  const { user } = useAuth();
  const { t, locale } = useLanguage();
  const [gigs, setGigs] = useState<ServiceGig[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState({ responseRate: 0, deliveredOnTime: 0 });
  const [loading, setLoading] = useState(true);
  const [createGigOpen, setCreateGigOpen] = useState(false);
  const [editingGig, setEditingGig] = useState<ServiceGig | null>(null);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [ratingOrderId, setRatingOrderId] = useState<string | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());

  const fetchData = async () => {
    if(!user) return;
    const g = await backend.getGigs();
    const o = await backend.getOrdersByUser(user.id);
    const s = await backend.getSellerStats(user.id);
    
    setGigs(g.filter(x => x.sellerId === user.id));
    setOrders(o.filter(x => x.sellerId === user.id).reverse());
    setStats(s);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();

    const interval = setInterval(async () => {
      if(user) {
        const o = await backend.getOrdersByUser(user.id);
        const filtered = o.filter(x => x.sellerId === user.id).reverse();
        setOrders(prev => {
          if (prev.length !== filtered.length) return filtered;
          for (let i = 0; i < prev.length; i++) {
            if (prev[i].status !== filtered[i].status) return filtered;
          }
          return prev;
        });
      }
    }, 2000); // 2000ms for more real-time polling
    return () => clearInterval(interval);
  }, [user]);

  const handleShareGig = async (gig: ServiceGig) => {
    const url = `${window.location.origin}/share/gig/${gig.id}`;
    const title = locale === 'en' ? gig.title_en : gig.title_fr;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: title,
          text: locale === 'en' ? `Check out my gig on Repara: ${title}` : `Découvrez mon service sur Repara : ${title}`,
          url: url,
        });
      } catch (err) {
        console.error('Share failed:', err);
      }
    } else {
      navigator.clipboard.writeText(url);
      alert(locale === 'en' ? 'Link copied to clipboard!' : 'Lien copié dans le presse-papiers !');
    }
  };

  const handleDeleteGig = async (gigId: string) => {
    if (confirm(locale === 'en' ? 'Are you sure you want to delete this gig?' : 'Êtes-vous sûr de vouloir supprimer ce service?')) {
       await backend.deleteGig(gigId);
       fetchData();
    }
  };

  const handleBulkMarkDelivered = async () => {
    if (selectedOrderIds.size === 0) return;
    
    const toUpdate = orders.filter(o => selectedOrderIds.has(o.id) && (o.status === 'ongoing' || o.status === 'pending'));
    await Promise.all(toUpdate.map(o => backend.updateOrderStatus(o.id, { status: 'delivered' })));
    
    setOrders(prev => prev.map(o => {
      if (selectedOrderIds.has(o.id) && (o.status === 'ongoing' || o.status === 'pending')) {
        return { ...o, status: 'delivered' };
      }
      return o;
    }));
    setSelectedOrderIds(new Set());
  };

  const handleBulkExport = () => {
    if (selectedOrderIds.size === 0) return;
    const selectedOrders = orders.filter(o => selectedOrderIds.has(o.id));
    const header = ['Order ID', 'Gig Title', 'Status', 'Expected Delivery'].join(',');
    const rows = selectedOrders.map(o => {
      const gig = gigs.find(g => g.id === o.gigId);
      const title = gig ? gig.title_en : '';
      return `${o.id},"${title}",${o.status},${new Date(o.expectedDeliveryTime).toLocaleDateString()}`;
    });
    
    const csvContent = "data:text/csv;charset=utf-8," + [header, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "orders_export.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const toggleOrderSelection = (id: string) => {
    const nextList = new Set(selectedOrderIds);
    if (nextList.has(id)) {
      nextList.delete(id);
    } else {
      nextList.add(id);
    }
    setSelectedOrderIds(nextList);
  };

  const activeOrders = orders.filter(o => o.status === 'ongoing' || o.status === 'pending' || o.status === 'delivered');
  const completedOrders = orders.filter(o => o.status === 'completed');

  const toggleAllSelection = () => {
    if (selectedOrderIds.size === activeOrders.length && activeOrders.length > 0) {
      setSelectedOrderIds(new Set());
    } else {
      setSelectedOrderIds(new Set(activeOrders.map(o => o.id)));
    }
  };

  if (!user) return null;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 py-8">
      
      <div className="mb-8">
        <h2 className="text-3xl font-display font-bold text-coffee mb-2">
          {locale === 'en' ? 'Seller Workspace' : 'Espace Vendeur'}
        </h2>
        <p className="text-coffee/60">
          {locale === 'en' ? 'Manage your gigs, tracking orders, and view your performance.' : 'Gérez vos services, suivez vos commandes et consultez vos performances.'}
        </p>
      </div>

      {!user.isVerified && (
        <div className="bg-gold/10 border border-gold/40 rounded-xl p-4 mb-8 flex items-start sm:items-center justify-between flex-col sm:flex-row gap-4">
          <div>
            <h4 className="font-bold text-coffee">
              {locale === 'en' ? 'Get Verified for Business' : 'Faites-vous vérifier pour les Entreprises'}
            </h4>
            <p className="text-sm text-coffee/80 mt-1">
              {locale === 'en' ? 'Verify your identity to unlock "Repara for Business" and work with corporate clients.' : 'Vérifiez votre identité pour débloquer "Repara pour Entreprises" et travailler avec des clients corporatifs.'}
            </p>
          </div>
          <button onClick={() => setVerifyOpen(true)} className="bg-coffee text-white text-sm font-medium px-5 py-2 rounded-lg whitespace-nowrap">
            {locale === 'en' ? 'Start Verification' : 'Démarrer la vérification'}
          </button>
        </div>
      )}

      {/* Stats Row */}
      <motion.div initial="hidden" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.1 } } }} className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        
        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="bg-white rounded-2xl p-6 shadow-sm border border-coffee/10 flex items-center gap-4 hover:shadow-md transition-shadow">
           <div className="w-14 h-14 rounded-full border-4 border-coffee flex items-center justify-center text-lg font-bold text-coffee">
             {stats.responseRate}%
           </div>
           <div>
             <p className="text-coffee/60 text-sm font-medium">{t('stats.response')}</p>
             <p className="text-xs text-coffee/40 mt-1">Last 60 days</p>
           </div>
        </motion.div>
        
        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="bg-white rounded-2xl p-6 shadow-sm border border-coffee/10 flex items-center gap-4 hover:shadow-md transition-shadow">
           <div className={`w-14 h-14 rounded-full border-4 flex items-center justify-center text-lg font-bold ${stats.deliveredOnTime >= 80 ? 'border-gold text-coffee' : 'border-red-400 text-red-600'}`}>
             {stats.deliveredOnTime}%
           </div>
           <div>
             <p className="text-coffee/60 text-sm font-medium">{t('stats.time')}</p>
             <p className="text-xs text-coffee/40 mt-1">Last 60 days</p>
           </div>
        </motion.div>

        <motion.div variants={{ hidden: { opacity: 0, y: 20 }, visible: { opacity: 1, y: 0 } }} className="bg-coffee-dark rounded-2xl p-6 shadow-sm border border-cream/20 text-cream flex items-center gap-4 hover:shadow-md transition-shadow">
           <div className="w-14 h-14 rounded-full bg-coffee flex items-center justify-center text-gold">
             <TrendingUp size={24} />
           </div>
           <div>
             <p className="text-cream/60 text-sm font-medium">{locale === 'en' ? 'Active Orders' : 'Commandes Actives'}</p>
             <p className="text-2xl font-bold mt-1">{activeOrders.length}</p>
           </div>
        </motion.div>
      </motion.div>

      {/* Gigs Management */}
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h3 className="text-2xl font-display font-bold text-coffee">
          {locale === 'en' ? 'My Gigs' : 'Mes Services'}
        </h3>
        <motion.button 
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => { setEditingGig(null); setCreateGigOpen(true); }}
          className="bg-coffee text-white px-5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:bg-coffee-dark shadow-sm transition-colors w-full sm:w-auto"
        >
          <Plus size={16} strokeWidth={2.5} />
          {locale === 'en' ? 'Create New Gig' : 'Créer un nouveau service'}
        </motion.button>
      </div>

      <motion.div 
        initial="hidden" animate="visible" variants={{ visible: { transition: { staggerChildren: 0.1 } } }}
        className="grid grid-cols-1 md:grid-cols-3 gap-6"
      >
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl overflow-hidden border border-coffee/10 shadow-sm animate-pulse">
              <div className="w-full h-40 bg-coffee/10"></div>
              <div className="p-4 space-y-3">
                <div className="h-5 w-3/4 bg-coffee/10 rounded"></div>
                <div className="h-5 w-1/3 bg-coffee/10 rounded"></div>
              </div>
            </div>
          ))
        ) : gigs.length === 0 ? (
          <div className="col-span-full py-12 text-center border-2 border-dashed border-coffee/20 rounded-2xl">
             <p className="text-coffee/60">{locale === 'en' ? 'You have no active gigs.' : 'Vous n\'avez aucun service actif.'}</p>
          </div>
        ) : (
          gigs.map(gig => (
            <motion.div variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }} whileHover={{ y: -4, transition: { duration: 0.3 } }} key={gig.id} className="bg-white rounded-2xl overflow-hidden border border-coffee/10 shadow-sm relative group">
              <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                 <button onClick={() => handleShareGig(gig)} className="p-2 bg-white rounded-full shadow-sm text-coffee hover:bg-gray-50"><Share2 size={14} /></button>
                 <button onClick={() => { setEditingGig(gig); setCreateGigOpen(true); }} className="p-2 bg-white rounded-full shadow-sm text-coffee hover:bg-gray-50"><Edit2 size={14} /></button>
                 <button onClick={() => handleDeleteGig(gig.id)} className="p-2 bg-red-500 rounded-full shadow-sm text-white hover:bg-red-600"><Trash2 size={14} /></button>
              </div>
              <img src={gig.media?.[0]?.url} alt="Gig" className="w-full h-40 object-cover transform group-hover:scale-105 transition-transform duration-500" />
              <div className="p-4 relative bg-white">
                <h4 className="font-medium text-coffee mb-2">{locale === 'en' ? gig.title_en : gig.title_fr}</h4>
                <p className="font-bold text-coffee">
                  {gig.packages.length > 1 && (locale === 'en' ? 'From ' : 'Dès ')}
                  {Math.min(...gig.packages.map(p => p.price)).toLocaleString()} FCFA
                </p>
              </div>
            </motion.div>
          ))
        )}
      </motion.div>

      {/* Orders Management */}
      <div className="mt-12 mb-4 flex items-center justify-between">
        <h3 className="text-2xl font-display font-bold text-coffee">
          {locale === 'en' ? 'Active Orders' : 'Commandes Actives'}
        </h3>
      </div>

      {selectedOrderIds.size > 0 && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gold/20 border border-gold rounded-xl p-4 mb-4 flex flex-col md:flex-row items-center justify-between gap-4 transition-all"
        >
          <span className="font-bold text-coffee-dark">
            {selectedOrderIds.size} {locale === 'en' ? 'orders selected' : 'commandes sélectionnées'}
          </span>
          <div className="flex gap-3 w-full md:w-auto">
            <motion.button 
              whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
              onClick={handleBulkExport}
              className="flex-1 md:flex-none border border-coffee bg-white text-coffee px-4 py-2 rounded-lg font-bold hover:bg-cream transition-colors text-sm"
            >
              <FileDown size={16} className="inline mr-2" />
              {locale === 'en' ? 'Export CSV' : 'Exporter'}
            </motion.button>
            <motion.button 
              whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
              onClick={handleBulkMarkDelivered}
              className="flex-1 md:flex-none bg-coffee text-white px-4 py-2 rounded-lg font-bold hover:bg-coffee-dark transition-colors text-sm"
            >
              <CheckCircle size={16} className="inline mr-2" />
              {locale === 'en' ? 'Mark Delivered' : 'Livrer'}
            </motion.button>
          </div>
        </motion.div>
      )}

      <div className="bg-white rounded-2xl border border-coffee/10 shadow-sm overflow-hidden mb-10">
         {loading ? (
           <div className="divide-y divide-coffee/5">
             {Array.from({ length: 3 }).map((_, i) => (
               <div key={i} className="p-6 flex flex-col md:flex-row items-center justify-between gap-4 animate-pulse">
                 <div className="flex items-center gap-4 w-full md:w-auto">
                    <div className="w-16 h-16 rounded-xl bg-coffee/10"></div>
                    <div className="space-y-2">
                       <div className="h-4 w-32 bg-coffee/10 rounded"></div>
                       <div className="flex gap-2">
                         <div className="h-4 w-16 bg-coffee/10 rounded"></div>
                         <div className="h-4 w-24 bg-coffee/10 rounded"></div>
                       </div>
                    </div>
                 </div>
                 <div className="h-10 w-32 bg-coffee/10 rounded-lg"></div>
               </div>
             ))}
           </div>
         ) : activeOrders.length === 0 ? (
           <div className="py-12 text-center">
              <p className="text-coffee/60">{locale === 'en' ? 'No active orders right now.' : 'Aucune commande active pour le moment.'}</p>
           </div>
         ) : (
           <div className="divide-y divide-coffee/5">
              {activeOrders.length > 0 && (
                <div className="bg-cream-alt px-6 py-3 flex items-center gap-4 border-b border-coffee/5">
                  <input 
                    type="checkbox"
                    checked={selectedOrderIds.size === activeOrders.length && activeOrders.length > 0}
                    onChange={toggleAllSelection}
                    className="w-5 h-5 rounded border-coffee/20 accent-coffee"
                  />
                  <span className="text-sm font-bold text-coffee">
                    {locale === 'en' ? 'Select All' : 'Tout sélectionner'}
                  </span>
                </div>
              )}
             {activeOrders.map(order => {
               const gig = gigs.find(g => g.id === order.gigId);
               return (
                 <div key={order.id} className={`p-6 flex flex-col md:flex-row items-center justify-between gap-4 group transition-colors ${selectedOrderIds.has(order.id) ? 'bg-gold/5' : 'hover:bg-cream-alt'}`}>
                   <div className="flex items-center gap-4 w-full md:w-auto">
                     <input 
                        type="checkbox"
                        checked={selectedOrderIds.has(order.id)}
                        onChange={() => toggleOrderSelection(order.id)}
                        className="w-5 h-5 rounded border-coffee/20 accent-coffee shrink-0"
                      />
                     {gig && <img src={gig.media?.[0]?.url} alt="Gig" className="w-16 h-16 rounded-xl object-cover border border-coffee/10" />}
                     <div>
                       <p className="text-sm font-bold text-coffee mb-1">
                         {locale === 'en' ? gig?.title_en : gig?.title_fr}
                       </p>
                       <div className="flex items-center gap-3 text-xs font-semibold">
                         <span className={`px-2 py-1 rounded bg-coffee/10 text-coffee uppercase`}>
                           {order.status}
                         </span>
                         <span className="text-coffee/70">
                           {(locale === 'en' ? order.packageName_en : order.packageName_fr)} · {order.price.toLocaleString()} FCFA
                         </span>
                         <span className="text-coffee/40 flex items-center gap-1">
                           <Clock size={12}/> Due {new Date(order.expectedDeliveryTime).toLocaleDateString()}
                         </span>
                       </div>
                     </div>
                   </div>
                   <div className="flex w-full md:w-auto gap-3">
                      {order.status === 'ongoing' || order.status === 'pending' ? (
                        <motion.button 
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => {
                            backend.updateOrderStatus(order.id, { status: 'delivered' }).then(() => {
                               setOrders(orders.map(o => o.id === order.id ? { ...o, status: 'delivered' } : o));
                               setRatingOrderId(order.id);
                               setRatingModalOpen(true);
                            });
                          }}
                          className="flex-1 md:flex-none bg-gold text-coffee hover:bg-gold/80 px-6 py-2 rounded-xl text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-sm"
                        >
                          <CheckCircle size={16} strokeWidth={2.5} /> 
                          {locale === 'en' ? 'Deliver' : 'Livrer'}
                        </motion.button>
                      ) : null}
                   </div>
                 </div>
               );
             })}
           </div>
         )}
      </div>

      {/* Modals */}
      {createGigOpen && <CreateGigModal existingGig={editingGig} onClose={() => { setCreateGigOpen(false); setEditingGig(null); }} onGigCreated={fetchData} />}
      {verifyOpen && <VerificationModal onClose={() => setVerifyOpen(false)} />}
      
      {ratingModalOpen && (
        <RatingModal 
          onClose={() => {
            setRatingModalOpen(false);
            setRatingOrderId(null);
          }} 
          onSubmit={(rating, review) => {
            console.log("Seller Rating:", rating, review, "for buyer on order", ratingOrderId);
          }} 
        />
      )}
    </div>
  );
};
