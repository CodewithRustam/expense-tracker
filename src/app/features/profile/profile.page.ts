import { Component, OnInit, OnDestroy, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth-service';
import { AlertController, ModalController } from '@ionic/angular';
import { GlobalModalComponent } from '../../shared/modals/global-modal/global-modal.component';
import { Toastservice } from '../../core/services/toastservice';
import { GroupService } from '../../core/services/group';
import { ExpenseService } from '../../core/services/expense';
import { SecureTokenService } from '../../core/services/secure-token.service';
import { ScreenService } from '../../core/services/screen.service';
import { NotificationListModal } from '../../shared/modals/notification-list-modal/notification-list-modal.component';
import { PrivacyModalComponent } from '../../shared/modals/privacy-modal/privacy-modal.component';
import { HelpSupportModalComponent } from '../../shared/modals/help-support-modal/help-support-modal.component';
import { Subscription, forkJoin, merge, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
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

  settings: Array<{ id: string; icon: string; label: string; danger?: boolean }> = [
    { id: 'notifications', icon: 'notifications-outline', label: 'Notifications' },
    { id: 'change-password', icon: 'key-outline', label: 'Change Password' },
    { id: 'privacy', icon: 'lock-closed-outline', label: 'Privacy' },
    { id: 'help', icon: 'help-circle-outline', label: 'Help & Support' },
    { id: 'delete-account', icon: 'trash-outline', label: 'Delete Account', danger: true }
  ];

  constructor(
    private router: Router,
    private authService: AuthService,
    private toastService: Toastservice,
    private modalCtrl: ModalController,
    private alertCtrl: AlertController,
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

  handleRefresh(event: any) {
    forkJoin({
      profile: this.authService.getProfile().pipe(catchError(() => of(null))),
      groups: this.groupService.refreshGroups().pipe(catchError(() => of(null)))
    })
      .pipe(finalize(() => event.target.complete()))
      .subscribe(({ profile, groups }) => {
        if (profile?.success && profile?.data) {
          this.user = {
            ...(this.user || {}),
            name: profile.data.userName || this.user?.name || 'Guest',
            email: profile.data.email || this.user?.email || 'No Email',
            phoneNumber: profile.data.phoneNumber || ''
          };
        }

        const data = Array.isArray(groups) ? groups : groups?.data;
        const success = Array.isArray(groups) ? true : groups?.success;
        if (success && data) {
          this.groupsList.set(data);
          this.totalGroups = data.length;
          this.totalSpent = data.reduce((sum: number, group: any) => sum + (group.totalAmount || 0), 0);
          this.renderChart.set(true);
        }
      });
  }

  get avgPerGroup(): number {
    return this.totalGroups > 0 ? this.totalSpent / this.totalGroups : 0;
  }

  loadUserProfile() {
    const defaultAvatar = 'https://avataaars.io/?avatarStyle=Circle&topType=ShortHairShortFlat&facialHairType=BeardLight&clotheType=BlazerSweater&clotheColor=Blue03&eyeType=Default&eyebrowType=Default&mouthType=Smile&skinColor=Light';
    const token = this.authService.getToken();
    if (token) {
      const decoded = this.authService.decodeToken(token);
      this.user = {
        name: decoded?.unique_name || this.authService.getUserName() || 'Guest',
        email: decoded?.email || this.authService.getUserEmail() || 'No Email',
        phoneNumber: '',
        avatar: defaultAvatar
      };
    }

    this.authService.getProfile().subscribe({
      next: (res) => {
        if (res?.success && res?.data) {
          this.user = {
            ...(this.user || {}),
            name: res.data.userName || this.user?.name || 'Guest',
            email: res.data.email || this.user?.email || 'No Email',
            phoneNumber: res.data.phoneNumber || '',
            avatar: defaultAvatar
          };
        }
      }
    });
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
    } else if (item.id === 'change-password') {
      await this.changePassword();
    } else if (item.id === 'privacy' || item.label === 'Privacy') {
      await this.openPrivacyModal();
    } else if (item.id === 'help' || item.label === 'Help & Support') {
      await this.openHelpSupportModal();
    } else if (item.id === 'delete-account') {
      await this.deleteAccount();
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

  async editProfile() {
    const alert = await this.alertCtrl.create({
      header: 'Edit Profile',
      inputs: [
        {
          name: 'userName',
          type: 'text',
          placeholder: 'Username',
          value: this.user?.name || ''
        },
        {
          name: 'phoneNumber',
          type: 'tel',
          placeholder: 'Phone number (optional)',
          value: this.user?.phoneNumber || ''
        }
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Save',
          handler: (data) => {
            const userName = (data?.userName || '').trim();
            const phoneNumber = (data?.phoneNumber || '').trim();
            if (userName.length < 2) {
              this.toastService.error('Username must be at least 2 characters.');
              return false;
            }
            this.authService.updateProfile(userName, phoneNumber || null).subscribe({
              next: (res) => {
                if (res?.success) {
                  this.user = {
                    ...(this.user || {}),
                    name: res.data?.profile?.userName || userName,
                    phoneNumber: res.data?.profile?.phoneNumber || ''
                  };
                  this.groupService.loadGroups();
                  this.toastService.success(res.message || 'Profile updated successfully.');
                } else {
                  this.toastService.error(res?.message || 'Could not update profile.');
                }
              },
              error: (err) => this.toastService.error(err?.message || 'Could not update profile.')
            });
            return true;
          }
        }
      ]
    });
    await alert.present();
  }

  async changePassword() {
    const alert = await this.alertCtrl.create({
      header: 'Change Password',
      inputs: [
        { name: 'currentPassword', type: 'password', placeholder: 'Current password' },
        { name: 'newPassword', type: 'password', placeholder: 'New password (min 6 chars)' },
        { name: 'confirmPassword', type: 'password', placeholder: 'Confirm new password' }
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Update',
          handler: (data) => {
            const currentPassword = data?.currentPassword || '';
            const newPassword = data?.newPassword || '';
            const confirmPassword = data?.confirmPassword || '';
            if (!currentPassword || newPassword.length < 6) {
              this.toastService.error('Password must be at least 6 characters.');
              return false;
            }
            if (newPassword !== confirmPassword) {
              this.toastService.error('New passwords do not match.');
              return false;
            }
            this.authService.changePassword(currentPassword, newPassword, confirmPassword).subscribe({
              next: (res) => {
                if (res?.success) {
                  this.toastService.success(res.message || 'Password changed successfully.');
                } else {
                  this.toastService.error(res?.message || 'Password change failed.');
                }
              },
              error: (err) => this.toastService.error(err?.message || 'Password change failed.')
            });
            return true;
          }
        }
      ]
    });
    await alert.present();
  }

  async deleteAccount() {
    const modal = await this.modalCtrl.create({
      component: GlobalModalComponent,
      backdropDismiss: true,
      cssClass: 'global-modal',
      mode: 'ios',
      componentProps: {
        message: 'Permanently delete your account? Shared financial records remain preserved while your personal profile is anonymized.',
        confirmText: 'Delete Account',
        cancelText: 'Cancel',
        danger: true
      }
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();
    if (data !== true) return;

    this.authService.deleteAccount().subscribe({
      next: (res) => {
        if (res?.success) {
          this.authService.logout();
          this.toastService.success('Your account has been deleted.');
          this.router.navigate(['/login'], { replaceUrl: true }).then(() => window.location.reload());
        } else {
          this.toastService.error(res?.message || 'Could not delete account.');
        }
      },
      error: (err) => this.toastService.error(err?.message || 'Could not delete account.')
    });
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
