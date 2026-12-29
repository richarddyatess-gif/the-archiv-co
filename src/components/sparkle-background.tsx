"use client";

import { useEffect, useRef } from "react";

type Sparkle = {
  x: number;
  y: number;
  dx: number;
  dy: number;
  created: number;
  colour: string;
};

const colours = ["#fc84ae", "#f4d45d", "#96c5f6"];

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
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let sparkles: Sparkle[] = [];
    let frame = 0;
    let lastMove = 0;

    function draw(now: number) {
      frame = 0;
      drawing.clearRect(0, 0, window.innerWidth, window.innerHeight);
      sparkles = sparkles.filter((sparkle) => now - sparkle.created < 700);
      for (const sparkle of sparkles) {
        const progress = (now - sparkle.created) / 700;
        drawing.globalAlpha = (1 - progress) * 0.65;
        drawing.fillStyle = sparkle.colour;
        drawing.beginPath();
        drawing.arc(
          sparkle.x + sparkle.dx * progress,
          sparkle.y + sparkle.dy * progress,
          Math.max(0, 2 * (1 - progress)),
          0,
          Math.PI * 2,
        );
        drawing.fill();
      }
      drawing.globalAlpha = 1;
      if (sparkles.length && !motion.matches && !document.hidden) {
        frame = window.requestAnimationFrame(draw);
      }
    }

    function resize() {
      window.cancelAnimationFrame(frame);
      frame = 0;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = Math.round(window.innerWidth * ratio);
      surface.height = Math.round(window.innerHeight * ratio);
      drawing.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(performance.now());
    }

    function addSparkles(event: PointerEvent, count: number) {
      if (motion.matches || document.hidden) return;
      const now = performance.now();
      for (let i = 0; i < count; i++) {
        sparkles.push({
          x: event.clientX,
          y: event.clientY,
          dx: (Math.random() - 0.5) * 55,
          dy: (Math.random() - 0.5) * 55,
          created: now,
          colour: colours[Math.floor(Math.random() * colours.length)],
        });
      }
      sparkles = sparkles.slice(-60);
      if (!frame) frame = window.requestAnimationFrame(draw);
    }

    function onMove(event: PointerEvent) {
      const now = performance.now();
      if (event.pointerType === "touch" || now - lastMove < 80) return;
      lastMove = now;
      addSparkles(event, 2);
    }

    function onDown(event: PointerEvent) {
      addSparkles(event, 10);
    }

    function clear() {
      sparkles = [];
      window.cancelAnimationFrame(frame);
      frame = 0;
      drawing.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }

    function onVisibilityChange() {
      if (document.hidden) clear();
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown);
    document.addEventListener("visibilitychange", onVisibilityChange);
    motion.addEventListener("change", clear);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motion.removeEventListener("change", clear);
      clear();
    };
  }, []);

  return <canvas ref={canvasRef} className="sparkle-background" aria-hidden="true" />;
}
