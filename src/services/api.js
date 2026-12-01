import axios from 'axios';
import { STORAGE_KEYS } from '../utils/storage';

/**
 * Resolve API Base URL cleanly across Development (local) and Production (Vercel -> Render).
 * - Production requires VITE_API_BASE_URL (e.g. https://your-backend.onrender.com/api/v1)
 * - Local development defaults to http://localhost:5000/api/v1
 */
const PRODUCTION_FALLBACK_API_URL = 'https://ironpulse-backend-uwsj.onrender.com/api/v1';

function normalizeApiBase(rawUrl) {
  let clean = rawUrl.trim().replace(/\/+$/, '');
  // Strip any accidental duplicate /api/v1 suffixes before normalizing
  clean = clean.replace(/(\/api\/v1)+$/i, '');
  return `${clean}/api/v1`;
}

function resolveApiBaseUrl() {
  const viteApiUrl = import.meta.env.VITE_API_URL?.trim();
  if (viteApiUrl) {
    return normalizeApiBase(viteApiUrl);
  }

  const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configuredBase) {
    return normalizeApiBase(configuredBase);
  }

  if (import.meta.env.DEV) {
    return 'http://localhost:5000/api/v1';
  }

  // Production fallback to deployed Render backend (never localhost)
  return PRODUCTION_FALLBACK_API_URL;
}

export const API_BASE_URL = resolveApiBaseUrl();
export const API_ORIGIN = API_BASE_URL ? API_BASE_URL.replace(/\/api\/v1$/, '') : '';

export function getStoredToken() {
  return (
    localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) ||
    sessionStorage.getItem(STORAGE_KEYS.AUTH_TOKEN) ||
    null
  );
}

export function clearStoredSession() {
  localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.USER_PROFILE);
  sessionStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
  sessionStorage.removeItem(STORAGE_KEYS.USER_PROFILE);
}

export function getErrorMessage(error, fallback = 'An unexpected server error occurred.') {
  if (!error) return fallback;
  if (error.isConfigError && error.message) {
    return error.message;
  }
  const responseData = error.response?.data;
  if (responseData?.errors && Array.isArray(responseData.errors) && responseData.errors.length > 0) {
    return responseData.errors[0].message || responseData.errors[0].msg || responseData.message || fallback;
  }
  if (responseData?.message) {
    return responseData.message;
  }
  if (error.code === 'ECONNABORTED') {
    return 'Server is waking up or timed out. Please retry in a few seconds.';
  }
  if (error.message === 'Network Error' || !error.response) {
    return `Unable to reach IRONPULSE API server (${API_BASE_URL || 'URL not configured'}). Check Render backend status or CORS settings.`;
  }
  return error.message || fallback;
}

const api = axios.create({
  baseURL: API_BASE_URL || undefined,
  timeout: 60000, // 60s accommodates Render free-tier cold starts
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: guard production config & attach Bearer JWT
api.interceptors.request.use(
  (config) => {
    if (!API_BASE_URL && import.meta.env.PROD) {
      const configErr = new Error(
        'Frontend API URL missing: Set VITE_API_BASE_URL in Vercel Environment Variables and redeploy.'
      );
      configErr.isConfigError = true;
      return Promise.reject(configErr);
    }

    const token = getStoredToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Let browser set multipart boundary for FormData
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: normalize errors & handle expired sessions
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/auth/login') ||
      requestUrl.includes('/auth/register') ||
      requestUrl.includes('/auth/forgot-password') ||
      requestUrl.includes('/auth/reset-password');

    if (status === 401 && !isAuthAttempt) {
      clearStoredSession();
      window.dispatchEvent(
        new CustomEvent('ironpulse:auth-expired', {
          detail: {
            message:
              error.response?.data?.message ||
              'Your session has expired. Please sign in again.',
          },
        })
      );
    }

    return Promise.reject(error);
  }
);

// Domain API Helpers matching actual backend endpoints
export const authAPI = {
  register: (payload) => api.post('/auth/register', payload),
  login: (payload) => api.post('/auth/login', payload),
  logout: () => api.post('/auth/logout'),
  getMe: () => api.get('/auth/me'),
  forgotPassword: (payload) => api.post('/auth/forgot-password', payload),
  resetPassword: (payload) => api.post('/auth/reset-password', payload),
};

export const userAPI = {
  getProfile: () => api.get('/users/profile'),
  updateProfile: (payload) => api.put('/users/profile', payload),
  changePassword: (payload) => api.put('/users/change-password', payload),
  getFavorites: () => api.get('/users/favorites'),
  toggleFavorite: (exerciseId) => api.post(`/users/favorites/${encodeURIComponent(exerciseId)}`),
};

export const workoutAPI = {
  getAll: () => api.get('/workouts'),
  getById: (id) => api.get(`/workouts/${id}`),
  create: (payload) => api.post('/workouts', payload),
  update: (id, payload) => api.put(`/workouts/${id}`, payload),
  remove: (id) => api.delete(`/workouts/${id}`),
  toggleComplete: (id) => api.patch(`/workouts/${id}/complete`),
};

export const exerciseAPI = {
  getAll: (params) => api.get('/exercises', { params }),
  getById: (id) => api.get(`/exercises/${encodeURIComponent(id)}`),
  create: (payload) => api.post('/exercises', payload),
  update: (id, payload) => api.put(`/exercises/${id}`, payload),
  remove: (id) => api.delete(`/exercises/${id}`),
};

export const nutritionAPI = {
  getFoods: (search) => api.get('/nutrition/foods', { params: search ? { search } : {} }),
  getDaily: (date) => api.get('/nutrition/daily', { params: date ? { date } : {} }),
  getWeekly: () => api.get('/nutrition/weekly'),
  logMeal: (payload) => api.post('/nutrition', payload),
  deleteMeal: (id) => api.delete(`/nutrition/${id}`),
};

export const dietPlanAPI = {
  getAll: () => api.get('/diet-plans'),
  getById: (id) => api.get(`/diet-plans/${id}`),
  create: (payload) => api.post('/diet-plans', payload),
  update: (id, payload) => api.put(`/diet-plans/${id}`, payload),
  remove: (id) => api.delete(`/diet-plans/${id}`),
};

export const progressAPI = {
  getHistory: () => api.get('/progress'),
  getSummary: () => api.get('/progress/summary'),
  log: (payload) => api.post('/progress', payload),
  remove: (id) => api.delete(`/progress/${id}`),
};

export const activityAPI = {
  saveDaily: (payload) => api.post('/activity', payload),
  getDaily: (date) => api.get('/activity/daily', { params: date ? { date } : {} }),
  getWeekly: () => api.get('/activity/weekly'),
};

export const communityAPI = {
  getFeed: (params) => api.get('/community', { params }),
  createPost: (payload) => api.post('/community', payload),
  updatePost: (id, payload) => api.put(`/community/${id}`, payload),
  deletePost: (id) => api.delete(`/community/${id}`),
  toggleLike: (id) => api.post(`/community/${id}/like`),
  addComment: (id, text) => api.post(`/community/${id}/comments`, { text }),
  deleteComment: (postId, commentId) => api.delete(`/community/${postId}/comments/${commentId}`),
};

export const blogAPI = {
  getAll: (params) => api.get('/blogs', { params }),
  getById: (id) => api.get(`/blogs/${encodeURIComponent(id)}`),
};

export const calculatorAPI = {
  bmi: (payload) => api.post('/calculators/bmi', payload),
  bmr: (payload) => api.post('/calculators/bmr', payload),
  tdee: (payload) => api.post('/calculators/tdee', payload),
  protein: (payload) => api.post('/calculators/protein', payload),
  dailyCalories: (payload) => api.post('/calculators/daily-calories', payload),
  bodyFat: (payload) => api.post('/calculators/body-fat', payload),
  idealWeight: (payload) => api.post('/calculators/ideal-weight', payload),
  waterIntake: (payload) => api.post('/calculators/water-intake', payload),
};

export const notificationAPI = {
  getAll: () => api.get('/notifications'),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read-all'),
  remove: (id) => api.delete(`/notifications/${id}`),
};

export const uploadAPI = {
  image: (file) => {
    const formData = new FormData();
    formData.append('image', file);
    return api.post('/upload/image', formData);
  },
};

export default api;
