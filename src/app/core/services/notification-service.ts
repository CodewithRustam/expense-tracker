import { Injectable, signal, WritableSignal } from '@angular/core';
import { ApiService } from './api.service';
import { Observable, Subject } from 'rxjs';
import { tap, map } from 'rxjs/operators';
import { AppNotification } from '../models/app-notification';
import { AuthService } from './auth-service';

@Injectable({
  providedIn: 'root'
})
export class NotificationService {

  // Global Refresh Stream
  private refreshSubject = new Subject<void>();
  public refresh$ = this.refreshSubject.asObservable();

  // ✅ Global unread count state using Signal
  public unreadCount: WritableSignal<number> = signal(0);

  constructor(
    private apiService: ApiService,
    private authService: AuthService
  ) {
    this.authService.logout$.subscribe(() => {
      this.unreadCount.set(0);
    });
  }

  // ================================
  // Helper Methods
  // ================================

  private get userId(): string {
    return this.authService.getUserId()!;
  }

  // Trigger a refresh across the app
  public triggerRefresh(): void {
    this.refreshSubject.next();
  }

  private setUnreadCount(count: number): void {
    this.unreadCount.set(count);
  }

  private decreaseUnreadCount(): void {
    this.unreadCount.update(count => count > 0 ? count - 1 : 0);
  }

  // ================================
  // API Methods
  // ================================

  registerPushToken(deviceToken: string, platform?: string): Observable<any> {
    return this.apiService.post<any>(`notifications/device`, { deviceToken, platform });
  }

  unregisterPushToken(deviceToken?: string): Observable<any> {
    const query = deviceToken ? `?deviceToken=${encodeURIComponent(deviceToken)}` : '';
    return this.apiService.delete<any>(`notifications/device${query}`);
  }

  getAll(limit: number = 30): Observable<AppNotification[]> {
    return this.apiService
      .get<any>(`notifications?limit=${limit}`)
      .pipe(
        map(res => {
          return Array.isArray(res) ? res : (res?.data || []);
        }),
        tap((notifications: AppNotification[]) => {
          const unread = notifications.filter(n => !n.isRead).length;
          this.setUnreadCount(unread);
        })
      );
  }

  markAllAsRead(): Observable<any> {
    return this.apiService
      .put<any>(`notifications/read-all`, {})
      .pipe(
        tap(() => {
          this.setUnreadCount(0);
          this.triggerRefresh(); // ✅ Notify listeners
        })
      );
  }

  clearAll(): Observable<any> {
    return this.apiService
      .delete<any>(`notifications`)
      .pipe(
        tap(() => {
          this.setUnreadCount(0);
          this.triggerRefresh(); // ✅ Notify listeners
        })
      );
  }

  deleteNotification(id: number): Observable<any> {
    return this.apiService
      .delete<any>(`notifications/${id}`)
      .pipe(
        tap(() => {
          this.decreaseUnreadCount();
          this.triggerRefresh(); // ✅ Notify listeners
        })
      );
  }
}