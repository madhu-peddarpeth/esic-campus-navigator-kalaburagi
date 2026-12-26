import React, { createContext, useCallback, useContext, useState } from 'react';
import { UserProfile } from '../data/campusData';

interface AuthContextValue {
  user: UserProfile | null;
  token: string | null;
  login: (user: UserProfile, token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredUser(): UserProfile | null {
  try {
    const raw = localStorage.getItem('esic_user');
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(readStoredUser);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('esic_token'));

  const login = useCallback((nextUser: UserProfile, nextToken: string) => {
    localStorage.setItem('esic_user', JSON.stringify(nextUser));
    localStorage.setItem('esic_token', nextToken);
    setUser(nextUser);
    setToken(nextToken);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('esic_user');
    localStorage.removeItem('esic_token');
    setUser(null);
    setToken(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
