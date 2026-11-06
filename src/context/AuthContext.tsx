import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { User } from '../services/types';
import { backend } from '../services/backend';
import { supabase } from '../services/supabase';

type AppMode = 'buyer' | 'seller';

interface AuthContextType {
  user: User | null;
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  login: (user: User) => void;
  logout: () => void;
  updateUserContext: (user: User) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setModeState] = useState<AppMode>('buyer');
  const [loading, setLoading] = useState(true);

  // Manual or periodic profile refresher
  const refreshUser = useCallback(async () => {
    if (!user?.id || user.role === 'admin') return;
    try {
      const freshUser = await backend.getProfile(user.id);
      if (freshUser) {
        setUser(prev => {
          if (!prev) return freshUser;
          if (
            prev.username === freshUser.username &&
            prev.phone === freshUser.phone &&
            prev.email === freshUser.email &&
            prev.bio === freshUser.bio &&
            prev.profilePic === freshUser.profilePic &&
            prev.hqLocation === freshUser.hqLocation &&
            prev.isVerified === freshUser.isVerified &&
            prev.verificationLabel === freshUser.verificationLabel &&
            prev.preferredLanguage === freshUser.preferredLanguage &&
            prev.companyName === freshUser.companyName
          ) {
            return prev;
          }
          return freshUser;
        });
      }
    } catch (e) {
      // Non-fatal
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    const savedMode = localStorage.getItem('repara_mode') as AppMode;
    if (savedMode === 'buyer' || savedMode === 'seller') {
      setModeState(savedMode);
    }

    // 1. Initial session load from Supabase
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (session?.user) {
        try {
          const freshUser = await backend.getProfile(session.user.id);
          setUser(freshUser);
        } catch (e) {
          console.warn('Failed to load profile for active session:', e);
          setUser(null);
        }
      } else {
        // Fallback to local admin session if active
        const savedAdmin = localStorage.getItem('repara_admin_user');
        if (savedAdmin) {
          try {
            setUser(JSON.parse(savedAdmin));
          } catch {
            setUser(null);
          }
        } else {
          setUser(null);
        }
      }
      setLoading(false);
    });

    // 2. Auth state change listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        try {
          const freshUser = await backend.getProfile(session.user.id);
          setUser(freshUser);
        } catch {
          // ignore
        }
      } else if (!localStorage.getItem('repara_admin_user')) {
        setUser(null);
      }
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // 3. Real-Time Golden Tick & Profile Syncing for active user
  useEffect(() => {
    if (!user?.id || user.role === 'admin') return;

    // Fast polling every 2 seconds so admin approval reflects immediately
    const pollInterval = setInterval(() => {
      refreshUser();
    }, 2000);

    // Listen to local broadcast event across tabs/windows or same-session admin approval
    const handleVerificationEvent = (event: Event) => {
      const customEvt = event as CustomEvent;
      if (!customEvt.detail?.userId || customEvt.detail?.userId === user.id) {
        refreshUser();
      }
    };
    const handleProfileUpdatedEvent = (event: Event) => {
      const customEvt = event as CustomEvent;
      if (customEvt.detail?.user) {
        setUser(customEvt.detail.user);
      }
    };
    window.addEventListener('repara_verification_changed', handleVerificationEvent);
    window.addEventListener('repara_profile_updated', handleProfileUpdatedEvent);

    // Cross-tab synchronization via storage event
    const handleStorageEvent = (event: StorageEvent) => {
      if (
        event.key === 'repara_verification_event' ||
        event.key === `repara_verification_${user.id}` ||
        event.key?.startsWith('repara_verification_')
      ) {
        refreshUser();
      }
    };
    window.addEventListener('storage', handleStorageEvent);

    // Supabase Realtime channel subscription for instant row-level updates
    const channel = supabase
      .channel(`profile-sync-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${user.id}`,
        },
        async (payload) => {
          if (payload.new) {
            const mapped = backend.getProfile(user.id);
            mapped.then(u => {
              if (u) setUser(u);
            });
          }
        }
      )
      .subscribe();

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener('repara_verification_changed', handleVerificationEvent);
      window.removeEventListener('repara_profile_updated', handleProfileUpdatedEvent);
      window.removeEventListener('storage', handleStorageEvent);
      supabase.removeChannel(channel);
    };
  }, [user?.id, user?.role, refreshUser]);

  const setMode = (newMode: AppMode) => {
    setModeState(newMode);
    localStorage.setItem('repara_mode', newMode);
  };

  const login = (newUser: User) => {
    setUser(newUser);
    if (newUser.role === 'admin') {
      localStorage.setItem('repara_admin_user', JSON.stringify(newUser));
    }
  };

  const logout = async () => {
    localStorage.removeItem('repara_admin_user');
    await supabase.auth.signOut();
    setUser(null);
    localStorage.removeItem('repara_mode');
    setModeState('buyer');
  };

  const updateUserContext = (updatedUser: User) => {
    setUser(updatedUser);
    if (updatedUser.role === 'admin') {
      localStorage.setItem('repara_admin_user', JSON.stringify(updatedUser));
    }
  };

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#2D1B17] text-[#FFFDD0]">
        Loading Repara...
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, mode, setMode, login, logout, updateUserContext, refreshUser }}>
      {user?.isSuspended ? (
        <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#2D1B17] text-[#FFFDD0] p-4 text-center">
          <div className="bg-red-900/20 border border-red-500/30 p-8 rounded-2xl max-w-md w-full">
            <h1 className="text-3xl font-display font-bold text-red-500 mb-4">Account Suspended</h1>
            <p className="text-white/80 mb-6">
              Your account has been temporarily suspended by the administration. Reason:
            </p>
            <div className="bg-black/40 p-4 rounded-xl text-white font-medium mb-8 text-left border border-red-500/20">
              {user.suspensionReason || 'Violation of our terms and conditions.'}
            </div>
            <button
              onClick={logout}
              className="px-6 py-3 bg-[#FFFDD0] text-[#2D1B17] font-bold rounded-xl w-full hover:bg-gold transition-colors shadow-lg cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
