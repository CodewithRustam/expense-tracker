import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, signal, computed, inject } from '@angular/core';
import { AuthService } from '../../core/services/auth-service';
import { ExpenseService } from '../../core/services/expense';
import { Toastservice } from '../../core/services/toastservice';
import { ScreenService } from '../../core/services/screen.service';
import { Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { UserExpenseResponse } from '../../core/models/Expense/UserExpenseResponse';
import { DonutChartOptions, getDonutChartOptions } from '../../core/utils/chart.config';

interface Expense {
  name: string;
  room: string;
  total: number;
  date: Date;
  type: 'credit' | 'debit';
  iconName: string;
}

@Component({
  selector: 'app-history',
  templateUrl: './history.page.html',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HistoryPage implements OnInit, OnDestroy {
  private expenseService = inject(ExpenseService);
  private authService = inject(AuthService);
  private toastService = inject(Toastservice);
  public screen = inject(ScreenService);

  months = signal<string[]>([]);
  expenses = signal<Expense[]>([]);

  selectedMonth = signal<string>('');
  currentMonthIndex = signal<number>(0);
  filterType = signal<'all' | 'credit' | 'debit'>('all');
  selectedRoomFilter = signal<string>('all');
  searchQuery = signal<string>('');

  isLoading = signal<boolean>(true);
  isLoadingExpenses = signal<boolean>(false);
  isSticky = signal<boolean>(false);
  playHeaderAnim = signal<boolean>(false);
  renderChart = signal<boolean>(false);

  filteredExpenses = computed(() => {
    const type = this.filterType();
    const roomFilter = this.selectedRoomFilter();
    const q = this.searchQuery().trim().toLowerCase();
    let tempExpenses = [...this.expenses()];
    if (type !== 'all') {
      tempExpenses = tempExpenses.filter(exp => exp.type === type);
    }
    if (roomFilter !== 'all') {
      tempExpenses = tempExpenses.filter(exp => exp.room === roomFilter);
    }
    if (q) {
      tempExpenses = tempExpenses.filter(
        exp => exp.name.toLowerCase().includes(q) || exp.room.toLowerCase().includes(q)
      );
    }
    return tempExpenses.sort((a, b) => b.date.getTime() - a.date.getTime());
  });

  dateGroupedExpenses = computed(() => {
    const list = this.filteredExpenses();
    const groups = new Map<string, { label: string; totalAmount: number; items: Expense[] }>();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    for (const exp of list) {
      const d = new Date(exp.date);
      const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const normalized = new Date(d);
      normalized.setHours(0, 0, 0, 0);

      let label: string;
      if (normalized.getTime() === today.getTime()) {
        label = 'Today';
      } else if (normalized.getTime() === yesterday.getTime()) {
        label = 'Yesterday';
      } else {
        label = d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' });
      }

      if (!groups.has(dayKey)) {
        groups.set(dayKey, { label, totalAmount: 0, items: [] });
      }
      const bucket = groups.get(dayKey)!;
      bucket.items.push(exp);
      bucket.totalAmount += exp.total;
    }

    return Array.from(groups.values());
  });

  total = computed(() => {
    return this.filteredExpenses().reduce((sum, exp) => sum + exp.total, 0);
  });

  largestExpense = computed(() => {
    const list = this.filteredExpenses();
    if (list.length === 0) return null;
    return list.reduce((max, cur) => (cur.total > max.total ? cur : max), list[0]);
  });

  roomBreakdown = computed(() => {
    const type = this.filterType();
    const q = this.searchQuery().trim().toLowerCase();
    const map = new Map<string, number>();
    for (const exp of this.expenses()) {
      if (type !== 'all' && exp.type !== type) continue;
      if (q && !exp.name.toLowerCase().includes(q) && !exp.room.toLowerCase().includes(q)) continue;
      const amt = Math.abs(exp.total);
      map.set(exp.room, (map.get(exp.room) || 0) + amt);
    }
    return Array.from(map.entries())
      .map(([room, total]) => ({ room, total }))
      .sort((a, b) => b.total - a.total);
  });

  roomDonutOptions = computed<DonutChartOptions>(() => {
    const items = this.roomBreakdown();
    const base = getDonutChartOptions(this.screen.isDark(), this.screen.isDesktop() ? 260 : 235);
    return {
      ...base,
      series: items.map(i => i.total),
      labels: items.map(i => i.room)
    };
  });

  private refreshSub!: Subscription;

  ngOnInit() {
    if (this.authService.isTokenExpired()) {
      this.authService.clearTokenAndRedirect();
      return;
    }

    this.loadExpenseMonths();

    this.refreshSub = this.expenseService.refresh$.subscribe(() => {
      this.loadExpenseMonths(true);
    });
  }

  ngOnDestroy() {
    if (this.refreshSub) {
      this.refreshSub.unsubscribe();
    }
  }

  ionViewWillEnter() {
    this.playHeaderAnim.set(false);
    setTimeout(() => this.playHeaderAnim.set(true), 10);
  }

  ionViewDidEnter() {
    setTimeout(() => this.renderChart.set(true), 50);
  }

  ionViewWillLeave() {
    this.renderChart.set(false);
  }

  handleRefresh(event: any) {
    this.loadExpenseMonths(true, () => event.target.complete());
  }

  loadExpenseMonths(isBackground = false, onComplete?: () => void) {
    if (!isBackground) this.isLoading.set(true);

    this.expenseService.getExpenseMonths().subscribe({
      next: (response) => {
        if (response.success && response.data?.length) {
          const formattedMonths = response.data
            .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
            .map(month => {
              const [year, monthNum] = month.split('-');
              const monthName = new Date(Number(year), Number(monthNum) - 1).toLocaleString('default', { month: 'long' });
              return `${monthName} ${year}`;
            });

          this.months.set(formattedMonths);

          if (!isBackground || this.currentMonthIndex() === 0) {
            this.currentMonthIndex.set(formattedMonths.length - 1);
          } else if (this.currentMonthIndex() >= formattedMonths.length) {
            this.currentMonthIndex.set(formattedMonths.length - 1);
          }

          this.selectedMonth.set(formattedMonths[this.currentMonthIndex()]);
          this.loadUserExpenses(this.formatApiMonth(this.selectedMonth()), isBackground, onComplete);
        } else {
          this.isLoading.set(false);
          if (!isBackground) {
            this.presentToast('No history available', 'warning');
          }
          onComplete?.();
        }
      },
      error: () => {
        this.isLoading.set(false);
        this.presentToast('Error fetching months', 'danger');
        onComplete?.();
      }
    });
  }

  loadUserExpenses(month: string, isBackground = false, onComplete?: () => void) {
    if (!isBackground) this.isLoadingExpenses.set(true);

    this.expenseService.getUserExpenses(month)
      .pipe(finalize(() => onComplete?.()))
      .subscribe({
        next: (response) => {
          this.processExpenses(response);
          this.isLoadingExpenses.set(false);
          this.isLoading.set(false);
          this.renderChart.set(true);
        },
        error: () => {
          this.isLoadingExpenses.set(false);
          this.isLoading.set(false);
          this.presentToast('Error fetching expenses', 'danger');
        }
      });
  }

  processExpenses(data: { userExpenseResponse: UserExpenseResponse[] }) {
    this.selectedRoomFilter.set('all');
    if (!data.userExpenseResponse || data.userExpenseResponse.length === 0) {
      this.expenses.set([]);
      return;
    }

    const mapped = data.userExpenseResponse.map(exp => ({
      name: exp.item?.trim() || 'Unknown',
      room: exp.roomName?.trim() || 'Unknown',
      total: exp.amount ?? 0,
      date: new Date(exp.expenseDate),
      type: exp.amount >= 0 ? 'debit' : ('credit' as 'credit' | 'debit'),
      iconName: exp.iconName || 'fa-solid fa-receipt'
    }));

    this.expenses.set(mapped);
  }

  filterExpenses(type: 'all' | 'credit' | 'debit') {
    this.filterType.set(type);
  }

  selectRoomFilter(room: string) {
    this.selectedRoomFilter.update(cur => (cur === room ? 'all' : room));
  }

  onSearchInput(event: Event) {
    const value = (event.target as HTMLInputElement)?.value ?? '';
    this.searchQuery.set(value);
  }

  clearSearch() {
    this.searchQuery.set('');
  }

  previousMonth() {
    const currentIndex = this.currentMonthIndex();
    if (currentIndex > 0) {
      this.currentMonthIndex.set(currentIndex - 1);
      this.selectedMonth.set(this.months()[currentIndex - 1]);
      this.loadUserExpenses(this.formatApiMonth(this.selectedMonth()));
    }
  }

  nextMonth() {
    const currentIndex = this.currentMonthIndex();
    if (currentIndex < this.months().length - 1) {
      this.currentMonthIndex.set(currentIndex + 1);
      this.selectedMonth.set(this.months()[currentIndex + 1]);
      this.loadUserExpenses(this.formatApiMonth(this.selectedMonth()));
    }
  }

  toggleFilter() {
    const types: ('all' | 'credit' | 'debit')[] = ['all', 'credit', 'debit'];
    const nextIndex = (types.indexOf(this.filterType()) + 1) % types.length;
    this.filterExpenses(types[nextIndex]);
  }

  private formatApiMonth(displayMonth: string): string {
    const [monthName, year] = displayMonth.split(' ');
    const monthNumber = new Date(`${monthName} 1, ${year}`).getMonth() + 1;
    return `${year}-${monthNumber.toString().padStart(2, '0')}`;
  }

  presentToast(message: string, color: string) {
    if (color === 'danger') {
      this.toastService.error(message);
    } else if (color === 'warning') {
      this.toastService.warning(message);
    } else {
      this.toastService.success(message);
    }
  }

  onScroll(event: any) {
    this.isSticky.set(event.detail.scrollTop > 60);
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
      'fa-solid fa-seedling': '#2ecc71',
      'fa-solid fa-receipt': '#666'
    };
    return iconMap[iconName || ''] || '#666';
  }
}
