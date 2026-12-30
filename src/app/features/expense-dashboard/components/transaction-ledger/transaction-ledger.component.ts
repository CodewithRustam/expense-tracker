import { Component, EventEmitter, Input, Output, OnInit, OnDestroy, HostListener, ViewChildren, QueryList, ChangeDetectorRef, inject } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { HapticService } from '../../../../core/services/haptic.service';
import { ScreenService } from '../../../../core/services/screen.service';

@Component({
  selector: 'app-transaction-ledger',
  templateUrl: './transaction-ledger.component.html',
  standalone: false,
})
export class TransactionLedgerComponent implements OnInit, OnDestroy {
  @Input() isLoadingExpenses = false;
  @Input() users: any[] = [];
  @Input() selectedUser: number | undefined;
  @Input() currentUserId!: string;
  @Input() isRoomCreator: boolean = false;
  @Input() groupedExpensesMap: { [key: string]: any[] } = {};
  @Input() totalRoomAmount: number = 0;

  private ionContent = inject(IonContent, { optional: true });
  private cdr = inject(ChangeDetectorRef);
  public screen = inject(ScreenService);
  private haptics = inject(HapticService);
  private scrollSub?: Subscription;

  @Output() onEditExpense = new EventEmitter<any>();
  @Output() onDeleteExpense = new EventEmitter<{ expense: any, slidingItem: any }>();
  @Output() onSelectUser = new EventEmitter<number>();
  @Output() onAddExpense = new EventEmitter<void>();

  canEdit(exp: any): boolean {
    if (this.isCurrentSelectedUserSettled) return false;
    return !!exp?.isEditShow;
  }

  canDelete(exp: any): boolean {
    if (this.isCurrentSelectedUserSettled) return false;
    return !!exp?.isEditShow;
  }

  canSlide(exp: any): boolean {
    if (this.screen.isTabletOrUp()) return false;
    return this.canEdit(exp) || this.canDelete(exp);
  }

  searchQuery: string = '';
  selectedCategoryFilter: string = 'all';

  readonly categoryFilters = [
    { id: 'all', label: 'All', icon: 'layers-outline' },
    { id: 'veg', label: 'Veg & Grocery', icon: 'leaf-outline' },
    { id: 'cook', label: 'Cooking & Food', icon: 'restaurant-outline' },
    { id: 'dairy', label: 'Dairy & Milk', icon: 'cafe-outline' },
    { id: 'utility', label: 'Bills & Utilities', icon: 'flash-outline' },
    { id: 'misc', label: 'Other', icon: 'receipt-outline' }
  ];

  trackByGroup(_index: number, group: any): string {
    return group?.date || String(_index);
  }

  trackByExpense(_index: number, exp: any): any {
    return exp?.expenseId ?? _index;
  }

  getCategoryBadgeClass(category: string | undefined): string {
    const c = category?.toLowerCase() || '';
    if (c.includes('veg')) return 'badge-veg';
    if (c.includes('util') || c.includes('bill') || c.includes('power') || c.includes('electric')) return 'badge-utility';
    if (c.includes('dairy') || c.includes('milk') || c.includes('curd')) return 'badge-dairy';
    if (c.includes('cook') || c.includes('essential') || c.includes('masala') || c.includes('grain') || c.includes('rice') || c.includes('food') || c.includes('meat') || c.includes('chicken') || c.includes('gosht')) return 'badge-cook';
    if (c.includes('misc') || c.includes('other')) return 'badge-misc';
    return 'badge-default';
  }

  getCategoryIcon(category: string | undefined, defaultIcon?: string): string {
    if (defaultIcon && defaultIcon.trim().length > 0) return defaultIcon;
    const c = category?.toLowerCase() || '';
    if (c.includes('veg')) return 'fa-solid fa-leaf';
    if (c.includes('util') || c.includes('bill') || c.includes('power') || c.includes('electric')) return 'fa-solid fa-bolt';
    if (c.includes('dairy') || c.includes('milk') || c.includes('curd')) return 'fa-solid fa-glass-water';
    if (c.includes('cook') || c.includes('essential') || c.includes('masala') || c.includes('food') || c.includes('grain') || c.includes('rice') || c.includes('meat') || c.includes('chicken') || c.includes('gosht')) return 'fa-solid fa-utensils';
    if (c.includes('travel')) return 'fa-solid fa-plane';
    return 'fa-solid fa-receipt';
  }

  getCategoryGradientClass(category: string | undefined): string {
    const c = category?.toLowerCase() || '';
    if (c.includes('veg')) return 'cat-grad-veg';
    if (c.includes('util') || c.includes('bill') || c.includes('power') || c.includes('electric')) return 'cat-grad-util';
    if (c.includes('dairy') || c.includes('milk') || c.includes('curd')) return 'cat-grad-dairy';
    if (c.includes('cook') || c.includes('essential') || c.includes('masala') || c.includes('food') || c.includes('grain') || c.includes('rice') || c.includes('meat') || c.includes('chicken') || c.includes('gosht')) return 'cat-grad-cook';
    if (c.includes('travel')) return 'cat-grad-travel';
    return 'cat-grad-misc';
  }

  getIconColor(iconName: string | undefined): string {
    if (!iconName) return 'var(--accent)';
    const iconMap: any = {
      'fa-solid fa-leaf': '#10b981',
      'fa-solid fa-drumstick-bite': '#f43f5e',
      'fa-solid fa-burn': '#f59e0b',
      'fa-solid fa-utensils': '#f59e0b',
      'fa-solid fa-bolt': '#0ea5e9',
      'fa-solid fa-glass-water': '#8b5cf6',
      'fa-solid fa-receipt': '#ec4899'
    };
    return iconMap[iconName] || 'var(--accent)';
  }

  get isCurrentSelectedUserSettled(): boolean {
    if (!this.users || this.selectedUser === undefined) return false;
    const user = this.users.find(u => u.memberId === this.selectedUser);
    return user?.badgeText === 'Settled up';
  }

  hasExpenses(): boolean {
    if (this.selectedUser === undefined) return false;
    const list = this.groupedExpensesMap[this.selectedUser];
    return !!(list && list.length);
  }

  get selectedMemberObj(): any {
    if (!this.users || this.selectedUser === undefined) return null;
    return this.users.find(u => u.memberId === this.selectedUser) || null;
  }

  get otherSpenders(): any[] {
    if (!this.users) return [];
    return this.users.filter(
      u => u.memberId !== this.selectedUser && (u.expenses?.length > 0 || (u.totalMemberExpense || 0) > 0)
    );
  }

  getSharedExpensesForSelectedUser(): any[] {
    if (!this.users || this.selectedUser === undefined) return [];
    const results: any[] = [];
    for (const u of this.users) {
      if (u.memberId === this.selectedUser || !u.expenses?.length) continue;
      for (const exp of u.expenses) {
        const share = this.getShareForMember(exp, this.selectedUser);
        if (share !== null && share > 0) {
          results.push({ ...exp, memberShare: share, paidByName: u.memberName || exp.payerName });
        }
      }
    }
    return results.slice(0, 6);
  }

  private getShareForMember(exp: any, memberId: number): number | null {
    if (exp?.splits && exp.splits.length > 0) {
      const found = exp.splits.find((s: any) => s.memberId === memberId);
      return found ? found.owedAmount : null;
    }
    const activeMembers = (this.users || []).filter(u => !u.isPending);
    const count = activeMembers.length || 1;
    return Math.round((Number(exp?.amount || 0) / count) * 100) / 100;
  }

  switchToMember(memberId: number) {
    void this.haptics.selection();
    this.onSelectUser.emit(memberId);
  }

  triggerAddExpense() {
    void this.haptics.softTap();
    this.onAddExpense.emit();
  }

  getFilteredGroups(): any[] {
    if (this.selectedUser === undefined) return [];
    const list = this.groupedExpensesMap[this.selectedUser];
    if (!list || !list.length) return [];

    const query = this.searchQuery.trim().toLowerCase();
    const cat = this.selectedCategoryFilter;

    if (!query && cat === 'all') {
      return list;
    }

    return list
      .map(group => {
        const filteredExpenses = (group.expenses || []).filter((exp: any) => {
          const matchesQuery = !query ||
            (exp.item && exp.item.toLowerCase().includes(query)) ||
            (exp.category && exp.category.toLowerCase().includes(query));

          let matchesCat = true;
          if (cat !== 'all') {
            const expCat = (exp.category || '').toLowerCase();
            if (cat === 'veg') matchesCat = expCat.includes('veg');
            else if (cat === 'utility') matchesCat = expCat.includes('util') || expCat.includes('bill') || expCat.includes('power') || expCat.includes('electric');
            else if (cat === 'dairy') matchesCat = expCat.includes('dairy') || expCat.includes('milk');
            else if (cat === 'cook') matchesCat = expCat.includes('cook') || expCat.includes('essential') || expCat.includes('masala') || expCat.includes('food');
            else if (cat === 'misc') matchesCat = expCat.includes('misc') || expCat.includes('other');
          }

          return matchesQuery && matchesCat;
        });

        const totalDayAmount = filteredExpenses.reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0);

        return {
          ...group,
          expenses: filteredExpenses,
          totalDayAmount,
          expenseCount: filteredExpenses.length
        };
      })
      .filter(group => group.expenses && group.expenses.length > 0);
  }

  totalFilteredCount(): number {
    const groups = this.getFilteredGroups();
    return groups.reduce((count, g) => count + (g.expenses?.length || 0), 0);
  }

  @ViewChildren('slidingItem') slidingItems!: QueryList<any>;

  private lastDragTimestamp = 0;
  private activeSlidingItem: any = null;
  private hasTriggeredHaptic = false;

  ngOnInit() {
    if (this.ionContent?.ionScroll) {
      this.scrollSub = this.ionContent.ionScroll.subscribe(() => {
        this.closeAllSliding();
      });
    }
  }

  ngOnDestroy() {
    this.scrollSub?.unsubscribe();
  }

  setCategoryFilter(catId: string) {
    this.closeAllSliding();
    if (this.selectedCategoryFilter !== catId) {
      void this.haptics.selection();
    }
    this.selectedCategoryFilter = catId;
  }

  clearSearch() {
    this.closeAllSliding();
    void this.haptics.softTap();
    this.searchQuery = '';
  }

  public closeAllSliding() {
    if (this.activeSlidingItem) {
      try {
        this.activeSlidingItem.close();
      } catch {}
      this.activeSlidingItem = null;
    }
    if (this.slidingItems) {
      this.slidingItems.forEach(item => {
        try {
          item.close();
        } catch {}
      });
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (!this.activeSlidingItem) return;
    if (Date.now() - this.lastDragTimestamp < 350) return;
    const target = event?.target as HTMLElement;
    if (target && !target.closest('.tl-slide-item')) {
      this.closeAllSliding();
    }
  }

  onSlidingDrag(slidingItem: any, exp: any, event?: any) {
    this.lastDragTimestamp = Date.now();
    this.activeSlidingItem = slidingItem;

    const amount = event?.detail?.amount || 0;
    const ratio = event?.detail?.ratio || 0;

    if (Math.abs(amount) > 15 || Math.abs(ratio) > 0.1) {
      if (exp?.expenseId !== undefined && this.expandedExpenseIds.has(exp.expenseId)) {
        this.expandedExpenseIds.delete(exp.expenseId);
        this.cdr.markForCheck();
      }
    }

    if (Math.abs(amount) > 60 || Math.abs(ratio) > 0.5) {
      if (!this.hasTriggeredHaptic) {
        this.hasTriggeredHaptic = true;
        void this.haptics.softTap();
      }
    } else {
      this.hasTriggeredHaptic = false;
    }
  }

  onSlidingEnd(slidingItem: any) {
    this.hasTriggeredHaptic = false;
    this.activeSlidingItem = slidingItem;
  }

  editExpense(expense: any, slidingItem?: any, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    if (slidingItem) {
      try {
        slidingItem.close();
      } catch {}
    }
    this.activeSlidingItem = null;
    void this.haptics.medium();
    this.onEditExpense.emit(expense);
  }

  deleteExpense(expense: any, slidingItem?: any, event?: Event) {
    if (event) {
      event.stopPropagation();
    }
    this.activeSlidingItem = null;
    void this.haptics.medium();
    this.onDeleteExpense.emit({ expense, slidingItem });
  }

  // --- Shared With & Breakdown Helpers ---
  expandedExpenseIds = new Set<number>();

  getMemberName(memberId: number): string {
    const u = this.users?.find(user => user.memberId === memberId);
    return u?.memberName || u?.name || `Member ${memberId}`;
  }

  get currentMember(): any | undefined {
    if (!this.users || !this.users.length) return undefined;
    const bySettle = this.users.find(u => u.isSettleShow);
    if (bySettle) return bySettle;
    if (this.currentUserId) {
      return this.users.find(u => u.applicationUserId === this.currentUserId || u.memberId === this.currentUserId);
    }
    return undefined;
  }

  get isUserInRoom(): boolean {
    return !!this.currentMember;
  }

  isCurrentUser(memberId: number): boolean {
    const current = this.currentMember;
    return current ? current.memberId === memberId : false;
  }

  getExpenseParticipants(exp: any): { memberId: number; name: string; owedAmount: number }[] {
    if (exp?.splits && exp.splits.length > 0) {
      const validSplits = exp.splits.filter((s: any) => s.owedAmount > 0);
      const list = validSplits.length > 0 ? validSplits : exp.splits;
      return list.map((s: any) => ({
        memberId: s.memberId,
        name: s.memberName || this.getMemberName(s.memberId),
        owedAmount: s.owedAmount ?? (exp.amount / list.length)
      }));
    }

    if (this.users && this.users.length > 0) {
      const splitAmount = Math.round((exp.amount / this.users.length) * 100) / 100;
      return this.users.map(u => ({
        memberId: u.memberId,
        name: u.memberName || u.name,
        owedAmount: splitAmount
      }));
    }

    return [];
  }

  isSharedWithAll(exp: any): boolean {
    const participants = this.getExpenseParticipants(exp);
    const totalRoomMembers = this.users?.length || 0;
    return totalRoomMembers > 0 && participants.length >= totalRoomMembers;
  }

  isSharedWithMultiple(exp: any): boolean {
    return this.getExpenseParticipants(exp).length > 1;
  }

  getSharedWithSummary(exp: any): string {
    const participants = this.getExpenseParticipants(exp);
    if (!participants.length) return 'Everyone';

    const totalRoomMembers = this.users?.length || 0;
    if (totalRoomMembers > 0 && participants.length >= totalRoomMembers) {
      return `All (${participants.length})`;
    }

    if (participants.length === 1) {
      return `${participants[0].name.split(' ')[0]} (Solo)`;
    }

    if (participants.length === 2) {
      return `${participants[0].name.split(' ')[0]}, ${participants[1].name.split(' ')[0]}`;
    }

    const firstTwo = participants.slice(0, 2).map(p => p.name.split(' ')[0]).join(', ');
    const remaining = participants.length - 2;
    return `${firstTwo} +${remaining}`;
  }

  getFullSharedNames(exp: any): string {
    const participants = this.getExpenseParticipants(exp);
    return participants.map(p => p.name).join(', ');
  }

  getUserShare(exp: any): number | null {
    const current = this.currentMember;
    if (!current) return null;
    const participants = this.getExpenseParticipants(exp);
    const mySplit = participants.find(p => p.memberId === current.memberId);
    return mySplit ? mySplit.owedAmount : null;
  }

  getMemberInitial(name: string | undefined): string {
    if (!name || !name.trim()) return '?';
    return name.trim().charAt(0).toUpperCase();
  }

  isExpanded(exp: any): boolean {
    return exp?.expenseId !== undefined && this.expandedExpenseIds.has(exp.expenseId);
  }

  async toggleExpenseDetails(exp: any, slidingItem?: any, event?: Event) {
    if (event) {
      event.stopPropagation();
    }

    if (Date.now() - this.lastDragTimestamp < 350) {
      return;
    }

    if (slidingItem && !this.screen.isTabletOrUp()) {
      try {
        const openAmount = await slidingItem.getOpenAmount();
        if (openAmount !== 0) {
          await slidingItem.close();
          this.activeSlidingItem = null;
          this.cdr.markForCheck();
          return;
        }
      } catch {}
    }

    if (!exp || exp.expenseId === undefined) return;

    void this.haptics.softTap();

    if (this.expandedExpenseIds.has(exp.expenseId)) {
      this.expandedExpenseIds.delete(exp.expenseId);
    } else {
      if (this.activeSlidingItem) {
        try {
          this.activeSlidingItem.close();
        } catch {}
        this.activeSlidingItem = null;
      }
      this.expandedExpenseIds.add(exp.expenseId);
    }

    this.cdr.markForCheck();
  }
}
