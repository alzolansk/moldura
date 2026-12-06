import { generateCandidates } from './candidates';
import { type AspectKey, type Rect, area, clamp, iou, lerp, lerpRect, viewerRect } from './geometry';
import { MIN_CONFIDENCE, type Scene } from './scene';
import { type CompositionMode, type ResolvedMode, resolveMode, scoreRect } from './score';

export const TUNING = {
  /** Um candidato novo precisa superar o atual nesta proporção... */
  switchMargin: 0.1,
  /** ...por este tempo (ms) para virar a sugestão. */
  switchHoldMs: 500,
  /** Suavização exponencial do frame a cada análise. */
  smoothing: 0.4,
  /** Suavização do tamanho do assunto. */
  extentSmoothing: 0.3,
  /** Por quanto tempo (ms) o frame fica na tela depois que o assunto some. */
  holdLostMs: 1200,
  /** O quadro atual conta como bom quando fica a menos disto da melhor nota. */
  approveSlack: 0.04,
};

/**
 * Frame guardado em relação ao assunto: deslocamento e largura em unidades do tamanho do assunto.
 * Assim, quando o celular anda ou chega perto, o frame acompanha a cena em vez de ficar parado na tela.
 */
type Anchored = { dx: number; dy: number; w: number };

export type TrackerOutput = {
  frame: Rect | null;
  viewer: Rect;
  mode: ResolvedMode;
  score: number;
  locked: boolean;
  confident: boolean;
  /** Nota do que já está no visor, e a melhor nota entre os candidatos. */
  viewerScore: number;
  bestScore: number;
};

export class FrameTracker {
  private anchored: Anchored | null = null;
  private smoothed: Rect | null = null;
  private extent: number | null = null;
  private challenger: { rect: Rect; since: number } | null = null;
  private lastConfident = -Infinity;
  private aspect: AspectKey | null = null;
  private mode: CompositionMode | null = null;
  private lastScene: Scene | null = null;
  private bestScore = 0;
  locked = false;

  reset() {
    this.anchored = null;
    this.smoothed = null;
    this.extent = null;
    this.challenger = null;
    this.locked = false;
    this.bestScore = 0;
  }

  /** O quadro atual está perto da melhor nota? */
  static approves(out: TrackerOutput): boolean {
    return out.confident && out.bestScore > 0 && out.viewerScore >= out.bestScore - TUNING.approveSlack;
  }

  /** Aceita o que está no visor como a sugestão (composição já boa). */
  adoptViewer(viewer: Rect) {
    if (!this.lastScene || this.extent == null || !this.lastScene.subject) return;
    this.adopt(viewer, this.lastScene);
    this.smoothed = viewer;
  }

  /** Congela a sugestão atual (ela continua presa à cena) ou libera. */
  setLocked(locked: boolean) {
    this.locked = locked && this.anchored !== null;
    this.challenger = null;
  }

  update(scene: Scene, mode: CompositionMode, aspect: AspectKey): TrackerOutput {
    if (aspect !== this.aspect || mode !== this.mode) {
      this.reset();
      this.aspect = aspect;
      this.mode = mode;
    }
    const viewer = viewerRect(aspect);
    const resolved = resolveMode(mode, scene, viewer);
    const base = { viewer, mode: resolved, locked: this.locked, viewerScore: 0, bestScore: this.bestScore };

    if (scene.confidence < MIN_CONFIDENCE || !scene.subject || !scene.box) {
      if (this.smoothed && (this.locked || scene.t - this.lastConfident < TUNING.holdLostMs)) {
        return { ...base, frame: this.smoothed, score: 0, confident: false };
      }
      this.reset();
      return { ...base, locked: false, frame: null, score: 0, confident: false };
    }
    this.lastConfident = scene.t;
    this.lastScene = scene;

    const e = Math.sqrt(Math.max(area(scene.box), 1e-4));
    this.extent = this.extent == null ? e : lerp(this.extent, e, TUNING.extentSmoothing);

    let best: { rect: Rect; scale: number; total: number } | null = null;
    if (!this.locked || !this.anchored) {
      for (const c of generateCandidates(viewer)) {
        const s = scoreRect(c.rect, scene, resolved, c.scale);
        if (!best || s.total > best.total) best = { rect: c.rect, scale: c.scale, total: s.total };
      }
    }

    if (best) this.bestScore = best.total;
    base.bestScore = this.bestScore;
    base.viewerScore = scoreRect(viewer, scene, resolved, 1).total;

    if (!this.anchored && best) {
      this.adopt(best.rect, scene);
    } else if (this.anchored && best && !this.locked) {
      const current = this.toRect(this.anchored, scene, viewer);
      const currentScore = scoreRect(current, scene, resolved, Math.min(1, current.w / viewer.w)).total;
      const better = best.total > currentScore * (1 + TUNING.switchMargin) + 0.01;
      if (better && iou(best.rect, current) < 0.85) {
        if (this.challenger && iou(this.challenger.rect, best.rect) > 0.6) {
          this.challenger.rect = best.rect;
          if (scene.t - this.challenger.since >= TUNING.switchHoldMs) {
            this.adopt(best.rect, scene);
          }
        } else {
          this.challenger = { rect: best.rect, since: scene.t };
        }
      } else {
        this.challenger = null;
      }
    }

    if (!this.anchored) return { ...base, frame: null, score: 0, confident: true };

    const target = this.toRect(this.anchored, scene, viewer);
    this.smoothed = this.smoothed ? lerpRect(this.smoothed, target, TUNING.smoothing) : target;
    const score = scoreRect(target, scene, resolved, Math.min(1, target.w / viewer.w)).total;
    return { ...base, locked: this.locked, frame: this.smoothed, score, confident: true };
  }

  private adopt(rect: Rect, scene: Scene) {
    const s = scene.subject!;
    const e = this.extent!;
    this.anchored = { dx: (rect.x - s.x) / e, dy: (rect.y - s.y) / e, w: rect.w / e };
    this.challenger = null;
  }

  private toRect(a: Anchored, scene: Scene, viewer: Rect): Rect {
    const s = scene.subject!;
    const e = this.extent!;
    const w = clamp(a.w * e, 0.05, 2.5);
    const k = w / (a.w * e);
    const h = w * (viewer.h / viewer.w);
    // Se o tamanho foi limitado, mantém o assunto no mesmo ponto relativo do frame.
    return { x: s.x + a.dx * e * k, y: s.y + a.dy * e * k, w, h };
  }
}
