import { Injectable, inject } from '@angular/core';
import { HapticService } from './haptic.service';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastTimerState {
  timer?: ReturnType<typeof setTimeout>;
  durationMs: number;
  remainingMs: number;
  startedAt: number;
  paused: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class Toastservice {
  private readonly haptics = inject(HapticService);
  private container: HTMLElement | null = null;
  private states = new Map<HTMLElement, ToastTimerState>();

  private readonly icons: Record<string, string> = {
    success: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    error: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    wifiOff: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 12.5a10 10 0 0 1 5.17-2.39"/><path d="M19 12.55a10 10 0 0 0-2.28-1.49"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><circle cx="12" cy="20" r="1" fill="currentColor"/></svg>`,
    lock: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/><circle cx="12" cy="16" r="1.2" fill="currentColor"/></svg>`,
    warning: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    info: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    close: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`
  };

  private getIcon(type: ToastType, message: string): string {
    if (type === 'error') {
      if (/connect|server|network|internet|offline/i.test(message)) {
        return this.icons['wifiOff'];
      }
      if (/password|username|auth|login|credential/i.test(message)) {
        return this.icons['lock'];
      }
      return this.icons['error'];
    }
    return this.icons[type] || this.icons['success'];
  }

  private ensureContainer(): HTMLElement {
    let container = document.querySelector('.custom-toast-container') as HTMLElement | null;
    if (!container) {
      container = document.createElement('div');
      container.classList.add('custom-toast-container');
      document.body.appendChild(container);
    }
    this.container = container;
    return container;
  }

  private resolveTypography(message: string, title?: string): { titleText: string; descText: string } {
    const cleanMsg = (message || '').trim();
    if (title?.trim()) {
      return { titleText: title.trim(), descText: cleanMsg };
    }

    const splitIdx = cleanMsg.indexOf('. ');
    if (splitIdx > 0 && splitIdx <= 48) {
      const firstSentence = cleanMsg.slice(0, splitIdx).trim();
      const rest = cleanMsg.slice(splitIdx + 2).trim();
      if (rest) {
        return { titleText: firstSentence, descText: rest };
      }
    }

    return { titleText: cleanMsg, descText: '' };
  }

  private dismissToast(toast: HTMLElement) {
    if (toast.dataset['dismissing'] === '1') return;
    toast.dataset['dismissing'] = '1';

    const state = this.states.get(toast);
    if (state?.timer) clearTimeout(state.timer);
    this.states.delete(toast);

    toast.classList.remove('show');
    toast.classList.add('hide');
    setTimeout(() => toast.remove(), 220);
  }

  private resetAutoDismiss(toast: HTMLElement, durationMs: number) {
    const prev = this.states.get(toast);
    if (prev?.timer) clearTimeout(prev.timer);

    const progress = toast.querySelector('.toast-progress-bar') as HTMLElement | null;
    if (progress) {
      progress.style.animation = 'none';
      void progress.offsetWidth;
      progress.style.animation = `sxToastProgress ${durationMs}ms linear forwards`;
      progress.style.animationPlayState = 'running';
    }

    const state: ToastTimerState = {
      durationMs,
      remainingMs: durationMs,
      startedAt: Date.now(),
      paused: false,
      timer: setTimeout(() => this.dismissToast(toast), durationMs)
    };
    this.states.set(toast, state);
  }

  private pauseToast(toast: HTMLElement) {
    const state = this.states.get(toast);
    if (!state || state.paused || toast.dataset['dismissing'] === '1') return;

    if (state.timer) clearTimeout(state.timer);
    state.timer = undefined;
    state.remainingMs = Math.max(400, state.remainingMs - (Date.now() - state.startedAt));
    state.paused = true;

    const progress = toast.querySelector('.toast-progress-bar') as HTMLElement | null;
    if (progress) progress.style.animationPlayState = 'paused';
  }

  private resumeToast(toast: HTMLElement) {
    const state = this.states.get(toast);
    if (!state || !state.paused || toast.dataset['dismissing'] === '1') return;

    state.paused = false;
    state.startedAt = Date.now();
    state.timer = setTimeout(() => this.dismissToast(toast), state.remainingMs);

    const progress = toast.querySelector('.toast-progress-bar') as HTMLElement | null;
    if (progress) progress.style.animationPlayState = 'running';
  }

  show(
    message: string,
    type: ToastType = 'success',
    title?: string,
    durationMs: number = 3800
  ) {
    const container = this.ensureContainer();
    const key = `${type}:${message}:${title || ''}`;

    if (type === 'error') {
      void this.haptics.medium();
    } else if (type === 'warning') {
      void this.haptics.softTap();
    }

    const existing = Array.from(container.children).find(
      el => (el as HTMLElement).dataset['toastKey'] === key
    ) as HTMLElement | undefined;

    if (existing) {
      existing.classList.remove('pulse');
      void existing.offsetWidth;
      existing.classList.add('pulse');
      this.resetAutoDismiss(existing, durationMs);
      return;
    }

    while (container.children.length >= 2) {
      const oldest = container.children[0] as HTMLElement;
      this.dismissToast(oldest);
      if (container.contains(oldest)) oldest.remove();
    }

    const { titleText, descText } = this.resolveTypography(message, title);

    const toast = document.createElement('div');
    toast.classList.add('custom-toast', `toast-${type}`);
    if (!descText) {
      toast.classList.add('is-compact');
    }
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    toast.dataset['toastKey'] = key;

    const iconBadge = document.createElement('div');
    iconBadge.className = 'toast-icon-badge';
    iconBadge.innerHTML = this.getIcon(type, message);

    const content = document.createElement('div');
    content.className = 'toast-content';

    if (titleText) {
      const titleEl = document.createElement('div');
      titleEl.className = 'toast-title';
      titleEl.textContent = titleText;
      content.appendChild(titleEl);
    }

    if (descText) {
      const descEl = document.createElement('div');
      descEl.className = 'toast-desc';
      descEl.textContent = descText;
      content.appendChild(descEl);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'toast-close-btn sx-pressable';
    closeBtn.setAttribute('aria-label', 'Dismiss');
    closeBtn.innerHTML = this.icons['close'];

    const progressTrack = document.createElement('div');
    progressTrack.className = 'toast-progress-track';
    const progressBar = document.createElement('div');
    progressBar.className = 'toast-progress-bar';
    progressTrack.appendChild(progressBar);

    toast.appendChild(iconBadge);
    toast.appendChild(content);
    toast.appendChild(closeBtn);
    toast.appendChild(progressTrack);

    container.appendChild(toast);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        toast.classList.add('show');
        this.resetAutoDismiss(toast, durationMs);
      });
    });

    toast.addEventListener('mouseenter', () => this.pauseToast(toast));
    toast.addEventListener('mouseleave', () => this.resumeToast(toast));

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      void this.haptics.softTap();
      this.dismissToast(toast);
    });

    toast.addEventListener('click', () => this.dismissToast(toast));

    let startY = 0;
    toast.addEventListener('touchstart', (e: TouchEvent) => {
      startY = e.touches[0].clientY;
      this.pauseToast(toast);
    }, { passive: true });

    toast.addEventListener('touchmove', (e: TouchEvent) => {
      const diffY = e.touches[0].clientY - startY;
      if (diffY < 0) {
        toast.style.transition = 'none';
        toast.style.transform = `translate3d(0, ${diffY}px, 0) scale(${Math.max(0.92, 1 + diffY / 420)})`;
        toast.style.opacity = `${Math.max(0, 1 + diffY / 110)}`;
      }
    }, { passive: true });

    toast.addEventListener('touchend', (e: TouchEvent) => {
      toast.style.transition = '';
      const endY = e.changedTouches[0].clientY;
      if (endY - startY < -28) {
        this.dismissToast(toast);
      } else {
        toast.style.transform = '';
        toast.style.opacity = '';
        this.resumeToast(toast);
      }
    });
  }

  success(message: string, title?: string) { this.show(message, 'success', title); }
  error(message: string, title?: string) { this.show(message, 'error', title); }
  warning(message: string, title?: string) { this.show(message, 'warning', title); }
  info(message: string, title?: string) { this.show(message, 'info', title); }
}
