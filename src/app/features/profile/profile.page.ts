import { Component, OnInit, OnDestroy, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth-service';
import { ModalController } from '@ionic/angular';
import { GlobalModalComponent } from '../../shared/modals/global-modal/global-modal.component';
import { Toastservice } from '../../core/services/toastservice';
import { GroupService } from '../../core/services/group';
import { ExpenseService } from '../../core/services/expense';
import { SecureTokenService } from '../../core/services/secure-token.service';
import { ScreenService } from '../../core/services/screen.service';
import { NotificationListModal } from '../../shared/modals/notification-list-modal/notification-list-modal.component';
import { PrivacyModalComponent } from '../../shared/modals/privacy-modal/privacy-modal.component';
import { HelpSupportModalComponent } from '../../shared/modals/help-support-modal/help-support-modal.component';
import { Subscription, merge } from 'rxjs';
import { DonutChartOptions, getDonutChartOptions } from '../../core/utils/chart.config';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  standalone: false,
})
export class ProfilePage implements OnInit, OnDestroy {
  public screen = inject(ScreenService);

  user: any = null;
  totalGroups: number = 0;
  totalSpent: number = 0;
  groupsList = signal<any[]>([]);
  playHeaderAnim: boolean = false;
  renderChart = signal<boolean>(false);
  appVersion: string = 'v1.0.1';
  isNewAuthSystem: boolean = false;

  portfolioDonutOptions = computed<DonutChartOptions>(() => {
    const groups = this.groupsList().filter(g => (g.totalAmount || 0) > 0);
    const base = getDonutChartOptions(this.screen.isDark(), 235);
    return {
      ...base,
      series: groups.map(g => Number(g.totalAmount || 0)),
      labels: groups.map(g => g.name || 'Room')
    };
  });

  private refreshSub: Subscription | undefined;

  settings = [
    { id: 'notifications', icon: 'notifications-outline', label: 'Notifications' },
    { id: 'privacy', icon: 'lock-closed-outline', label: 'Privacy' },
    { id: 'help', icon: 'help-circle-outline', label: 'Help & Support' }
  ];

  constructor(
    private router: Router,
    private authService: AuthService,
    private toastService: Toastservice,
    private modalCtrl: ModalController,
    private groupService: GroupService,
    private expenseService: ExpenseService,
    private secureTokenService: SecureTokenService
  ) { }

  ngOnInit() {
    this.isNewAuthSystem = this.secureTokenService.hasToken() || !!localStorage.getItem('et_secure_token');
    this.loadUserProfile();

    this.refreshSub = merge(
      this.groupService.refresh$,
      this.expenseService.refresh$
    ).subscribe(() => {
      this.loadDashboardStats();
    });
  }

  ionViewWillEnter() {
    this.playHeaderAnim = false;
    setTimeout(() => this.playHeaderAnim = true, 10);
    this.loadDashboardStats();
  }

  ionViewDidEnter() {
    setTimeout(() => this.renderChart.set(true), 50);
  }

  ionViewWillLeave() {
    this.renderChart.set(false);
  }

  ngOnDestroy() {
    this.refreshSub?.unsubscribe();
  }

  get avgPerGroup(): number {
    return this.totalGroups > 0 ? this.totalSpent / this.totalGroups : 0;
  }

  loadUserProfile() {
    const token = this.authService.getToken();
    if (token) {
      const decoded = this.authService.decodeToken(token);
      this.user = {
        name: decoded?.unique_name || 'Guest',
        email: decoded?.email || 'No Email',
        avatar: 'https://avataaars.io/?avatarStyle=Circle&topType=ShortHairShortFlat&facialHairType=BeardLight&clotheType=BlazerSweater&clotheColor=Blue03&eyeType=Default&eyebrowType=Default&mouthType=Smile&skinColor=Light'
      };
    }
  }

  loadDashboardStats() {
    this.groupService.getGroups().subscribe({
      next: (res: any) => {
        const data = Array.isArray(res) ? res : res.data;
        const success = Array.isArray(res) ? true : res.success;

        if (success && data) {
          this.groupsList.set(data);
          this.totalGroups = data.length;
          this.totalSpent = data.reduce((sum: number, group: any) => sum + (group.totalAmount || 0), 0);
          this.renderChart.set(true);
        }
      },
      error: (err) => console.error('Failed to load stats', err)
    });
  }

  openGroupExpenses(roomId: number) {
    this.router.navigate(['tabs/expenses'], { queryParams: { roomId } });
  }

  async onSettingClick(item: any) {
    if (item.id === 'notifications' || item.label === 'Notifications') {
      await this.openNotifications();
    } else if (item.id === 'privacy' || item.label === 'Privacy') {
      await this.openPrivacyModal();
    } else if (item.id === 'help' || item.label === 'Help & Support') {
      await this.openHelpSupportModal();
    }
  }

  async openNotifications() {
    const modal = await this.modalCtrl.create({
      component: NotificationListModal,
      mode: 'ios',
      cssClass: 'notification-modal'
    });
    await modal.present();
  }

  async openPrivacyModal() {
    const modal = await this.modalCtrl.create({
      component: PrivacyModalComponent,
      mode: 'ios'
    });
    await modal.present();
  }

  async openHelpSupportModal() {
    const modal = await this.modalCtrl.create({
      component: HelpSupportModalComponent,
      mode: 'ios'
    });
    await modal.present();
  }

  async logout() {
    const exit = await this.showLogoutConfirmationModal();

    if (exit) {
      this.authService.logout();
      this.toastService.error('You have been logged out.');

      this.router.navigate(['/login'], { replaceUrl: true }).then(() => {
        window.location.reload();
      });
    }
  }

  editProfile() {
    console.log('Edit Profile clicked');
  }

  private async showLogoutConfirmationModal(): Promise<boolean> {
    const modal = await this.modalCtrl.create({
      component: GlobalModalComponent,
      backdropDismiss: true,
      cssClass: 'global-modal',
      mode: 'ios',
      componentProps: {
        message: 'Are you sure you want to logout?',
        confirmText: 'Logout',
        cancelText: 'Cancel',
        danger: true
      },
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();
    return data === true;
  }
}
