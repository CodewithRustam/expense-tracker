import { Component, Input, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { SettlementDetail } from 'src/app/core/models/Settlement/SettlementDetail';
import { ExpenseService } from 'src/app/core/services/expense';
import { Toastservice } from 'src/app/core/services/toastservice';
import { HapticService } from 'src/app/core/services/haptic.service';

export interface SettlementResponse {
  success: boolean;
  message?: string;
  data?: {
    settlements: SettlementDetail[];
  };
}

@Component({
  selector: 'app-settle-expense-modal',
  templateUrl: './settle-expense-modal.component.html',
  standalone: false
})
export class SettleExpenseModalComponent implements OnInit {
  @Input() user!: { memberId: number; memberName: string; netBalance: number };
  @Input() roomId!: number;
  @Input() formattedMonth!: string;

  @Input() preloadedSettlements: SettlementDetail[] = [];
  @Input() isPreloaded = false;

  settlementDetails: SettlementDetail[] = [];
  filteredMembers: SettlementDetail[] = [];
  selectedMember: SettlementDetail | null = null;
  isLoading = true;
  isSubmitting = false;

  constructor(
    private modalCtrl: ModalController,
    private expenseService: ExpenseService,
    private toast: Toastservice,
    private haptics: HapticService
  ) { }

  ngOnInit() {
    if (this.isPreloaded && this.preloadedSettlements.length > 0) {
      this.settlementDetails = this.preloadedSettlements;
      this.filteredMembers = [...this.settlementDetails];
      this.selectedMember = this.settlementDetails[0] ?? null;
      this.isLoading = false;
    } else {
      this.loadSettlementDetails();
    }
  }

  filterMembers(event: any) {
    const searchTerm = (event.target.value || '').toLowerCase();
    if (!searchTerm) {
      this.filteredMembers = [...this.settlementDetails];
    } else {
      this.filteredMembers = this.settlementDetails.filter(detail =>
        detail.toMemberName.toLowerCase().includes(searchTerm)
      );
    }
  }

  loadSettlementDetails() {
    this.isLoading = true;
    this.expenseService
      .getSettlementDetails(this.roomId, this.user.memberId, this.formattedMonth)
      .subscribe({
        next: (response: SettlementResponse) => {
          this.settlementDetails = response?.data?.settlements || [];
          this.filteredMembers = [...this.settlementDetails];
          this.selectedMember = this.settlementDetails.find(x => x.toMemberName) ?? null;
          this.isLoading = false;
        },
        error: () => {
          this.isLoading = false;
        },
      });
  }

  selectRecipient(detail: SettlementDetail) {
    void this.haptics.selection();
    this.selectedMember = detail;
  }

  confirmSettlement() {
    if (!this.selectedMember || this.isSubmitting) return;
    void this.haptics.medium();
    this.isSubmitting = true;

    this.expenseService.settleBalance(
      this.selectedMember,
      this.roomId,
      this.user.memberName,
      this.formattedMonth
    ).subscribe({
      next: () => {
        this.isSubmitting = false;
        void this.haptics.success();
        this.toast.success('Settlement successful!');
        this.modalCtrl.dismiss({ confirmed: true });
      },
      error: () => {
        this.isSubmitting = false;
        this.toast.error('Settlement failed. Please try again.');
      }
    });
  }

  closeModal() {
    void this.haptics.softTap();
    this.modalCtrl.dismiss();
  }
}
