import type { ReadingBlock } from '../types/leafbind';

export interface ReadAloudCallbacks {
  onState: (playing: boolean, blockIndex: number, charIndex: number) => void;
  onEnd: () => void;
}

/** Web Speech API + Media Session API controller mirroring Android ReadAloudService. */
export class ReadAloudController {
  private blocks: ReadingBlock[] = [];
  private blockIndex = 0;
  private rate = 1.0;
  private voiceName = '';
  private playing = false;
  private title = 'Leafbind';
  private callbacks: ReadAloudCallbacks;

  constructor(callbacks: ReadAloudCallbacks) {
    this.callbacks = callbacks;
  }

  get available(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  voices(): SpeechSynthesisVoice[] {
    if (!this.available) return [];
    return window.speechSynthesis.getVoices();
  }

  setRate(rate: number): void {
    this.rate = Math.max(0.5, Math.min(2.5, rate));
    if (this.playing) this.speakCurrent();
  }

  setVoice(name: string): void {
    this.voiceName = name;
    if (this.playing) this.speakCurrent();
  }

  start(title: string, blocks: ReadingBlock[], fromIndex = 0): void {
    if (!this.available || blocks.length === 0) return;
    this.title = title;
    this.blocks = blocks;
    this.blockIndex = Math.max(0, Math.min(blocks.length - 1, fromIndex));
    this.playing = true;
    this.bindMediaSession();
    this.speakCurrent();
  }

  pause(): void {
    this.playing = false;
    window.speechSynthesis?.cancel();
    this.callbacks.onState(false, this.blockIndex, 0);
  }

  resume(): void {
    if (!this.blocks.length) return;
    this.playing = true;
    this.speakCurrent();
  }

  skip(deltaBlocks: number): void {
    if (!this.blocks.length) return;
    this.blockIndex = Math.max(0, Math.min(this.blocks.length - 1, this.blockIndex + deltaBlocks));
    if (this.playing) this.speakCurrent();
    else this.callbacks.onState(false, this.blockIndex, 0);
  }

  stop(): void {
    this.playing = false;
    this.blocks = [];
    this.blockIndex = 0;
    window.speechSynthesis?.cancel();
    this.callbacks.onState(false, 0, 0);
  }

  private speakCurrent(): void {
    if (!this.available || !this.playing) return;
    window.speechSynthesis.cancel();
    const block = this.blocks[this.blockIndex];
    if (!block) {
      this.playing = false;
      this.callbacks.onEnd();
      return;
    }
    const utter = new SpeechSynthesisUtterance(block.text);
    utter.rate = this.rate;
    const chosen = this.voices().find((v) => v.name === this.voiceName);
    if (chosen) utter.voice = chosen;
    utter.onboundary = (e) => {
      if (this.playing) this.callbacks.onState(true, this.blockIndex, e.charIndex);
    };
    utter.onend = () => {
      if (!this.playing) return;
      if (this.blockIndex + 1 < this.blocks.length) {
        this.blockIndex++;
        this.speakCurrent();
      } else {
        this.playing = false;
        this.callbacks.onEnd();
      }
    };
    utter.onerror = () => {
      this.playing = false;
      this.callbacks.onState(false, this.blockIndex, 0);
    };
    this.callbacks.onState(true, this.blockIndex, 0);
    window.speechSynthesis.speak(utter);
  }

  private bindMediaSession(): void {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: this.title,
      artist: 'Leafbind Read Aloud'
    });
    navigator.mediaSession.setActionHandler('play', () => this.resume());
    navigator.mediaSession.setActionHandler('pause', () => this.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => this.skip(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => this.skip(1));
    navigator.mediaSession.setActionHandler('stop', () => this.stop());
  }
}
