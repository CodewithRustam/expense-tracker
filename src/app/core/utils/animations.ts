import { Animation, createAnimation } from '@ionic/angular';

/**
 * Whisper-soft GPU-composited transition for tabs and page routes.
 * Respects reduced-motion preferences and uses a fluid iOS/fintech spring curve.
 */
export const softFadeSlideAnimation = (baseEl: HTMLElement, opts?: any): Animation => {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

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
