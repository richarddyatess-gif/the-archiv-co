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
    let frame = 0;
    let lastMove = 0;

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = Math.round(window.innerWidth * ratio);
      surface.height = Math.round(window.innerHeight * ratio);
      drawing.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    function draw(now: number) {
      drawing.clearRect(0, 0, window.innerWidth, window.innerHeight);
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
      frame = sparkles.length ? window.requestAnimationFrame(draw) : 0;
    }

    function addSparkles(event: PointerEvent, count: number) {
      if (motionPreference.matches) return;
      const now = performance.now();
      for (let i = 0; i < count; i++) {
        sparkles.push({
          x: event.clientX,
          y: event.clientY,
          dx: (Math.random() - 0.5) * 65,
          dy: (Math.random() - 0.5) * 65,
          size: 1 + Math.random() * 2.5,
          created: now,
          duration: 550 + Math.random() * 400,
          colour: colours[Math.floor(Math.random() * colours.length)],
        });
      }
      sparkles = sparkles.slice(-80);
      if (!frame) frame = window.requestAnimationFrame(draw);
    }

    function onMove(event: PointerEvent) {
      const now = performance.now();
      if (now - lastMove < 45) return;
      lastMove = now;
      addSparkles(event, 2);
    }

    function onDown(event: PointerEvent) {
      addSparkles(event, 12);
    }

    function onMotionChange() {
      if (motionPreference.matches) {
        sparkles = [];
        window.cancelAnimationFrame(frame);
        frame = 0;
        drawing.clearRect(0, 0, window.innerWidth, window.innerHeight);
      }
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown);
    motionPreference.addEventListener("change", onMotionChange);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      motionPreference.removeEventListener("change", onMotionChange);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvasRef} className="sparkle-background" aria-hidden="true" />;
}
