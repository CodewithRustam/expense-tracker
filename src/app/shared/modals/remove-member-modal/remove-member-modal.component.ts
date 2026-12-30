import { Component, Input } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { GroupService } from '../../../core/services/group';
import { Toastservice } from '../../../core/services/toastservice';
import { HapticService } from '../../../core/services/haptic.service';

@Component({
  selector: 'app-remove-member-modal',
  templateUrl: './remove-member-modal.component.html',
  standalone: false
})
export class RemoveMemberModalComponent {
  @Input() roomId!: number;
  @Input() roomName?: string;
  @Input() users!: any[];

  isSubmitting: boolean = false;
  serverErrorMsg: string = '';
  removingUserId: number | null = null;

  constructor(
    private modalCtrl: ModalController,
    private toast: Toastservice,
    private groupService: GroupService,
    private haptics: HapticService
  ) { }

  get selectedUserName(): string {
    const found = this.users?.find(u => u.memberId === this.removingUserId);
    return found?.memberName || '';
  }

  dismiss() {
    void this.haptics.softTap();
    this.modalCtrl.dismiss();
  }

  selectUser(memberId: number) {
    void this.haptics.selection();
    this.serverErrorMsg = '';
    this.removingUserId = this.removingUserId === memberId ? null : memberId;
  }

  confirmRemove() {
    if (!this.removingUserId || this.isSubmitting) return;

    void this.haptics.medium();
    this.serverErrorMsg = '';
    this.isSubmitting = true;

    this.groupService.removeMember(this.roomId, this.removingUserId).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        this.removingUserId = null;
        if (res.success || res.isSuccess || res.Success) {
          void this.haptics.success();
          this.toast.success('Member removed successfully');
          this.modalCtrl.dismiss({ removed: true });
        } else {
          this.serverErrorMsg = res.message || res.Message || 'Failed to remove member.';
        }
      },
      error: (err) => {
        this.isSubmitting = false;
        this.removingUserId = null;
        this.serverErrorMsg = err.error?.message || err.error?.Message || 'Failed to remove member. Please try again.';
      }
    });
  }
}
