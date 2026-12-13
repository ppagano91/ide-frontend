export type AuthUser = {
  subject: string;
  issuer: string;
  displayName: string | null;
  permissions: readonly string[];
  expiresAt: string | null;
};

export type SessionSnapshot =
  | { authenticated: false }
  | {
      authenticated: true;
      subject: string;
      issuer: string;
      permissions: readonly string[];
      csrfToken: string;
      expiresAt: string | null;
      displayName: string | null;
    };

export type CurrentUser = {
  subject: string;
  issuer: string;
  displayName: string | null;
  permissions: readonly string[];
};
