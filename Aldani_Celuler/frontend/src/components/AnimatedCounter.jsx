import { useEffect, useRef, useState } from "react";

export default function AnimatedCounter({
  value = 0,
  duration = 1100,
  formatter = (n) => n.toLocaleString("id-ID"),
}) {
  const target = Math.max(0, Number(value) || 0);
  const [display, setDisplay] = useState(0);
  const [started, setStarted] = useState(false);
  const elRef = useRef(null);
  const prevTargetRef = useRef(0);

  useEffect(() => {
    const node = elRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setStarted(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!started) return undefined;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduced || target === 0) {
      setDisplay(target);
      prevTargetRef.current = target;
      return undefined;
    }

    const from = prevTargetRef.current;
    const startTime = performance.now();
    let frameId = 0;

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + (target - from) * eased);
      setDisplay(next);
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      } else {
        prevTargetRef.current = target;
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [started, target, duration]);

  return <span ref={elRef}>{formatter(display)}</span>;
}
