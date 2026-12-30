import { Component, OnInit, OnDestroy } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { NotificationService } from 'src/app/core/services/notification-service';
import { HapticService } from 'src/app/core/services/haptic.service';
import { Subscription, firstValueFrom } from 'rxjs';
import { finalize } from 'rxjs/operators';

@Component({
  selector: 'app-notification-list',
  templateUrl: './notification-list-modal.component.html',
  standalone: false
})
export class NotificationListModal implements OnInit, OnDestroy {
  notifications: any[] = [];
  loading = true;
  isClearing = false;
  private refreshSub?: Subscription;

  get hasUnread(): boolean {
    return this.notifications && this.notifications.some(n => !n.isRead);
  }

  get unreadCount(): number {
    return this.notifications ? this.notifications.filter(n => !n.isRead).length : 0;
  }

  constructor(
    private modalCtrl: ModalController,
    private notificationService: NotificationService,
    private haptics: HapticService
  ) { }

  ngOnInit() {
    this.loadNotifications();

    this.refreshSub = this.notificationService.refresh$
      .subscribe(() => {
        if (!this.isClearing) {
          this.loadNotifications(true);
        }
      });
  }

  ngOnDestroy() {
    this.refreshSub?.unsubscribe();
  }

  handleRefresh(event: any) {
    this.notificationService.getAll()
      .pipe(finalize(() => event.target.complete()))
      .subscribe({
        next: (res) => {
          this.notifications = res.sort((a: any, b: any) => {
            const dateB = new Date(b.receivedAt || b.sentAt || 0).getTime();
            const dateA = new Date(a.receivedAt || a.sentAt || 0).getTime();
            return dateB - dateA;
          });
          this.loading = false;
        },
        error: () => {
          this.loading = false;
        }
      });
  }

  loadNotifications(isBackground = false) {
    if (!isBackground) this.loading = true;

    this.notificationService.getAll().subscribe({
      next: (res) => {
        this.notifications = res.sort((a: any, b: any) => {
          const dateB = new Date(b.receivedAt || b.sentAt || 0).getTime();
          const dateA = new Date(a.receivedAt || a.sentAt || 0).getTime();
          return dateB - dateA;
        });
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  async clearAll() {
    if (this.isClearing || this.notifications.length === 0) return;

    void this.haptics.medium();
    this.isClearing = true;

    try {
      await firstValueFrom(this.notificationService.clearAll());

      while (this.notifications.length > 0) {
        const first = this.notifications[0];
        first.collapsing = true;
        await new Promise(r => setTimeout(r, 240));
        this.notifications.shift();
      }

      void this.haptics.success();
    } catch (err) {
      console.error('Clear failed', err);
    }

    this.isClearing = false;
  }

  async onSwipeDelete(notif: any, slidingItem: any) {
    void this.haptics.medium();
    await slidingItem.close();
    await new Promise(r => setTimeout(r, 110));

    notif.collapsing = true;
    await new Promise(r => setTimeout(r, 380));

    this.notifications = this.notifications.filter(n => n.id !== notif.id);
    this.notificationService.deleteNotification(notif.id).subscribe();
  }

  trackById(_index: number, item: any) {
    return item.id;
  }

  getCategoryClass(text: string | undefined | null): string {
    const t = text?.toLowerCase() || '';
    if (t.includes('settle') || t.includes('payment') || t.includes('paid') || t.includes('received')) return 'settle-tag';
    if (t.includes('expense') || t.includes('spent') || t.includes('added') || t.includes('updated')) return 'expense-tag';
    return 'alert-tag';
  }

  getCategoryIcon(text: string | undefined | null): string {
    const t = text?.toLowerCase() || '';
    if (t.includes('settle') || t.includes('payment') || t.includes('paid') || t.includes('received')) return 'cash-outline';
    if (t.includes('expense') || t.includes('spent') || t.includes('added') || t.includes('updated')) return 'receipt-outline';
    return 'notifications-outline';
  }

  async markAllAsRead() {
    const unreadList = this.notifications.filter(n => !n.isRead);
    if (unreadList.length === 0) return;

    try {
      await firstValueFrom(this.notificationService.markAllAsRead());
      this.notifications.forEach(n => (n.isRead = true));
      void this.haptics.softTap();
    } catch (err) {
      console.error('Mark all read failed', err);
    }
  }

  cleanBody(body: string) {
    return body ? body.replace(/[?]/g, '₹') : '';
  }

  formatTimestamp(dateString: string) {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '';

    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (date.toDateString() === today.toDateString()) {
      return `Today, ${timeStr}`;
    } else if (date.toDateString() === yesterday.toDateString()) {
      return `Yesterday, ${timeStr}`;
    } else {
      const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
      return `${date.toLocaleDateString([], options)}, ${timeStr}`;
    }
  }

  close() {
    void this.haptics.softTap();
    this.modalCtrl.dismiss();
  }

  onDrag(event: any, notif: any) {
    const ratio = Math.abs(event.detail.ratio || 0);
    const progress = Math.min(ratio, 1);
    notif.swipeColor = `rgba(244, 63, 94, ${progress * 0.25})`;
  }

  resetColor(notif: any) {
    notif.swipeColor = '';
  }
}
