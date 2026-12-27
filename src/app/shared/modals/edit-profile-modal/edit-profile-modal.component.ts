import { Component, Input, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ModalController } from '@ionic/angular';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/services/auth-service';
import { Toastservice } from '../../../core/services/toastservice';

@Component({
  selector: 'app-edit-profile-modal',
  templateUrl: './edit-profile-modal.component.html',
  standalone: false,
})
export class EditProfileModalComponent implements OnInit {
  @Input() userName: string = '';
  @Input() phoneNumber: string = '';

  profileForm!: FormGroup;
  isSubmitting = false;
  serverErrorMsg = '';

  constructor(
    private modalCtrl: ModalController,
    private fb: FormBuilder,
    private authService: AuthService,
    private toastService: Toastservice
  ) {}

  ngOnInit() {
    this.profileForm = this.fb.group({
      userName: [
        this.userName || '',
        [Validators.required, Validators.minLength(2), Validators.maxLength(50)]
      ],
      phoneNumber: [
        (this.phoneNumber || '').replace(/\D/g, '').slice(0, 10),
        [Validators.pattern(/^\d{10}$/)]
      ]
    });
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
    const currentName = (this.profileForm.get('userName')?.value || '').trim();
    const currentPhone = (this.profileForm.get('phoneNumber')?.value || '').trim();
    const initialName = (this.userName || '').trim();
    const initialPhone = (this.phoneNumber || '').trim();
    return currentName !== initialName || currentPhone !== initialPhone;
  }

  get isSaveDisabled(): boolean {
    if (this.isSubmitting || !this.profileForm) return true;
    const name = (this.profileForm.get('userName')?.value || '').trim();
    return !name || this.profileForm.invalid || !this.hasChanges;
  }

  dismiss(data?: any) {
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

    const userName = (this.profileForm.value.userName || '').trim();
    const phoneNumber = (this.profileForm.value.phoneNumber || '').trim();
    this.isSubmitting = true;

    this.authService.updateProfile(userName, phoneNumber || null)
      .pipe(finalize(() => (this.isSubmitting = false)))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.toastService.success(res.message || 'Profile updated successfully.');
            this.dismiss({ updated: true, profile: res.data?.profile || { userName, phoneNumber } });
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
