/**
 * Browser API Guards
 *
 * Provides SSR-safe access to browser APIs.
 * Use these utilities instead of directly accessing window, localStorage, etc.
 */

export const isBrowser = typeof window !== 'undefined';

/**
 * SSR-safe localStorage wrapper
 */
export const safeLocalStorage = {
  getItem: (key: string): string | null => {
    if (!isBrowser) return null;
    try {
      return localStorage.getItem(key);
    } catch {
      console.warn(`Failed to read localStorage key: ${key}`);
      return null;
    }
  },

  setItem: (key: string, value: string): void => {
    if (!isBrowser) return;
    try {
      localStorage.setItem(key, value);
    } catch {
      console.warn(`Failed to write localStorage key: ${key}`);
    }
  },

  removeItem: (key: string): void => {
    if (!isBrowser) return;
    try {
      localStorage.removeItem(key);
    } catch {
      console.warn(`Failed to remove localStorage key: ${key}`);
    }
  },

  getJSON: <T>(key: string, fallback: T): T => {
    const value = safeLocalStorage.getItem(key);
    if (!value) return fallback;
    try {
      return JSON.parse(value) as T;
    } catch {
      console.warn(`Failed to parse localStorage JSON for key: ${key}`);
      return fallback;
    }
  },

  setJSON: <T>(key: string, value: T): void => {
    try {
      safeLocalStorage.setItem(key, JSON.stringify(value));
    } catch {
      console.warn(`Failed to stringify value for localStorage key: ${key}`);
    }
  },
};

/**
 * SSR-safe sessionStorage wrapper
 */
export const safeSessionStorage = {
  getItem: (key: string): string | null => {
    if (!isBrowser) return null;
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },

  setItem: (key: string, value: string): void => {
    if (!isBrowser) return;
    try {
      sessionStorage.setItem(key, value);
    } catch {
      console.warn(`Failed to write sessionStorage key: ${key}`);
    }
  },

  removeItem: (key: string): void => {
    if (!isBrowser) return;
    try {
      sessionStorage.removeItem(key);
    } catch {
      // Ignore
    }
  },
};

/**
 * SSR-safe clipboard wrapper
 */
export const safeClipboard = {
  writeText: async (text: string): Promise<boolean> => {
    if (!isBrowser) return false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Clipboard API can reject in insecure contexts, iframes without
        // permission, or when the document isn't focused. Fall through to the
        // legacy execCommand path below.
      }
    }
    return legacyCopyText(text);
  },
};

/**
 * Fallback clipboard copy for environments where the async Clipboard API is
 * unavailable (insecure origins, older browsers, permission-restricted iframes).
 */
function legacyCopyText(text: string): boolean {
  if (!isBrowser || typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    console.warn('Failed to write to clipboard');
    return false;
  }
}

/**
 * SSR-safe window.location access
 */
export const safeLocation = {
  get origin(): string {
    return isBrowser ? window.location.origin : '';
  },

  get pathname(): string {
    return isBrowser ? window.location.pathname : '/';
  },

  get search(): string {
    return isBrowser ? window.location.search : '';
  },

  get hash(): string {
    return isBrowser ? window.location.hash : '';
  },

  get href(): string {
    return isBrowser ? window.location.href : '';
  },

  getSearchParams(): URLSearchParams {
    return new URLSearchParams(this.search);
  },

  /**
   * Navigate to a URL (client-side only)
   */
  navigate(url: string): void {
    if (isBrowser) {
      window.location.href = url;
    }
  },

  /**
   * Replace current URL without adding to history
   */
  replace(url: string): void {
    if (isBrowser) {
      window.location.replace(url);
    }
  },
};

/**
 * SSR-safe window dimensions
 */
export const safeWindow = {
  get innerWidth(): number {
    return isBrowser ? window.innerWidth : 1024;
  },

  get innerHeight(): number {
    return isBrowser ? window.innerHeight : 768;
  },

  get devicePixelRatio(): number {
    return isBrowser ? window.devicePixelRatio : 1;
  },

  /**
   * Add event listener (client-side only)
   */
  addEventListener<K extends keyof WindowEventMap>(
    type: K,
    listener: (this: Window, ev: WindowEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions
  ): void {
    if (isBrowser) {
      window.addEventListener(type, listener, options);
    }
  },

  /**
   * Remove event listener (client-side only)
   */
  removeEventListener<K extends keyof WindowEventMap>(
    type: K,
    listener: (this: Window, ev: WindowEventMap[K]) => void,
    options?: boolean | EventListenerOptions
  ): void {
    if (isBrowser) {
      window.removeEventListener(type, listener, options);
    }
  },

  /**
   * Dispatch custom event (client-side only)
   */
  dispatchEvent(event: Event): boolean {
    if (isBrowser) {
      return window.dispatchEvent(event);
    }
    return false;
  },

  open(url: string, target: string = '_blank', features: string = 'noopener,noreferrer'): Window | null {
    if (!isBrowser) return null;
    try {
      return window.open(url, target, features);
    } catch {
      console.warn(`Failed to open window for URL: ${url}`);
      return null;
    }
  },
};

/**
 * SSR-safe confirm dialog
 */
export function safeConfirm(message: string): boolean {
  if (!isBrowser) return false;
  return window.confirm(message);
}

/**
 * SSR-safe alert dialog
 */
export function safeAlert(message: string): void {
  if (isBrowser) {
    window.alert(message);
  }
}
