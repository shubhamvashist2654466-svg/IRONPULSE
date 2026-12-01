import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { STORAGE_KEYS } from '../utils/storage';
import {
  authAPI,
  userAPI,
  getStoredToken,
  clearStoredSession,
  getErrorMessage,
} from '../services/api';

const AuthContext = createContext(null);

function extractFavoriteKeys(favoriteExercises = []) {
  if (!Array.isArray(favoriteExercises)) return [];
  const keys = [];
  favoriteExercises.forEach((item) => {
    if (typeof item === 'string') {
      keys.push(item);
    } else if (item && typeof item === 'object') {
      if (item._id) keys.push(String(item._id));
      if (item.slug) keys.push(String(item.slug));
    }
  });
  return Array.from(new Set(keys));
}

function formatUserWithMembership(rawUser) {
  if (!rawUser) return null;
  return {
    ...rawUser,
    id: rawUser.id || rawUser._id,
    membership:
      rawUser.membership ||
      (rawUser.role === 'admin' ? 'ADMIN ATHLETE' : 'PRO ATHLETE'),
  };
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(() => {
    try {
      const stored =
        localStorage.getItem(STORAGE_KEYS.USER_PROFILE) ||
        sessionStorage.getItem(STORAGE_KEYS.USER_PROFILE);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [sessionVerified, setSessionVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [favorites, setFavorites] = useState([]);

  const clearLocalAuth = useCallback(() => {
    clearStoredSession();
    setToken(null);
    setUser(null);
    setSessionVerified(false);
    setFavorites([]);
  }, []);

  // Verify existing token with backend /api/v1/auth/me on application load
  useEffect(() => {
    let mounted = true;

    const verifySession = async () => {
      const savedToken = getStoredToken();
      if (!savedToken) {
        if (mounted) {
          clearLocalAuth();
          setLoading(false);
        }
        return;
      }

      try {
        const { data } = await authAPI.getMe();
        const verifiedUser = formatUserWithMembership(data?.data?.user);

        if (mounted && verifiedUser) {
          setToken(savedToken);
          setUser(verifiedUser);
          setSessionVerified(true);
          setFavorites(extractFavoriteKeys(verifiedUser.favoriteExercises));

          const targetStorage = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)
            ? localStorage
            : sessionStorage;
          targetStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(verifiedUser));
        } else if (mounted) {
          clearLocalAuth();
        }
      } catch (err) {
        if (mounted) {
          clearLocalAuth();
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    verifySession();

    const handleAuthExpired = () => {
      if (mounted) {
        clearLocalAuth();
        setLoading(false);
      }
    };

    window.addEventListener('ironpulse:auth-expired', handleAuthExpired);
    return () => {
      mounted = false;
      window.removeEventListener('ironpulse:auth-expired', handleAuthExpired);
    };
  }, [clearLocalAuth]);

  const isAuthenticated = Boolean(token && user && sessionVerified);

  const login = async (email, password, rememberMe = true) => {
    try {
      const { data } = await authAPI.login({
        email: email.trim(),
        password,
      });

      const loggedUser = formatUserWithMembership(data?.data?.user);
      const authToken = data?.data?.token;

      if (!loggedUser || !authToken) {
        return {
          success: false,
          message: 'Unexpected response from authentication server.',
        };
      }

      clearStoredSession();
      const storageTarget = rememberMe ? localStorage : sessionStorage;
      storageTarget.setItem(STORAGE_KEYS.AUTH_TOKEN, authToken);
      storageTarget.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(loggedUser));

      setToken(authToken);
      setUser(loggedUser);
      setSessionVerified(true);

      // Load full user profile (with favorite exercises)
      try {
        const profileRes = await userAPI.getProfile();
        const fullUser = formatUserWithMembership(profileRes?.data?.data?.user);
        if (fullUser) {
          setUser(fullUser);
          setFavorites(extractFavoriteKeys(fullUser.favoriteExercises));
          storageTarget.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(fullUser));
        }
      } catch {
        // Non-blocking: base user data is already available
      }

      return { success: true, user: loggedUser };
    } catch (error) {
      return {
        success: false,
        message: getErrorMessage(
          error,
          'Invalid email or password. Please verify your credentials.'
        ),
      };
    }
  };

  const signup = async (userData) => {
    const { password, confirmPassword } = userData;

    if (!password || !confirmPassword) {
      return { success: false, message: 'Both password fields are mandatory.' };
    }
    if (password !== confirmPassword) {
      return { success: false, message: 'Passwords do not match. Please try again.' };
    }
    if (password.length < 8) {
      return { success: false, message: 'Password must be at least 8 characters long.' };
    }

    try {
      const { data } = await authAPI.register({
        ...userData,
        email: userData.email.trim(),
      });

      const newUser = formatUserWithMembership(data?.data?.user);
      const authToken = data?.data?.token;

      if (!newUser || !authToken) {
        return {
          success: false,
          message: 'Unexpected response during athlete registration.',
        };
      }

      clearStoredSession();
      localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, authToken);
      localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(newUser));

      setToken(authToken);
      setUser(newUser);
      setSessionVerified(true);
      setFavorites([]);

      return { success: true, user: newUser };
    } catch (error) {
      return {
        success: false,
        message: getErrorMessage(error, 'Registration failed. Please check your inputs.'),
      };
    }
  };

  const logout = async () => {
    try {
      if (getStoredToken()) {
        await authAPI.logout();
      }
    } catch {
      // Proceed with local session teardown regardless of network status
    } finally {
      clearLocalAuth();
    }
  };

  const refreshProfile = useCallback(async () => {
    try {
      const { data } = await userAPI.getProfile();
      const freshUser = formatUserWithMembership(data?.data?.user);
      if (freshUser) {
        setUser(freshUser);
        setFavorites(extractFavoriteKeys(freshUser.favoriteExercises));
        const storageTarget = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)
          ? localStorage
          : sessionStorage;
        storageTarget.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(freshUser));
      }
      return { success: true, user: freshUser };
    } catch (error) {
      return { success: false, message: getErrorMessage(error) };
    }
  }, []);

  const updateProfile = async (updatedFields) => {
    try {
      const { data } = await userAPI.updateProfile(updatedFields);
      const updatedUser = formatUserWithMembership(data?.data?.user);
      if (updatedUser) {
        setUser(updatedUser);
        setFavorites(extractFavoriteKeys(updatedUser.favoriteExercises));
        const storageTarget = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN)
          ? localStorage
          : sessionStorage;
        storageTarget.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(updatedUser));
      }
      return { success: true, user: updatedUser };
    } catch (error) {
      return {
        success: false,
        message: getErrorMessage(error, 'Failed to update athlete profile.'),
      };
    }
  };

  const toggleFavorite = async (exerciseOrId) => {
    const identifier =
      typeof exerciseOrId === 'string'
        ? exerciseOrId
        : exerciseOrId?._id || exerciseOrId?.slug || exerciseOrId?.id;

    if (!identifier) return { success: false };

    try {
      const { data } = await userAPI.toggleFavorite(identifier);
      // Sync exact favorites list from backend
      await refreshProfile();
      return {
        success: true,
        isFavorite: Boolean(data?.data?.isFavorite),
      };
    } catch (error) {
      return {
        success: false,
        message: getErrorMessage(error, 'Failed to update favorite exercise.'),
      };
    }
  };

  const isFavorite = (exerciseOrId) => {
    if (!exerciseOrId) return false;
    if (typeof exerciseOrId === 'string') {
      return favorites.includes(exerciseOrId);
    }
    const candidates = [exerciseOrId._id, exerciseOrId.slug, exerciseOrId.id]
      .filter(Boolean)
      .map(String);
    return candidates.some((key) => favorites.includes(key));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated,
        login,
        signup,
        logout,
        refreshProfile,
        updateProfile,
        favorites,
        toggleFavorite,
        isFavorite,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
