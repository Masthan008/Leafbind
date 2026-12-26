/**
 * Voice comment recorder producing signed 16-bit big-endian linear PCM at 16 kHz mono,
 * matching PDF ISO 32000-2 §13.3 and `pdfcraft_annot::Shape::Sound` exactly so recordings
 * play identically on Leafbind Android, Leafbind Web, and Adobe Acrobat.
 */

export interface PcmRecording {
  rate: number;
  channels: number;
  pcmBigEndian: Uint8Array;
  durationSec: number;
}

export class VoiceCommentRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private sampleRate = 16000;
  private startedAt = 0;

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.ctx = new AudioContext({ sampleRate: 16000 });
    this.sampleRate = this.ctx.sampleRate;
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.processor = this.ctx.createScriptProcessor(4096, 1, 1);
    this.chunks = [];
    this.startedAt = performance.now();

    this.processor.onaudioprocess = (ev) => {
      const data = ev.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(data));
    };

    this.source.connect(this.processor);
    this.processor.connect(this.ctx.destination);
  }

  async stop(): Promise<PcmRecording> {
    const durationSec = Math.max(0.1, (performance.now() - this.startedAt) / 1000);
    this.processor?.disconnect();
    this.source?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    await this.ctx?.close();

    const total = this.chunks.reduce((acc, c) => acc + c.length, 0);
    const out = new Uint8Array(total * 2);
    const view = new DataView(out.buffer);
    let offset = 0;
    for (const chunk of this.chunks) {
      for (let i = 0; i < chunk.length; i++) {
        const clamped = Math.max(-1, Math.min(1, chunk[i]));
        const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
        // Big-endian signed 16-bit PCM per PDF §13.3
        view.setInt16(offset, int16, false);
        offset += 2;
      }
    }

    this.ctx = null;
    this.stream = null;
    this.source = null;
    this.processor = null;
    this.chunks = [];

    return {
      rate: this.sampleRate,
      channels: 1,
      pcmBigEndian: out,
      durationSec
    };
  }
}

export function playWavBytes(wav: Uint8Array): HTMLAudioElement {
  const blob = new Blob([new Uint8Array(wav)], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.onended = () => URL.revokeObjectURL(url);
  void audio.play();
  return audio;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    bin += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(bin);
}
