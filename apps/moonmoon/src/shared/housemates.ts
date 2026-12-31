// Shared between the browser app and the Pages Functions API.

export interface Housemate {
  email: string;
  /** Admins manage this list. They are set in Cloudflare, not on the site. */
  admin: boolean;
}

export interface RemoveHousemateResult {
  housemates: Housemate[];
  /** False if they're off the list but may stay signed in until their session expires. */
  signedOut: boolean;
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const isValidEmail = (email: string) =>
  email.length <= 254 && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email);
