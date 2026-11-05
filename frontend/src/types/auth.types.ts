// ---- API Response Types (matching backend envelope) ----

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  meta?: {
    pagination?: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  };
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

// ---- Auth Types ----

export interface User {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  /** Account country (ISO 3166-1 alpha-2) chosen at sign-up. */
  countryCode?: string | null;
  avatarUrl?: string;
  roleName: RoleName;
  accountStatus: string;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
  lastLoginAt?: string;
  createdAt?: string;
  vendorProfile?: VendorProfile | null;
}

export type RoleName = 'SUPER_ADMIN' | 'ADMIN' | 'CONTROL_ADMIN' | 'LOGISTICS_COUNTRY_ADMIN' | 'VENDOR' | 'CUSTOMER' | 'DELIVERY';

export interface VendorProfile {
  id: number;
  vendorType: 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE';
  businessName: string;
  whatAreYouSelling: string;
  isVerified: boolean;
  logoUrl?: string;
  coverImageUrl?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface RegisterInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  countryCode?: string;
  roleName: 'CUSTOMER' | 'VENDOR' | 'DELIVERY';
  vendorType?: 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE';
  businessName?: string;
  whatAreYouSelling?: string;
  /** Bot-protection token when an administrator has enabled a challenge. */
  captchaToken?: string;
}

export interface LoginInput {
  email: string;
  password: string;
  /** Bot-protection token when an administrator has enabled a challenge. */
  captchaToken?: string;
  /**
   * Which distinct login portal the credentials were submitted through.
   * The backend validates it against the DATABASE role and rejects
   * wrong-portal sign-ins (403 PORTAL_ROLE_MISMATCH) before issuing any
   * session — it is a doorway label, never a trusted role claim.
   */
  portal?: 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'SUPER_ADMIN' | 'CONTROL_ADMIN' | 'LOGISTICS_COUNTRY_ADMIN' | 'DELIVERY';
}
