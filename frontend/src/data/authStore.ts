import { clearOwnerToken, week3Enabled } from '../services/week3';

const AUTH_STORAGE_KEY = 'kiyaku_auth_session';

export interface AuthSessionState {
  isLoggedIn: boolean;
  email?: string;
  loggedInAt?: string;
}

class AuthStore {
  private state: AuthSessionState;
  private listeners: Set<() => void> = new Set();

  constructor() {
    this.state = this.load();
  }

  private load(): AuthSessionState {
    if (week3Enabled) return { isLoggedIn: false };
    try {
      const raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.isLoggedIn === 'boolean') {
          return parsed;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return { isLoggedIn: true };
  }

  private save() {
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage errors
    }
  }

  public getState(): AuthSessionState {
    return { ...this.state };
  }

  public login(email: string): AuthSessionState {
    this.state = {
      isLoggedIn: true,
      email: email.trim(),
      loggedInAt: new Date().toISOString(),
    };
    this.save();
    this.notify();
    return this.getState();
  }

  public logout(): AuthSessionState {
    clearOwnerToken();
    // Only updates simulated auth session key; business data in localStorage stays intact.
    this.state = {
      isLoggedIn: false,
      email: this.state.email,
    };
    this.save();
    this.notify();
    return this.getState();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }
}

export const authStore = new AuthStore();
