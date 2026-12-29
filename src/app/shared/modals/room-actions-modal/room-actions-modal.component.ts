import { Component, Input, OnInit } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { ModalController } from '@ionic/angular';
import { finalize } from 'rxjs/operators';
import { ExpenseService } from '../../../core/services/expense';
import { GroupService } from '../../../core/services/group';
import { Toastservice } from '../../../core/services/toastservice';

type SheetView = 'menu' | 'rename' | 'settlements' | 'invitations';

@Component({
  selector: 'app-room-actions-modal',
  templateUrl: './room-actions-modal.component.html',
  standalone: false,
})
export class RoomActionsModalComponent implements OnInit {
  @Input() roomId!: number;
  @Input() roomName: string = '';
  @Input() formattedMonth?: string;
  @Input() monthLabel: string = '';
  @Input() isRoomCreator: boolean = false;
  @Input() canLeave: boolean = false;
  @Input() isRemoved: boolean = false;

  view: SheetView = 'menu';
  renameInput: string = '';
  errorMsg: string = '';
  isSubmitting = false;
  isLoadingList = false;
  exportingFormat: 'pdf' | 'csv' | null = null;
  busyItemId: number | null = null;

  settlements: any[] = [];
  invitations: any[] = [];

  constructor(
    private modalCtrl: ModalController,
    private groupService: GroupService,
    private expenseService: ExpenseService,
    private toast: Toastservice
  ) {}

  ngOnInit() {
    this.renameInput = this.roomName || '';
  }

  get headerTitle(): string {
    switch (this.view) {
      case 'rename':
        return 'Rename Group';
      case 'settlements':
        return 'Settlement History';
      case 'invitations':
        return 'Group Invitations';
      default:
        return 'Group Options';
    }
  }

  backToMenu() {
    this.errorMsg = '';
    this.view = 'menu';
  }

  dismiss(data?: any) {
    this.modalCtrl.dismiss(data);
  }

  triggerAction(action: 'remove-member' | 'leave-group' | 'delete-group') {
    this.dismiss({ action });
  }

  openRename() {
    this.renameInput = this.roomName || '';
    this.errorMsg = '';
    this.view = 'rename';
  }

  saveRename() {
    const name = this.renameInput.trim();
    if (!name) {
      this.errorMsg = 'Group name is required.';
      return;
    }
    this.errorMsg = '';
    this.isSubmitting = true;

    this.groupService.updateGroup(this.roomId, { name })
      .pipe(finalize(() => (this.isSubmitting = false)))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            const updatedName = res.data?.name || name;
            this.roomName = updatedName;
            this.toast.success(res.message || 'Group renamed successfully.');
            this.dismiss({ renamed: true, name: updatedName });
          } else {
            this.errorMsg = res?.message || 'Could not rename group.';
          }
        },
        error: (err) => {
          this.errorMsg = err?.error?.message || err?.message || 'Could not rename group.';
        }
      });
  }

  openSettlements() {
    this.view = 'settlements';
    this.isLoadingList = true;
    this.expenseService.getRoomSettlements(this.roomId, this.formattedMonth)
      .pipe(finalize(() => (this.isLoadingList = false)))
      .subscribe({
        next: (res) => {
          this.settlements = res?.success && Array.isArray(res?.data) ? res.data : [];
        },
        error: (err) => {
          this.toast.error(err?.message || 'Failed to load settlements.');
        }
      });
  }

  deleteSettlement(settlement: any) {
    this.busyItemId = settlement.settlementId;
    this.expenseService.deleteSettlement(settlement.settlementId)
      .pipe(finalize(() => (this.busyItemId = null)))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.settlements = this.settlements.filter(s => s.settlementId !== settlement.settlementId);
            this.toast.success(res.message || 'Settlement deleted.');
          } else {
            this.toast.error(res?.message || 'Failed to delete settlement.');
          }
        },
        error: (err) => {
          this.toast.error(err?.message || 'Failed to delete settlement.');
        }
      });
  }

  openInvitations() {
    this.view = 'invitations';
    this.isLoadingList = true;
    this.groupService.getRoomInvitations(this.roomId)
      .pipe(finalize(() => (this.isLoadingList = false)))
      .subscribe({
        next: (res) => {
          this.invitations = res?.success && Array.isArray(res?.data) ? res.data : [];
        },
        error: (err) => {
          this.toast.error(err?.error?.message || err?.message || 'Failed to load invitations.');
        }
      });
  }

  resendInvitation(inv: any) {
    this.busyItemId = inv.id;
    this.groupService.resendInvitation(inv.id)
      .pipe(finalize(() => (this.busyItemId = null)))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            inv.status = 'Pending';
            if (res?.data?.token) {
              inv.token = res.data.token;
            }
            this.toast.success(res.message || 'Invitation resent.');
          } else {
            this.toast.error(res?.message || 'Failed to resend invitation.');
          }
        },
        error: (err) => {
          this.toast.error(err?.error?.message || err?.message || 'Failed to resend invitation.');
        }
      });
  }

  revokeInvitation(inv: any) {
    this.busyItemId = inv.id;
    this.groupService.revokeInvitation(inv.id)
      .pipe(finalize(() => (this.busyItemId = null)))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            inv.status = 'Revoked';
            this.toast.success(res.message || 'Invitation revoked.');
          } else {
            this.toast.error(res?.message || 'Failed to revoke invitation.');
          }
        },
      error: (err) => {
        this.toast.error(err?.error?.message || err?.message || 'Failed to revoke invitation.');
      }
    });
  }

  async copyInvitationLink(inv: any) {
    if (!inv?.token) {
      this.toast.error('Invite link unavailable. Click Resend to generate a fresh link.');
      return;
    }

    const baseUrl = Capacitor.isNativePlatform()
      ? 'https://splitx-exp.netlify.app'
      : window.location.origin;
    const inviteUrl = `${baseUrl}/join-room?token=${inv.token}`;

    try {
      await navigator.clipboard.writeText(inviteUrl);
      this.toast.success('Invitation link copied to clipboard.');
    } catch {
      this.toast.error('Could not copy link automatically.');
    }
  }

  exportReport(format: 'pdf' | 'csv') {
    this.exportingFormat = format;
    const isMobileOrNative = Capacitor.isNativePlatform() || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (isMobileOrNative) {
      this.expenseService.createExportDownloadLink(this.roomId, this.formattedMonth, format)
        .pipe(finalize(() => (this.exportingFormat = null)))
        .subscribe({
          next: (res: any) => {
            const downloadUrl = res?.downloadUrl;
            if (res?.success && downloadUrl) {
              if (Capacitor.isNativePlatform()) {
                window.open(downloadUrl, '_system');
              } else {
                window.location.assign(downloadUrl);
              }
              this.toast.success(`Opening ${format.toUpperCase()} download... Check your Downloads folder.`);
              this.dismiss();
            } else {
              this.toast.error(res?.message || `Failed to export ${format.toUpperCase()} report.`);
            }
          },
          error: (err) => {
            this.toast.error(err?.message || `Failed to export ${format.toUpperCase()} report.`);
          }
        });
      return;
    }

    this.expenseService.exportRoomReport(this.roomId, this.formattedMonth, format)
      .pipe(finalize(() => (this.exportingFormat = null)))
      .subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          const safeRoom = (this.roomName || `Room_${this.roomId}`).replace(/[^a-zA-Z0-9_-]+/g, '_');
          a.download = `${safeRoom}_${this.formattedMonth || 'latest'}.${format}`;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
          }, 1500);
          this.toast.success(`${format.toUpperCase()} report downloaded.`);
          this.dismiss();
        },
        error: (err) => {
          this.toast.error(err?.message || `Failed to export ${format.toUpperCase()} report.`);
        }
      });
  }
}
