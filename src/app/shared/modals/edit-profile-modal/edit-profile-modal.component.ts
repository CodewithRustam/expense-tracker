import { Component, Input, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ModalController } from '@ionic/angular';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/services/auth-service';
import { Toastservice } from '../../../core/services/toastservice';
import { HapticService } from '../../../core/services/haptic.service';

@Component({
  selector: 'app-edit-profile-modal',
  templateUrl: './edit-profile-modal.component.html',
  standalone: false,
})
export class EditProfileModalComponent implements OnInit {
  @Input() firstName: string = '';
  @Input() lastName: string = '';
  @Input() userName: string = '';
  @Input() email: string = '';
  @Input() phoneNumber: string = '';
  @Input() mode: 'view' | 'edit' = 'edit';

  profileForm!: FormGroup;
  isSubmitting = false;
  serverErrorMsg = '';
  startedInView = false;

  constructor(
    private modalCtrl: ModalController,
    private fb: FormBuilder,
    private authService: AuthService,
    private toastService: Toastservice,
    private haptics: HapticService
  ) {}

  get initials(): string {
    const full = `${this.firstName || ''} ${this.lastName || ''}`.trim() || this.userName || 'U';
    const parts = full.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return full.slice(0, 2).toUpperCase();
  }

  ngOnInit() {
    this.startedInView = this.mode === 'view';
    this.profileForm = this.fb.group({
      firstName: [
        this.firstName || '',
        [Validators.required, Validators.minLength(1), Validators.maxLength(50)]
      ],
      lastName: [
        this.lastName || '',
        [Validators.maxLength(50)]
      ],
      phoneNumber: [
        (this.phoneNumber || '').replace(/\D/g, '').slice(0, 10),
        [Validators.pattern(/^\d{10}$/)]
      ]
    });
  }

  enterEditMode() {
    void this.haptics.softTap();
    this.serverErrorMsg = '';
    this.mode = 'edit';
  }

  backToView() {
    void this.haptics.softTap();
    this.serverErrorMsg = '';
    this.profileForm.patchValue({
      firstName: this.firstName || '',
      lastName: this.lastName || '',
      phoneNumber: (this.phoneNumber || '').replace(/\D/g, '').slice(0, 10)
    });
    this.mode = 'view';
  }

  onPhoneInput(event: Event) {
    const inputEl = event.target as HTMLInputElement;
    const digitsOnly = (inputEl?.value || '').replace(/\D/g, '').slice(0, 10);
    if (inputEl && inputEl.value !== digitsOnly) {
      inputEl.value = digitsOnly;
    }
    this.profileForm.get('phoneNumber')?.setValue(digitsOnly, { emitEvent: true });
    this.profileForm.get('phoneNumber')?.markAsTouched();
  }

  get f() {
    return this.profileForm.controls;
  }

  get hasChanges(): boolean {
    if (!this.profileForm) return false;
    const currentFirst = (this.profileForm.get('firstName')?.value || '').trim();
    const currentLast = (this.profileForm.get('lastName')?.value || '').trim();
    const currentPhone = (this.profileForm.get('phoneNumber')?.value || '').trim();
    const initialFirst = (this.firstName || '').trim();
    const initialLast = (this.lastName || '').trim();
    const initialPhone = (this.phoneNumber || '').trim();
    return currentFirst !== initialFirst || currentLast !== initialLast || currentPhone !== initialPhone;
  }

  get isSaveDisabled(): boolean {
    if (this.isSubmitting || !this.profileForm) return true;
    const first = (this.profileForm.get('firstName')?.value || '').trim();
    return !first || this.profileForm.invalid || !this.hasChanges;
  }

  dismiss(data?: any) {
    if (!data) {
      void this.haptics.softTap();
    }
    this.modalCtrl.dismiss(data);
  }

  onSave() {
    this.serverErrorMsg = '';
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    if (!this.hasChanges) {
      this.dismiss();
      return;
    }

    void this.haptics.medium();
    const firstName = (this.profileForm.value.firstName || '').trim();
    const lastName = (this.profileForm.value.lastName || '').trim();
    const phoneNumber = (this.profileForm.value.phoneNumber || '').trim();
    this.isSubmitting = true;

    this.authService.updateProfile(firstName, lastName || null, phoneNumber || null)
      .pipe(finalize(() => (this.isSubmitting = false)))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            void this.haptics.success();
            this.toastService.success(res.message || 'Profile updated successfully.');
            this.dismiss({
              updated: true,
              profile: res.data?.profile || {
                firstName,
                lastName: lastName || null,
                fullName: `${firstName} ${lastName}`.trim(),
                phoneNumber
              }
            });
          } else {
            this.serverErrorMsg = res?.message || 'Failed to update profile.';
          }
        },
        error: (err) => {
          this.serverErrorMsg = err?.error?.message || err?.message || 'Failed to update profile.';
        }
      });
  }
}
