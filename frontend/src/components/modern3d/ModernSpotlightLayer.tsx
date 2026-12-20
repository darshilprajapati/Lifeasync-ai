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
 * 2. Preserves 100% sharp text and UI everywhere (zero blur / zero backdrop-filter).
 * 3. Uses a smooth radial dark ambient overlay (~46% visual brightness away from cursor, 100% clear near cursor)
 *    paired with a warm coral/orange spotlight and subtle secondary cyan/violet lighting around the cursor.
 * 4. Suspends ambient dimming while an input/textarea/select is actively focused, stays below
 *    modals/drawers/dropdowns, fades out when leaving the viewport, and halts rAF when idle.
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

  const ambientOverlayRef = useRef<HTMLDivElement>(null);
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
      if (ambientOverlayRef.current) {
        ambientOverlayRef.current.style.setProperty('--spot-x', xPx);
        ambientOverlayRef.current.style.setProperty('--spot-y', yPx);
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
      if (ambientOverlayRef.current) {
        ambientOverlayRef.current.style.opacity = isPointerInside && !isInputFocused ? '1' : '0';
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

  return createPortal(
    <>
      {/* 1. Dark Ambient Dimming Overlay (No Blur):
          Leaves the cursor focus zone at 100% visibility and smoothly dims
          surrounding areas (~46% visual brightness) while keeping all text sharp and readable. */}
      <div
        ref={ambientOverlayRef}
        aria-hidden="true"
        data-testid="modern-spotlight-ambient"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 890,
          background: `radial-gradient(
            circle 460px at var(--spot-x, 50vw) var(--spot-y, 50vh),
            rgba(5, 7, 14, 0) 0%,
            rgba(5, 7, 14, 0) 130px,
            rgba(5, 7, 14, 0.22) 240px,
            rgba(5, 7, 14, 0.42) 350px,
            rgba(5, 7, 14, 0.54) 460px
          )`,
          opacity: 0,
          transition: 'opacity 0.28s ease',
        }}
      />

      {/* 2. Brighter Warm Coral/Orange Spotlight & Subtle Secondary Dimensional Lighting */}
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
            rgba(255, 118, 68, 0.22) 0%,
            rgba(255, 107, 91, 0.14) 115px,
            rgba(255, 138, 76, 0.065) 205px,
            rgba(56, 189, 248, 0.05) 300px,
            rgba(139, 92, 246, 0.025) 380px,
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
