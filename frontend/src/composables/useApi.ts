import { ref, computed } from 'vue';
import type { User, LeaderboardItem } from '../types';

const API_BASE = '';

const currentUser = ref<User | null>(null);
const isAuthenticated = ref(false);

export function useAuth() {
  const getCurrentUser = computed(() => currentUser.value);
  const getIsAuthenticated = computed(() => isAuthenticated.value);

  async function checkAuth(): Promise<boolean> {
    try {
      const response = await fetch(`${API_BASE}/api/check-auth`, {
        credentials: 'include'
      });
      const data = await response.json();
      
      if (data.authenticated) {
        currentUser.value = data.user;
        isAuthenticated.value = true;
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  async function login(username: string, password: string): Promise<{ success: boolean; message: string }> {
    try {
      const response = await fetch(`${API_BASE}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password })
      });
      
      const data = await response.json();
      
      if (data.success) {
        currentUser.value = data.user;
        isAuthenticated.value = true;
      }
      
      return { success: data.success, message: data.message };
    } catch {
      return { success: false, message: '网络错误' };
    }
  }

  async function register(username: string, password: string): Promise<{ success: boolean; message: string }> {
    try {
      const response = await fetch(`${API_BASE}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      
      const data = await response.json();
      return { success: data.success, message: data.message };
    } catch {
      return { success: false, message: '网络错误' };
    }
  }

  async function logout(): Promise<void> {
    try {
      await fetch(`${API_BASE}/api/logout`, {
        method: 'POST',
        credentials: 'include'
      });
    } finally {
      currentUser.value = null;
      isAuthenticated.value = false;
    }
  }

  return {
    getCurrentUser,
    getIsAuthenticated,
    checkAuth,
    login,
    register,
    logout
  };
}

export function useLeaderboard() {
  const leaderboard = ref<LeaderboardItem[]>([]);
  const loading = ref(false);

  async function fetchLeaderboard(mode: 'timed' | 'challenge' = 'timed'): Promise<void> {
    loading.value = true;
    try {
      const response = await fetch(`${API_BASE}/api/leaderboard?mode=${mode}`);
      const data = await response.json();
      
      if (data.success) {
        leaderboard.value = data.leaderboard;
      }
    } catch {
      leaderboard.value = [];
    } finally {
      loading.value = false;
    }
  }

  return {
    leaderboard,
    loading,
    fetchLeaderboard
  };
}

export function useGameScore() {
  async function submitScore(
    score: number,
    mode: 'timed' | 'challenge',
    maxCombo: number
  ): Promise<{ success: boolean; message: string }> {
    try {
      const response = await fetch(`${API_BASE}/api/submit-score`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ score, mode, max_combo: maxCombo })
      });
      
      const data = await response.json();
      return { success: data.success, message: data.message };
    } catch {
      return { success: false, message: '网络错误' };
    }
  }

  async function fetchUserBestScore(mode: 'timed' | 'challenge' = 'timed'): Promise<{ bestScore: number; bestCombo: number }> {
    try {
      const response = await fetch(`${API_BASE}/api/user-best-score?mode=${mode}`, {
        credentials: 'include'
      });
      
      const data = await response.json();
      
      if (data.success) {
        return {
          bestScore: data.best_score,
          bestCombo: data.best_combo
        };
      }
      
      return { bestScore: 0, bestCombo: 0 };
    } catch {
      return { bestScore: 0, bestCombo: 0 };
    }
  }

  return {
    submitScore,
    fetchUserBestScore
  };
}
