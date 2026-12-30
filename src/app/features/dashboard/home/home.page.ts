import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  signal,
  computed,
  effect,
  inject,
  untracked
} from '@angular/core';
import { Router } from '@angular/router';
import { ModalController, Platform } from '@ionic/angular';
import { AddExpenseModalComponent } from '../../../add-expense/add-expense.component';
import { Group } from '../../../core/models/group.model';
import { GroupService } from '../../../core/services/group';
import { AuthService } from '../../../core/services/auth-service';
import { NotificationService } from '../../../core/services/notification-service';
import { AddGroupModalComponent } from '../../../shared/modals/add-group-modal/add-group-modal.component';
import { NotificationListModal } from '../../../shared/modals/notification-list-modal/notification-list-modal.component';
import { AppComponent } from '../../../app.component';
import { ExpenseService } from '../../../core/services/expense';
import { ScreenService } from '../../../core/services/screen.service';
import { Toastservice } from '../../../core/services/toastservice';
import { HapticService } from '../../../core/services/haptic.service';
import { DashboardAnalytics, DashboardRange } from '../../../core/models/Expense/DashboardAnalytics';
import { PortfolioOverview } from '../../../core/models/Expense/PortfolioOverview';
import { AiInsight } from '../../../core/models/Expense/AiModels';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { catchError, finalize, switchMap, takeUntil } from 'rxjs/operators';
import {
  ChartOptions,
  DonutChartOptions,
  HorizontalBarChartOptions,
  getDashboardMemberBarOptions,
  getDashboardTrendChartOptions,
  getDonutChartOptions
} from '../../../core/utils/chart.config';

@Component({
  selector: 'app-groups',
  templateUrl: './home.page.html',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomePage implements OnInit, OnDestroy {
  private router = inject(Router);
  private modalCtrl = inject(ModalController);
  public groupService = inject(GroupService);
  private expenseService = inject(ExpenseService);
  private authService = inject(AuthService);
  public notificationService = inject(NotificationService);
  private appComponent = inject(AppComponent);
  private platform = inject(Platform);
  private cdr = inject(ChangeDetectorRef);
  public screen = inject(ScreenService);
  private toastService = inject(Toastservice);
  private haptics = inject(HapticService);

  // Header & User State
  public userName = this.authService.displayName;
  public userInitials = this.authService.initials;
  public portfolio = signal<PortfolioOverview | null>(null);
  public greetingText = computed(() => this.portfolio()?.greetingText || this.getGreetingFallback());
  public pendingInvitations = signal<any[]>([]);
  public selectedRoomId = signal<number | null>(null);

  public activeGroups = computed(() =>
    this.groupService.groups().filter(g => !this.groupService.isRoomDisabled(g))
  );

  public selectedGroup = computed<Group | null>(() => {
    const groups = this.groupService.groups();
    if (groups.length === 0) return null;
    const roomId = this.selectedRoomId();
    if (roomId !== null) {
      const exact = groups.find(g => g.roomId === roomId);
      if (exact) return exact;
    }
    return this.groupService.getPreferredGroup(groups) ?? groups[0];
  });

  public playHeaderAnim = signal<boolean>(false);
  public showFeatureBanner = signal<boolean>(localStorage.getItem('splitx_single_room_split_tip_dismissed') !== 'true');

  // Timeframe & Chart Mode Switch State
  public readonly rangeOptions: { value: DashboardRange; label: string; fullLabel: string }[] = [
    { value: '6m', label: '6M', fullLabel: '6 Months' },
    { value: '9m', label: '9M', fullLabel: '9 Months' },
    { value: '1y', label: '1Y', fullLabel: '1 Year' }
  ];
  public selectedRange = signal<DashboardRange>('6m');
  public selectedRangeIndex = computed(() =>
    Math.max(0, this.rangeOptions.findIndex(r => r.value === this.selectedRange()))
  );
  public chartModeOverride = signal<'auto' | 'area' | 'bar'>('auto');
  public effectiveChartMode = computed<'area' | 'bar'>(() => {
    const ov = this.chartModeOverride();
    return ov !== 'auto' ? ov : 'area';
  });
  public chartModeIndex = computed(() => (this.effectiveChartMode() === 'area' ? 0 : 1));

  // Dashboard Analytics State
  public analytics = signal<DashboardAnalytics | null>(null);
  public isAnalyticsLoading = signal<boolean>(false);
  public aiInsight = signal<AiInsight | null>(null);
  public isAiInsightLoading = signal<boolean>(false);
  public isInsightModalOpen = signal<boolean>(false);
  public hasInitiallyLoaded = signal<boolean>(false);
  public renderChart = signal<boolean>(true);

  public totalBalance = computed(() => {
    const serverVol = this.portfolio()?.totalManagedVolume;
    if (typeof serverVol === 'number') return serverVol;
    return this.groupService.groups().reduce((sum, group) => sum + (group.totalAmount || 0), 0);
  });

  public firstGroupName = computed(() => {
    const groups = this.groupService.groups();
    return groups.length > 0 ? groups[0].name : 'your main group';
  });

  public hasChartData = computed(() => {
    const data = this.analytics();
    return !!data && data.trend.some(pt => pt.total > 0);
  });

  public hasCategoryData = computed(() => {
    const data = this.analytics();
    return !!data && data.categories.some(c => c.totalAmount > 0);
  });

  public hasMemberData = computed(() => {
    const data = this.analytics();
    return !!data && data.members.some(m => m.totalPaid > 0 || m.fairShare > 0);
  });

  public isPageLoaded = computed(() => {
    if (this.hasInitiallyLoaded()) return true;
    const groupsLoaded = !this.groupService.isLoading();
    if (!groupsLoaded) return false;
    const hasGroups = this.groupService.groups().length > 0;
    if (!hasGroups) return true;
    return this.analytics() !== null;
  });

  // Reactive Primary Trend Chart Options
  public trendChartOptions = computed<ChartOptions>(() => {
    const data = this.analytics();
    const range = this.selectedRange();
    const chartMode = this.effectiveChartMode();
    const isDark = this.screen.isDark();
    const isCompact = this.screen.isMobile();
    const height = this.screen.isDesktop()
      ? 290
      : this.screen.isTabletOrUp()
      ? 260
      : this.screen.isSmallPhone()
      ? 165
      : 185;

    return getDashboardTrendChartOptions({
      range,
      chartMode,
      isDark,
      height,
      isCompact,
      points: data?.trend ?? []
    });
  });

  public categoryDonutOptions = computed<DonutChartOptions>(() => {
    const data = this.analytics();
    const isDark = this.screen.isDark();
    const height = this.screen.isDesktop() ? 265 : 240;
    const base = getDonutChartOptions(isDark, height);
    const categories = data?.categories ?? [];

    return {
      ...base,
      series: categories.map(c => c.totalAmount),
      labels: categories.map(c => c.categoryName)
    };
  });

  public memberBarOptions = computed<HorizontalBarChartOptions>(() => {
    const data = this.analytics();
    const isDark = this.screen.isDark();
    const members = data?.members ?? [];

    return getDashboardMemberBarOptions(
      isDark,
      members.map(m => m.memberName),
      members.map(m => m.totalPaid),
      members.map(m => m.fairShare),
      235
    );
  });

  public absPercentageChange = computed(() => {
    const pct = this.analytics()?.percentageChange;
    return pct === null || pct === undefined ? null : Math.abs(pct);
  });

  public absNetPortfolio = computed(() => {
    const net = this.portfolio()?.yourNetBalance ?? 0;
    return Math.abs(net);
  });

  public topCategory = computed(() => {
    const cats = this.analytics()?.categories;
    return cats && cats.length > 0 ? cats[0] : null;
  });

  private destroy$ = new Subject<void>();
  private analyticsTrigger$ = new Subject<{ roomId: number; range: DashboardRange }>();
  private insightTrigger$ = new Subject<{ roomId: number; range: DashboardRange; refresh: boolean }>();
  private refreshSubscription: Subscription | undefined;
  private isInitialized = false;
  private isPullRefreshing = false;
  private lastFetchedRoomId: number | null = null;

  constructor() {
    effect(() => {
      const groups = this.groupService.groups();
      if (groups.length === 0) return;

      const currentId = untracked(() => this.selectedRoomId());
      const range = untracked(() => this.selectedRange());
      const matching = currentId !== null ? groups.find(g => g.roomId === currentId) : undefined;
      const preferred = this.groupService.getPreferredGroup(groups);
      const targetRoomId = matching ? matching.roomId : (preferred?.roomId ?? groups[0].roomId);

      untracked(() => {
        if (this.selectedRoomId() !== targetRoomId) {
          this.selectedRoomId.set(targetRoomId);
        }
        if (
          this.isInitialized &&
          !this.isPullRefreshing &&
          (this.lastFetchedRoomId !== targetRoomId || this.analytics() === null)
        ) {
          this.triggerAnalyticsFetch(targetRoomId, range);
        }
      });
    });
  }

  ngOnInit() {
    this.authService.ensureProfileLoaded();
    this.setupAnalyticsStream();
    this.setupInsightsStream();
    this.isInitialized = true;

    if (this.platform.is('capacitor')) {
      this.appComponent.initPush();
    }

    this.refreshSubscription = new Subscription();

    this.refreshSubscription.add(
      this.expenseService.refresh$
        .pipe(takeUntil(this.destroy$))
        .subscribe(() => {
          this.groupService.loadGroups();
          this.loadPortfolioOverview();
          this.notificationService.getAll().subscribe();
          this.loadPendingInvitations();
          const rid = this.selectedRoomId();
          if (rid) {
            this.triggerAnalyticsFetch(rid, this.selectedRange());
          }
        })
    );

    this.refreshSubscription.add(
      this.groupService.refresh$
        .pipe(takeUntil(this.destroy$))
        .subscribe(() => {
          this.loadPortfolioOverview();
          this.notificationService.getAll().subscribe();
          this.loadPendingInvitations();
          const rid = this.selectedRoomId();
          if (rid) {
            this.triggerAnalyticsFetch(rid, this.selectedRange());
          }
        })
    );

    if (this.groupService.groups().length === 0) {
      this.groupService.loadGroups();
    } else {
      const targetRoomId = this.selectedRoomId() ?? this.groupService.getPreferredGroup(this.groupService.groups())?.roomId ?? null;
      if (targetRoomId && this.lastFetchedRoomId !== targetRoomId) {
        this.selectedRoomId.set(targetRoomId);
        this.triggerAnalyticsFetch(targetRoomId, this.selectedRange());
      }
    }
    this.loadPortfolioOverview();
    this.notificationService.getAll().subscribe();
    this.loadPendingInvitations();
  }

  private getGreetingFallback(): string {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'Good Morning,';
    if (hour >= 12 && hour < 17) return 'Good Afternoon,';
    if (hour >= 17 && hour < 21) return 'Good Evening,';
    return 'Good Night,';
  }

  private loadPortfolioOverview() {
    this.expenseService.getPortfolioOverview()
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((res) => {
        if (res?.success && res.data) {
          this.portfolio.set(res.data);
          this.cdr.markForCheck();
        }
      });
  }

  private loadPendingInvitations() {
    this.groupService.getPendingInvitations()
      .pipe(catchError(() => of(null)), takeUntil(this.destroy$))
      .subscribe((res: any) => {
        if (res?.success && Array.isArray(res?.data)) {
          this.pendingInvitations.set(res.data);
        }
      });
  }

  async handleRefresh(event: any) {
    if (this.isPullRefreshing) {
      event?.target?.complete?.();
      return;
    }

    this.isPullRefreshing = true;
    void this.haptics.softTap();

    const roomId = this.selectedRoomId();
    if (roomId) {
      this.lastFetchedRoomId = roomId;
    }

    const calls: Record<string, any> = {
      profile: this.authService.getProfile().pipe(catchError(() => of(null))),
      portfolio: this.expenseService.getPortfolioOverview().pipe(catchError(() => of(null))),
      groups: this.groupService.refreshGroups(false).pipe(catchError(() => of(null))),
      notifications: this.notificationService.getAll().pipe(catchError(() => of([]))),
      invites: this.groupService.getPendingInvitations().pipe(catchError(() => of(null)))
    };

    if (roomId) {
      calls['analytics'] = this.expenseService.getDashboardAnalytics(roomId, this.selectedRange()).pipe(
        catchError(() => of(null))
      );
      calls['insights'] = this.expenseService.getAiInsights(roomId, this.selectedRange(), false).pipe(
        catchError(() => of(null))
      );
    }

    forkJoin(calls)
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => {
          this.isPullRefreshing = false;
          event?.target?.complete?.();
          this.cdr.markForCheck();
        })
      )
      .subscribe((res: any) => {
        if (res?.portfolio?.success && res.portfolio.data) {
          this.portfolio.set(res.portfolio.data);
        }
        if (res?.invites?.success && Array.isArray(res.invites.data)) {
          this.pendingInvitations.set(res.invites.data);
        }
        if (res?.analytics?.success && res.analytics.data) {
          this.analytics.set(res.analytics.data);
          this.hasInitiallyLoaded.set(true);
          this.isAnalyticsLoading.set(false);
        }
        if (res?.insights?.success && res.insights.data) {
          this.aiInsight.set(res.insights.data);
        }
      });
  }

  acceptPendingInvite(invite: any) {
    if (!invite?.token) return;
    void this.haptics.softTap();
    this.groupService.acceptInvitation(invite.token).subscribe({
      next: (res) => {
        if (res?.success) {
          this.pendingInvitations.update(list => list.filter(i => i.id !== invite.id));
          this.toastService.success(res.message || `Joined ${invite.roomName}!`);
          const targetRoomId = res.data || invite.roomId;
          if (targetRoomId) {
            this.selectedRoomId.set(targetRoomId);
          }
        } else {
          this.toastService.error(res?.message || 'Failed to accept invitation.');
        }
      },
      error: (err) => this.toastService.error(err?.error?.message || err?.message || 'Failed to accept invitation.')
    });
  }

  private setupAnalyticsStream() {
    this.analyticsTrigger$
      .pipe(
        switchMap(({ roomId, range }) => {
          this.isAnalyticsLoading.set(true);
          this.cdr.markForCheck();
          return this.expenseService.getDashboardAnalytics(roomId, range).pipe(
            catchError(() => of(null))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (res && res.success && res.data) {
          this.analytics.set(res.data);
          this.hasInitiallyLoaded.set(true);
          this.isAnalyticsLoading.set(false);
          this.cdr.markForCheck();
        } else {
          this.hasInitiallyLoaded.set(true);
          this.isAnalyticsLoading.set(false);
          this.cdr.markForCheck();
        }
      });
  }

  private setupInsightsStream() {
    this.insightTrigger$
      .pipe(
        switchMap(({ roomId, range, refresh }) => {
          this.isAiInsightLoading.set(true);
          this.cdr.markForCheck();
          return this.expenseService.getAiInsights(roomId, range, refresh).pipe(
            catchError(() => of(null))
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (res && res.success && res.data) {
          this.aiInsight.set(res.data);
        }
        this.isAiInsightLoading.set(false);
        this.cdr.markForCheck();
      });
  }

  public refreshAiInsights() {
    const roomId = this.selectedGroup()?.roomId;
    if (!roomId || this.isAiInsightLoading()) return;
    void this.haptics.softTap();
    this.insightTrigger$.next({ roomId, range: this.selectedRange(), refresh: true });
  }

  public openInsightModal() {
    void this.haptics.softTap();
    this.isInsightModalOpen.set(true);
    const roomId = this.selectedGroup()?.roomId;
    if (roomId && !this.aiInsight() && !this.isAiInsightLoading()) {
      this.insightTrigger$.next({ roomId, range: this.selectedRange(), refresh: false });
    }
  }

  public closeInsightModal() {
    this.isInsightModalOpen.set(false);
  }

  public openRoomLedgerFromInsight() {
    this.isInsightModalOpen.set(false);
    setTimeout(() => this.goToSelectedRoomExpenses(), 120);
  }

  private triggerAnalyticsFetch(roomId: number, range: DashboardRange) {
    this.lastFetchedRoomId = roomId;
    this.analyticsTrigger$.next({ roomId, range });
    this.insightTrigger$.next({ roomId, range, refresh: false });
  }

  private finishChartModeSwitch() {
    this.renderChart.set(false);
    this.cdr.markForCheck();
    requestAnimationFrame(() => {
      this.renderChart.set(true);
      this.cdr.markForCheck();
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
    this.refreshSubscription?.unsubscribe();
  }

  dismissFeatureBanner(event?: Event) {
    if (event) event.stopPropagation();
    void this.haptics.softTap();
    localStorage.setItem('splitx_single_room_split_tip_dismissed', 'true');
    this.showFeatureBanner.set(false);
  }

  onRangeChange(range: DashboardRange) {
    if (this.selectedRange() === range) return;
    void this.haptics.selection();
    this.selectedRange.set(range);
    const roomId = this.selectedGroup()?.roomId;
    if (roomId) {
      this.triggerAnalyticsFetch(roomId, range);
    }
  }

  setChartMode(mode: 'area' | 'bar') {
    if (this.effectiveChartMode() === mode) return;
    void this.haptics.selection();
    this.chartModeOverride.set(mode);
    this.finishChartModeSwitch();
  }

  onGroupChange(event: any) {
    const rawVal = event?.detail?.value;
    const roomId = typeof rawVal === 'number' ? rawVal : Number(rawVal?.roomId ?? rawVal);
    if (!roomId || Number.isNaN(roomId) || this.selectedRoomId() === roomId) return;

    void this.haptics.selection();
    this.selectedRoomId.set(roomId);
    this.triggerAnalyticsFetch(roomId, this.selectedRange());
  }

  selectGroupForDashboard(event: Event, group: Group) {
    event.stopPropagation();
    if (this.selectedRoomId() === group.roomId) return;
    void this.haptics.selection();
    this.selectedRoomId.set(group.roomId);
    this.triggerAnalyticsFetch(group.roomId, this.selectedRange());
  }

  async openAddGroupModal() {
    void this.haptics.softTap();
    const modal = await this.modalCtrl.create({
      component: AddGroupModalComponent,
      cssClass: 'dynamic-height-modal'
    });
    await modal.present();
  }

  async openAddExpense() {
    if (this.groupService.isLoading()) return;
    if (this.activeGroups().length === 0) {
      this.toastService.error('No active groups available to add expenses.');
      return;
    }
    void this.haptics.softTap();
    const modal = await this.modalCtrl.create({
      component: AddExpenseModalComponent,
      componentProps: { groups: this.groupService.groups() },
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

  goToDetails(group: Group) {
    void this.haptics.softTap();
    this.router.navigate(['tabs/expenses'], { queryParams: { roomId: group.roomId } });
  }

  goToSelectedRoomExpenses() {
    const group = this.selectedGroup();
    if (group) {
      this.goToDetails(group);
    }
  }

  openAnalytics() {
    void this.haptics.softTap();
    this.router.navigate(['tabs/charts']);
  }

  goToProfile() {
    void this.haptics.softTap();
    this.router.navigate(['tabs/profile']);
  }

  getGroupColorClass(type: string): string {
    const t = type?.toLowerCase() || '';
    if (t.includes('travel')) return 'travel';
    if (t.includes('food')) return 'food';
    if (t.includes('home')) return 'home';
    return '';
  }

  getAvgPeriodUnit(): string {
    return '/mo';
  }
}
