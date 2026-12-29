import { Component, OnInit, OnDestroy, ChangeDetectionStrategy, signal, computed, inject, effect, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ExpenseService } from '../core/services/expense';
import { IonItemSliding, ModalController, NavController } from '@ionic/angular';
import { AuthService } from '../core/services/auth-service';
import { EditExpenseModal } from '../shared/modals/edit-expense-modal/edit-expense-modal.component';
import { SettleExpenseModalComponent, SettlementResponse } from '../shared/modals/settle-expense-modal/settle-expense-modal.component';
import { Toastservice } from '../core/services/toastservice';
import { GlobalModalComponent } from '../shared/modals/global-modal/global-modal.component';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { GroupService } from '../core/services/group';
import { Subscription, distinctUntilChanged, map, merge } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { SettlementDetail } from '../core/models/Settlement/SettlementDetail';
import { AddMemberModalComponent } from '../shared/modals/add-member-modal/add-member-modal.component';
import { RemoveMemberModalComponent } from '../shared/modals/remove-member-modal/remove-member-modal.component';
import { RoomActionsModalComponent } from '../shared/modals/room-actions-modal/room-actions-modal.component';
import { AddExpenseModalComponent } from '../add-expense/add-expense.component';
import { ScreenService } from '../core/services/screen.service';
import { HorizontalBarChartOptions, getSingleSeriesBarOptions } from '../core/utils/chart.config';

interface Expense {
  expenseId: number;
  roomId: number;
  item: string;
  amount: number;
  date: string;
  payerId: number;
  payerName: string;
  category: string;
  iconName: string;
  isEditShow: boolean;
  originalDate: string;
  splitType?: number;
  splits?: any[];
}

interface ExpenseDateGroup {
  date: string;
  expenses: any[];
  totalDayAmount?: number;
  expenseCount?: number;
}

@Component({
  selector: 'app-expenses',
  templateUrl: './expenses.page.html',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ExpensesPage implements OnInit, OnDestroy {
  // Services
  private expenseService = inject(ExpenseService);
  private route = inject(ActivatedRoute);
  private toast = inject(Toastservice);
  private authService = inject(AuthService);
  private modalCtrl = inject(ModalController);
  private groupService = inject(GroupService);
  private navCtrl = inject(NavController);
  public screen = inject(ScreenService);

  // Signal State
  months = signal<string[]>([]);
  users = signal<any[]>([]);
  selectedMonth = signal<string>('');
  selectedUser = signal<number | undefined>(undefined);
  roomId = signal<number | undefined>(undefined);
  roomName = signal<string>('');
  createdById = signal<string>('');
  isLoading = signal<boolean>(true);
  isLoadingExpenses = signal<boolean>(false);
  groups = signal<{ roomId: number | undefined; name: string }[]>([]);
  expenses = signal<Expense[]>([]);
  currentUserId = signal<string>('');
  groupedExpensesMap = signal<{ [userId: number]: ExpenseDateGroup[] }>({});

  settlementDataByUser = signal<{ [memberId: number]: SettlementDetail[] }>({});
  settlementLoadingByUser = signal<{ [memberId: number]: boolean }>({});

  // Computed Values
  isNextMonthDisabled = computed(() => {
    const currentIndex = this.months().indexOf(this.selectedMonth());
    return currentIndex === 0 || this.months().length === 0;
  });

  isPrevMonthDisabled = computed(() => {
    const currentIndex = this.months().indexOf(this.selectedMonth());
    return currentIndex === this.months().length - 1 || this.months().length === 0;
  });

  totalAllTime = computed(() => {
    return this.users().reduce((sum, user) => sum + (user.totalMemberExpense || 0), 0);
  });

  averageAmount = computed(() => {
    const usersList = this.users();
    return usersList.length ? this.totalAllTime() / usersList.length : 0;
  });

  hasExpensesInSelectedMonth = computed(() => {
    return this.users().some(user => user.expenses?.length);
  });

  selectedUserExpensesCount = computed(() => {
    const selId = this.selectedUser();
    const user = this.users().find(u => u.memberId === selId);
    return user?.expenses?.length || 0;
  });

  selectedUserTotalExpense = computed(() => {
    const selId = this.selectedUser();
    const user = this.users().find(u => u.memberId === selId);
    return user?.totalMemberExpense || 0;
  });

  isRoomCreator = computed(() => {
    return this.currentUserId() === this.createdById();
  });

  isCurrentUserRemoved = computed(() => {
    const rid = this.roomId();
    const matching = this.groupService.groups().find(g => g.roomId === rid);
    if (matching?.status?.toLowerCase() === 'removed') return true;
    return this.users().some(u => u.isSettleShow && !!u.leftDate);
  });

  isSticky = signal<boolean>(false);
  public playHeaderAnim = signal<boolean>(false);

  memberSpendChartOptions = computed<HorizontalBarChartOptions>(() => {
    const activeMembers = this.users().filter(u => !u.isPending);
    return getSingleSeriesBarOptions(
      this.screen.isDark(),
      activeMembers.map(u => (u.memberName || 'Member').split(' ')[0]),
      activeMembers.map(u => Number(u.totalMemberExpense || 0)),
      'Spent',
      '#6366f1',
      Math.max(135, activeMembers.length * 46 + 44)
    );
  });

  async openAddExpenseModal() {
    if (this.isCurrentUserRemoved()) {
      this.toast.error('You were removed from this group and can only view past months or settle balances.');
      return;
    }
    const groupsList = this.groupService.groups().length > 0 ? this.groupService.groups() : this.groups();
    const modal = await this.modalCtrl.create({
      component: AddExpenseModalComponent,
      componentProps: { groups: groupsList },
      cssClass: 'dynamic-height-modal'
    });
    await modal.present();
  }

  private refreshSub: Subscription | undefined;

  ionViewWillEnter() {
    this.playHeaderAnim.set(false);
    setTimeout(() => this.playHeaderAnim.set(true), 10);
  }

  ngOnInit() {
    const token = this.authService.getToken();
    if (token) {
      const decoded = this.authService.decodeToken(token);
      let uid = decoded?.nameid || decoded?.['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] || decoded?.id || decoded?.userId || decoded?.sub;
      this.currentUserId.set(uid);
    }

    this.route.queryParamMap
      .pipe(
        map(params => params.get('roomId')),
        map(id => id ? +id : undefined),
        distinctUntilChanged()
      )
      .subscribe(id => {
        if (!id) {
          this.toast.error('No group selected');
          return;
        }
        if (this.authService.isTokenExpired()) {
          this.authService.clearTokenAndRedirect();
          return;
        }

        this.roomId.set(id);
        this.loadInitialData();
      });

    this.refreshSub = merge(
      this.expenseService.refresh$,
      this.groupService.refresh$
    ).subscribe(() => {
      this.loadMonthlyExpenses();
    });
  }

  ngOnDestroy() {
    this.refreshSub?.unsubscribe();
  }

  async handleRefresh(event: any) {
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
    } catch {}

    const currentRoomId = this.roomId();
    if (!currentRoomId) {
      event.target.complete();
      return;
    }

    this.expenseService.getExpenses(currentRoomId, this.getFormattedMonth())
      .pipe(finalize(() => event.target.complete()))
      .subscribe({
        next: (response: any) => {
          if (response.success && response.data) {
            this.populateExpenses(response.data);
          } else {
            this.toast.error(response.message || 'Failed to refresh expenses');
          }
        },
        error: () => {
          this.toast.error('Failed to refresh expenses');
        }
      });
  }

  loadInitialData() {
    const currentRoomId = this.roomId();
    if (!currentRoomId) return;

    this.selectedUser.set(undefined);
    this.isLoadingExpenses.set(true);
    this.isLoading.set(true);

    this.expenseService.getExpenses(currentRoomId).subscribe({
      next: (response: any) => {
        this.isLoading.set(false);
        if (response.success && response.data) {
          this.populateExpenses(response.data);
        } else {
          this.toast.error(response.message || 'Failed to load expenses');
        }
        this.isLoadingExpenses.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.isLoadingExpenses.set(false);
        this.toast.error('Failed to load expenses');
      }
    });
  }

  populateExpenses(data: any) {
    if (data.roomName) this.roomName.set(data.roomName);
    if (data.createdByUserId) {
      this.createdById.set(data.createdByUserId);
    }

    if (data.availableMonths?.length) {
      this.months.set(data.availableMonths.map((month: string) => {
        const [year, monthNum] = month.split('-');
        return new Date(Number(year), Number(monthNum) - 1).toLocaleString('default', { month: 'long', year: 'numeric' });
      }));
    }

    this.groups.set([{ roomId: this.roomId(), name: this.roomName() || 'Unnamed Group' }]);

    const newUsers = data.membersSummary.map((member: any) => ({
      ...member,
      expenses: []
    }));
    this.users.set(newUsers);

    this.selectedMonth.set(data.selectedMonth
      ? new Date(data.selectedMonth).toLocaleString('default', { month: 'long', year: 'numeric' })
      : this.months()[this.months().length - 1] || '');

    if (!this.selectedUser() || !newUsers.some((u: any) => u.memberId === this.selectedUser())) {
      const currentUserInRoom = newUsers.find((u: any) => u.memberId === this.currentUserId());
      this.selectedUser.set(currentUserInRoom ? currentUserInRoom.memberId : newUsers[0]?.memberId);
    }

    this.expenses.set(data.expenses);
    this.assignExpensesToUsers(data.expenses);
    this.prepareGroupedExpenses();

    const currentUser = this.selectedUser();
    if (currentUser) {
      this.loadSettlementsForUser(currentUser);
    }
  }

  loadMonthlyExpenses() {
    const currentRoomId = this.roomId();
    const currentSelectedMonth = this.selectedMonth();
    if (!currentRoomId || !currentSelectedMonth) return;

    this.isLoadingExpenses.set(true);

    const [monthName, year] = currentSelectedMonth.split(' ');
    const monthIndex = new Date(`${monthName} 1, ${year}`).getMonth() + 1;
    const formattedMonth = `${year}-${monthIndex.toString().padStart(2, '0')}`;

    this.expenseService.getExpenses(currentRoomId, formattedMonth).subscribe({
      next: (response: any) => {
        this.isLoadingExpenses.set(false);
        if (response.success && response.data) {
          this.populateExpenses(response.data);
        }
      },
      error: () => {
        this.isLoadingExpenses.set(false);
        this.toast.error(`Error fetching monthly expenses`);
      }
    });
  }

  assignExpensesToUsers(expenses: Expense[]) {
    const currentUsers = [...this.users()];
    currentUsers.forEach(u => (u.expenses = []));

    expenses.forEach(exp => {
      const user = currentUsers.find(u => u.memberId === exp.payerId);
      if (user) {
        const date = new Date(exp.date);
        user.expenses.push({
          ...exp,
          roomId: exp.roomId ?? this.roomId()!,
          date: date.toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
          originalDate: exp.date.split('T')[0]
        });
      }
    });
    this.users.set(currentUsers);
  }

  previousMonth() {
    const currentIndex = this.months().indexOf(this.selectedMonth());
    if (currentIndex < this.months().length - 1) {
      this.selectedMonth.set(this.months()[currentIndex + 1]);
      this.loadMonthlyExpenses();
    }
  }

  nextMonth() {
    const currentIndex = this.months().indexOf(this.selectedMonth());
    if (currentIndex > 0) {
      this.selectedMonth.set(this.months()[currentIndex - 1]);
      this.loadMonthlyExpenses();
    }
  }

  async openEditExpenseModal(expense: Expense) {
    const modal = await this.modalCtrl.create({
      component: EditExpenseModal,
      componentProps: {
        expense: { ...expense, roomId: expense.roomId ?? this.roomId() },
        groups: this.groups()
      },
      cssClass: 'dynamic-height-modal'
    });

    await modal.present();
  }

  async deleteExpense(expense: any, slidingItem?: IonItemSliding) {
    if (slidingItem) {
      try {
        await slidingItem.close();
      } catch {}
    }

    const modal = await this.modalCtrl.create({
      component: GlobalModalComponent,
      backdropDismiss: true,
      cssClass: 'global-modal',
      mode: 'ios',
      componentProps: {
        message: `Do you want to remove <strong>${expense.item}</strong>?`,
        confirmText: 'Delete',
        danger: true
      }
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();

    if (data === true) {
      await Haptics.impact({ style: ImpactStyle.Medium });

      this.expenseService.deleteExpense(expense.expenseId).subscribe({
        next: (res) => {
          if (res.success) {
            this.toast.success(res.message);
          }
        },
        error: () => {
          this.toast.error('Could not delete expense');
        }
      });
    }
  }

  private getFormattedMonth(): string | undefined {
    const currentMonth = this.selectedMonth();
    if (!currentMonth) return undefined;

    const [monthName, year] = currentMonth.split(' ');
    const tempDate = new Date(`${monthName} 1, ${year}`);
    if (isNaN(tempDate.getTime())) return undefined;

    const monthIndex = tempDate.getMonth() + 1;
    return `${year}-${monthIndex.toString().padStart(2, '0')}`;
  }

  async openSettleModal(user: any) {
    const formattedMonth = this.getFormattedMonth();
    const currentSettlementData = this.settlementDataByUser();
    const preloadedSettlements = currentSettlementData[user.memberId] || [];

    const modal = await this.modalCtrl.create({
      component: SettleExpenseModalComponent,
      componentProps: {
        roomId: this.roomId(),
        user,
        formattedMonth,
        preloadedSettlements,
        isPreloaded: preloadedSettlements.length > 0
      },
      cssClass: 'dynamic-height-modal'
    });

    await modal.present();
  }

  // UI Helpers
  selectUser(id: number) {
    this.selectedUser.set(id);
    const currentSettlementData = this.settlementDataByUser();
    const currentLoading = this.settlementLoadingByUser();

    if (!currentSettlementData[id] && !currentLoading[id]) {
      this.loadSettlementsForUser(id);
    }
  }

  @ViewChild('transactionLedger') transactionLedger?: any;

  onScroll(event: any) {
    this.isSticky.set(event.detail.scrollTop > 150);
    this.transactionLedger?.closeAllSliding();
  }

  groupExpensesByDate(expenses: any[]): ExpenseDateGroup[] {
    if (!expenses || expenses.length === 0) return [];

    const sortedExpenses = [...expenses].sort((a, b) => {
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });

    const groups: { [key: string]: any[] } = {};

    sortedExpenses.forEach(exp => {
      const dateKey = this.formatGroupDate(exp.date);
      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(exp);
    });

    return Object.keys(groups)
      .sort((a, b) => this.getDatePriority(a) - this.getDatePriority(b))
      .map(date => ({
        date,
        expenses: groups[date],
        totalDayAmount: groups[date].reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0),
        expenseCount: groups[date].length
      }));
  }

  formatGroupDate(dateStr: string): string {
    const d = new Date(dateStr);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (d.toDateString() === today.toDateString()) return 'Today';
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';

    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short'
    });
  }

  private getDatePriority(label: string): number {
    if (label === 'Today') return 0;
    if (label === 'Yesterday') return 1;
    return 2;
  }

  prepareGroupedExpenses() {
    const currentUsers = this.users();
    if (!currentUsers) return;

    const newMap: { [userId: number]: ExpenseDateGroup[] } = {};
    currentUsers.forEach(user => {
      newMap[user.memberId] = this.groupExpensesByDate(user.expenses || []);
    });
    this.groupedExpensesMap.set(newMap);
  }

  loadSettlementsForUser(memberId: number) {
    const currentSelectedMonth = this.selectedMonth();
    const currentRoomId = this.roomId();
    if (!currentSelectedMonth || !currentRoomId) return;

    const [monthName, year] = currentSelectedMonth.split(' ');
    const monthIndex = new Date(`${monthName} 1, ${year}`).getMonth() + 1;
    const formattedMonth = `${year}-${monthIndex.toString().padStart(2, '0')}`;

    this.settlementLoadingByUser.update(state => ({ ...state, [memberId]: true }));

    this.expenseService
      .getSettlementDetails(currentRoomId, memberId, formattedMonth)
      .subscribe({
        next: (response: SettlementResponse) => {
          this.settlementDataByUser.update(state => ({
            ...state,
            [memberId]: response?.data?.settlements || []
          }));
          this.settlementLoadingByUser.update(state => ({ ...state, [memberId]: false }));
        },
        error: () => {
          this.settlementLoadingByUser.update(state => ({ ...state, [memberId]: false }));
        }
      });
  }

  async openAddMemberModal() {
    if (this.isCurrentUserRemoved()) return;
    const currentRoomId = this.roomId();
    if (!currentRoomId) return;

    const modal = await this.modalCtrl.create({
      component: AddMemberModalComponent,
      componentProps: { roomId: currentRoomId, roomName: this.roomName() },
      cssClass: 'dynamic-height-modal'
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();

    if (data?.added) {
      if (this.selectedMonth()) {
        this.loadMonthlyExpenses();
      } else {
        this.loadInitialData();
      }
    }
  }

  async removeUser() {
    const currentRoomId = this.roomId();
    if (!currentRoomId) return;

    // Optional: filter out the current user if they shouldn't remove themselves
    const otherUsers = this.users().filter(u => u.memberId !== this.currentUserId());

    const modal = await this.modalCtrl.create({
      component: RemoveMemberModalComponent,
      componentProps: {
        roomId: currentRoomId,
        users: otherUsers
      },
      breakpoints: [0, 0.5, 0.75, 1],
      initialBreakpoint: 0.5,
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();

    if (data?.removed) {
      if (this.selectedMonth()) {
        this.loadMonthlyExpenses();
      } else {
        this.loadInitialData();
      }
    }
  }

  async deleteGroup() {
    const currentRoomId = this.roomId();
    if (!currentRoomId) return;

    const modal = await this.modalCtrl.create({
      component: GlobalModalComponent,
      backdropDismiss: true,
      cssClass: 'global-modal',
      mode: 'ios',
      componentProps: {
        message: 'Are you sure you want to completely delete this group? This action cannot be undone.',
        confirmText: 'Delete',
        danger: true
      }
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();

    if (data === true) {
      this.isLoading.set(true);
      this.groupService.deleteGroup(currentRoomId).subscribe({
        next: async (res) => {
          this.isLoading.set(false);
          if (res.success || res.isSuccess || res.Success) {
            this.toast.success('Group deleted successfully');
            this.navCtrl.navigateRoot('/tabs/home');
          } else {
            this.toast.error(res.message || res.Message || 'Failed to delete group');
          }
        },
        error: (err) => {
          this.isLoading.set(false);
          this.toast.error(err.error?.message || err.error?.Message || 'Failed to delete group');
        }
      });
    }
  }

  async openRoomOptions() {
    const currentRoomId = this.roomId();
    if (!currentRoomId) return;

    const activeMembers = this.users().filter(u => !u.isPending && !u.leftDate);
    const modal = await this.modalCtrl.create({
      component: RoomActionsModalComponent,
      componentProps: {
        roomId: currentRoomId,
        roomName: this.roomName(),
        formattedMonth: this.getFormattedMonth(),
        monthLabel: this.selectedMonth(),
        isRoomCreator: this.isRoomCreator(),
        canLeave: activeMembers.length > 1,
        isRemoved: this.isCurrentUserRemoved()
      },
      cssClass: 'dynamic-height-modal'
    });

    await modal.present();
    const { data } = await modal.onDidDismiss();

    if (data?.renamed && data?.name) {
      this.roomName.set(data.name);
      this.groups.set([{ roomId: currentRoomId, name: data.name }]);
    } else if (data?.action === 'remove-member') {
      await this.removeUser();
    } else if (data?.action === 'leave-group') {
      await this.leaveGroup();
    } else if (data?.action === 'delete-group') {
      await this.deleteGroup();
    }
  }

  async leaveGroup() {
    const currentRoomId = this.roomId();
    if (!currentRoomId) return;

    const modal = await this.modalCtrl.create({
      component: GlobalModalComponent,
      backdropDismiss: true,
      cssClass: 'global-modal',
      mode: 'ios',
      componentProps: {
        message: `Leave <strong>${this.roomName() || 'this group'}</strong>? Existing expenses stay in group history.`,
        confirmText: 'Leave',
        danger: true
      }
    });
    await modal.present();
    const { data } = await modal.onDidDismiss();
    if (data !== true) return;

    this.groupService.leaveGroup(currentRoomId).subscribe({
      next: (res) => {
        if (res?.success) {
          this.toast.success(res.message || 'You have left the group.');
          this.navCtrl.navigateRoot('/tabs/home');
        } else {
          this.toast.error(res?.message || 'Could not leave group.');
        }
      },
      error: (err) => this.toast.error(err?.error?.message || err?.message || 'Could not leave group.')
    });
  }
}