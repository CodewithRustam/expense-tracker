import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, AccountSummary } from '../../core/services/auth-service';
import { ModalController } from '@ionic/angular';
import { GlobalModalComponent } from '../../shared/modals/global-modal/global-modal.component';
import { Toastservice } from '../../core/services/toastservice';
import { GroupService } from '../../core/services/group';
import { ExpenseService } from '../../core/services/expense';
import { SecureTokenService } from '../../core/services/secure-token.service';
import { ScreenService } from '../../core/services/screen.service';
import { HapticService } from '../../core/services/haptic.service';
import { NotificationListModal } from '../../shared/modals/notification-list-modal/notification-list-modal.component';
import { PrivacyModalComponent } from '../../shared/modals/privacy-modal/privacy-modal.component';
import { HelpSupportModalComponent } from '../../shared/modals/help-support-modal/help-support-modal.component';
import { EditProfileModalComponent } from '../../shared/modals/edit-profile-modal/edit-profile-modal.component';
import { ChangePasswordModalComponent } from '../../shared/modals/change-password-modal/change-password-modal.component';
import { Subject, Subscription, merge, of } from 'rxjs';
import { catchError, finalize, takeUntil } from 'rxjs/operators';
import { DonutChartOptions, getDonutChartOptions } from '../../core/utils/chart.config';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProfilePage implements OnInit, OnDestroy {
  private router = inject(Router);
  private authService = inject(AuthService);
  private toastService = inject(Toastservice);
  private modalCtrl = inject(ModalController);
  private groupService = inject(GroupService);
  private expenseService = inject(ExpenseService);
  private secureTokenService = inject(SecureTokenService);
  private cdr = inject(ChangeDetectorRef);
  public screen = inject(ScreenService);
  public haptics = inject(HapticService);

  displayName = this.authService.displayName;
  loginUserName = this.authService.loginUserName;
  userInitials = this.authService.initials;

  summary = signal<AccountSummary | null>(null);
  isLoading = signal<boolean>(true);
  playHeaderAnim = signal<boolean>(false);
  renderChart = signal<boolean>(true);
  appVersion = 'v1.0.1';
  isNewAuthSystem = false;

  profile = computed(() => this.summary()?.profile ?? this.authService.currentUserProfile());
  groupsList = computed(() => this.summary()?.rooms ?? this.groupService.groups());
  totalGroups = computed(() => this.summary()?.totalGroups ?? this.groupsList().length);
  portfolioTotal = computed(() =>
    this.summary()?.portfolioTotal ?? this.groupsList().reduce((sum, g) => sum + (g.totalAmount || 0), 0)
  );
  expensesLoggedCount = computed(() => this.summary()?.expensesLoggedCount ?? 0);
  totalAmountPaid = computed(() => this.summary()?.totalAmountPaid ?? 0);

  portfolioDonutOptions = computed<DonutChartOptions>(() => {
    const groups = this.groupsList().filter(g => (g.totalAmount || 0) > 0);
    const base = getDonutChartOptions(this.screen.isDark(), 235);
    return {
      ...base,
      series: groups.map(g => Number(g.totalAmount || 0)),
      labels: groups.map(g => g.name || 'Room')
    };
  });

  private destroy$ = new Subject<void>();
  private refreshSub: Subscription | undefined;

  ngOnInit() {
    this.isNewAuthSystem = this.secureTokenService.hasToken() || !!localStorage.getItem('et_secure_token');
    this.loadSummary();

    this.refreshSub = merge(
      this.groupService.refresh$,
      this.expenseService.refresh$
    ).pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.loadSummary(true);
      });
  }

  ionViewWillEnter() {
    this.playHeaderAnim.set(false);
    requestAnimationFrame(() => {
      this.playHeaderAnim.set(true);
      this.cdr.markForCheck();
    });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
    this.refreshSub?.unsubscribe();
  }

  handleRefresh(event: any) {
    void this.haptics.softTap();
    this.loadSummary(true, () => event?.target?.complete?.());
  }

  loadSummary(isBackground = false, onComplete?: () => void) {
    if (!isBackground && !this.summary()) {
      this.isLoading.set(true);
    }

    this.authService.getAccountSummary()
      .pipe(
        catchError(() => of(null)),
        finalize(() => {
          this.isLoading.set(false);
          onComplete?.();
          this.cdr.markForCheck();
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (res?.success && res.data) {
          this.summary.set(res.data);
        }
      });
  }

  toggleHaptics() {
    this.haptics.toggle();
  }

  openGroupExpenses(roomId: number) {
    void this.haptics.softTap();
    this.router.navigate(['tabs/expenses'], { queryParams: { roomId } });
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

  async openPrivacyModal() {
    void this.haptics.softTap();
    const modal = await this.modalCtrl.create({
      component: PrivacyModalComponent,
      cssClass: 'dynamic-height-modal sx-tall-sheet'
    });
    await modal.present();
  }

  async openHelpSupportModal() {
    void this.haptics.softTap();
    const modal = await this.modalCtrl.create({
      component: HelpSupportModalComponent,
      cssClass: 'dynamic-height-modal sx-tall-sheet'
    });
    await modal.present();
  }

  async logout() {
    void this.haptics.softTap();
    const exit = await this.showLogoutConfirmationModal();

    if (exit) {
      await this.authService.logout();
      this.toastService.error('You have been logged out.');

      this.router.navigate(['/login'], { replaceUrl: true }).then(() => {
        window.location.reload();
      });
    }
  }

  async editProfile(mode: 'view' | 'edit' = 'edit') {
    void this.haptics.softTap();
    const p = this.profile();
    const firstParts = (p?.firstName || this.displayName() || '').trim();
    const modal = await this.modalCtrl.create({
      component: EditProfileModalComponent,
      componentProps: {
        firstName: firstParts,
        lastName: p?.lastName || '',
        userName: this.loginUserName() || p?.userName || '',
        email: p?.email || this.authService.getUserEmail() || '',
        phoneNumber: p?.phoneNumber || '',
        mode
      },
      cssClass: 'dynamic-height-modal'
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();

    if (data?.updated) {
      this.loadSummary(true);
      this.groupService.triggerRefresh();
    }
  }

  async changePassword() {
    void this.haptics.softTap();
    const modal = await this.modalCtrl.create({
      component: ChangePasswordModalComponent,
      cssClass: 'dynamic-height-modal'
    });

    await modal.present();
  }

  async deleteAccount() {
    void this.haptics.medium();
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
      next: async (res) => {
        if (res?.success) {
          await this.authService.logout(true);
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
      }
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();
    return data === true;
  }
}
