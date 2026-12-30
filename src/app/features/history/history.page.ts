import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef, signal, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth-service';
import { ExpenseService } from '../../core/services/expense';
import { Toastservice } from '../../core/services/toastservice';
import { ScreenService } from '../../core/services/screen.service';
import { HapticService } from '../../core/services/haptic.service';
import { UserHistoryFeed, HistoryFeedItem } from '../../core/models/Expense/HistoryFeed';
import { DonutChartOptions, getDonutChartOptions } from '../../core/utils/chart.config';
import { Subject, Subscription, merge, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, switchMap, takeUntil } from 'rxjs/operators';

type HistoryFilterType = 'all' | 'credit' | 'debit';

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
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  public screen = inject(ScreenService);
  private haptics = inject(HapticService);

  feed = signal<UserHistoryFeed | null>(null);
  selectedMonthCode = signal<string | null>(null);
  filterType = signal<HistoryFilterType>('all');
  selectedRoomId = signal<number | null>(null);
  searchQuery = signal<string>('');

  isLoading = signal<boolean>(true);
  isRefreshingFeed = signal<boolean>(false);
  isSticky = signal<boolean>(false);
  playHeaderAnim = signal<boolean>(false);
  renderChart = signal<boolean>(true);

  filterIndex = computed(() => {
    const t = this.filterType();
    if (t === 'credit') return 1;
    if (t === 'debit') return 2;
    return 0;
  });

  availableMonths = computed(() => this.feed()?.availableMonthOptions ?? []);
  selectedMonthLabel = computed(() => this.feed()?.selectedMonthLabel || 'Activity');
  dateGroups = computed(() => this.feed()?.dateGroups ?? []);
  roomBreakdown = computed(() => this.feed()?.roomBreakdown ?? []);
  largestEntry = computed(() => this.feed()?.largestEntry ?? null);
  hasAnyHistory = computed(() => (this.feed()?.availableMonthOptions?.length ?? 0) > 0);
  totalDisplay = computed(() => this.feed()?.totalActivity ?? 0);
  absNetFlow = computed(() => Math.abs(this.feed()?.netFlow ?? 0));

  roomDonutOptions = computed<DonutChartOptions>(() => {
    const items = this.roomBreakdown();
    const base = getDonutChartOptions(this.screen.isDark(), this.screen.isDesktop() ? 260 : 235);
    return {
      ...base,
      series: items.map(i => i.totalAmount),
      labels: items.map(i => i.roomName)
    };
  });

  private destroy$ = new Subject<void>();
  private loadTrigger$ = new Subject<{ isInitialOrHard?: boolean; onComplete?: () => void }>();
  private searchInput$ = new Subject<string>();
  private refreshSub: Subscription | undefined;

  ngOnInit() {
    if (this.authService.isTokenExpired()) {
      this.authService.clearTokenAndRedirect();
      return;
    }

    this.loadTrigger$
      .pipe(
        switchMap(({ isInitialOrHard, onComplete }) => {
          if (isInitialOrHard && !this.feed()) {
            this.isLoading.set(true);
          } else {
            this.isRefreshingFeed.set(true);
          }
          this.cdr.markForCheck();

          return this.expenseService.getHistoryFeed({
            month: this.selectedMonthCode(),
            type: this.filterType(),
            roomId: this.selectedRoomId(),
            search: this.searchQuery()
          }).pipe(
            catchError((err) => {
              this.toastService.error(err?.error?.message || 'Error loading activity history');
              return of(null);
            }),
            finalize(() => {
              this.isLoading.set(false);
              this.isRefreshingFeed.set(false);
              onComplete?.();
              this.cdr.markForCheck();
            })
          );
        }),
        takeUntil(this.destroy$)
      )
      .subscribe((res) => {
        if (res?.success && res.data) {
          this.feed.set(res.data);
          if (res.data.selectedMonthCode && !this.selectedMonthCode()) {
            this.selectedMonthCode.set(res.data.selectedMonthCode);
          }
        }
      });

    this.searchInput$
      .pipe(debounceTime(180), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe((term) => {
        this.searchQuery.set(term);
        this.loadTrigger$.next({});
      });

    this.refreshSub = merge(this.expenseService.refresh$)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.loadTrigger$.next({});
      });

    this.loadTrigger$.next({ isInitialOrHard: true });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
    this.refreshSub?.unsubscribe();
  }

  ionViewWillEnter() {
    this.playHeaderAnim.set(false);
    requestAnimationFrame(() => {
      this.playHeaderAnim.set(true);
      this.cdr.markForCheck();
    });
  }

  handleRefresh(event: any) {
    void this.haptics.softTap();
    this.loadTrigger$.next({ onComplete: () => event?.target?.complete?.() });
  }

  filterExpenses(type: HistoryFilterType) {
    if (this.filterType() === type) return;
    void this.haptics.selection();
    this.filterType.set(type);
    this.loadTrigger$.next({});
  }

  selectRoomFilter(roomId: number | null) {
    const next = this.selectedRoomId() === roomId ? null : roomId;
    void this.haptics.selection();
    this.selectedRoomId.set(next);
    this.loadTrigger$.next({});
  }

  onSearchInput(event: Event) {
    const value = (event.target as HTMLInputElement)?.value ?? '';
    this.searchInput$.next(value);
  }

  clearSearch() {
    if (!this.searchQuery()) return;
    void this.haptics.softTap();
    this.searchQuery.set('');
    this.searchInput$.next('');
    this.loadTrigger$.next({});
  }

  resetAllFilters() {
    void this.haptics.softTap();
    this.filterType.set('all');
    this.selectedRoomId.set(null);
    this.searchQuery.set('');
    this.searchInput$.next('');
    this.loadTrigger$.next({});
  }

  previousMonth() {
    const prev = this.feed()?.previousMonthCode;
    if (!prev) return;
    void this.haptics.selection();
    this.selectedMonthCode.set(prev);
    this.selectedRoomId.set(null);
    this.loadTrigger$.next({});
  }

  nextMonth() {
    const next = this.feed()?.nextMonthCode;
    if (!next) return;
    void this.haptics.selection();
    this.selectedMonthCode.set(next);
    this.selectedRoomId.set(null);
    this.loadTrigger$.next({});
  }

  selectMonthOption(code: string) {
    if (!code || code === this.selectedMonthCode()) return;
    void this.haptics.selection();
    this.selectedMonthCode.set(code);
    this.selectedRoomId.set(null);
    this.loadTrigger$.next({});
  }

  openItemLedger(item: HistoryFeedItem) {
    if (!item?.roomId) return;
    void this.haptics.softTap();
    this.router.navigate(['/tabs/expenses'], {
      queryParams: {
        roomId: item.roomId,
        month: this.feed()?.selectedMonthCode || this.selectedMonthCode()
      }
    });
  }

  onScroll(event: any) {
    this.isSticky.set(event.detail.scrollTop > 60);
  }
}
