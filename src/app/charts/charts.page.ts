import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, signal, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { ExpenseService } from '../core/services/expense';
import { MonthlyExpensesTrendResponse } from '../core/models/Expense/MonthlyExpensesTrendResponse';
import { CategoryExpenses } from '../core/models/Expense/CategoryExpenses';
import { TopSpend } from '../core/models/Expense/TopSpend';
import { GroupService } from '../core/services/group';
import { ScreenService } from '../core/services/screen.service';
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

  currentMonth = signal<string>(this.getCurrentMonth());
  activeTab = signal<'categories' | 'topSpends'>('categories');
  isLoading = signal<boolean>(true);
  loadError = signal<string | null>(null);
  renderChart = signal<boolean>(false);
  playHeaderAnim = signal<boolean>(false);

  currentMonthLabel = computed(() => this.formatMonthLabel(this.currentMonth()));
  hasData = computed(() =>
    this.trendData().hasData ??
    (this.trendData().members?.some(m => (m.monthlyExpenses[0] || 0) > 0) ||
      this.trendData().categoryExpenses?.some(c => (c.monthlyTotals[0] || 0) > 0))
  );
  hasEverHadExpenses = computed(() =>
    !!this.latestActiveMonthCode() || (this.selectedGroup()?.totalAmount || 0) > 0
  );
  isSelectedGroupRemoved = computed(() =>
    this.trendData().isRemovedMember ??
    ((this.selectedGroup()?.status || '').toLowerCase() === 'removed')
  );
  latestActiveMonthCode = computed<string | null>(() =>
    this.trendData().latestActiveMonthCode ??
    this.selectedGroup()?.latestActiveMonthCode ??
    this.resolveGroupMonthCode(this.selectedGroup()?.month)
  );
  canJumpToLatestActiveMonth = computed(() => {
    const code = this.latestActiveMonthCode();
    return !!code && code !== this.currentMonth();
  });
  latestActiveMonthLabel = computed(() => {
    const label = this.trendData().latestActiveMonthLabel;
    if (label) return label;
    const code = this.latestActiveMonthCode();
    return code ? this.formatMonthLabel(code) : '';
  });

  monthlyTotal = computed(() =>
    this.trendData().monthlyTotal ??
    this.trendData().members.reduce((total, member) => total + (member.monthlyExpenses[0] || 0), 0)
  );

  topCategory = computed(() => {
    const t = this.trendData();
    if (t.topCategoryName) {
      return {
        categoryName: t.topCategoryName,
        monthlyTotals: [t.topCategoryAmount || 0],
        iconName: t.topCategoryIcon || ''
      };
    }
    const cats = [...(t.categoryExpenses || [])];
    if (cats.length === 0) return null;
    cats.sort((a, b) => (b.monthlyTotals[0] || 0) - (a.monthlyTotals[0] || 0));
    return cats[0];
  });

  topSpender = computed(() => {
    const t = this.trendData();
    if (t.topSpenderName) {
      return {
        name: t.topSpenderName,
        monthlyExpenses: [t.topSpenderAmount || 0]
      };
    }
    const members = [...(t.members || [])];
    if (members.length === 0) return null;
    members.sort((a, b) => (b.monthlyExpenses[0] || 0) - (a.monthlyExpenses[0] || 0));
    return members[0];
  });

  // Member Spending Donut Chart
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

  // Category Horizontal Bar Chart (Tablet & Desktop)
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
    setTimeout(() => this.playHeaderAnim.set(true), 10);
  }

  ionViewDidEnter() {
    setTimeout(() => {
      this.renderChart.set(true);
      this.cdr.markForCheck();
    }, 50);
  }

  ionViewWillLeave() {
    this.renderChart.set(false);
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
    this.refreshSub?.unsubscribe();
  }

  handleRefresh(event: any) {
    this.loadChartData(true, () => event.target.complete());
  }

  loadChartData(isBackground = false, onComplete?: () => void) {
    if (!isBackground) this.isLoading.set(true);

    this.groupService.getGroups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const data = Array.isArray(res) ? res : res.data;
        const success = Array.isArray(res) ? true : res.success;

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
            const activeMonth = targetGroup?.latestActiveMonthCode || this.resolveGroupMonthCode(targetGroup?.month);
            if (activeMonth) {
              this.currentMonth.set(activeMonth);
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
    if (!roomId || Number.isNaN(roomId)) return;
    if (this.selectedRoomId() === roomId) return;
    this.selectedRoomId.set(roomId);
    this.hasUserSelectedMonth = false;
    const nextGroup = this.groups().find((g: any) => g.roomId === roomId);
    const activeMonth = nextGroup?.latestActiveMonthCode || this.resolveGroupMonthCode(nextGroup?.month);
    this.currentMonth.set(activeMonth || this.getCurrentMonth());
    this.loadExpenseTrend();
  }

  loadExpenseTrend(isBackground = false, onComplete?: () => void) {
    const currentGroup = this.selectedGroup();
    if (!currentGroup) {
      onComplete?.();
      return;
    }
    if (!isBackground) this.isLoading.set(true);

    this.expenseService.getMonthlyExpensesTrend(currentGroup.roomId, this.currentMonth())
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
          this.isLoading.set(false);
          this.renderChart.set(false);
          this.cdr.markForCheck();
          setTimeout(() => {
            this.renderChart.set(true);
            this.cdr.markForCheck();
          }, 15);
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

  private getCurrentMonth(): string {
    return getCurrentIstMonthCode();
  }

  private resolveGroupMonthCode(rawMonth?: string | null): string | null {
    if (!rawMonth) return null;
    const trimmed = rawMonth.trim();
    const match = trimmed.match(/^(\d{4})-([A-Za-z]{3}|\d{2})$/);
    if (!match) return null;

    const year = match[1];
    const part = match[2];
    if (/^\d{2}$/.test(part)) {
      return `${year}-${part}`;
    }

    const monthsMap: Record<string, string> = {
      jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
      jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
    };
    const monthNum = monthsMap[part.toLowerCase()];
    return monthNum ? `${year}-${monthNum}` : null;
  }

  private formatMonthLabel(month: string): string {
    const [year, monthNum] = month.split('-').map(Number);
    return new Date(year, monthNum - 1).toLocaleString('default', { month: 'short', year: 'numeric' });
  }

  previousMonth() {
    this.hasUserSelectedMonth = true;
    const [year, monthNum] = this.currentMonth().split('-').map(Number);
    const date = new Date(year, monthNum - 1);
    date.setMonth(date.getMonth() - 1);
    this.currentMonth.set(`${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`);
    this.loadExpenseTrend();
  }

  nextMonth() {
    if (!this.canNavigateNext()) return;
    this.hasUserSelectedMonth = true;
    const [year, monthNum] = this.currentMonth().split('-').map(Number);
    const date = new Date(year, monthNum - 1);
    date.setMonth(date.getMonth() + 1);
    this.currentMonth.set(`${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`);
    this.loadExpenseTrend();
  }

  jumpToLatestActiveMonth() {
    const code = this.latestActiveMonthCode();
    if (!code) return;
    this.hasUserSelectedMonth = false;
    this.currentMonth.set(code);
    this.loadExpenseTrend();
  }

  canNavigateNext(): boolean {
    if (this.isSelectedGroupRemoved()) {
      const cap = this.latestActiveMonthCode();
      if (cap && this.currentMonth() >= cap) {
        return false;
      }
    }
    return this.currentMonth() < getCurrentIstMonthCode();
  }

  switchTab(value: 'categories' | 'topSpends') {
    this.activeTab.set(value);
  }

  getCategoryTotal(category: CategoryExpenses): number {
    return category.monthlyTotals[0] || 0;
  }

  getTopSpendTotal(topSpend: TopSpend): number {
    return topSpend.monthlyTotals[0] || 0;
  }

  getCategoryPercentage(amount: number): number {
    const total = this.monthlyTotal();
    return total > 0 ? Math.round((amount / total) * 100) : 0;
  }

  getMonthlyTotal(): number {
    return this.monthlyTotal();
  }

  getLatestDate(monthlyTotals: number[]): Date {
    const [year, month] = this.currentMonth().split('-').map(Number);
    return new Date(year, month - 1, 1);
  }

  getIconColor(iconName: string | undefined): string {
    const iconMap: { [key: string]: string } = {
      'fa-solid fa-leaf': '#27ae60',
      'fa-solid fa-drumstick-bite': '#e74c3c',
      'fa-solid fa-burn': '#f1c40f',
      'fa-solid fa-bread-slice': '#8e44ad',
      'fa-solid fa-mug-hot': '#3498db',
      'fa-solid fa-utensils': '#e67e22',
      'fa-solid fa-box-open': '#7f8c8d',
      'fa-solid fa-seedling': '#2ecc71'
    };
    return iconMap[iconName || ''] || '#666';
  }

  goToHome() {
    this.router.navigate(['/tabs/home']);
  }

  async openAddExpense() {
    if (this.groupService.isLoading()) return;
    const modal = await this.modalCtrl.create({
      component: AddExpenseModalComponent,
      componentProps: { groups: this.groups() },
      cssClass: 'dynamic-height-modal'
    });

    await modal.present();
  }
}
