import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo } from 'react';
import { User } from '../services/types';
import { backend, setMemoryTokens } from '../services/backend';
import { supabase } from '../services/supabase';

type AppMode = 'buyer' | 'seller';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  login: (user: User) => void;
  logout: () => Promise<void>;
  updateUserContext: (user: User) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setModeState] = useState<AppMode>('buyer');
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (!user?.id || user.role === 'admin') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const freshUser = await backend.getProfile(user.id);
      if (freshUser) {
        setUser((prev) => {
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
    } catch {
      // Non-fatal
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    try {
      localStorage.removeItem('repara_admin_user');
      localStorage.removeItem('repara_admin_token');
      localStorage.removeItem('repara_session_token');
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith('sb-') && k.endsWith('-auth-token')) {
          localStorage.removeItem(k);
        }
      }
    } catch {}

    const savedMode = localStorage.getItem('repara_mode') as AppMode;
    if (savedMode === 'buyer' || savedMode === 'seller') {
      setModeState(savedMode);
    }

    let cancelled = false;

    const bootstrapSession = async () => {
      try {
        const serverSess = await backend.getSession();
        if (!cancelled && serverSess.authenticated && serverSess.user) {
          setUser(serverSess.user);
          setLoading(false);
          return;
        }

        if (supabase) {
          const {
            data: { session },
          } = await supabase.auth.getSession();
          if (!cancelled && session?.user) {
            setMemoryTokens(session.access_token, undefined);
            const freshUser = await backend.getProfile(session.user.id);
            if (!cancelled && freshUser) {
              if (freshUser.role === 'admin') {
                setUser(null);
              } else {
                setUser(freshUser);
              }
            }
          }
        }
      } catch {
        // Ignore
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    bootstrapSession();

    let subscription: { unsubscribe: () => void } | undefined;
    if (supabase) {
      const res = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (session?.user) {
          setMemoryTokens(session.access_token, undefined);
          try {
            const freshUser = await backend.getProfile(session.user.id);
            if (freshUser && freshUser.role !== 'admin') {
              setUser(freshUser);
            }
          } catch {}
        }
        setLoading(false);
      });
      subscription = res.data.subscription;
    }

    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user?.id || user.role === 'admin') return;

    const pollInterval = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        refreshUser();
      }
    }, 30000);

    const handleVisibility = () => {
      if (!document.hidden) refreshUser();
    };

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

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('repara_verification_changed', handleVerificationEvent);
    window.addEventListener('repara_profile_updated', handleProfileUpdatedEvent);

    let channel: any = null;
    if (supabase) {
      channel = supabase
        .channel(`profile-sync-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'profiles',
            filter: `id=eq.${user.id}`,
          },
          async () => {
            const u = await backend.getProfile(user.id);
            if (u) setUser(u);
          }
        )
        .subscribe();
    }

    return () => {
      clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('repara_verification_changed', handleVerificationEvent);
      window.removeEventListener('repara_profile_updated', handleProfileUpdatedEvent);
      if (supabase && channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [user?.id, user?.role, refreshUser]);

  const setMode = useCallback((newMode: AppMode) => {
    setModeState(newMode);
    localStorage.setItem('repara_mode', newMode);
  }, []);

  const login = useCallback((newUser: User) => {
    setUser(newUser);
  }, []);

  const logout = useCallback(async () => {
    await backend.logoutSession();
    setUser(null);
    localStorage.removeItem('repara_mode');
    setModeState('buyer');
  }, []);

  const updateUserContext = useCallback((updatedUser: User) => {
    setUser(updatedUser);
  }, []);

  const contextValue = useMemo(
    () => ({ user, loading, mode, setMode, login, logout, updateUserContext, refreshUser }),
    [user, loading, mode, setMode, login, logout, updateUserContext, refreshUser]
  );

  return (
    <AuthContext.Provider value={contextValue}>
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
