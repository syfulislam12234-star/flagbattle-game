import { CountryInfo } from '../engine/types';

// Pre-rendered circular flag sprite size in device pixels for ultra-crisp 60fps Canvas drawing
const SPRITE_SIZE = 72;

class FlagSpriteCache {
  private sprites = new Map<string, HTMLCanvasElement>();
  private loadingStarted = false;
  private loadedCount = 0;
  private totalCount = 0;

  /**
   * Synchronously builds a crisp vector fallback sprite for a country
   * so there is never an empty or blank circle even offline.
   */
  private createFallbackSprite(country: CountryInfo): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_SIZE;
    canvas.height = SPRITE_SIZE;
    const ctx = canvas.getContext('2d')!;
    const r = SPRITE_SIZE / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 1, 0, Math.PI * 2);
    ctx.clip();

    const cols = country.colors;
    const bandH = SPRITE_SIZE / cols.length;
    for (let i = 0; i < cols.length; i++) {
      ctx.fillStyle = cols[i] ?? '#334155';
      ctx.fillRect(0, i * bandH, SPRITE_SIZE, bandH + 1);
    }

    // Subtle dark scrim for legible ISO code
    ctx.fillStyle = 'rgba(6, 9, 19, 0.42)';
    ctx.fillRect(0, SPRITE_SIZE * 0.28, SPRITE_SIZE, SPRITE_SIZE * 0.44);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 18px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = country.code.replace('gb-', '').toUpperCase();
    ctx.fillText(label, r, r + 1);
    ctx.restore();

    this.drawRim(ctx, r);
    return canvas;
  }

  /**
   * Draws an anti-aliased crisp circular flag sprite from a loaded Image
   * using distortion-free "cover" cropping.
   */
  private createImageSprite(img: HTMLImageElement): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_SIZE;
    canvas.height = SPRITE_SIZE;
    const ctx = canvas.getContext('2d')!;
    const r = SPRITE_SIZE / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 1, 0, Math.PI * 2);
    ctx.clip();

    // Cover-crop aspect ratio so rectangular flags (e.g., 2:1 or 3:2) never distort
    const iw = img.naturalWidth || 80;
    const ih = img.naturalHeight || 60;
    const scale = Math.max(SPRITE_SIZE / iw, SPRITE_SIZE / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (SPRITE_SIZE - dw) / 2;
    const dy = (SPRITE_SIZE - dh) / 2;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, dw, dh);

    // Subtle spherical top-left highlight for tactile 2D depth
    const grad = ctx.createRadialGradient(r * 0.65, r * 0.55, r * 0.1, r, r, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.16)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

    ctx.restore();

    this.drawRim(ctx, r);
    return canvas;
  }

  private drawRim(ctx: CanvasRenderingContext2D, r: number): void {
    ctx.beginPath();
    ctx.arc(r, r, r - 1, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  public preloadAll(countries: CountryInfo[], onProgress?: (loaded: number, total: number) => void): void {
    if (this.loadingStarted) return;
    this.loadingStarted = true;
    this.totalCount = countries.length;

    // Immediately populate fallback sprites so canvas can draw at 60fps from frame 0
    for (const c of countries) {
      this.sprites.set(c.code, this.createFallbackSprite(c));
    }

    // Load real CDN flags cleanly with modest concurrency queue (12 at a time)
    const queue = [...countries];
    const concurrency = 12;

    const worker = () => {
      const next = queue.shift();
      if (!next) return;

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';

      img.onload = () => {
        try {
          this.sprites.set(next.code, this.createImageSprite(img));
        } catch {
          // Keep fallback sprite on any canvas taint error
        }
        this.loadedCount++;
        onProgress?.(this.loadedCount, this.totalCount);
        worker();
      };

      img.onerror = () => {
        // Keep crisp fallback sprite
        this.loadedCount++;
        onProgress?.(this.loadedCount, this.totalCount);
        worker();
      };

      img.src = `https://flagcdn.com/w80/${next.code}.png`;
    };

    for (let i = 0; i < concurrency; i++) {
      worker();
    }
  }

  public getSprite(code: string): HTMLCanvasElement | undefined {
    return this.sprites.get(code);
  }
}

export const flagCache = new FlagSpriteCache();

export function getFlagImageUrl(code: string, width: 80 | 160 | 320 = 160): string {
  return `https://flagcdn.com/w${width}/${code}.png`;
}
