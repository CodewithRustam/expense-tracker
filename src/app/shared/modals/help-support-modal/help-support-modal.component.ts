import { Component, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { Toastservice } from '../../../core/services/toastservice';
import { AuthService } from '../../../core/services/auth-service';
import { HapticService } from '../../../core/services/haptic.service';

export interface FaqItem {
  category: 'splits' | 'settlement' | 'security' | 'pwa';
  question: string;
  answer: string;
}

@Component({
  selector: 'app-help-support-modal',
  templateUrl: './help-support-modal.component.html',
  standalone: false
})
export class HelpSupportModalComponent implements OnInit {
  supportEmail: string = 'splitx.app.help@gmail.com';
  selectedCategory: 'all' | 'splits' | 'settlement' | 'security' | 'pwa' = 'all';
  expandedFaqIndex: number | null = 0;
  feedbackCategory: string = 'general';
  feedbackText: string = '';
  isSubmitting: boolean = false;
  userEmail: string = '';
  userName: string = '';

  allFaqs: FaqItem[] = [
    {
      category: 'splits',
      question: 'How are expenses split among group members?',
      answer: 'Expenses are calculated dynamically based on selected group members. You can split costs equally or assign custom share amounts per participant. SplitX automatically updates individual balance totals.'
    },
    {
      category: 'splits',
      question: 'Can I edit or delete an expense after adding it?',
      answer: 'Yes! Open the group details page, locate the expense item, and tap or swipe to edit or delete. Balances will immediately recalculate for all group members.'
    },
    {
      category: 'settlement',
      question: 'How do I settle my balance with a friend or group?',
      answer: 'Navigate to your group page, tap on the "Settle" button, pick the member you paid, and tap Confirm Settlement. Group balances update instantly.'
    },
    {
      category: 'security',
      question: 'How is my account and financial data secured?',
      answer: 'All API communication is encrypted via TLS 1.3 SSL protocols. Authentication relies on cryptographically signed tokens and zero plain-text password storage.'
    },
    {
      category: 'security',
      question: 'What happens if I lose my device or log out?',
      answer: 'Your group expense data is securely synchronized on our cloud servers. Simply log in on your new device to access your complete records.'
    },
    {
      category: 'pwa',
      question: 'How do instant background PWA updates work?',
      answer: 'SplitX monitors for updates in the background. When a new release is available, a prompt lets you reload instantly to get the latest features without losing data.'
    }
  ];

  get filteredFaqs(): FaqItem[] {
    if (this.selectedCategory === 'all') return this.allFaqs;
    return this.allFaqs.filter(f => f.category === this.selectedCategory);
  }

  constructor(
    private modalCtrl: ModalController,
    private toastService: Toastservice,
    private authService: AuthService,
    private haptics: HapticService
  ) { }

  ngOnInit() {
    this.userName = this.authService.displayName() || 'Guest User';
    this.userEmail = this.authService.getUserEmail() || '';
  }

  filterFaq(category: 'all' | 'splits' | 'settlement' | 'security' | 'pwa') {
    void this.haptics.selection();
    this.selectedCategory = category;
    this.expandedFaqIndex = 0;
  }

  toggleFaq(index: number) {
    void this.haptics.softTap();
    this.expandedFaqIndex = this.expandedFaqIndex === index ? null : index;
  }

  selectFeedbackCategory(cat: string) {
    void this.haptics.selection();
    this.feedbackCategory = cat;
  }

  close() {
    void this.haptics.softTap();
    this.modalCtrl.dismiss();
  }

  copySupportEmail() {
    void this.haptics.softTap();
    navigator.clipboard.writeText(this.supportEmail).then(() => {
      void this.haptics.success();
      this.toastService.success('Support email copied to clipboard!');
    }).catch(() => {
      this.toastService.info(`Contact us at: ${this.supportEmail}`);
    });
  }

  submitFeedback() {
    if (!this.feedbackText.trim() || this.isSubmitting) {
      if (!this.feedbackText.trim()) {
        this.toastService.warning('Please enter your feedback message.');
      }
      return;
    }

    void this.haptics.medium();
    this.isSubmitting = true;

    this.authService.submitSupportFeedback(
      this.feedbackCategory,
      this.feedbackText.trim(),
      'v1.0.1'
    ).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        if (res?.success) {
          this.feedbackText = '';
          void this.haptics.success();
          this.toastService.success(res.message || 'Thank you! Your feedback has been sent to support.');
        } else {
          this.toastService.error(res?.message || 'Could not send feedback. Please try again.');
        }
      },
      error: (err) => {
        console.warn('Backend feedback post failed, opening mail client:', err);
        this.isSubmitting = false;

        const subject = encodeURIComponent(`[SplitX Feedback] ${this.feedbackCategory.toUpperCase()}`);
        const body = encodeURIComponent(`Category: ${this.feedbackCategory}\nUser: ${this.userName} (${this.userEmail})\n\nMessage:\n${this.feedbackText}`);
        window.open(`mailto:${this.supportEmail}?subject=${subject}&body=${body}`, '_system');

        this.feedbackText = '';
        this.toastService.success('Feedback mail client opened!');
      }
    });
  }
}
