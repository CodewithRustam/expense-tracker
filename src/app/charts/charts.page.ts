import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, signal, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { ExpenseService } from '../core/services/expense';
import { MonthlyExpensesTrendResponse } from '../core/models/Expense/MonthlyExpensesTrendResponse';
import { GroupService } from '../core/services/group';
import { ScreenService } from '../core/services/screen.service';
import { HapticService } from '../core/services/haptic.service';
import { Subject, Subscription, merge } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';
import {
  DonutChartOptions,
  HorizontalBarChartOptions,
  getDonutChartOptions,
  getSingleSeriesBarOptions
} from '../core/utils/chart.config';
import { AddExpenseModalComponent } from '../add-expense/add-expense.component';
import { getCurrentIstMonthCode } from '../core/utils/date.util';

type AnalyticsMobileTab = 'categories' | 'topSpends' | 'members';

@Component({
  selector: 'app-charts',
  templateUrl: './charts.page.html',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ChartsPage implements OnInit, OnDestroy {
  private expenseService = inject(ExpenseService);
  private groupService = inject(GroupService);
  private router = inject(Router);
  private modalCtrl = inject(ModalController);
  private cdr = inject(ChangeDetectorRef);
  public screen = inject(ScreenService);
  private haptics = inject(HapticService);

  trendData = signal<MonthlyExpensesTrendResponse>({
    months: [],
    members: [],
    categoryExpenses: [],
    topSpends: []
  });

  groups = signal<any[]>([]);
  selectedRoomId = signal<number | null>(null);
  selectedGroup = computed(() => {
    const list = this.groups();
    if (list.length === 0) return null;
    const id = this.selectedRoomId();
    return (id !== null ? list.find(g => g.roomId === id) : null) ?? list[0];
  });

  selectedMonthCode = signal<string>(getCurrentIstMonthCode());
  activeTab = signal<AnalyticsMobileTab>('categories');
  activeTabIndex = computed(() => {
    const cur = this.activeTab();
    if (cur === 'topSpends') return 1;
    if (cur === 'members') return 2;
    return 0;
  });

  isLoading = signal<boolean>(true);
  loadError = signal<string | null>(null);
  renderChart = signal<boolean>(true);
  playHeaderAnim = signal<boolean>(false);

  currentMonthLabel = computed(() =>
    this.trendData().selectedMonthLabel || this.trendData().months?.[0] || this.selectedMonthCode()
  );

  availableMonthOptions = computed(() => this.trendData().availableMonthOptions ?? []);

  hasData = computed(() => !!this.trendData().hasData);
  hasEverHadExpenses = computed(() =>
    !!this.latestActiveMonthCode() || (this.selectedGroup()?.totalAmount || 0) > 0
  );
  isSelectedGroupRemoved = computed(() =>
    this.trendData().isRemovedMember ?? this.groupService.isRoomDisabled(this.selectedGroup())
  );
  latestActiveMonthCode = computed<string | null>(() =>
    this.trendData().latestActiveMonthCode ?? this.selectedGroup()?.latestActiveMonthCode ?? null
  );
  canJumpToLatestActiveMonth = computed(() => {
    const code = this.latestActiveMonthCode();
    return !!code && code !== this.selectedMonthCode();
  });
  latestActiveMonthLabel = computed(() =>
    this.trendData().latestActiveMonthLabel || this.latestActiveMonthCode() || ''
  );
  canNavigateNext = computed(() => {
    if (typeof this.trendData().canNavigateNext === 'boolean') {
      return this.trendData().canNavigateNext!;
    }
    return this.selectedMonthCode() < getCurrentIstMonthCode();
  });

  monthlyTotal = computed(() => this.trendData().monthlyTotal ?? 0);

  chartOptions = computed<DonutChartOptions>(() => {
    const data = this.trendData();
    const isDark = this.screen.isDark();
    const height = this.screen.isDesktop() ? 280 : this.screen.isSmallPhone() ? 220 : 255;
    const base = getDonutChartOptions(isDark, height);
    return {
      ...base,
      series: data.members.map(member => member.monthlyExpenses[0] || 0),
      labels: data.members.map(member => member.name || 'Unknown')
    };
  });

  categoryBarOptions = computed<HorizontalBarChartOptions>(() => {
    const cats = [...(this.trendData().categoryExpenses || [])]
      .sort((a, b) => (b.monthlyTotals[0] || 0) - (a.monthlyTotals[0] || 0));
    return getSingleSeriesBarOptions(
      this.screen.isDark(),
      cats.map(c => c.categoryName || 'General'),
      cats.map(c => c.monthlyTotals[0] || 0),
      'Category Spend',
      '#6366f1',
      250
    );
  });

  private destroy$ = new Subject<void>();
  private refreshSub: Subscription | undefined;
  private hasUserSelectedMonth = false;

  ngOnInit() {
    this.refreshSub = merge(
      this.expenseService.refresh$,
      this.groupService.refresh$
    ).pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.loadChartData(true);
      });

    this.loadChartData();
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
    this.loadChartData(true, () => event.target.complete());
  }

  loadChartData(isBackground = false, onComplete?: () => void) {
    if (!isBackground) this.isLoading.set(true);

    this.groupService.getGroups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const data = Array.isArray(res) ? res : res?.data;
        const success = Array.isArray(res) ? true : res?.success;

        if (success && data?.length > 0) {
          const sorted = this.groupService.sortGroupsByRecency(data);
          this.groups.set(sorted);
          const currentId = this.selectedRoomId();
          const exists = currentId !== null && sorted.some((g: any) => g.roomId === currentId);
          const preferred = this.groupService.getPreferredGroup(sorted);
          const nextRoomId = exists ? currentId! : (preferred?.roomId ?? sorted[0].roomId);
          this.selectedRoomId.set(nextRoomId);

          if (!this.hasUserSelectedMonth) {
            const targetGroup = sorted.find((g: any) => g.roomId === nextRoomId);
            const activeMonth = targetGroup?.latestActiveMonthCode;
            if (activeMonth) {
              this.selectedMonthCode.set(activeMonth);
            }
          }

          this.loadExpenseTrend(isBackground, onComplete);
        } else {
          this.isLoading.set(false);
          this.cdr.markForCheck();
          onComplete?.();
        }
      },
      error: () => {
        this.isLoading.set(false);
        this.cdr.markForCheck();
        onComplete?.();
      }
    });
  }

  onGroupChange(event: any) {
    const rawVal = event?.detail?.value;
    const roomId = typeof rawVal === 'number' ? rawVal : Number(rawVal?.roomId ?? rawVal);
    if (!roomId || Number.isNaN(roomId) || this.selectedRoomId() === roomId) return;

    void this.haptics.selection();
    this.selectedRoomId.set(roomId);
    this.hasUserSelectedMonth = false;
    const nextGroup = this.groups().find((g: any) => g.roomId === roomId);
    this.selectedMonthCode.set(nextGroup?.latestActiveMonthCode || getCurrentIstMonthCode());
    this.loadExpenseTrend();
  }

  loadExpenseTrend(isBackground = false, onComplete?: () => void) {
    const currentGroup = this.selectedGroup();
    if (!currentGroup) {
      onComplete?.();
      return;
    }
    if (!isBackground) this.isLoading.set(true);

    this.expenseService.getMonthlyExpensesTrend(currentGroup.roomId, this.selectedMonthCode())
      .pipe(
        takeUntil(this.destroy$),
        finalize(() => onComplete?.())
      )
      .subscribe({
        next: (data) => {
          this.loadError.set(null);
          this.trendData.set(data || {
            months: [],
            members: [],
            categoryExpenses: [],
            topSpends: []
          });
          if (data?.selectedMonthCode) {
            this.selectedMonthCode.set(data.selectedMonthCode);
          }
          this.isLoading.set(false);
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.loadError.set(err?.error?.message || err?.message || 'Unable to load monthly analytics.');
          this.trendData.set({
            months: [],
            members: [],
            categoryExpenses: [],
            topSpends: []
          });
          this.isLoading.set(false);
          this.cdr.markForCheck();
        }
      });
  }

  previousMonth() {
    const prev = this.trendData().previousMonthCode;
    if (!prev) return;
    void this.haptics.selection();
    this.hasUserSelectedMonth = true;
    this.selectedMonthCode.set(prev);
    this.loadExpenseTrend();
  }

  nextMonth() {
    if (!this.canNavigateNext()) return;
    const next = this.trendData().nextMonthCode;
    if (!next) return;
    void this.haptics.selection();
    this.hasUserSelectedMonth = true;
    this.selectedMonthCode.set(next);
    this.loadExpenseTrend();
  }

  selectMonthOption(code: string) {
    if (!code || code === this.selectedMonthCode()) return;
    void this.haptics.selection();
    this.hasUserSelectedMonth = true;
    this.selectedMonthCode.set(code);
    this.loadExpenseTrend();
  }

  jumpToLatestActiveMonth() {
    const code = this.latestActiveMonthCode();
    if (!code) return;
    void this.haptics.softTap();
    this.hasUserSelectedMonth = false;
    this.selectedMonthCode.set(code);
    this.loadExpenseTrend();
  }

  switchTab(value: AnalyticsMobileTab) {
    if (this.activeTab() === value) return;
    void this.haptics.selection();
    this.activeTab.set(value);
  }

  goToHome() {
    void this.haptics.softTap();
    this.router.navigate(['/tabs/home']);
  }

  openGroupLedger() {
    const rid = this.selectedRoomId();
    if (!rid) return;
    void this.haptics.softTap();
    this.router.navigate(['/tabs/expenses'], {
      queryParams: { roomId: rid, month: this.selectedMonthCode() }
    });
  }

  async openAddExpense() {
    if (this.groupService.isLoading()) return;
    void this.haptics.softTap();
    const modal = await this.modalCtrl.create({
      component: AddExpenseModalComponent,
      componentProps: { groups: this.groups() },
      cssClass: 'dynamic-height-modal'
    });

    await modal.present();
  }
}
