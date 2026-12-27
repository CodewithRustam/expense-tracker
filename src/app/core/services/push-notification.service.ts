import { Injectable, NgZone } from '@angular/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';
import { NavController } from '@ionic/angular';
import { AuthService } from './auth-service';
import { NotificationService } from './notification-service';
import { Toastservice } from './toastservice';

const CURRENT_FCM_TOKEN_KEY = 'current_fcm_token';

@Injectable({
  providedIn: 'root'
})
export class PushNotificationService {
  private initInFlight: Promise<void> | null = null;
  private listenersRegisteredForUserId: string | null = null;

  constructor(
    private authService: AuthService,
    private notificationService: NotificationService,
    private toast: Toastservice,
    private navCtrl: NavController,
    private zone: NgZone
  ) {
    this.authService.logout$.subscribe(() => {
      this.listenersRegisteredForUserId = null;
    });
  }

  public initPush(): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      return Promise.resolve();
    }

    const currentUserId = this.authService.getUserId();
    if (!currentUserId) {
      return Promise.resolve();
    }

    if (this.initInFlight) {
      return this.initInFlight;
    }

    this.initInFlight = this.runInit(currentUserId).finally(() => {
      this.initInFlight = null;
    });
    return this.initInFlight;
  }

  private async runInit(currentUserId: string): Promise<void> {
    try {
      const permStatus = await PushNotifications.checkPermissions();
      let status = permStatus.receive;

      if (status !== 'granted') {
        const result = await PushNotifications.requestPermissions();
        status = result.receive;
      }

      if (status !== 'granted') {
        return;
      }

      if (this.listenersRegisteredForUserId !== currentUserId) {
        await PushNotifications.removeAllListeners();
        this.listenersRegisteredForUserId = currentUserId;

        PushNotifications.addListener('registration', async (token) => {
          const newToken = token?.value?.trim();
          if (!newToken) return;

          await Preferences.set({ key: CURRENT_FCM_TOKEN_KEY, value: newToken });

          const activeUserId = this.authService.getUserId();
          if (!activeUserId) return;

          const userTokenKey = `last_push_token_${activeUserId}`;
          const lastSaved = await Preferences.get({ key: userTokenKey });
          if (lastSaved.value === newToken) {
            return;
          }

          this.notificationService
            .registerPushToken(newToken, Capacitor.getPlatform())
            .subscribe({
              next: async () => {
                await Preferences.set({ key: userTokenKey, value: newToken });
              },
              error: (err) => console.error('Failed to register push token', err)
            });
        });

        PushNotifications.addListener('pushNotificationReceived', async (notification) => {
          this.notificationService.getAll().subscribe();
          const message = notification.body || 'You have a new notification';
          await this.toast.show(message);
        });

        PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
          const rawRoomId = action?.notification?.data?.roomId;
          const roomId = rawRoomId ? Number(rawRoomId) : 0;
          if (roomId > 0 && this.authService.isAuthenticated()) {
            this.zone.run(() => {
              this.navCtrl.navigateForward(['/tabs/expenses'], {
                queryParams: { roomId }
              });
            });
          }
        });

        PushNotifications.addListener('registrationError', (err) => {
          console.error('Push registration error:', err);
        });
      }

      await PushNotifications.register();
    } catch (error) {
      console.error('Error during push init:', error);
    }
  }
}
