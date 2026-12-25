const TAU = Math.PI * 2;

interface Geometry {
  width: number;
  height: number;
}

export function initSignalCanvas(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-signal-canvas]');
  if (!canvas) return;

  const context = canvas.getContext('2d');
  if (!context) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let geometry: Geometry = { width: 0, height: 0 };
  let frame = 0;
  let lastDraw = 0;
  let visible = true;
  let running = false;

  const draw = (time: number): void => {
    const { width, height } = geometry;
    if (width < 2 || height < 2) return;

    const seconds = reducedMotion.matches ? 0 : time / 1000;
    context.clearRect(0, 0, width, height);

    const center = height / 2;
    const count = Math.max(36, Math.round(width / 9));

    for (let index = 0; index < count; index++) {
      const p = index / (count - 1);
      const envelope = Math.sin(Math.PI * Math.min(Math.max(p, 0), 1)) ** 1.5;
      if (envelope < 0.015) continue;

      const x = p * width;
      const ridge =
        Math.sin(p * TAU * 3.1 + seconds * 0.42) * 0.46 +
        Math.sin(p * TAU * 7.4 - seconds * 0.24 + 1.2) * 0.2 +
        Math.sin(p * TAU * 15.6 + seconds * 0.16) * 0.07;
      const amplitude = height * 0.26 * envelope * (0.28 + Math.abs(ridge) * 0.9);
      const accent = index % 13 === 5;

      context.beginPath();
      context.lineWidth = accent ? 1.2 : 0.8;
      context.strokeStyle = accent
        ? `rgba(255, 90, 54, ${0.16 + envelope * 0.2})`
        : `rgba(242, 238, 230, ${0.05 + envelope * 0.1})`;
      context.moveTo(x, center - amplitude);
      context.lineTo(x, center + amplitude);
      context.stroke();
    }

    // A sparse horizon of calibration marks, kept inside the field.
    context.strokeStyle = 'rgba(242, 238, 230, 0.1)';
    context.lineWidth = 0.6;
    for (let index = 0; index <= 12; index++) {
      const x = width * (0.08 + (index / 12) * 0.84);
      const long = index % 3 === 0;
      context.beginPath();
      context.moveTo(x, height * 0.5 - (long ? 5 : 3));
      context.lineTo(x, height * 0.5 + (long ? 5 : 3));
      context.stroke();
    }
  };

  const measure = (): void => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = 0.6;
    canvas.width = Math.max(2, Math.round(rect.width * dpr * scale));
    canvas.height = Math.max(2, Math.round(rect.height * dpr * scale));

    geometry = { width: rect.width, height: rect.height };
    context.setTransform(canvas.width / rect.width, 0, 0, canvas.height / rect.height, 0, 0);
    draw(performance.now());
  };

  const loop = (time: number): void => {
    if (!running) return;
    if (time - lastDraw > 33) {
      lastDraw = time;
      draw(time);
    }
    frame = window.requestAnimationFrame(loop);
  };

  const start = (): void => {
    if (running || reducedMotion.matches || !visible || document.hidden) return;
    running = true;
    frame = window.requestAnimationFrame(loop);
  };

  const stop = (): void => {
    running = false;
    window.cancelAnimationFrame(frame);
  };

  const sync = (): void => {
    if (reducedMotion.matches) {
      stop();
      draw(0);
      return;
    }
    if (visible && !document.hidden) start();
    else stop();
  };

  const observer = new IntersectionObserver(
    (entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      sync();
    },
    { rootMargin: '120px' },
  );
  observer.observe(canvas);

  const resizeObserver = new ResizeObserver(() => {
    measure();
    sync();
  });
  resizeObserver.observe(canvas);

  reducedMotion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  measure();
  sync();
}
