import { Component, Input, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { GroupService, AddMemberPayload } from '../../../core/services/group';
import { Toastservice } from '../../../core/services/toastservice';
import { HapticService } from '../../../core/services/haptic.service';
import { strictEmailValidator, suggestEmailTypo } from '../../../core/utils/email-validator.util';

@Component({
  selector: 'app-add-member-modal',
  templateUrl: './add-member-modal.component.html',
  standalone: false
})
export class AddMemberModalComponent implements OnInit {
  @Input() roomId!: number;
  @Input() roomName!: string;

  memberForm!: FormGroup;
  isSubmitting: boolean = false;
  serverErrorMsg: string = ''; // Used for API errors (e.g., "User not found")

  constructor(
    private modalCtrl: ModalController,
    private toastService: Toastservice,
    private fb: FormBuilder,
    private groupService: GroupService,
    private haptics: HapticService
  ) { }

  ngOnInit() {
    // Define Industry Standard Validation Rules
    this.memberForm = this.fb.group({
      name: ['', [
        Validators.required,
        Validators.minLength(2),
        Validators.maxLength(50),
        Validators.pattern(/^[a-zA-Z\s]*$/) // Only letters and spaces allowed
      ]],
      email: ['', [
        Validators.required,
        strictEmailValidator
      ]]
    });
  }

  // Easy getter for accessing form controls in the HTML template
  get f() { return this.memberForm.controls; }

  get emailTypoSuggestion(): string | null {
    return suggestEmailTypo(this.memberForm?.get('email')?.value);
  }

  applyEmailSuggestion(suggested: string) {
    void this.haptics.selection();
    this.memberForm.get('email')?.setValue(suggested);
    this.memberForm.get('email')?.markAsDirty();
  }

  get isAddDisabled(): boolean {
    if (this.isSubmitting) return true;
    if (!this.memberForm) return true;
    const name = (this.memberForm.get('name')?.value || '').trim();
    const email = (this.memberForm.get('email')?.value || '').trim();
    if (!name && !email) return true;
    return this.memberForm.invalid;
  }

  dismiss() {
    void this.haptics.softTap();
    this.modalCtrl.dismiss();
  }

  async onAddMember() {
    this.serverErrorMsg = '';

    if (this.memberForm.invalid) {
      this.memberForm.markAllAsTouched();
      return;
    }

    void this.haptics.medium();
    this.isSubmitting = true;

    const formValues = this.memberForm.value;
    const payload: AddMemberPayload = {
      roomId: this.roomId,
      name: formValues.name.trim(),
      email: formValues.email.trim().toLowerCase()
    };

    this.groupService.addMember(payload).subscribe({
      next: async (res) => {
        this.isSubmitting = false;
        if (res.success || res.roomId) {
          void this.haptics.success();
          this.toastService.success(res.message || 'Invitation sent successfully');
          this.modalCtrl.dismiss({ added: true });
        } else {
          this.serverErrorMsg = res.message || 'Failed to add member.';
        }
      },
      error: (err) => {
        this.isSubmitting = false;
        this.serverErrorMsg = err.error?.message || 'Failed to add member. Please try again.';
      }
    });
  }
}