import { Component, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { Toastservice } from '../../../core/services/toastservice';
import { AuthService } from '../../../core/services/auth-service';
import { HapticService } from '../../../core/services/haptic.service';

@Component({
  selector: 'app-privacy-modal',
  templateUrl: './privacy-modal.component.html',
  standalone: false
})
export class PrivacyModalComponent implements OnInit {
  readonly supportEmail = 'splitx.app.help@gmail.com';
  activeTab: 'standards' | 'data' | 'tools' = 'standards';
  userEmail: string = '';
  userName: string = '';

  constructor(
    private modalCtrl: ModalController,
    private toastService: Toastservice,
    private authService: AuthService,
    private haptics: HapticService
  ) { }

  ngOnInit() {
    this.userName = this.authService.displayName() || 'Valued User';
    this.userEmail = this.authService.getUserEmail() || 'User Account';
  }

  get activeTabIndex(): number {
    if (this.activeTab === 'data') return 1;
    if (this.activeTab === 'tools') return 2;
    return 0;
  }

  selectTab(tab: 'standards' | 'data' | 'tools') {
    if (this.activeTab === tab) return;
    void this.haptics.selection();
    this.activeTab = tab;
  }

  close() {
    void this.haptics.softTap();
    this.modalCtrl.dismiss();
  }

  clearCache() {
    void this.haptics.softTap();
    const keysToRemove = ['et_temp_cache', 'et_recent_searches', 'et_offline_queue'];
    keysToRemove.forEach(k => localStorage.removeItem(k));
    void this.haptics.success();
    this.toastService.success('Local application cache purged successfully!');
  }

  downloadDataSummary() {
    void this.haptics.softTap();
    const summary = {
      title: 'SplitX Expense Tracker - User Data Summary',
      generatedAt: new Date().toISOString(),
      user: {
        name: this.userName,
        email: this.userEmail,
        securityStatus: 'RSA-2048 / AES-256 Token Encryption Active'
      },
      dataPolicies: {
        thirdPartySharing: 'Zero Third-Party Data Sale',
        transportSecurity: 'TLS 1.3 / SSL Encrypted',
        groupAccessScope: 'Private Group Partitioned'
      },
      exportNotice: 'This document provides a portable summary of your account privacy profile in accordance with GDPR & CCPA privacy guidelines.'
    };

    const blob = new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `splitx-privacy-export-${Date.now()}.json`;
    a.click();
    window.URL.revokeObjectURL(url);

    void this.haptics.success();
    this.toastService.success('Privacy & Data Summary downloaded!');
  }

  contactDpo() {
    void this.haptics.softTap();
    const subject = encodeURIComponent('[SplitX Privacy & Data Inquiry]');
    const body = encodeURIComponent(`Hi Privacy Team,\n\nI have a privacy/data request regarding my account (${this.userEmail}):\n\n[Details Here]`);
    window.open(`mailto:${this.supportEmail}?subject=${subject}&body=${body}`, '_system');
  }
}
