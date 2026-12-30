import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const HAPTICS_STORAGE_KEY = 'splitx_haptics_enabled';

@Injectable({
  providedIn: 'root'
})
export class HapticService {
  private readonly isNative = Capacitor.isNativePlatform();
  public readonly enabled = signal<boolean>(localStorage.getItem(HAPTICS_STORAGE_KEY) !== 'false');

  public setEnabled(value: boolean): void {
    this.enabled.set(value);
    try {
      localStorage.setItem(HAPTICS_STORAGE_KEY, String(value));
    } catch {}
    if (value) {
      void this.softTap();
    }
  }

  public toggle(): void {
    this.setEnabled(!this.enabled());
  }

  private vibrateWeb(pattern: number | number[]): void {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(pattern);
    } catch {}
  }

  public async softTap(): Promise<void> {
    if (!this.enabled()) return;
    if (!this.isNative) {
      this.vibrateWeb(12);
      return;
    }
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
    } catch {}
  }

  public async selection(): Promise<void> {
    if (!this.enabled()) return;
    if (!this.isNative) {
      this.vibrateWeb(10);
      return;
    }
    try {
      await Haptics.selectionStart();
      await Haptics.selectionChanged();
      await Haptics.selectionEnd();
    } catch {
      await this.softTap();
    }
  }

  public async medium(): Promise<void> {
    if (!this.enabled()) return;
    if (!this.isNative) {
      this.vibrateWeb(22);
      return;
    }
    try {
      await Haptics.impact({ style: ImpactStyle.Medium });
    } catch {}
  }

  public async success(): Promise<void> {
    if (!this.enabled()) return;
    if (!this.isNative) {
      this.vibrateWeb([14, 35, 22]);
      return;
    }
    try {
      await Haptics.notification({ type: NotificationType.Success });
    } catch {
      await this.medium();
    }
  }
}
