import { Injectable, OnDestroy, computed, signal } from '@angular/core';

export type ScreenTier = 'xs' | 'sm' | 'md-sm' | 'md' | 'lg' | 'xl';

@Injectable({
  providedIn: 'root'
})
export class ScreenService implements OnDestroy {
  private readonly widthSignal = signal<number>(
    typeof window !== 'undefined' ? window.innerWidth : 390
  );
  private readonly darkSignal = signal<boolean>(
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );

  /** Current viewport width in px */
  readonly width = this.widthSignal.asReadonly();

  /** Reactive dark-mode signal synced with prefers-color-scheme */
  readonly isDark = this.darkSignal.asReadonly();

  /** < 360px: Compact phones (iPhone SE 1st gen, narrow Androids) */
  readonly isSmallPhone = computed(() => this.widthSignal() < 360);

  /** < 576px: All phones */
  readonly isMobile = computed(() => this.widthSignal() < 576);

  /** 576px - 767px: Small tablets, foldables, large landscape phones */
  readonly isSmallTablet = computed(() => this.widthSignal() >= 576 && this.widthSignal() < 768);

  /** >= 576px: Small tablet and above */
  readonly isSmallTabletOrUp = computed(() => this.widthSignal() >= 576);

  /** 768px - 1099px: Tablets & small laptops */
  readonly isTablet = computed(() => this.widthSignal() >= 768 && this.widthSignal() < 1100);

  /** >= 768px: Tablet and desktop */
  readonly isTabletOrUp = computed(() => this.widthSignal() >= 768);

  /** >= 1100px: Desktops / PCs */
  readonly isDesktop = computed(() => this.widthSignal() >= 1100);

  /** >= 1400px: Large / Wide PC monitors */
  readonly isWideDesktop = computed(() => this.widthSignal() >= 1400);

  /** Named breakpoint tier */
  readonly tier = computed<ScreenTier>(() => {
    const w = this.widthSignal();
    if (w < 360) return 'xs';
    if (w < 576) return 'sm';
    if (w < 768) return 'md-sm';
    if (w < 1100) return 'md';
    if (w < 1400) return 'lg';
    return 'xl';
  });

  private resizeRafId: number | null = null;
  private darkMediaQuery: MediaQueryList | null = null;

  private readonly onResize = () => {
    if (this.resizeRafId !== null) {
      cancelAnimationFrame(this.resizeRafId);
    }
    this.resizeRafId = requestAnimationFrame(() => {
      this.widthSignal.set(window.innerWidth);
      this.resizeRafId = null;
    });
  };

  private readonly onDarkChange = (e: MediaQueryListEvent) => {
    this.darkSignal.set(e.matches);
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.onResize, { passive: true });
      if (window.matchMedia) {
        this.darkMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        this.darkMediaQuery.addEventListener('change', this.onDarkChange);
      }
    }
  }

  ngOnDestroy(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.onResize);
      if (this.resizeRafId !== null) {
        cancelAnimationFrame(this.resizeRafId);
      }
    }
    this.darkMediaQuery?.removeEventListener('change', this.onDarkChange);
  }
}
