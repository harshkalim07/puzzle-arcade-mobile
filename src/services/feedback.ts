import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

type SoundKind = 'tap' | 'connect' | 'clear' | 'merge' | 'win' | 'error' | 'coin';

class FeedbackManager {
  private audioCtx: AudioContext | null = null;
  private soundEnabled = true;
  private adMuted = false;
  private hapticsEnabled = true;

  public configure(soundEnabled: boolean, hapticsEnabled: boolean): void {
    this.soundEnabled = soundEnabled;
    this.hapticsEnabled = hapticsEnabled;
  }

  public setAdMuted(muted: boolean): void {
    this.adMuted = muted;
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.audioCtx = new Ctx();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainAmount = 0.08,
    delay = 0,
  ): void {
    if (!this.soundEnabled || this.adMuted) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainAmount, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  public sound(kind: SoundKind): void {
    switch (kind) {
      case 'tap':
        this.playTone(440, 0.05, 'triangle', 0.05);
        break;
      case 'connect':
        this.playTone(587.33, 0.08, 'sine', 0.07);
        this.playTone(880, 0.1, 'sine', 0.06, 0.05);
        break;
      case 'clear':
        this.playTone(523.25, 0.09, 'triangle', 0.08);
        this.playTone(659.25, 0.09, 'triangle', 0.08, 0.06);
        this.playTone(783.99, 0.14, 'triangle', 0.08, 0.12);
        break;
      case 'merge':
        this.playTone(392, 0.06, 'sine', 0.06);
        this.playTone(523.25, 0.08, 'sine', 0.06, 0.04);
        break;
      case 'coin':
        this.playTone(987.77, 0.07, 'sine', 0.08);
        this.playTone(1318.51, 0.15, 'sine', 0.08, 0.07);
        break;
      case 'win':
        this.playTone(523.25, 0.1, 'triangle', 0.09, 0);
        this.playTone(659.25, 0.1, 'triangle', 0.09, 0.09);
        this.playTone(783.99, 0.12, 'triangle', 0.09, 0.18);
        this.playTone(1046.5, 0.25, 'triangle', 0.1, 0.28);
        break;
      case 'error':
        this.playTone(190, 0.14, 'sawtooth', 0.05);
        break;
    }
  }

  public async haptic(style: 'light' | 'medium' | 'success' | 'error'): Promise<void> {
    if (!this.hapticsEnabled || !Capacitor.isNativePlatform()) return;
    try {
      if (style === 'light') {
        await Haptics.impact({ style: ImpactStyle.Light });
      } else if (style === 'medium') {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } else if (style === 'success') {
        await Haptics.notification({ type: NotificationType.Success });
      } else {
        await Haptics.notification({ type: NotificationType.Error });
      }
    } catch {
      // Ignore haptics errors on unsupported devices
    }
  }
}

export const feedback = new FeedbackManager();
