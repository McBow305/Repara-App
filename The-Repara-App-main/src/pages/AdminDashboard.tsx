import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { User } from '../services/types';
import { backend } from '../services/backend';
import { Check, X, ShieldAlert, FileText, Trash2, Ban, Download, ArrowUpDown } from 'lucide-react';

export const AdminDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewUser, setReviewUser] = useState<User | null>(null);

  const [activeTab, setActiveTab] = useState<'pending' | 'verified' | 'not verified' | 'all'>('all');
  const [userTypeTab, setUserTypeTab] = useState<'individual' | 'business'>('individual');
  const [suspendModalOpen, setSuspendModalOpen] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  
  const [unsuspendTarget, setUnsuspendTarget] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  
  const [sortField, setSortField] = useState<'dateJoined' | 'verificationStatus' | 'suspensionState'>('dateJoined');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    if (!user || user.role !== 'admin') {
      navigate('/auth');
      return;
    }
    
    const fetchUsers = async () => {
      const allUsers = await backend.getUsersForAdmin();
      setUsers(allUsers.filter(u => u.role !== 'admin'));
    };
    fetchUsers().then(() => setLoading(false));
  }, [user, navigate]);

  if (!user || user.role !== 'admin' || loading) return null;

  const filteredUsers = [...users].filter(u => {
    if (u.role !== userTypeTab) return false;
    if (activeTab !== 'all' && u.verificationLabel !== activeTab) return false;
    
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      const name = (u.role === 'business' ? u.companyName : u.username) || '';
      const displayId = (u.role === 'business' ? u.email : u.phone) || '';
      return name.toLowerCase().includes(query) || displayId.toLowerCase().includes(query);
    }
    
    return true;
  }).sort((a, b) => {
    let comparison = 0;
    
    if (sortField === 'dateJoined') {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      comparison = dateA - dateB;
    } else if (sortField === 'verificationStatus') {
      const values = { 'verified': 3, 'pending': 2, 'not verified': 1 };
      comparison = values[a.verificationLabel] - values[b.verificationLabel];
    } else if (sortField === 'suspensionState') {
      const aVal = a.isSuspended ? 1 : 0;
      const bVal = b.isSuspended ? 1 : 0;
      comparison = aVal - bVal;
    }
    
    return sortOrder === 'desc' ? -comparison : comparison;
  });

  const pendingCount = users.filter(u => u.role === userTypeTab && u.verificationLabel === 'pending').length;

  const handleDownloadCSV = () => {
    const headers = ['ID', 'Role', 'Name', 'Contact', 'Verification Status', 'Suspended', 'Date Joined'];
    const rows = filteredUsers.map(u => [
      u.id, 
      u.role, 
      u.role === 'business' ? `"${u.companyName}"` : `"${u.username}"`, 
      u.role === 'business' ? `"${u.email}"` : `"${u.phone}"`, 
      u.verificationLabel, 
      u.isSuspended ? 'Yes' : 'No', 
      u.createdAt || ''
    ]);
    
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `repara_users_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  const handleVerify = async (userId: string, isApproved: boolean) => {
    const status = isApproved ? 'verified' : 'not verified';
    await backend.verifyUser(userId, status);
    
    setUsers(users.map(u => {
      if (u.id === userId) {
        return { ...u, verificationLabel: status, isVerified: isApproved };
      }
      return u;
    }));
    
    if (reviewUser?.id === userId) {
      setReviewUser(null);
    }
  };

  const handleSuspend = async (userId: string, currentSuspendedState: boolean) => {
    if (currentSuspendedState) {
      setUnsuspendTarget(userId);
    } else {
      setSuspendReason('');
      setSuspendTarget(userId);
      setSuspendModalOpen(true);
    }
  };

  const confirmSuspend = async () => {
    if (suspendTarget && suspendReason.trim() !== "") {
      await backend.suspendUser(suspendTarget, suspendReason);
      setUsers(users.map(u => u.id === suspendTarget ? { ...u, isSuspended: true, suspensionReason: suspendReason } : u));
      setSuspendModalOpen(false);
      setSuspendTarget(null);
    }
  };

  const confirmUnsuspend = async () => {
    if (unsuspendTarget) {
      await backend.unsuspendUser(unsuspendTarget);
      setUsers(users.map(u => u.id === unsuspendTarget ? { ...u, isSuspended: false, suspensionReason: undefined } : u));
      setUnsuspendTarget(null);
    }
  };

  const handleDelete = async (userId: string) => {
    setDeleteTarget(userId);
    setDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (deleteTarget) {
      await backend.deleteUser(deleteTarget);
      setUsers(users.filter(u => u.id !== deleteTarget));
      setDeleteModalOpen(false);
      setDeleteTarget(null);
    }
  };

  const getLabelColor = (label: string) => {
    if (label === 'verified') return 'text-[#4B3027] bg-[#FFD700]/30 border border-[#FFD700]';
    if (label === 'pending') return 'text-amber-500 bg-amber-500/10 border border-amber-500/30';
    return 'text-red-400 bg-red-400/10 border border-red-400/30'; // not verified
  };

  return (
    <div className="min-h-screen bg-coffee-dark text-cream p-8">
      <div className="max-w-7xl mx-auto flex flex-col gap-8">
        
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
             <div className="w-10 h-10 sm:w-12 sm:h-12 bg-espresso rounded-xl flex items-center justify-center border border-gold shadow-[0_0_15px_rgba(255,215,0,0.2)] shrink-0">
               <ShieldAlert className="text-gold" />
             </div>
             <div className="min-w-0">
               <h1 className="text-lg sm:text-2xl font-display font-bold truncate">OCTOPUS INC ADMIN</h1>
               <p className="text-xs sm:text-sm text-cream/60 truncate">System Security & Verification Gateway</p>
             </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            <button 
              onClick={handleDownloadCSV}
              className="px-3 sm:px-4 py-2 border border-gold text-gold rounded-lg hover:bg-gold hover:text-coffee-dark transition-colors text-xs sm:text-sm flex items-center gap-1.5 sm:gap-2 font-bold whitespace-nowrap"
            >
              <Download size={16} className="shrink-0" /> <span className="hidden sm:inline">Export CSV</span>
            </button>
            <button 
              onClick={logout}
              className="px-3 sm:px-4 py-2 border border-cream/20 rounded-lg hover:bg-white/5 transition-colors text-xs sm:text-sm whitespace-nowrap"
            >
              Logout
            </button>
          </div>
        </div>

        <div className="flex gap-4 mb-4">
          <button 
            onClick={() => setUserTypeTab('individual')}
            className={`flex-1 py-4 text-lg font-bold rounded-t-2xl transition-colors border-b-4 ${userTypeTab === 'individual' ? 'bg-espresso border-gold text-gold' : 'bg-espresso/50 border-transparent text-cream/50 hover:bg-espresso hover:text-cream'}`}
          >
            Individuals
          </button>
          <button 
            onClick={() => setUserTypeTab('business')}
            className={`flex-1 py-4 text-lg font-bold rounded-t-2xl transition-colors border-b-4 ${userTypeTab === 'business' ? 'bg-espresso border-gold text-gold' : 'bg-espresso/50 border-transparent text-cream/50 hover:bg-espresso hover:text-cream'}`}
          >
            Businesses
          </button>
        </div>

        <div className="bg-espresso rounded-b-3xl rounded-t-none border border-cream/10 p-8 shadow-xl -mt-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
            <h2 className="text-lg font-medium flex items-center gap-2">
              {userTypeTab === 'individual' ? 'Individual Users' : 'Business Users'}
              {pendingCount > 0 && <span className="bg-gold text-coffee-dark text-xs font-bold px-2 py-0.5 rounded-full">{pendingCount} pending</span>}
            </h2>
            
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <input 
                type="text" 
                placeholder="Search by name, email or phone..." 
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="bg-coffee-dark border border-cream/20 rounded-lg px-4 py-2 text-sm text-cream focus:outline-none focus:border-gold placeholder:text-cream/30 min-w-[250px]"
              />

              <div className="flex bg-coffee-dark p-1 rounded-lg border border-cream/10 text-sm overflow-x-auto">
                <button 
                  onClick={() => setActiveTab('all')}
                  className={`px-4 py-2 rounded-md whitespace-nowrap transition-colors ${activeTab === 'all' ? 'bg-espresso text-gold font-bold shadow-sm' : 'text-cream/60 hover:text-cream'}`}
                >
                  All
                </button>
                <button 
                  onClick={() => setActiveTab('pending')}
                  className={`px-4 py-2 rounded-md whitespace-nowrap transition-colors ${activeTab === 'pending' ? 'bg-espresso text-gold font-bold shadow-sm' : 'text-cream/60 hover:text-cream'}`}
                >
                  Pending
                </button>
                <button 
                  onClick={() => setActiveTab('verified')}
                  className={`px-4 py-2 rounded-md whitespace-nowrap transition-colors ${activeTab === 'verified' ? 'bg-espresso text-gold font-bold shadow-sm' : 'text-cream/60 hover:text-cream'}`}
                >
                  Verified
                </button>
                <button 
                  onClick={() => setActiveTab('not verified')}
                  className={`px-4 py-2 rounded-md whitespace-nowrap transition-colors ${activeTab === 'not verified' ? 'bg-espresso text-gold font-bold shadow-sm' : 'text-cream/60 hover:text-cream'}`}
                >
                  Rejected
                </button>
              </div>
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-cream/10 rounded-xl text-cream/40">
              No users found for this filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-cream/10 text-cream/60 text-sm">
                    <th 
                      className="pb-4 font-medium pl-4 cursor-pointer hover:text-cream transition-colors group"
                      onClick={() => {
                        setSortField('dateJoined');
                        setSortOrder(s => s === 'asc' ? 'desc' : 'asc');
                      }}
                    >
                      <div className="flex items-center gap-1">User / Company {sortField === 'dateJoined' && <ArrowUpDown size={14} className="opacity-50" />}</div>
                    </th>
                    <th className="pb-4 font-medium">Type</th>
                    <th 
                      className="pb-4 font-medium cursor-pointer hover:text-cream transition-colors group"
                      onClick={() => {
                        setSortField('verificationStatus');
                        setSortOrder(s => s === 'asc' ? 'desc' : 'asc');
                      }}
                    >
                      <div className="flex items-center gap-1">Verification Status {sortField === 'verificationStatus' && <ArrowUpDown size={14} className="opacity-50" />}</div>
                    </th>
                    <th 
                      className="pb-4 font-medium cursor-pointer hover:text-cream transition-colors group"
                      onClick={() => {
                        setSortField('suspensionState');
                        setSortOrder(s => s === 'asc' ? 'desc' : 'asc');
                      }}
                    >
                      <div className="flex items-center gap-1">Suspension {sortField === 'suspensionState' && <ArrowUpDown size={14} className="opacity-50" />}</div>
                    </th>
                    <th className="pb-4 font-medium">Documents</th>
                    <th className="pb-4 font-medium text-right pr-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map(u => (
                    <tr key={u.id} className="border-b border-cream/5 hover:bg-white/5 transition-colors">
                      <td className="py-4 pl-4 flex items-center gap-3">
                         <img src={u.profilePic} className="w-10 h-10 rounded-full object-cover" alt="avatar" />
                         <div>
                           <p className="font-bold">{u.role === 'business' ? u.companyName : u.username}</p>
                           <p className="text-xs text-cream/50">{u.role === 'business' ? u.email : u.phone}</p>
                         </div>
                      </td>
                      <td className="py-4 text-sm uppercase text-cream/60">{u.role}</td>
                      <td className="py-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${getLabelColor(u.verificationLabel)}`}>
                          {u.verificationLabel}
                        </span>
                      </td>
                      <td className="py-4">
                        {u.isSuspended ? (
                          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-orange-400 bg-orange-400/10 border border-orange-400/30">
                            Suspended
                          </span>
                        ) : (
                          <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-green-400 bg-green-400/10 border border-green-400/30">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="py-4">
                        <button 
                          onClick={() => setReviewUser(u)}
                          className="flex items-center gap-1 text-gold text-sm hover:underline hover:text-yellow-300 transition-colors"
                        >
                          <FileText size={16} /> Review Attachments
                        </button>
                      </td>
                      <td className="py-4 pr-4 flex justify-end gap-2">
                        {u.verificationLabel !== 'not verified' && (
                          <button 
                            onClick={() => handleVerify(u.id, false)}
                            className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-500 text-xs font-bold transition-colors flex items-center gap-1"
                            title={u.verificationLabel === 'verified' ? 'Revoke Verification' : 'Reject'}
                          >
                            <X size={14} /> {u.verificationLabel === 'verified' ? 'Revoke' : 'Reject'}
                          </button>
                        )}
                        {u.verificationLabel !== 'verified' && (
                          <button 
                            onClick={() => handleVerify(u.id, true)}
                            className="px-3 py-1.5 bg-gold text-coffee-dark rounded-lg font-bold text-xs hover:bg-yellow-400 transition-colors flex items-center gap-1"
                          >
                            <Check size={14} /> Approve
                          </button>
                        )}
                        {!u.isSuspended ? (
                          <button 
                            onClick={() => handleSuspend(u.id, false)}
                            className="px-3 py-1.5 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 text-orange-500 text-xs font-bold transition-colors flex items-center gap-1"
                            title="Suspend User"
                          >
                            <Ban size={14} /> Suspend
                          </button>
                        ) : (
                          <button 
                            onClick={() => handleSuspend(u.id, true)}
                            className="px-3 py-1.5 rounded-lg bg-green-900/50 hover:bg-green-800/60 text-green-400 text-xs font-bold transition-colors flex items-center gap-1"
                            title="Unsuspend User"
                          >
                            <Check size={14} /> Unsuspend
                          </button>
                        )}
                        <button 
                          onClick={() => handleDelete(u.id)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition-colors flex items-center gap-1"
                          title="Delete User"
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>

      {/* Review Panel Modal */}
      {reviewUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-espresso border border-cream/20 w-full max-w-2xl rounded-2xl p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button onClick={() => setReviewUser(null)} className="absolute top-4 right-4 text-cream/60 hover:text-cream">
              <X size={24} />
            </button>
            
            <h2 className="text-xl font-display font-bold text-cream mb-6">Verification Review: {reviewUser.username || reviewUser.companyName}</h2>
            
            <div className="space-y-6">
              {reviewUser.role === 'business' && (
                <>
                <div>
                  <h3 className="text-sm font-bold text-cream/60 mb-2 uppercase tracking-wider">Company Registration Number</h3>
                  <div className="bg-white/5 border border-cream/10 rounded-xl p-4 text-cream font-mono">
                     {reviewUser.registrationNumber || 'Not provided'}
                  </div>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-cream/60 mb-2 uppercase tracking-wider">Company Documentation</h3>
                  <div className="bg-white/5 border border-cream/10 rounded-xl h-48 flex items-center justify-center overflow-hidden">
                     {reviewUser.documentUrl ? (
                       <img src={reviewUser.documentUrl} alt="Company Document" className="max-w-full max-h-full object-contain" />
                     ) : (
                       <p className="text-cream/40 text-sm">No document uploaded</p>
                     )}
                  </div>
                </div>
                </>
              )}
              
              <div>
                <h3 className="text-sm font-bold text-cream/60 mb-2 uppercase tracking-wider">{reviewUser.role === 'business' ? 'CEO ID Card (Front)' : 'ID Card (Front)'}</h3>
                <div className="bg-white/5 border border-cream/10 rounded-xl h-48 flex items-center justify-center overflow-hidden">
                   {reviewUser.idImages?.front ? (
                     <img src={reviewUser.idImages.front} alt="ID Front" className="max-w-full max-h-full object-contain" />
                   ) : (
                     <p className="text-cream/40 text-sm">No front ID uploaded</p>
                   )}
                </div>
              </div>
              
              <div>
                <h3 className="text-sm font-bold text-cream/60 mb-2 uppercase tracking-wider">{reviewUser.role === 'business' ? 'CEO ID Card (Back)' : 'ID Card (Back)'}</h3>
                <div className="bg-white/5 border border-cream/10 rounded-xl h-48 flex items-center justify-center overflow-hidden">
                   {reviewUser.idImages?.back ? (
                     <img src={reviewUser.idImages.back} alt="ID Back" className="max-w-full max-h-full object-contain" />
                   ) : (
                     <p className="text-cream/40 text-sm">No back ID uploaded</p>
                   )}
                </div>
              </div>
              
              <div>
                <h3 className="text-sm font-bold text-cream/60 mb-2 uppercase tracking-wider">Selfie / Video</h3>
                <div className="bg-white/5 border border-cream/10 rounded-xl h-48 flex items-center justify-center overflow-hidden">
                   {reviewUser.selfieVideo ? (
                     <video src={reviewUser.selfieVideo} controls className="max-w-full max-h-full object-contain" />
                   ) : (
                     <p className="text-cream/40 text-sm">No selfie/video uploaded</p>
                   )}
                </div>
              </div>
            </div>
            
            <div className="mt-8 pt-6 border-t border-cream/10 flex gap-4">
               {reviewUser.verificationLabel !== 'not verified' && (
                 <button 
                   onClick={() => handleVerify(reviewUser.id, false)}
                   className="flex-1 py-3 border border-red-500 text-red-500 hover:bg-red-500/10 rounded-xl font-bold flex justify-center items-center gap-2"
                 >
                   <X size={18} /> {reviewUser.verificationLabel === 'verified' ? 'Revoke Verification' : 'Reject'}
                 </button>
               )}
               {reviewUser.verificationLabel !== 'verified' && (
                 <button 
                   onClick={() => handleVerify(reviewUser.id, true)}
                   className="flex-1 py-3 bg-gold text-coffee-dark hover:bg-yellow-400 rounded-xl font-bold flex justify-center items-center gap-2 shadow-[0_0_15px_rgba(255,215,0,0.3)]"
                 >
                   <Check size={18} /> Approve
                 </button>
               )}
            </div>
          </div>
        </div>
      )}

      {/* Suspend Modal */}
      {suspendModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-[#2D1B17] border-2 border-orange-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <button 
              onClick={() => { setSuspendModalOpen(false); setSuspendTarget(null); }}
              className="absolute top-4 right-4 text-white/50 hover:text-white"
            >
              <X size={20} />
            </button>
            <h2 className="text-xl font-bold font-display text-white flex items-center gap-2 mb-4">
              <Ban className="text-orange-500" /> Suspend User
            </h2>
            <p className="text-white/70 text-sm mb-4">
              Please enter a reason for suspending this account. This message will be shown to the user upon login attempts.
            </p>
            <textarea 
              value={suspendReason}
              onChange={e => setSuspendReason(e.target.value)}
              placeholder="Reason for suspension..."
              className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-white placeholder:text-white/30 focus:outline-none focus:border-orange-500 mb-6 min-h-[100px]"
            />
            <div className="flex gap-4">
               <button 
                 onClick={() => { setSuspendModalOpen(false); setSuspendTarget(null); }}
                 className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white font-bold rounded-xl transition-colors"
               >
                 Cancel
               </button>
               <button 
                 onClick={confirmSuspend}
                 disabled={!suspendReason.trim()}
                 className="flex-1 py-3 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-xl transition-colors disabled:opacity-50"
               >
                 Suspend Account
               </button>
            </div>
          </div>
        </div>
      )}

      {/* Unsuspend Modal */}
      {unsuspendTarget && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-[#2D1B17] border-2 border-green-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <button 
              onClick={() => setUnsuspendTarget(null)}
              className="absolute top-4 right-4 text-white/50 hover:text-white"
            >
              <X size={20} />
            </button>
            <h2 className="text-xl font-bold font-display text-white flex items-center gap-2 mb-4">
              <Check className="text-green-500" /> Unsuspend User
            </h2>
            <p className="text-white/70 text-sm mb-6">
              Are you sure you want to unsuspend this account? The user will immediately regain access to the platform.
            </p>
            <div className="flex gap-4">
               <button 
                 onClick={() => setUnsuspendTarget(null)}
                 className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white font-bold rounded-xl transition-colors"
               >
                 Cancel
               </button>
               <button 
                 onClick={confirmUnsuspend}
                 className="flex-1 py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-xl transition-colors"
               >
                 Unsuspend Account
               </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {deleteModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex justify-center items-center p-4">
          <div className="bg-[#2D1B17] border-2 border-red-500/30 rounded-2xl p-6 max-w-md w-full shadow-2xl relative">
            <button 
              onClick={() => { setDeleteModalOpen(false); setDeleteTarget(null); }}
              className="absolute top-4 right-4 text-white/50 hover:text-white"
            >
              <X size={20} />
            </button>
            <h2 className="text-xl font-bold font-display text-white flex items-center gap-2 mb-4">
              <Trash2 className="text-red-500" /> Delete User
            </h2>
            <p className="text-white/70 text-sm mb-6">
              Are you sure you want to <span className="text-red-400 font-bold">permanently delete</span> this account? This action cannot be undone and will destroy all associated data.
            </p>
            <div className="flex gap-4">
               <button 
                 onClick={() => { setDeleteModalOpen(false); setDeleteTarget(null); }}
                 className="flex-1 py-3 bg-white/5 hover:bg-white/10 text-white font-bold rounded-xl transition-colors"
               >
                 Cancel
               </button>
               <button 
                 onClick={confirmDelete}
                 className="flex-1 py-3 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition-colors"
               >
                 Delete Account
               </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
