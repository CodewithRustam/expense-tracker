import { Injectable } from '@angular/core';
import { HttpHeaders } from '@angular/common/http';
import { ApiService } from './api.service';
import { Observable, catchError, finalize, firstValueFrom, from, map, of, shareReplay, switchMap, Subject, timeout } from 'rxjs';
import { NavController } from '@ionic/angular';
import { Preferences } from '@capacitor/preferences';
import { SecureTokenService } from './secure-token.service';
import { CryptoService } from './crypto.service';
import { DeviceFingerprintService } from './device-fingerprint.service';

export interface ApiResponse {
  success: boolean;
  message: string;
  data?: any;
}

export interface UserProfile {
  id: string;
  userName: string;
  email: string;
  phoneNumber?: string | null;
  emailConfirmed: boolean;
  hasDeviceToken: boolean;
  updatedDate?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private logoutSubject = new Subject<void>();
  public logout$ = this.logoutSubject.asObservable();
  private refreshInFlight$: Observable<boolean> | null = null;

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
  register(userName: string, email: string, password: string, confirmPassword: string): Observable<boolean> {
    const payload = { userName, email, password, confirmPassword };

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

  getProfile(): Observable<ApiResponse> {
    return this.apiService.get<ApiResponse>('account/me');
  }

  updateProfile(userName: string, phoneNumber?: string | null): Observable<ApiResponse> {
    return this.apiService.put<ApiResponse>('account/profile', { userName, phoneNumber }).pipe(
      switchMap(res => {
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
    const token = this.getToken();
    if (!token) return null;

    const decoded = this.decodeToken(token);
    return decoded?.unique_name || decoded?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || decoded?.name || null;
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