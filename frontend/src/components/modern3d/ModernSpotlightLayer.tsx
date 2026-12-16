import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useThemeSystem } from '../../context/ThemeContext';

const isInteractiveTextInput = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;

  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const input = target as HTMLInputElement;
    const nonTextTypes = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'file', 'color']);
    return !nonTextTypes.has(input.type);
  }
  return false;
};

/**
 * ModernSpotlightLayer — Desktop-Only Creative Cursor Focus Effect for Modern 3D Dark Mode
 *
 * Behavior:
 * 1. Active ONLY when Design System = Modern 3D, Mode = Dark, Creative Cursor Effect = ON,
 *    device supports desktop viewport (>= 900px) with fine pointer & hover, and prefers-reduced-motion is OFF.
 * 2. Portals two independent fixed layers directly into document.body (no intermediate Backdrop Root)
 *    so backdrop-filter cleanly blurs background UI away from the cursor while leaving the cursor focus zone sharp.
 * 3. Suspends peripheral blur while an input/textarea/select is actively focused, and stays below
 *    modals (zIndex 1300), drawers (1200), and dropdowns (1500) so interactive overlays stay sharp.
 * 4. Fades out cleanly when the pointer leaves the viewport and stops rAF when pointer settles.
 */
export const ModernSpotlightLayer: React.FC = () => {
  const { designSystem, mode, creativeCursorEffect, isCreativeCursorSupported } = useThemeSystem();
  const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', { noSsr: true });

  const isEffectActive =
    designSystem === 'modern3d' &&
    mode === 'dark' &&
    creativeCursorEffect &&
    isCreativeCursorSupported &&
    !prefersReducedMotion;

  const blurOverlayRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isEffectActive) return;

    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let currentX = targetX;
    let currentY = targetY;
    let hasPointerPos = false;
    let isPointerInside = false;
    let isInputFocused = isInteractiveTextInput(document.activeElement);
    let rafId: number | null = null;

    const applyCoords = (x: number, y: number) => {
      const xPx = `${Math.round(x)}px`;
      const yPx = `${Math.round(y)}px`;
      if (blurOverlayRef.current) {
        blurOverlayRef.current.style.setProperty('--spot-x', xPx);
        blurOverlayRef.current.style.setProperty('--spot-y', yPx);
      }
      if (glowRef.current) {
        glowRef.current.style.setProperty('--spot-x', xPx);
        glowRef.current.style.setProperty('--spot-y', yPx);
      }
    };

    const syncOpacity = () => {
      if (glowRef.current) {
        glowRef.current.style.opacity = isPointerInside ? '1' : '0';
      }
      if (blurOverlayRef.current) {
        blurOverlayRef.current.style.opacity = isPointerInside && !isInputFocused ? '1' : '0';
      }
    };

    const animate = () => {
      currentX += (targetX - currentX) * 0.2;
      currentY += (targetY - currentY) * 0.2;

      if (Math.abs(targetX - currentX) <= 0.35 && Math.abs(targetY - currentY) <= 0.35) {
        currentX = targetX;
        currentY = targetY;
        applyCoords(currentX, currentY);
        rafId = null;
        return;
      }

      applyCoords(currentX, currentY);
      rafId = requestAnimationFrame(animate);
    };

    const scheduleAnimation = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(animate);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;

      targetX = e.clientX;
      targetY = e.clientY;

      if (!hasPointerPos) {
        currentX = targetX;
        currentY = targetY;
        hasPointerPos = true;
        applyCoords(currentX, currentY);
      }

      if (!isPointerInside) {
        isPointerInside = true;
        syncOpacity();
      }

      scheduleAnimation();
    };

    const handlePointerLeaveViewport = () => {
      isPointerInside = false;
      hasPointerPos = false;
      syncOpacity();
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleMouseOut = (e: MouseEvent) => {
      if (!e.relatedTarget) {
        handlePointerLeaveViewport();
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handlePointerLeaveViewport();
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      const nextFocused = isInteractiveTextInput(e.target);
      if (nextFocused !== isInputFocused) {
        isInputFocused = nextFocused;
        syncOpacity();
      }
    };

    const handleFocusOut = () => {
      window.setTimeout(() => {
        const nextFocused = isInteractiveTextInput(document.activeElement);
        if (nextFocused !== isInputFocused) {
          isInputFocused = nextFocused;
          syncOpacity();
        }
      }, 0);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', handlePointerLeaveViewport, { passive: true });
    window.addEventListener('mouseout', handleMouseOut, { passive: true });
    window.addEventListener('blur', handlePointerLeaveViewport);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerMove);
      document.documentElement.removeEventListener('mouseleave', handlePointerLeaveViewport);
      window.removeEventListener('mouseout', handleMouseOut);
      window.removeEventListener('blur', handlePointerLeaveViewport);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
  }, [isEffectActive]);

  if (!isEffectActive || typeof document === 'undefined') return null;

  const maskGradient = `radial-gradient(
    circle 420px at var(--spot-x, 50vw) var(--spot-y, 50vh),
    transparent 0%,
    transparent 145px,
    rgba(0, 0, 0, 0.34) 240px,
    rgba(0, 0, 0, 0.80) 335px,
    black 420px
  )`;

  return createPortal(
    <>
      {/* 1. Peripheral Blur & Ambient Contrast Veil:
          Leaves the cursor area crisp and clear while noticeably blurring and dimming
          distant regions without losing context or readability. */}
      <div
        ref={blurOverlayRef}
        aria-hidden="true"
        data-testid="modern-spotlight-blur"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 890,
          backdropFilter: 'blur(6.5px) brightness(0.80) saturate(0.88)',
          WebkitBackdropFilter: 'blur(6.5px) brightness(0.80) saturate(0.88)',
          background: 'rgba(6, 9, 18, 0.24)',
          maskImage: maskGradient,
          WebkitMaskImage: maskGradient,
          opacity: 0,
          transition: 'opacity 0.28s ease',
        }}
      />

      {/* 2. Focused Warm Coral/Orange Spotlight & Subtle Dimensional Halo */}
      <div
        ref={glowRef}
        aria-hidden="true"
        data-testid="modern-spotlight-glow"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 891,
          mixBlendMode: 'screen',
          background: `radial-gradient(
            circle 440px at var(--spot-x, 50vw) var(--spot-y, 50vh),
            rgba(255, 111, 61, 0.17) 0%,
            rgba(255, 107, 91, 0.10) 125px,
            rgba(255, 138, 76, 0.05) 210px,
            rgba(56, 189, 248, 0.04) 300px,
            rgba(139, 92, 246, 0.02) 380px,
            transparent 440px
          )`,
          opacity: 0,
          transition: 'opacity 0.28s ease',
        }}
      />
    </>,
    document.body
  );
};
