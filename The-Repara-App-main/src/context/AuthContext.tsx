import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, UserRole } from '../services/types';
import { backend } from '../services/backend';
import { auth } from '../services/firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';

type AppMode = 'buyer' | 'seller';

interface AuthContextType {
  user: User | null;
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  login: (user: User) => void;
  logout: () => void;
  updateUserContext: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setModeState] = useState<AppMode>('buyer');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedMode = localStorage.getItem('repara_mode') as AppMode;
    if (savedMode === 'buyer' || savedMode === 'seller') {
      setModeState(savedMode);
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const freshUser = await backend.getProfile(firebaseUser.uid);
        if (freshUser) {
          setUser(freshUser);
        } else {
          setUser(null);
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const setMode = (newMode: AppMode) => {
    setModeState(newMode);
    localStorage.setItem('repara_mode', newMode);
  };

  const login = (newUser: User) => {
    setUser(newUser);
  };

  const logout = async () => {
    await signOut(auth);
    setUser(null);
    localStorage.removeItem('repara_mode');
    setModeState('buyer');
  };

  const updateUserContext = (updatedUser: User) => {
    setUser(updatedUser);
  };

  if(loading) return <div className="h-screen w-screen flex items-center justify-center bg-[#2D1B17] text-[#FFFDD0]">Loading...</div>;

  return (
    <AuthContext.Provider value={{ user, mode, setMode, login, logout, updateUserContext }}>
      {user?.isSuspended ? (
        <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#2D1B17] text-[#FFFDD0] p-4 text-center">
          <div className="bg-red-900/20 border border-red-500/30 p-8 rounded-2xl max-w-md w-full">
            <h1 className="text-3xl font-display font-bold text-red-500 mb-4">Account Suspended</h1>
            <p className="text-white/80 mb-6">
              Your account has been temporarily suspended by the administration. Reason:
            </p>
            <div className="bg-black/40 p-4 rounded-xl text-white font-medium mb-8 text-left border border-red-500/20">
              {user.suspensionReason || "Violation of our terms and conditions."}
            </div>
            <button onClick={logout} className="px-6 py-3 bg-[#FFFDD0] text-[#2D1B17] font-bold rounded-xl w-full hover:bg-gold transition-colors shadow-lg">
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
