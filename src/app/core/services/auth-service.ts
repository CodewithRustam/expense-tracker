import { Injectable, computed, signal } from '@angular/core';
import { HttpHeaders } from '@angular/common/http';
import { ApiService } from './api.service';
import { Observable, catchError, finalize, firstValueFrom, from, map, of, shareReplay, switchMap, Subject, tap, timeout } from 'rxjs';
import { NavController } from '@ionic/angular';
import { Preferences } from '@capacitor/preferences';
import { SecureTokenService } from './secure-token.service';
import { CryptoService } from './crypto.service';
import { DeviceFingerprintService } from './device-fingerprint.service';
import { Group } from '../models/group.model';

export interface ApiResponse {
  success: boolean;
  message: string;
  data?: any;
}

export interface UserProfile {
  id: string;
  userName: string;
  firstName?: string;
  lastName?: string | null;
  fullName?: string;
  initials?: string;
  email: string;
  phoneNumber?: string | null;
  emailConfirmed: boolean;
  hasDeviceToken: boolean;
  updatedDate?: string | null;
}

export interface AccountSummary {
  profile: UserProfile;
  totalGroups: number;
  activeGroups: number;
  removedGroups: number;
  portfolioTotal: number;
  avgPerGroup: number;
  expensesLoggedCount: number;
  totalAmountPaid: number;
  rooms: Group[];
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private logoutSubject = new Subject<void>();
  public logout$ = this.logoutSubject.asObservable();
  private refreshInFlight$: Observable<boolean> | null = null;
  private profileSignal = signal<UserProfile | null>(null);
  private hydratedForToken: string | null = null;

  public readonly currentUserProfile = this.profileSignal.asReadonly();
  public readonly loginUserName = computed<string>(() => {
    this.secureTokenService.tokenVersion();
    const profile = this.profileSignal();
    if (profile?.userName) return profile.userName;
    const token = this.getToken();
    if (!token) return '';
    const decoded = this.decodeToken(token);
    return decoded?.unique_name || decoded?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || decoded?.name || '';
  });

  public readonly displayName = computed<string>(() => {
    this.secureTokenService.tokenVersion();
    const profile = this.profileSignal();
    if (profile) {
      const fromParts = `${profile.firstName || ''} ${profile.lastName || ''}`.trim();
      const fromProfile = profile.fullName?.trim() || fromParts || profile.userName;
      if (fromProfile) return fromProfile;
    }

    const token = this.getToken();
    if (!token) return 'User';
    const decoded = this.decodeToken(token);
    const fullClaim = decoded?.full_name?.trim();
    if (fullClaim) return fullClaim;

    const given = decoded?.given_name || decoded?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname'] || '';
    const family = decoded?.family_name || decoded?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname'] || '';
    const fromClaims = `${given} ${family}`.trim();
    if (fromClaims) return fromClaims;

    return decoded?.unique_name || decoded?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || decoded?.name || 'User';
  });

  public readonly initials = computed<string>(() => {
    const serverInit = this.profileSignal()?.initials?.trim();
    if (serverInit) return serverInit;
    const name = this.displayName().trim();
    if (!name) return 'U';
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
    return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase();
  });

  constructor(
    private apiService: ApiService,
    private navCtrl: NavController,
    private secureTokenService: SecureTokenService,
    private cryptoService: CryptoService,
    private deviceFingerprintService: DeviceFingerprintService
  ) { }

  login(userName: string, password: string, rememberMe: boolean): Observable<boolean> {
    const payload = { userName, password };

    return this.apiService.post<{
      success: boolean;
      message: string;
      token?: string;
      refreshToken?: string;
      encrypted?: boolean;
    }>(
      'account/login',
      payload
    ).pipe(
      switchMap(res => {
        if (res.success && res.token) {
          return from(this.handleLoginToken(res.token, !!res.encrypted, rememberMe, res.refreshToken));
        }
        return of(false);
      })
    );
  }

  private async handleLoginToken(
    token: string,
    isEncrypted: boolean,
    rememberMe: boolean,
    refreshToken?: string | null
  ): Promise<boolean> {
    let finalToken = token;
    if (isEncrypted) {
      const fingerprint = await this.deviceFingerprintService.getFingerprint();
      finalToken = await this.cryptoService.decrypt(token, fingerprint);
    }
    await this.secureTokenService.storeToken(finalToken, rememberMe, refreshToken);
    return true;
  }

  refreshAccessToken(): Observable<boolean> {
    if (this.refreshInFlight$) {
      return this.refreshInFlight$;
    }

    const refreshToken = this.secureTokenService.getRefreshToken();
    if (!refreshToken) {
      return of(false);
    }

    const rememberMe = this.secureTokenService.isRememberMeEnabled();
    this.refreshInFlight$ = this.apiService.post<{
      success: boolean;
      token?: string;
      refreshToken?: string;
      encrypted?: boolean;
    }>('account/refresh-token', { refreshToken }).pipe(
      switchMap(res => {
        if (res?.success && res?.token) {
          return from(this.handleLoginToken(res.token, !!res.encrypted, rememberMe, res.refreshToken));
        }
        return of(false);
      }),
      catchError(() => of(false)),
      finalize(() => {
        this.refreshInFlight$ = null;
      }),
      shareReplay(1)
    );

    return this.refreshInFlight$;
  }

  // Registration API
  register(
    userName: string,
    email: string,
    password: string,
    confirmPassword: string,
    firstName?: string,
    lastName?: string | null
  ): Observable<boolean> {
    const payload = {
      userName,
      firstName: firstName?.trim() || userName,
      lastName: lastName?.trim() || null,
      email,
      password,
      confirmPassword
    };

    return this.apiService.post<{ success: boolean; message: string }>(
      'account/register',
      payload
    ).pipe(
      map(res => res.success)
    );
  }

  forgotPassword(email: string): Observable<{ success: boolean; message: string; data?: any }> {
    const payload = { Email: email }; // Use correct case to match backend
    console.log('Forgot Password payload:', payload);

    return this.apiService.post<{ success: boolean; message: string; data?: any }>(
      'account/forgot-password',
      payload
    ).pipe(
      catchError(err => {
        console.error('Forgot Password API error:', err);
        const serverMessage = err?.message || err?.error?.message || 'Something went wrong. Please try again later.';
        return of({ success: false, message: serverMessage });
      })
    );
  }
  verifyResetPasswordLink(code: string): Observable<ApiResponse> {
    return this.apiService.post<ApiResponse>('account/reset-token/verify', { code });
  }
  resetPassword(code: string, password: string, confirmPassword: string): Observable<ApiResponse> {
    const payload = { code, password, confirmPassword };

    return this.apiService.post<ApiResponse>(
      'account/reset-password',
      payload
    );
  }

  ensureProfileLoaded(forceRefresh = false): void {
    const token = this.getToken();
    if (!token || this.isTokenExpired()) return;
    if (!forceRefresh && this.hydratedForToken === token && this.profileSignal()) return;

    this.hydratedForToken = token;
    this.getProfile().pipe(catchError(() => of(null))).subscribe();
  }

  getProfile(): Observable<ApiResponse> {
    return this.apiService.get<ApiResponse>('account/me').pipe(
      tap(res => {
        if (res?.success && res?.data) {
          this.setProfileState(res.data);
        }
      })
    );
  }

  getAccountSummary(): Observable<{ success: boolean; data?: AccountSummary; message?: string }> {
    return this.apiService.get<{ success: boolean; data?: AccountSummary; message?: string }>('account/summary').pipe(
      tap(res => {
        if (res?.success && res?.data?.profile) {
          this.setProfileState(res.data.profile);
        }
      })
    );
  }

  updateProfile(firstName: string, lastName?: string | null, phoneNumber?: string | null): Observable<ApiResponse> {
    const payload = {
      firstName: firstName.trim(),
      lastName: lastName?.trim() || null,
      phoneNumber: phoneNumber || null
    };

    return this.apiService.put<ApiResponse>('account/profile', payload).pipe(
      switchMap(res => {
        if (res?.success && res?.data?.profile) {
          this.setProfileState(res.data.profile);
        }
        if (res?.success && res?.data?.token) {
          const rememberMe = this.secureTokenService.isRememberMeEnabled();
          return from(this.handleLoginToken(res.data.token, !!res.data.encrypted, rememberMe)).pipe(
            map(() => res)
          );
        }
        return of(res);
      })
    );
  }

  private setProfileState(profile: UserProfile): void {
    const first = (profile.firstName || '').trim();
    const last = (profile.lastName || '').trim();
    const fullName = profile.fullName?.trim() || `${first} ${last}`.trim() || profile.userName;
    this.profileSignal.set({
      ...profile,
      firstName: first || profile.userName,
      lastName: last || null,
      fullName
    });
    this.hydratedForToken = this.getToken();
  }

  changePassword(currentPassword: string, newPassword: string, confirmPassword: string): Observable<ApiResponse> {
    return this.apiService.post<ApiResponse>('account/change-password', {
      currentPassword,
      newPassword,
      confirmPassword
    });
  }

  deleteAccount(password?: string): Observable<ApiResponse> {
    const options = password ? { body: { password } } : undefined;
    return this.apiService.delete<ApiResponse>('account', options);
  }

  submitSupportFeedback(category: string, message: string, appVersion?: string): Observable<ApiResponse> {
    return this.apiService.post<ApiResponse>('account/support-feedback', {
      category,
      message,
      appVersion
    });
  }
  // Logout
  async logout(skipRemoteUnregister: boolean = false): Promise<void> {
    const userId = this.getUserId();
    const bearer = this.getToken();

    if (!skipRemoteUnregister && bearer) {
      try {
        const stored = await Preferences.get({ key: 'current_fcm_token' });
        const deviceToken = stored.value?.trim();
        if (deviceToken) {
          const headers = new HttpHeaders({ Authorization: `Bearer ${bearer}` });
          await firstValueFrom(
            this.apiService
              .delete<any>(`notifications/device?deviceToken=${encodeURIComponent(deviceToken)}`, { headers })
              .pipe(
                timeout(1200),
                catchError(() => of(null))
              )
          );
        }
      } catch {}
    }

    if (userId) {
      try {
        await Preferences.remove({ key: `last_push_token_${userId}` });
      } catch {}
    }

    this.secureTokenService.clearToken();
    this.profileSignal.set(null);
    this.hydratedForToken = null;
    localStorage.removeItem('rememberedUser');
    this.logoutSubject.next();
  }

  isAuthenticated(): boolean {
    const token = this.getToken();
    return !!token && !this.isTokenExpired();
  }

  // Get JWT token (from secure in-memory storage)
  getToken(): string | null {
    return this.secureTokenService.getToken();
  }

  getUserId(): string | null {
    const token = this.getToken();
    if (!token) return null;

    const decoded = this.decodeToken(token);
    return decoded?.nameid || null;
  }

  getUserName(): string | null {
    if (!this.getToken()) return null;
    return this.displayName();
  }

  getUserEmail(): string | null {
    const token = this.getToken();
    if (!token) return null;

    const decoded = this.decodeToken(token);
    return decoded?.email || decoded?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'] || null;
  }

  // Decode JWT token to get payload
  public decodeToken(token: string): any {
    try {
      const payload = token.split('.')[1];
      return JSON.parse(atob(payload));
    } catch (e) {
      console.error('Error decoding token:', e);
      return null;
    }
  }

  // Check if token is expired
  isTokenExpired(): boolean {
    const token = this.getToken();
    if (!token) {
      return true; // No token means expired/invalid
    }

    const decoded = this.decodeToken(token);
    if (!decoded || !decoded.exp) {
      return true;
    }

    const expirationDate = decoded.exp * 1000;
    const currentTime = Date.now();
    return expirationDate < currentTime;
  }

  // Clear token and redirect to login page
  clearTokenAndRedirect(): void {
    this.secureTokenService.clearToken();
    this.profileSignal.set(null);
    this.hydratedForToken = null;
    localStorage.removeItem('rememberedUser');
    this.logoutSubject.next();

    // Prevent redirect and reload loops if the user is already on a public/auth screen
    const currentPath = window.location.pathname;
    if (currentPath.includes('/login') || currentPath.includes('/join-room') || currentPath.includes('/registration')) {
      return;
    }

    this.navCtrl.navigateRoot('/login').then(() => {
      window.location.reload();
    });
  }
}