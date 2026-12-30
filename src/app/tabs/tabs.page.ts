import { Component, OnInit, ViewEncapsulation, signal, inject, computed } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { filter } from 'rxjs/operators';
import { AuthService } from '../core/services/auth-service';
import { NotificationService } from '../core/services/notification-service';
import { HapticService } from '../core/services/haptic.service';
import { AddGroupModalComponent } from '../shared/modals/add-group-modal/add-group-modal.component';
import { NotificationListModal } from '../shared/modals/notification-list-modal/notification-list-modal.component';

const TAB_INDEX_MAP: Record<string, number> = {
  home: 0,
  charts: 1,
  history: 2,
  profile: 3
};

@Component({
  selector: 'app-tabs',
  templateUrl: './tabs.page.html',
  styleUrls: ['./tabs.page.css'],
  encapsulation: ViewEncapsulation.None,
  standalone: false
})
export class TabsPage implements OnInit {
  private router = inject(Router);
  private authService = inject(AuthService);
  public notificationService = inject(NotificationService);
  private modalCtrl = inject(ModalController);
  private haptics = inject(HapticService);

  public userName = this.authService.displayName;
  public userInitials = this.authService.initials;
  public greetingText = signal<string>('Hello,');
  public isHomeTab = signal<boolean>(true);
  public activeTabIndex = signal<number>(0);
  public gliderTransform = computed(() => `translate3d(${this.activeTabIndex() * 100}%, 0, 0)`);

  ngOnInit() {
    this.updateGreeting();
    this.authService.ensureProfileLoaded();

    this.syncTabFromUrl(this.router.url);
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd))
      .subscribe((e: any) => this.syncTabFromUrl(e.urlAfterRedirects || e.url));

    this.notificationService.getAll().subscribe();
  }

  onTabsWillChange(event: { tab?: string }) {
    const tab = event?.tab;
    if (tab && tab in TAB_INDEX_MAP) {
      if (this.activeTabIndex() !== TAB_INDEX_MAP[tab]) {
        this.activeTabIndex.set(TAB_INDEX_MAP[tab]);
        void this.haptics.selection();
      }
    }
  }

  private syncTabFromUrl(url: string) {
    const clean = url || '';
    this.isHomeTab.set(clean.includes('/tabs/home') || clean === '/tabs' || clean === '/');

    if (clean.includes('/tabs/charts')) {
      this.activeTabIndex.set(1);
    } else if (clean.includes('/tabs/history')) {
      this.activeTabIndex.set(2);
    } else if (clean.includes('/tabs/profile')) {
      this.activeTabIndex.set(3);
    } else {
      this.activeTabIndex.set(0);
    }
  }

  private updateGreeting() {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) this.greetingText.set('Good Morning,');
    else if (hour >= 12 && hour < 17) this.greetingText.set('Good Afternoon,');
    else if (hour >= 17 && hour < 21) this.greetingText.set('Good Evening,');
    else this.greetingText.set('Good Night,');
  }

  async openAddGroupModal() {
    void this.haptics.softTap();
    const modal = await this.modalCtrl.create({
      component: AddGroupModalComponent,
      cssClass: 'dynamic-height-modal'
    });
    await modal.present();
  }

  async openNotifications() {
    void this.haptics.softTap();
    const modal = await this.modalCtrl.create({
      component: NotificationListModal,
      mode: 'ios',
      cssClass: 'notification-modal'
    });
    await modal.present();
  }

  goToProfile() {
    void this.haptics.softTap();
    this.router.navigate(['tabs/profile']);
  }
}
