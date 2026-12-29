"use client";

import { useEffect, useRef } from "react";

type Sparkle = {
  x: number;
  y: number;
  dx: number;
  dy: number;
  size: number;
  created: number;
  duration: number;
  colour: string;
};

type Star = {
  x: number;
  y: number;
  size: number;
  phase: number;
  speed: number;
  colour: string;
};

type Ripple = {
  x: number;
  y: number;
  created: number;
  colour: string;
};

type Bubble = {
  x: number;
  y: number;
  radius: number;
  phase: number;
  colour: string;
};

const colours = ["#ffffff", "#e19aae", "#e6ca82", "#a4c5d5"];

export function SparkleBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) {
      console.warn("The interactive background could not be initialised.");
      return;
    }
    const surface = canvas;
    const drawing = context;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let sparkles: Sparkle[] = [];
    let stars: Star[] = [];
    let bubbles: Bubble[] = [];
    let ripples: Ripple[] = [];
    let frame = 0;
    let lastMove = 0;
    let pointer: { x: number; y: number } | null = null;

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = Math.round(window.innerWidth * ratio);
      surface.height = Math.round(window.innerHeight * ratio);
      drawing.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(95, Math.max(35, Math.round(window.innerWidth / 15)));
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        size: 0.7 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 0.7,
        colour: colours[Math.floor(Math.random() * colours.length)],
      }));
      const bubbleCount = Math.min(9, Math.max(4, Math.round(window.innerWidth / 170)));
      bubbles = Array.from({ length: bubbleCount }, (_, index) => ({
        x: ((index + 0.5) / bubbleCount) * window.innerWidth,
        y: window.innerHeight * (0.18 + Math.random() * 0.64),
        radius: 24 + Math.random() * 65,
        phase: Math.random() * Math.PI * 2,
        colour: colours[index % colours.length],
      }));
    }

    function draw(now: number) {
      if (motionPreference.matches || document.hidden) {
        frame = 0;
        return;
      }
      drawing.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (const bubble of bubbles) {
        const time = now * 0.00035 + bubble.phase;
        const x = bubble.x + Math.cos(time) * 25;
        const y = bubble.y + Math.sin(time) * 35;
        drawing.globalAlpha = 0.17 + (Math.sin(time) + 1) * 0.06;
        drawing.strokeStyle = bubble.colour;
        drawing.lineWidth = 1;
        drawing.beginPath();
        drawing.arc(x, y, bubble.radius, 0, Math.PI * 2);
        drawing.stroke();
      }

      for (const star of stars) {
        const time = now * 0.001 * star.speed + star.phase;
        let x = star.x + Math.cos(time) * 13;
        let y = star.y + Math.sin(time) * 18;
        if (pointer) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance > 0 && distance < 150) {
            const force = (1 - distance / 150) * 38;
            x += (dx / distance) * force;
            y += (dy / distance) * force;
          }
        }
        drawing.globalAlpha = 0.25 + (Math.sin(time * 2) + 1) * 0.15;
        drawing.fillStyle = star.colour;
        drawing.beginPath();
        drawing.arc(x, y, star.size, 0, Math.PI * 2);
        drawing.fill();
      }

      ripples = ripples.filter((ripple) => now - ripple.created < 1100);
      for (const ripple of ripples) {
        const progress = (now - ripple.created) / 1100;
        drawing.globalAlpha = (1 - progress) * 0.5;
        drawing.strokeStyle = ripple.colour;
        drawing.lineWidth = 1;
        drawing.beginPath();
        drawing.arc(ripple.x, ripple.y, 8 + progress * 100, 0, Math.PI * 2);
        drawing.stroke();
      }

      sparkles = sparkles.filter((sparkle) => now - sparkle.created < sparkle.duration);
      for (const sparkle of sparkles) {
        const progress = (now - sparkle.created) / sparkle.duration;
        const x = sparkle.x + sparkle.dx * progress;
        const y = sparkle.y + sparkle.dy * progress;
        const size = sparkle.size * (1 - progress);
        drawing.globalAlpha = (1 - progress) * 0.8;
        drawing.fillStyle = sparkle.colour;
        drawing.beginPath();
        drawing.arc(x, y, size, 0, Math.PI * 2);
        drawing.fill();
      }
      drawing.globalAlpha = 1;
      frame = window.requestAnimationFrame(draw);
    }

    function start() {
      if (!frame && !motionPreference.matches && !document.hidden) {
        frame = window.requestAnimationFrame(draw);
      }
    }

    function addSparkles(event: PointerEvent, count: number) {
      if (motionPreference.matches) return;
      const now = performance.now();
      for (let i = 0; i < count; i++) {
        sparkles.push({
          x: event.clientX,
          y: event.clientY,
          dx: (Math.random() - 0.5) * 105,
          dy: (Math.random() - 0.5) * 105,
          size: 1 + Math.random() * 3,
          created: now,
          duration: 550 + Math.random() * 400,
          colour: colours[Math.floor(Math.random() * colours.length)],
        });
      }
      sparkles = sparkles.slice(-80);
      start();
    }

    function onMove(event: PointerEvent) {
      pointer = { x: event.clientX, y: event.clientY };
      const now = performance.now();
      if (now - lastMove < 35) return;
      lastMove = now;
      addSparkles(event, 3);
    }

    function onDown(event: PointerEvent) {
      if (motionPreference.matches) return;
      pointer = { x: event.clientX, y: event.clientY };
      ripples.push({
        x: event.clientX,
        y: event.clientY,
        created: performance.now(),
        colour: colours[Math.floor(Math.random() * colours.length)],
      });
      ripples = ripples.slice(-8);
      addSparkles(event, 18);
    }

    function onMotionChange() {
      if (motionPreference.matches) {
        sparkles = [];
        ripples = [];
        window.cancelAnimationFrame(frame);
        frame = 0;
        drawing.clearRect(0, 0, window.innerWidth, window.innerHeight);
      } else {
        start();
      }
    }

    function onVisibilityChange() {
      if (document.hidden) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      } else {
        start();
      }
    }

    function onPointerLeave() {
      pointer = null;
    }

    resize();
    start();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibilityChange);
    motionPreference.addEventListener("change", onMotionChange);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motionPreference.removeEventListener("change", onMotionChange);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvasRef} className="sparkle-background" aria-hidden="true" />;
}
