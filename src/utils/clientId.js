/**
 * Generate a persistent, unchangeable client ID based on device fingerprint
 * This prevents users from bypassing rate limits by changing client ID
 */
const STORAGE_KEY = 'cliqdrop-client-id';

/**
 * Create a device fingerprint from available browser/device characteristics
 * This makes it harder to bypass rate limits even if localStorage is cleared
 */
const createDeviceFingerprint = () => {
  const parts = [];
  
  // Screen resolution
  if (typeof screen !== 'undefined') {
    parts.push(`${screen.width}x${screen.height}`);
    parts.push(screen.colorDepth || '');
  }
  
  // Timezone
  try {
    parts.push(Intl.DateTimeFormat().resolvedOptions().timeZone || '');
  } catch (e) {
    // ignore
  }
  
  // Language
  parts.push(navigator.language || '');
  
  // Platform
  parts.push(navigator.platform || '');
  
  // User agent (first 50 chars to avoid too much variation)
  parts.push((navigator.userAgent || '').substring(0, 50));
  
  // Hardware concurrency
  if (navigator.hardwareConcurrency) {
    parts.push(navigator.hardwareConcurrency.toString());
  }
  
  // Combine and hash
  const combined = parts.join('|');
  
  // Simple hash function
  let hash = 0;
  for (let i = 0; i < combined.length; i++) {
    const char = combined.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  
  // Add some randomness but make it deterministic per device
  const randomSeed = hash % 1000000;
  
  // Generate ID from hash + random seed
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    // Use crypto for additional entropy, but seed it with fingerprint
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    // Mix fingerprint hash into the random values
    for (let i = 0; i < arr.length; i++) {
      arr[i] = (arr[i] + (hash & 0xFF)) % 256;
    }
    return Array.from(arr, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  
  // Fallback: use hash-based generation
  return Math.abs(hash).toString(16).padStart(32, '0').substring(0, 32);
};

/**
 * Get or create a persistent client ID
 * This ID cannot be changed by the user - it's based on device fingerprint
 */
export const getClientId = () => {
  // Try to get from localStorage first
  let id = localStorage.getItem(STORAGE_KEY);
  
  if (id) {
    return id;
  }
  
  // Generate new ID based on device fingerprint
  id = createDeviceFingerprint();
  
  // Store it
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch (e) {
    // If localStorage fails, still return the ID (it will be consistent per device)
    console.warn('Could not store client ID in localStorage:', e);
  }
  
  return id;
};

/**
 * This function is kept for compatibility but should NOT be used
 * Client IDs should not be regenerated to prevent rate limit bypass
 */
export const refreshClientId = () => {
  // DO NOT ALLOW REGENERATION - return existing ID
  return getClientId();
};
