import React, { useEffect, useRef } from 'react';
import { useThemeSystem } from '../../context/ThemeContext';

/**
 * ModernSpotlightLayer — Creative Cursor Focus Effect for Modern 3D Dark Mode
 *
 * Requirements:
 * 1. Active ONLY when: Design System = Modern 3D AND Theme Mode = Dark AND Creative Cursor Effect = ON.
 * 2. Inactive (returns null) in Light Mode, Professional design, or when toggle is OFF.
 * 3. Inactive on mobile/touch devices and when prefers-reduced-motion is enabled.
 * 4. Subtle, premium 3D visual experience:
 *    - Soft radial spotlight/glow following the cursor.
 *    - Subtle orange/coral glow with restrained blue or violet secondary lighting.
 *    - Smooth movement with lerp interpolation (no flickering or coordinate jumps).
 *    - Ambient lighting around interactive surfaces without obscuring any content.
 *    - Full readability of all text, buttons, and icons maintained at all times.
 *    - Zero click/scroll interference (pointer-events: none).
 */
export const ModernSpotlightLayer: React.FC = () => {
  const { designSystem, mode, creativeCursorEffect } = useThemeSystem();
  const isModernDark = designSystem === 'modern3d' && mode === 'dark';
  const isEffectActive = isModernDark && creativeCursorEffect;

  const glowRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);
  const rafId = useRef<number | null>(null);

  const isTouchOrReduced = typeof window !== 'undefined' && (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    ('ontouchstart' in window && !window.matchMedia('(pointer: fine)').matches) ||
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth < 768
  );

  useEffect(() => {
    if (!isEffectActive || isTouchOrReduced) return;

    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let currentX = window.innerWidth / 2;
    let currentY = window.innerHeight / 2;
    let isVisible = true;

    const handlePointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      isVisible = true;
    };

    const handlePointerLeave = () => {
      isVisible = false;
    };

    const animate = () => {
      // Smooth fluid lerp tracking
      currentX += (targetX - currentX) * 0.16;
      currentY += (targetY - currentY) * 0.16;

      const xPx = `${Math.round(currentX)}px`;
      const yPx = `${Math.round(currentY)}px`;

      const root = document.documentElement;
      root.style.setProperty('--spot-x', xPx);
      root.style.setProperty('--spot-y', yPx);
      root.style.setProperty('--cursor-x', xPx);
      root.style.setProperty('--cursor-y', yPx);

      if (glowRef.current) {
        glowRef.current.style.setProperty('--spot-x', xPx);
        glowRef.current.style.setProperty('--spot-y', yPx);
        glowRef.current.style.opacity = isVisible ? '1' : '0';
      }

      if (vignetteRef.current) {
        vignetteRef.current.style.setProperty('--spot-x', xPx);
        vignetteRef.current.style.setProperty('--spot-y', yPx);
        vignetteRef.current.style.opacity = isVisible ? '1' : '0';
      }

      rafId.current = requestAnimationFrame(animate);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave, { passive: true });
    rafId.current = requestAnimationFrame(animate);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      if (rafId.current) {
        cancelAnimationFrame(rafId.current);
        rafId.current = null;
      }
    };
  }, [isEffectActive, isTouchOrReduced]);

  if (!isEffectActive || isTouchOrReduced) return null;

  return (
    <>
      {/* 1. Subtle Ambient Contrast Vignette:
          Adds restrained atmospheric depth around the viewport perimeter
          without darkening or hiding underlying UI content. */}
      <div
        ref={vignetteRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 890,
          background: `radial-gradient(
            circle 520px at var(--spot-x, 50vw) var(--spot-y, 50vh),
            transparent 0%,
            transparent 220px,
            rgba(7, 9, 15, 0.16) 420px,
            rgba(7, 9, 15, 0.28) 580px
          )`,
          opacity: 0,
          transition: 'opacity 0.3s ease',
        }}
      />

      {/* 2. Soft Radial Spotlight & Dual-tone Halo Glow (Screen blend mode):
          Primary warm coral/orange glow in the center with restrained secondary cyan/violet halo. */}
      <div
        ref={glowRef}
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 891,
          mixBlendMode: 'screen',
          background: `radial-gradient(
            circle 440px at var(--spot-x, 50vw) var(--spot-y, 50vh),
            rgba(255, 107, 91, 0.12) 0%,
            rgba(255, 107, 91, 0.07) 120px,
            rgba(56, 189, 248, 0.05) 240px,
            rgba(139, 92, 246, 0.03) 360px,
            transparent 440px
          )`,
          opacity: 0,
          transition: 'opacity 0.3s ease',
        }}
      />
    </>
  );
};
