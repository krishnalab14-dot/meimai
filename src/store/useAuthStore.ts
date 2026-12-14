import { create } from 'zustand';
import { adminLogin, adminLogout, checkAdminSession, saveStoredAdminToken, getStoredAdminToken, ApiError } from '../lib/api';

interface AuthState {
  isAdmin: boolean;
  isLoading: boolean;
  isCheckingSession: boolean;
  error: string | null;
  isLoginModalOpen: boolean;

  // Actions
  checkSession: () => Promise<boolean>;
  login: (password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  openLoginModal: () => void;
  closeLoginModal: () => void;
  setError: (error: string | null) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  isAdmin: false,
  isLoading: false,
  isCheckingSession: false,
  error: null,
  isLoginModalOpen: false,

  checkSession: async () => {
    saveStoredAdminToken(null); // remove legacy local token; session cookie is authoritative\n    set({ isCheckingSession: true });
    try {
      const res = await checkAdminSession();
      if (!res.isAdmin) {
        saveStoredAdminToken(null);
        set({ isAdmin: false, isCheckingSession: false });
        return false;
      }
      set({ isAdmin: true, isCheckingSession: false });
      return true;
    } catch {\n      // Network failure is not proof of authentication. Fail closed and allow retry.\n      set({ isAdmin: false, isCheckingSession: false });\n      return false;\n    }
  },

  login: async (password: string) => {
    set({ isLoading: true, error: null });
    try {
      const res = await adminLogin(password);
      if (res.success) {\n        saveStoredAdminToken(null);\n        set({ isAdmin: true, isLoading: false, isLoginModalOpen: false, error: null });
        return true;
      } else {
        set({ error: res.message || 'உள்நுழைவு தோல்வியடைந்தது.', isLoading: false });
        return false;
      }
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : (err?.message || 'உள்நுழைவதில் பிழை ஏற்பட்டது.');
      set({ error: msg, isLoading: false });
      return false;
    }
  },

  logout: async () => {
    set({ isLoading: true });
    try {
      await adminLogout();
    } catch (err) {
      console.warn('Logout warning:', err);
    } finally {
      saveStoredAdminToken(null);
      set({ isAdmin: false, isLoading: false });
    }
  },

  openLoginModal: () => set({ isLoginModalOpen: true, error: null }),
  closeLoginModal: () => set({ isLoginModalOpen: false, error: null }),
  setError: (error: string | null) => set({ error }),
}));
