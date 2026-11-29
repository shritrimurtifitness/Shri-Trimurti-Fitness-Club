import axios from 'axios';

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
const baseURL = rawBaseUrl.endsWith('/api') ? rawBaseUrl : `${rawBaseUrl.replace(/\/+$/, '')}/api`;

const api = axios.create({
  baseURL,
});

// Request interceptor to attach the JWT token
api.interceptors.request.use(
  (config: any) => {
    const token = localStorage.getItem('adminToken');
    if (token) {
      if (!config.headers) {
        config.headers = {};
      }
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor for sliding session auto-renewal and error handling
api.interceptors.response.use(
  (response) => {
    // Sliding Session Auto-Renewal: Update token if backend issued a fresh one
    const refreshedToken = response.headers?.['x-refresh-token'];
    if (refreshedToken) {
      localStorage.setItem('adminToken', refreshedToken);
      localStorage.setItem('adminLastActive', Date.now().toString());
    }
    return response;
  },
  (error) => {
    if (error.response && error.response.status === 401) {
      if (
        typeof window !== 'undefined' &&
        window.location.pathname.startsWith('/admin') &&
        !window.location.pathname.includes('/login')
      ) {
        localStorage.removeItem('adminToken');
        localStorage.removeItem('adminLastActive');
        window.location.href = '/admin/login?expired=true';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
