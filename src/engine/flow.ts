import { explainFrame } from './explain';
import type { Guide } from './guide';
import { TOLERANCE_IOU, type Tolerance } from './guide';
import { LabelVote } from './labels';
import { type Light, lightMessage } from './light';
import type { Scene } from './scene';
import { FrameTracker, type TrackerOutput } from './stabilize';

export type Phase = 'idle' | 'scanning' | 'targeting' | 'zooming' | 'locked' | 'capturing';
export type Tone = 'muted' | 'yellow' | 'green';

export const FLOW = {
  /** Duração da leitura da cena (contagem 3, 2, 1). */
  scanMs: 2400,
  stepMs: 800,
  /** Tempo para o zoom automático assentar antes de reavaliar. */
  zoomSettleMs: 700,
  /** Tempo travado e parado antes da captura automática. */
  lockHoldMs: 1000,
  /** Tempo mostrando o motivo da aprovação antes do comentário da luz. */
  reasonMs: 1800,
  /** Quanto o encaixe pode piorar antes de destravar. */
  unlockSlack: 0.06,
  /** Desvio do centro (fração do visor) que ainda conta como centralizado. */
  centerTolerance: 0.06,
};

export type ZoomState = { zoom: number; min: number; max: number };

export type FlowInput = {
  now: number;
  out: TrackerOutput;
  guide: Guide;
  labels?: { id: string; confidence: number }[];
  light?: Light;
  zoom: ZoomState | null;
  autoCapture: boolean;
  tolerance: Tolerance;
  /** Cena desta análise: tipo do assunto, motivo da aprovação e se o celular está parado. */
  scene?: Scene;
};

export type FlowOutput = {
  phase: Phase;
  countdown: number | null;
  message: string;
  tone: Tone;
  showFrame: boolean;
  label: string | null;
  /** Fator de zoom que o app deve pedir à câmera agora. */
  zoomTo?: number;
  /** Disparar a foto agora. */
  capture?: boolean;
  /** Aviso curto (toast). */
  notice?: string;
  /** Segunda linha, menor: o motivo da aprovação ou o comentário da luz. */
  detail?: string;
};

/**
 * Fluxo de uma foto: ler a cena (✦), mostrar o alvo, guiar até centralizar,
 * dar zoom até encaixar, travar e fotografar.
 */
export class ShotFlow {
  phase: Phase = 'idle';
  label: string | null = null;
  hasShot = false;
  private since = 0;
  private stillSince = 0;
  private votes = new LabelVote();
  private light: Light | null = null;

  constructor(private tracker: FrameTracker) {}

  private go(phase: Phase, now: number) {
    this.phase = phase;
    this.since = now;
    this.stillSince = now;
  }

  startScan(now: number) {
    this.tracker.reset();
    this.votes.clear();
    this.label = null;
    this.go('scanning', now);
  }

  cancel(now: number) {
    this.tracker.reset();
    this.label = null;
    this.go('idle', now);
  }

  /** Chamado quando a captura começa por fora (botão do obturador). */
  capturing(now: number) {
    this.go('capturing', now);
  }

  /** Chamado quando a captura termina. */
  done(now: number) {
    this.hasShot = true;
    this.tracker.reset();
    this.label = null;
    this.go('idle', now);
  }

  update(input: FlowInput): FlowOutput {
    const { now, out, guide } = input;
    if (input.light) this.light = input.light;
    const elapsed = now - this.since;
    const base: FlowOutput = {
      phase: this.phase,
      countdown: null,
      message: '',
      tone: 'yellow',
      showFrame: false,
      label: this.label,
    };

    switch (this.phase) {
      case 'idle':
        return {
          ...base,
          tone: 'muted',
          message: this.hasShot ? 'Toque em ↻ para ler outra cena' : 'Toque em ✦ para ler a cena',
        };

      case 'scanning': {
        this.votes.add(input.labels);
        const sc = input.scene;
        if (sc) this.votes.addKind(sc.principalKind, sc.objects.filter((o) => o.principal).length);
        if (elapsed < FLOW.scanMs) {
          return {
            ...base,
            countdown: 3 - Math.floor(elapsed / FLOW.stepMs),
            message: elapsed < FLOW.stepMs ? 'Segure firme para um resultado melhor' : 'Procurando seu enquadramento…',
          };
        }
        if (!out.frame) {
          this.cancel(now);
          return {
            ...base,
            phase: 'idle',
            tone: 'muted',
            message: 'Toque em ✦ para ler a cena',
            notice: 'Não achei um assunto claro. Tente de novo',
          };
        }
        this.label = this.votes.best();
        // O que já está no visor está perto da melhor nota: aprova em vez de inventar um alvo.
        // Se o horizonte estiver torto, o alvo vira o próprio visor e só falta nivelar.
        if (FrameTracker.approves(out)) {
          this.tracker.adoptViewer(out.viewer);
          this.tracker.setLocked(true);
          this.go(guide.levelOk ? 'locked' : 'targeting', now);
          return this.update({ ...input, out: { ...out, frame: out.viewer } });
        }
        this.tracker.setLocked(true);
        this.go('targeting', now);
        return this.update(input);
      }

      case 'targeting': {
        const targeting = { ...base, phase: this.phase, showFrame: !!out.frame, label: this.label };
        if (!out.frame) return { ...targeting, message: 'Procurando o alvo…' };
        if (guide.fit) {
          this.go('locked', now);
          return this.update(input);
        }
        const centered =
          Math.abs(guide.dx) <= FLOW.centerTolerance && Math.abs(guide.dy) <= FLOW.centerTolerance;
        if (!centered) return { ...targeting, message: guide.message };

        const z = input.zoom;
        if (z && Math.abs(guide.scale - 1) > 0.05) {
          const desired = Math.min(z.max, Math.max(z.min, z.zoom / guide.scale));
          if (Math.abs(desired - z.zoom) / z.zoom > 0.04) {
            this.go('zooming', now);
            return { ...targeting, phase: 'zooming', message: 'Centralizado, enquadrando…', zoomTo: desired };
          }
        }
        return { ...targeting, message: guide.message };
      }

      case 'zooming':
        if (elapsed >= FLOW.zoomSettleMs) this.go('targeting', now);
        return { ...base, showFrame: !!out.frame, message: 'Centralizado, enquadrando…' };

      case 'locked': {
        const tol = TOLERANCE_IOU[input.tolerance];
        if (!out.frame || guide.overlap < tol - FLOW.unlockSlack || !guide.levelOk) {
          this.go('targeting', now);
          return { ...base, phase: 'targeting', showFrame: !!out.frame, message: guide.message };
        }
        // Mexeu o celular: a contagem para a captura recomeça.
        if (input.scene && !input.scene.still) this.stillSince = now;
        const reason = input.scene ? explainFrame(out.frame, input.scene, out.mode, this.label) : '';
        const locked: FlowOutput = {
          ...base,
          tone: 'green',
          message: 'Composição boa',
          detail: elapsed < FLOW.reasonMs || !this.light ? reason || undefined : lightMessage(this.light),
        };
        if (input.autoCapture && now - this.stillSince >= FLOW.lockHoldMs) {
          this.go('capturing', now);
          return { ...locked, phase: 'capturing', capture: true };
        }
        return locked;
      }

      case 'capturing':
        return { ...base, tone: 'green', message: 'Revelando foto…' };
    }
  }
}
