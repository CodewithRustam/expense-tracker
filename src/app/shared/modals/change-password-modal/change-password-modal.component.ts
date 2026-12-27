import { Component, OnInit } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { ModalController } from '@ionic/angular';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../../../core/services/auth-service';
import { Toastservice } from '../../../core/services/toastservice';

@Component({
  selector: 'app-change-password-modal',
  templateUrl: './change-password-modal.component.html',
  standalone: false,
})
export class ChangePasswordModalComponent implements OnInit {
  passwordForm!: FormGroup;
  isSubmitting = false;
  serverErrorMsg = '';
  showCurrent = false;
  showNew = false;
  showConfirm = false;

  constructor(
    private modalCtrl: ModalController,
    private fb: FormBuilder,
    private authService: AuthService,
    private toastService: Toastservice
  ) {}

  ngOnInit() {
    this.passwordForm = this.fb.group(
      {
        currentPassword: ['', [Validators.required]],
        newPassword: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(20)]],
        confirmPassword: ['', [Validators.required]]
      },
      { validators: this.matchPasswords }
    );
  }

  private matchPasswords(group: AbstractControl): ValidationErrors | null {
    const next = group.get('newPassword')?.value;
    const confirm = group.get('confirmPassword')?.value;
    if (!confirm) return null;
    return next === confirm ? null : { mismatch: true };
  }

  get f() {
    return this.passwordForm.controls;
  }

  get passwordMismatch(): boolean {
    return !!this.passwordForm?.hasError('mismatch');
  }

  get isSubmitDisabled(): boolean {
    return this.isSubmitting || !this.passwordForm || this.passwordForm.invalid;
  }

  dismiss() {
    this.modalCtrl.dismiss();
  }

  onSubmit() {
    this.serverErrorMsg = '';
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    const { currentPassword, newPassword, confirmPassword } = this.passwordForm.value;
    this.isSubmitting = true;

    this.authService.changePassword(currentPassword, newPassword, confirmPassword)
      .pipe(finalize(() => (this.isSubmitting = false)))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.toastService.success(res.message || 'Password updated successfully.');
            this.dismiss();
          } else {
            this.serverErrorMsg = res?.message || 'Password change failed.';
          }
        },
        error: (err) => {
          this.serverErrorMsg = err?.error?.message || err?.message || 'Password change failed.';
        }
      });
  }
}
