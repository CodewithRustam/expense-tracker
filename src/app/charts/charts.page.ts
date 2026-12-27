import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, signal, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ModalController } from '@ionic/angular';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { ExpenseService } from '../core/services/expense';
import { MonthlyExpensesTrendResponse } from '../core/models/Expense/MonthlyExpensesTrendResponse';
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

const ANALYTICS_PALETTE = ['#6366f1', '#10b981', '#f59e0b', '#0ea5e9', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316'];

export interface EnrichedMemberStat {
  name: string;
  initials: string;
  amount: number;
  sharePct: number;
  vsFairShare: number;
  relativePct: number;
  color: string;
}

export interface EnrichedCategoryStat {
  categoryName: string;
  iconName: string;
  amount: number;
  sharePct: number;
  relativePct: number;
  color: string;
}

export interface EnrichedTopSpendStat {
  rank: number;
  categoryName: string;
  iconName: string;
  amount: number;
  sharePct: number;
  relativePct: number;
  color: string;
}

const EMPTY_TREND: MonthlyExpensesTrendResponse = {
  months: [],
  members: [],
  categoryExpenses: [],
  topSpends: []
};

@Component({
  selector: 'app-charts',
  templateUrl: './charts.page.html',
  styleUrls: ['./charts.page.css'],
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

  trendData = signal<MonthlyExpensesTrendResponse>({ ...EMPTY_TREND });

  groups = signal<any[]>([]);
  selectedRoomId = signal<number | null>(null);
  selectedGroup = computed(() => {
    const list = this.groups();
    if (list.length === 0) return null;
    const id = this.selectedRoomId();
    return (id !== null ? list.find(g => g.roomId === id) : null) ?? list[0];
  });

  currentMonth = signal<string>(this.getCurrentMonth());
  activeTab = signal<'categories' | 'members' | 'topSpends'>('categories');
  mobileChartMetric = signal<'members' | 'categories'>('members');
  memberChartMode = signal<'donut' | 'bar'>('donut');
  categoryChartMode = signal<'bar' | 'donut'>('bar');

  isLoading = signal<boolean>(true);
  renderChart = signal<boolean>(false);
  playHeaderAnim = signal<boolean>(false);

  currentMonthLabel = computed(() => this.formatMonthLabel(this.currentMonth()));
  currentMonthFullLabel = computed(() => this.formatMonthLabel(this.currentMonth(), 'long'));

  hasData = computed(() =>
    (this.trendData().members?.some(m => (m.monthlyExpenses?.[0] || 0) > 0)) ||
    (this.trendData().categoryExpenses?.some(c => (c.monthlyTotals?.[0] || 0) > 0))
  );
  hasEverHadExpenses = computed(() => (this.selectedGroup()?.totalAmount || 0) > 0);

  latestActiveMonthCode = computed<string | null>(() => {
    const raw = (this.selectedGroup()?.month || '').trim();
    if (!raw) return null;
    const match = raw.match(/^(\d{4})-([A-Za-z]{3}|\d{2})$/);
    if (!match) return null;
    const year = match[1];
    const part = match[2];
    if (/^\d{2}$/.test(part)) return `${year}-${part}`;
    const monthsMap: Record<string, string> = {
      jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
      jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12'
    };
    const m = monthsMap[part.toLowerCase()];
    return m ? `${year}-${m}` : null;
  });

  canJumpToLatestActiveMonth = computed(() => {
    const code = this.latestActiveMonthCode();
    return !!code && code !== this.currentMonth();
  });

  latestActiveMonthLabel = computed(() => {
    const code = this.latestActiveMonthCode();
    return code ? this.formatMonthLabel(code) : '';
  });

  monthlyTotal = computed(() =>
    (this.trendData().members || []).reduce((total, member) => total + (member.monthlyExpenses?.[0] || 0), 0)
  );

  perMemberAvg = computed(() => {
    const count = (this.trendData().members || []).length;
    return count > 0 ? Math.round(this.monthlyTotal() / count) : 0;
  });

  enrichedMembers = computed<EnrichedMemberStat[]>(() => {
    const total = this.monthlyTotal();
    const avg = this.perMemberAvg();
    const sorted = [...(this.trendData().members || [])]
      .map(m => ({ name: m.name || 'Member', amount: m.monthlyExpenses?.[0] || 0 }))
      .sort((a, b) => b.amount - a.amount);
    const maxAmt = sorted[0]?.amount || 0;

    return sorted.map((m, idx) => ({
      name: m.name,
      initials: m.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w.charAt(0).toUpperCase())
        .join('') || 'M',
      amount: m.amount,
      sharePct: total > 0 ? Math.round((m.amount / total) * 100) : 0,
      vsFairShare: Math.round(m.amount - avg),
      relativePct: maxAmt > 0 ? Math.round((m.amount / maxAmt) * 100) : 0,
      color: ANALYTICS_PALETTE[idx % ANALYTICS_PALETTE.length]
    }));
  });

  enrichedCategories = computed<EnrichedCategoryStat[]>(() => {
    const total = this.monthlyTotal();
    const sorted = [...(this.trendData().categoryExpenses || [])]
      .map(c => ({
        categoryName: c.categoryName || 'General',
        iconName: c.iconName || 'fa-solid fa-box-open',
        amount: c.monthlyTotals?.[0] || 0
      }))
      .sort((a, b) => b.amount - a.amount);
    const maxAmt = sorted[0]?.amount || 0;

    return sorted.map((c, idx) => ({
      categoryName: c.categoryName,
      iconName: c.iconName,
      amount: c.amount,
      sharePct: total > 0 ? Math.round((c.amount / total) * 100) : 0,
      relativePct: maxAmt > 0 ? Math.round((c.amount / maxAmt) * 100) : 0,
      color: ANALYTICS_PALETTE[idx % ANALYTICS_PALETTE.length]
    }));
  });

  enrichedTopSpends = computed<EnrichedTopSpendStat[]>(() => {
    const total = this.monthlyTotal();
    const sorted = [...(this.trendData().topSpends || [])]
      .map(t => ({
        categoryName: t.categoryName || 'General',
        iconName: t.iconName || 'fa-solid fa-receipt',
        amount: t.monthlyTotals?.[0] || 0
      }))
      .sort((a, b) => b.amount - a.amount);
    const maxAmt = sorted[0]?.amount || 0;

    return sorted.map((t, idx) => ({
      rank: idx + 1,
      categoryName: t.categoryName,
      iconName: t.iconName,
      amount: t.amount,
      sharePct: total > 0 ? Math.round((t.amount / total) * 100) : 0,
      relativePct: maxAmt > 0 ? Math.round((t.amount / maxAmt) * 100) : 0,
      color: ANALYTICS_PALETTE[idx % ANALYTICS_PALETTE.length]
    }));
  });

  topCategory = computed<EnrichedCategoryStat | null>(() =>
    this.enrichedCategories().length > 0 ? this.enrichedCategories()[0] : null
  );
  topSpender = computed<EnrichedMemberStat | null>(() =>
    this.enrichedMembers().length > 0 ? this.enrichedMembers()[0] : null
  );

  // Member Donut Options
  memberDonutOptions = computed<DonutChartOptions>(() => {
    const members = this.enrichedMembers();
    const isDark = this.screen.isDark();
    const height = this.screen.isDesktop() ? 275 : this.screen.isSmallPhone() ? 220 : 250;
    const base = getDonutChartOptions(isDark, height);
    return {
      ...base,
      series: members.map(m => m.amount),
      labels: members.map(m => m.name),
      colors: members.map(m => m.color)
    };
  });

  // Member Bar Options
  memberBarOptions = computed<HorizontalBarChartOptions>(() => {
    const members = this.enrichedMembers();
    const height = this.screen.isTabletOrUp() ? 250 : 205;
    return getSingleSeriesBarOptions(
      this.screen.isDark(),
      members.map(m => m.name),
      members.map(m => m.amount),
      'Member Paid',
      '#6366f1',
      height
    );
  });

  // Category Donut Options
  categoryDonutOptions = computed<DonutChartOptions>(() => {
    const cats = this.enrichedCategories();
    const isDark = this.screen.isDark();
    const height = this.screen.isDesktop() ? 275 : this.screen.isSmallPhone() ? 220 : 250;
    const base = getDonutChartOptions(isDark, height);
    return {
      ...base,
      series: cats.map(c => c.amount),
      labels: cats.map(c => c.categoryName),
      colors: cats.map(c => c.color)
    };
  });

  // Category Horizontal Bar Options
  categoryBarOptions = computed<HorizontalBarChartOptions>(() => {
    const cats = this.enrichedCategories();
    const height = this.screen.isTabletOrUp() ? 255 : 220;
    return getSingleSeriesBarOptions(
      this.screen.isDark(),
      cats.map(c => c.categoryName),
      cats.map(c => c.amount),
      'Category Spend',
      '#6366f1',
      height
    );
  });

  private destroy$ = new Subject<void>();
  private refreshSub: Subscription | undefined;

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
          this.selectedRoomId.set(exists ? currentId : (preferred?.roomId ?? sorted[0].roomId));
          this.loadExpenseTrend(isBackground, onComplete);
        } else {
          this.groups.set([]);
          this.trendData.set({ ...EMPTY_TREND });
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
    this.triggerHaptic();
    this.selectedRoomId.set(roomId);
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
          this.trendData.set(data || { ...EMPTY_TREND });
          this.isLoading.set(false);
          this.renderChart.set(false);
          this.cdr.markForCheck();
          setTimeout(() => {
            this.renderChart.set(true);
            this.cdr.markForCheck();
          }, 20);
        },
        error: () => {
          this.trendData.set({ ...EMPTY_TREND });
          this.isLoading.set(false);
          this.cdr.markForCheck();
        }
      });
  }

  private getCurrentMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}`;
  }

  private formatMonthLabel(month: string, style: 'short' | 'long' = 'short'): string {
    const [year, monthNum] = month.split('-').map(Number);
    return new Date(year, monthNum - 1).toLocaleString('default', { month: style, year: 'numeric' });
  }

  previousMonth() {
    this.triggerHaptic();
    const [year, monthNum] = this.currentMonth().split('-').map(Number);
    const date = new Date(year, monthNum - 1);
    date.setMonth(date.getMonth() - 1);
    this.currentMonth.set(`${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`);
    this.loadExpenseTrend();
  }

  nextMonth() {
    if (!this.canNavigateNext()) return;
    this.triggerHaptic();
    const [year, monthNum] = this.currentMonth().split('-').map(Number);
    const date = new Date(year, monthNum - 1);
    date.setMonth(date.getMonth() + 1);
    this.currentMonth.set(`${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`);
    this.loadExpenseTrend();
  }

  jumpToLatestActiveMonth() {
    const code = this.latestActiveMonthCode();
    if (!code) return;
    this.triggerHaptic();
    this.currentMonth.set(code);
    this.loadExpenseTrend();
  }

  canNavigateNext(): boolean {
    const [year, month] = this.currentMonth().split('-').map(Number);
    const now = new Date();
    return year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1);
  }

  switchTab(value: 'categories' | 'members' | 'topSpends') {
    this.triggerHaptic();
    this.activeTab.set(value);
  }

  setMobileChartMetric(metric: 'members' | 'categories') {
    if (this.mobileChartMetric() === metric) return;
    this.triggerHaptic();
    this.mobileChartMetric.set(metric);
  }

  setMemberChartMode(mode: 'donut' | 'bar') {
    if (this.memberChartMode() === mode) return;
    this.triggerHaptic();
    this.memberChartMode.set(mode);
  }

  setCategoryChartMode(mode: 'bar' | 'donut') {
    if (this.categoryChartMode() === mode) return;
    this.triggerHaptic();
    this.categoryChartMode.set(mode);
  }

  getIconColor(iconName: string | undefined): string {
    const iconMap: { [key: string]: string } = {
      'fa-solid fa-leaf': '#10b981',
      'fa-solid fa-drumstick-bite': '#f43f5e',
      'fa-solid fa-burn': '#f59e0b',
      'fa-solid fa-bread-slice': '#8b5cf6',
      'fa-solid fa-mug-hot': '#0ea5e9',
      'fa-solid fa-utensils': '#f97316',
      'fa-solid fa-box-open': '#64748b',
      'fa-solid fa-seedling': '#22c55e'
    };
    return iconMap[iconName || ''] || '#6366f1';
  }

  openRoomLedger() {
    const id = this.selectedRoomId();
    if (!id) return;
    this.router.navigate(['/tabs/expenses'], { queryParams: { roomId: id } });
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

  private async triggerHaptic() {
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
    } catch {}
  }
}
