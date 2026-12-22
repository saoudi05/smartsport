import type { Observable } from 'rxjs';
import { signal } from '@angular/core';

import type { BatchResult, TrackEvent, TrackEventType } from './models';

type Send = (events: TrackEvent[]) => Observable<BatchResult>;
const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Collecte les interactions de lecture d'une video : play, playing, pause, seek,
 * rate_change, heartbeat (intervalle reellement joue), waiting, visibility_change, ended.
 * Les evenements sont envoyes par lots (toutes les 10 s ou a 20 evenements).
 * Si le serveur ne connait pas encore /events/batch (404), la collecte se desactive
 * sans gener la lecture.
 */
export class Tracker {
  readonly state = signal<'idle' | 'pending' | 'ok' | 'off'>('idle');

  private queue: TrackEvent[] = [];
  private sequence = 0;
  private readonly sessionId = crypto.randomUUID();
  private anchor: { pos: number; at: number; rate: number } | null = null;
  private lastPos = 0;
  private busy = false;
  private off = false;
  private readonly timer = setInterval(() => this.flush(), 10000);

  constructor(
    private readonly contentId: number,
    private readonly send: Send,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** Reprise automatique a la derniere position (reason: resume). */
  start(position: number): void {
    this.lastPos = position;
    if (position > 0) {
      this.emit('seek', position, { from_seconds: 0, to_seconds: round(position), reason: 'resume' });
    }
  }

  playing(pos: number, rate: number, afterBuffering = false): void {
    if (Math.abs(pos - this.lastPos) > 1.5) {
      this.emit('seek', pos, { from_seconds: round(this.lastPos), to_seconds: round(pos), reason: 'user' });
    }
    if (!afterBuffering) {
      this.emit('play', pos);
    }
    this.emit('playing', pos);
    this.anchor = { pos, at: this.now(), rate };
    this.lastPos = pos;
  }

  /** A appeler environ une fois par seconde pendant la lecture. */
  tick(pos: number, rate: number): void {
    const a = this.anchor;
    if (!a) {
      return;
    }
    if (!this.checkJump(pos, rate) && this.now() - a.at >= 10000) {
      this.closeInterval(pos);
      this.anchor = { pos, at: this.now(), rate };
    }
    this.lastPos = pos;
  }

  pause(pos: number): void {
    this.checkJump(pos, this.anchor?.rate ?? 1);
    this.closeInterval(pos);
    this.anchor = null;
    this.lastPos = pos;
    this.emit('pause', pos);
    this.flush();
  }

  waiting(pos: number): void {
    this.checkJump(pos, this.anchor?.rate ?? 1);
    this.closeInterval(pos);
    this.anchor = null;
    this.lastPos = pos;
    this.emit('waiting', pos);
  }

  ended(pos: number): void {
    this.closeInterval(pos);
    this.anchor = null;
    this.lastPos = pos;
    this.emit('ended', pos);
    this.flush();
  }

  rateChange(from: number, to: number, pos: number): void {
    this.closeInterval(pos);
    this.emit('rate_change', pos, { from_rate: from, to_rate: to });
    if (this.anchor) {
      this.anchor = { pos, at: this.now(), rate: to };
    }
  }

  visibility(visible: boolean, pos: number): void {
    this.closeInterval(pos);
    if (this.anchor) {
      this.anchor = { pos, at: this.now(), rate: this.anchor.rate };
    }
    this.emit('visibility_change', pos, { visible });
    if (!visible) {
      this.flush();
    }
  }

  destroy(pos: number): void {
    this.closeInterval(pos);
    this.anchor = null;
    this.flush();
    clearInterval(this.timer);
  }

  flush(): void {
    if (this.busy || this.off || this.queue.length === 0) {
      return;
    }
    this.busy = true;
    this.state.set('pending');
    this.send(this.queue.slice(0, 100)).subscribe({
      next: (res) => {
        const handled = new Set(res.results.map((r) => r.event_id));
        this.queue = this.queue.filter((e) => !handled.has(e.event_id));
        this.busy = false;
        this.state.set('ok');
      },
      error: (err: { status?: number }) => {
        this.busy = false;
        console.warn('[SmartSport] envoi des événements impossible, statut HTTP :', err?.status ?? 'réseau');
        if (err?.status === 404 || err?.status === 405 || err?.status === 501) {
          this.off = true;
          this.queue = [];
          this.state.set('off');
        } else {
          this.state.set('pending');
        }
      },
    });
  }

  /** Detecte un saut de position (seek) : position reelle loin de la position attendue. */
  private checkJump(pos: number, rate: number): boolean {
    const a = this.anchor;
    if (!a) {
      return false;
    }
    const expected = a.pos + ((this.now() - a.at) / 1000) * a.rate;
    if (Math.abs(pos - expected) <= 2) {
      return false;
    }
    this.closeInterval(this.lastPos);
    this.emit('seek', pos, { from_seconds: round(this.lastPos), to_seconds: round(pos), reason: 'user' });
    this.anchor = { pos, at: this.now(), rate };
    this.lastPos = pos;
    return true;
  }

  private closeInterval(to: number): void {
    if (this.anchor && to > this.anchor.pos + 0.2) {
      this.emit('heartbeat', to, { from_seconds: round(this.anchor.pos), to_seconds: round(to) });
    }
  }

  private emit(type: TrackEventType, position: number, payload: Record<string, unknown> = {}): void {
    if (this.off) {
      return;
    }
    if (this.queue.length >= 500) {
      this.queue.shift();
    }
    this.queue.push({
      schema_version: 1,
      event_id: crypto.randomUUID(),
      session_id: this.sessionId,
      sequence: ++this.sequence,
      content_id: this.contentId,
      event_type: type,
      occurred_at: new Date().toISOString(),
      position_seconds: Math.max(0, round(position)),
      payload,
    });
    if (this.queue.length >= 20) {
      this.flush();
    }
  }
}