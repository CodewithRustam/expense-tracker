import { Animation, createAnimation } from '@ionic/angular';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  );
}

function isCenteredDialog(baseEl: HTMLElement): boolean {
  if (
    baseEl.classList.contains('global-modal') ||
    baseEl.classList.contains('unequal-split-modal')
  ) {
    return true;
  }
  const isTabletOrDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
  return (
    isTabletOrDesktop &&
    (baseEl.classList.contains('dynamic-height-modal') ||
      baseEl.classList.contains('notification-modal'))
  );
}

/**
 * Whisper-soft GPU-composited transition for tabs and page routes.
 * Respects reduced-motion preferences and uses a fluid iOS/fintech spring curve.
 */
export const softFadeSlideAnimation = (_baseEl: HTMLElement, opts?: any): Animation => {
  const prefersReduced = prefersReducedMotion();
  const duration = prefersReduced ? 0 : 220;
  const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const root = createAnimation().duration(duration).easing(easing);

  const enteringEl = opts?.enteringEl as HTMLElement | undefined;
  const leavingEl = opts?.leavingEl as HTMLElement | undefined;

  if (enteringEl) {
    const enterAnim = createAnimation()
      .addElement(enteringEl)
      .beforeRemoveClass('ion-page-invisible')
      .fromTo('opacity', '0.01', '1')
      .fromTo('transform', 'translate3d(0, 8px, 0)', 'translate3d(0, 0, 0)');
    root.addAnimation(enterAnim);
  }

  if (leavingEl) {
    const leaveAnim = createAnimation()
      .addElement(leavingEl)
      .duration(prefersReduced ? 0 : 150)
      .easing('ease-out')
      .fromTo('opacity', '1', '0');
    root.addAnimation(leaveAnim);
  }

  return root;
};

function buildModalAnimation(baseEl: HTMLElement, isEnter: boolean): Animation {
  const prefersReduced = prefersReducedMotion();
  const centered = isCenteredDialog(baseEl);
  const rootEl = baseEl.shadowRoot || baseEl;
  const root = createAnimation().addElement(baseEl);
  const backdropEl = rootEl.querySelector('ion-backdrop');
  const wrapperEls = Array.from(rootEl.querySelectorAll('.modal-wrapper, .modal-shadow'));

  if (backdropEl) {
    const backdropAnim = createAnimation()
      .addElement(backdropEl)
      .duration(prefersReduced ? 0 : isEnter ? 240 : 180)
      .easing('ease-out')
      .fromTo(
        'opacity',
        isEnter ? '0.01' : 'var(--backdrop-opacity, 1)',
        isEnter ? 'var(--backdrop-opacity, 1)' : '0'
      );
    root.addAnimation(backdropAnim);
  }

  if (wrapperEls.length > 0) {
    const wrapperAnim = createAnimation()
      .addElement(wrapperEls)
      .duration(
        prefersReduced ? 0 : isEnter ? (centered ? 260 : 310) : centered ? 180 : 210
      )
      .easing(isEnter ? 'cubic-bezier(0.22, 1, 0.36, 1)' : 'cubic-bezier(0.4, 0, 1, 1)');

    if (isEnter) {
      wrapperAnim.beforeStyles({ opacity: 1 });
    }

    if (centered) {
      wrapperAnim
        .fromTo('opacity', isEnter ? '0.01' : '1', isEnter ? '1' : '0')
        .fromTo(
          'transform',
          isEnter ? 'translate3d(0, 14px, 0) scale(0.94)' : 'translate3d(0, 0, 0) scale(1)',
          isEnter ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, 10px, 0) scale(0.95)'
        );
    } else {
      wrapperAnim
        .fromTo('opacity', isEnter ? '0.75' : '1', isEnter ? '1' : '0.6')
        .fromTo(
          'transform',
          isEnter ? 'translate3d(0, 100%, 0)' : 'translate3d(0, 0, 0)',
          isEnter ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)'
        );
    }

    root.addAnimation(wrapperAnim);
  }

  return root;
}

/**
 * Soft spring enter animation for bottom sheets, tall sheets, and centered dialogs.
 */
export const softModalEnterAnimation = (baseEl: HTMLElement): Animation =>
  buildModalAnimation(baseEl, true);

/**
 * Soft dismiss animation reversing sheet slide or center dialog spring.
 */
export const softModalLeaveAnimation = (baseEl: HTMLElement): Animation =>
  buildModalAnimation(baseEl, false);
