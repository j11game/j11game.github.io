/** Sharp drawing for the flat games: the canvas gets the real pixels of the screen, the game keeps its own units. */
export function sharp(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext('2d');
  const k = Math.min(2.5, Math.max(1, (canvas.getBoundingClientRect().width / w) * (window.devicePixelRatio || 1)));
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  ctx?.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  return ctx;
}
