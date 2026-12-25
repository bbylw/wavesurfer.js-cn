import WaveSurfer, { type WaveSurferOptions } from 'wavesurfer.js';
import type { GenericPlugin } from 'wavesurfer.js/dist/base-plugin.js';
import TimelinePlugin from 'wavesurfer.js/dist/plugins/timeline.esm.js';
import HoverPlugin from 'wavesurfer.js/dist/plugins/hover.esm.js';
import RegionsPlugin from 'wavesurfer.js/dist/plugins/regions.esm.js';
import SpectrogramPlugin from 'wavesurfer.js/dist/plugins/spectrogram.esm.js';

const AUDIO_URL = '/audio/viper.mp3';

const SPECTROGRAM_COLORS: number[][] = (() => {
  const stops = [
    [11, 11, 12],
    [46, 26, 21],
    [126, 52, 35],
    [255, 90, 54],
    [242, 238, 230],
  ];
  return Array.from({ length: 256 }, (_, index) => {
    const position = (index / 255) * (stops.length - 1);
    const left = Math.floor(position);
    const right = Math.min(left + 1, stops.length - 1);
    const mix = position - left;
    const a = stops[left]!;
    const b = stops[right]!;
    const channel = (i: number): number => ((a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * mix) / 255;
    return [channel(0), channel(1), channel(2), 1];
  });
})();

type ConsoleMode = 'wave' | 'spectrogram' | 'regions';

const instances = new Set<WaveSurfer>();

function registerInstance(ws: WaveSurfer): void {
  instances.add(ws);
  ws.on('destroy', () => instances.delete(ws));
  ws.on('play', () => {
    for (const other of instances) {
      if (other !== ws && other.isPlaying()) other.pause();
    }
  });
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function query<T extends Element>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}

function setPlayingState(button: HTMLButtonElement, playing: boolean): void {
  button.classList.toggle('is-playing', playing);
  button.setAttribute('aria-label', playing ? '暂停' : '播放');
  button.setAttribute('aria-pressed', String(playing));
}

function initHeroPlayer(): void {
  const container = document.querySelector<HTMLElement>('#hero-waveform');
  const button = document.querySelector<HTMLButtonElement>('#hero-play');
  const status = document.querySelector<HTMLElement>('[data-hero-status]');
  const current = document.querySelector<HTMLElement>('#hero-current');
  const duration = document.querySelector<HTMLElement>('#hero-duration');
  if (!container || !button || !status || !current || !duration) return;

  status.textContent = '加载中';
  button.disabled = true;

  const ws = WaveSurfer.create({
    container,
    height: 92,
    waveColor: 'rgba(242, 238, 230, 0.24)',
    progressColor: '#f2eee6',
    cursorColor: '#ff5a36',
    cursorWidth: 1,
    barWidth: 2,
    barGap: 2,
    barRadius: 1,
    normalize: true,
    fillParent: true,
    hideScrollbar: true,
    dragToSeek: true,
    url: AUDIO_URL,
  });

  registerInstance(ws);
  setPlayingState(button, false);

  ws.on('loading', (percent) => {
    status.textContent = `加载 ${Math.round(percent)}%`;
  });

  ws.on('ready', (seconds) => {
    button.disabled = false;
    duration.textContent = formatTime(seconds);
    status.textContent = '就绪';
  });

  ws.on('play', () => {
    setPlayingState(button, true);
    status.textContent = '播放中';
  });

  ws.on('pause', () => {
    setPlayingState(button, false);
    status.textContent = '已暂停';
  });

  ws.on('timeupdate', (seconds) => {
    current.textContent = formatTime(seconds);
  });

  ws.on('finish', () => {
    setPlayingState(button, false);
    status.textContent = '就绪';
    current.textContent = '00:00';
    ws.setTime(0);
  });

  ws.on('interaction', () => {
    if (!ws.isPlaying()) void ws.play().catch(() => undefined);
  });

  ws.on('error', (error) => {
    button.disabled = true;
    status.textContent = '加载失败';
    current.textContent = '00:00';
    duration.textContent = '--:--';
    container.title = error.message;
  });

  button.addEventListener('click', () => {
    void ws.playPause().catch(() => undefined);
  });
}

class ConsolePlayer {
  private readonly container: HTMLElement;
  private readonly panel: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly currentEl: HTMLElement;
  private readonly durationEl: HTMLElement;
  private readonly playButton: HTMLButtonElement;
  private readonly zoomInput: HTMLInputElement;
  private readonly zoomOutput: HTMLOutputElement;
  private readonly hintEl: HTMLElement;
  private readonly codeEl: HTMLElement;
  private readonly legendEl: HTMLElement;
  private readonly trackNameEl: HTMLElement | null;
  private readonly trackMetaEl: HTMLElement | null;
  private readonly modeButtons: HTMLButtonElement[];

  private ws: WaveSurfer | null = null;
  private regions: ReturnType<typeof RegionsPlugin.create> | null = null;
  private mode: ConsoleMode = 'wave';
  private zoom = 0;
  private volume = 0.8;
  private rate = 1;
  private file: File | null = null;
  private generation = 0;
  private resumeTime = 0;
  private resumePlaying = false;

  constructor(root: HTMLElement) {
    this.panel = query<HTMLElement>('.console-panel', root);
    this.container = query<HTMLElement>('#console-waveform', root);
    this.statusEl = query<HTMLElement>('[data-console-status]', root);
    this.currentEl = query<HTMLElement>('#console-current', root);
    this.durationEl = query<HTMLElement>('#console-duration', root);
    this.playButton = query<HTMLButtonElement>('#console-play', root);
    this.zoomInput = query<HTMLInputElement>('#console-zoom', root);
    this.zoomOutput = query<HTMLOutputElement>('#console-zoom-output', root);
    this.hintEl = query<HTMLElement>('[data-console-hint]', root);
    this.codeEl = query<HTMLElement>('#console-code', root);
    this.legendEl = query<HTMLElement>('[data-region-legend]', root);
    this.trackNameEl = root.querySelector<HTMLElement>('[data-track-name]');
    this.trackMetaEl = root.querySelector<HTMLElement>('[data-track-meta]');
    this.modeButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-console-tab]')];

    this.bind();
    this.applyModeCopy();
    void this.build();
  }

  private bind(): void {
    this.playButton.addEventListener('click', () => {
      void this.ws?.playPause().catch(() => undefined);
    });

    this.modeButtons.forEach((button, index) => {
      button.addEventListener('click', () => {
        const mode = button.dataset.consoleTab as ConsoleMode | undefined;
        if (mode) this.switchMode(mode);
      });

      button.addEventListener('keydown', (event) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const nextIndex =
          event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? this.modeButtons.length - 1
              : (index + (event.key === 'ArrowRight' ? 1 : -1) + this.modeButtons.length) %
                this.modeButtons.length;
        const next = this.modeButtons[nextIndex];
        next?.focus();
        const mode = next?.dataset.consoleTab as ConsoleMode | undefined;
        if (mode) this.switchMode(mode);
      });
    });

    document.querySelectorAll<HTMLElement>('[data-skip]').forEach((button) => {
      button.addEventListener('click', () => {
        const seconds = Number(button.dataset.skip ?? 0);
        if (Number.isFinite(seconds)) this.ws?.skip(seconds);
      });
    });

    const volume = document.querySelector<HTMLInputElement>('#console-volume');
    volume?.addEventListener('input', () => {
      this.volume = Number(volume.value);
      this.ws?.setVolume(this.volume);
    });

    const rate = document.querySelector<HTMLSelectElement>('#console-rate');
    rate?.addEventListener('change', () => {
      this.rate = Number(rate.value);
      this.ws?.setPlaybackRate(this.rate);
    });

    this.zoomInput.addEventListener('input', () => {
      this.zoom = Number(this.zoomInput.value);
      this.zoomOutput.textContent = this.zoom === 0 ? '适应' : `${this.zoom} px/s`;
      this.ws?.zoom(this.zoom);
    });

    const fileInput = document.querySelector<HTMLInputElement>('#console-file');
    fileInput?.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      this.file = file;
      this.resumeTime = 0;
      this.resumePlaying = false;
      if (this.trackNameEl) {
        this.trackNameEl.replaceChildren(
          document.createTextNode(file.name.replace(/\.[^.]+$/, '')),
          Object.assign(document.createElement('small'), { textContent: ' / local audio' }),
        );
      }
      if (this.trackMetaEl) {
        const size = file.size / 1024 / 1024;
        this.trackMetaEl.textContent = `${size < 0.1 ? '<0.1' : size.toFixed(1)} MB · 本地文件`;
      }
      void this.build();
    });
  }

  private applyModeCopy(): void {
    const configs: Record<ConsoleMode, string> = {
      wave: 'WaveSurfer.create({ container, url, plugins: [Timeline, Hover] })',
      spectrogram:
        "WaveSurfer.create({ container, url, plugins: [Spectrogram.create({ rendering: 'windowed' })] })",
      regions: 'WaveSurfer.create({ container, url, plugins: [Regions, Timeline] })',
    };
    const hints: Record<ConsoleMode, string> = {
      wave: 'WebAudio · Timeline + Hover',
      spectrogram: 'WebAudio · Spectrogram',
      regions: 'WebAudio · Regions + Timeline',
    };
    this.codeEl.textContent = configs[this.mode];
    this.hintEl.textContent = hints[this.mode];
    this.legendEl.hidden = this.mode !== 'regions';
    this.modeButtons.forEach((button) => {
      button.setAttribute('aria-selected', String(button.dataset.consoleTab === this.mode));
    });
  }

  private switchMode(mode: ConsoleMode): void {
    if (mode === this.mode) return;
    this.capturePosition();
    this.mode = mode;
    this.applyModeCopy();
    void this.build();
  }

  private capturePosition(): void {
    if (!this.ws) return;
    try {
      this.resumeTime = this.ws.getCurrentTime();
      this.resumePlaying = this.ws.isPlaying();
    } catch {
      this.resumeTime = 0;
      this.resumePlaying = false;
    }
  }

  private setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  private dispose(): void {
    this.regions = null;
    if (!this.ws) return;
    try {
      this.ws.destroy();
    } catch {
      // already destroyed
    }
    this.ws = null;
    this.container.replaceChildren();
  }

  private async build(): Promise<void> {
    const generation = ++this.generation;
    this.dispose();
    this.panel.classList.add('is-loading');
    this.playButton.disabled = true;
    this.setStatus('加载中');

    const plugins: GenericPlugin[] = [
      TimelinePlugin.create({
        height: 22,
        timeInterval: 5,
        primaryLabelInterval: 10,
        secondaryLabelInterval: 5,
        formatTimeCallback: (seconds) => {
          const total = this.ws?.getDuration() ?? 0;
          if (total > 1 && seconds > total - 1.6) return '';
          return String(Math.round(seconds));
        },
        style: { color: '#6f6a61', fontSize: '9px' },
      }),
      HoverPlugin.create({
        lineColor: 'rgba(242, 238, 230, 0.65)',
        lineWidth: 1,
        labelBackground: '#ff5a36',
        labelColor: '#0b0b0c',
        labelSize: 9,
      }),
    ];

    if (this.mode === 'regions') {
      this.regions = RegionsPlugin.create();
      plugins.push(this.regions);
    }

    if (this.mode === 'spectrogram') {
      plugins.push(
        SpectrogramPlugin.create({
          height: 108,
          labels: true,
          scale: 'mel',
          fftSamples: 512,
          labelsColor: '#9d978b',
          labelsHzColor: '#6f6a61',
          colorMap: SPECTROGRAM_COLORS,
          frequencyMin: 80,
          frequencyMax: 14000,
          rendering: 'windowed',
        }),
      );
    }

    const options: WaveSurferOptions = {
      container: this.container,
      height: this.mode === 'spectrogram' ? 88 : 132,
      waveColor: 'rgba(242, 238, 230, 0.26)',
      progressColor: '#f2eee6',
      cursorColor: '#ff5a36',
      cursorWidth: 1,
      barWidth: 2,
      barGap: 2,
      barRadius: 1,
      normalize: true,
      dragToSeek: true,
      hideScrollbar: true,
      autoScroll: true,
      minPxPerSec: this.zoom,
      sampleRate: this.mode === 'spectrogram' ? 16000 : 8000,
      plugins,
    };

    let ws: WaveSurfer;
    try {
      ws = WaveSurfer.create(options);
    } catch (error) {
      this.fail(error);
      return;
    }

    this.ws = ws;
    registerInstance(ws);
    setPlayingState(this.playButton, false);

    ws.on('loading', (percent) => {
      if (generation !== this.generation) return;
      this.setStatus(`加载 ${Math.round(percent)}%`);
    });

    ws.on('play', () => {
      if (generation !== this.generation) return;
      setPlayingState(this.playButton, true);
      this.setStatus('播放中');
    });

    ws.on('pause', () => {
      if (generation !== this.generation) return;
      setPlayingState(this.playButton, false);
      this.setStatus('已暂停');
    });

    ws.on('timeupdate', (seconds) => {
      if (generation !== this.generation) return;
      this.currentEl.textContent = formatTime(seconds);
    });

    ws.on('finish', () => {
      if (generation !== this.generation) return;
      setPlayingState(this.playButton, false);
      this.setStatus('播放结束');
      this.currentEl.textContent = '00:00';
      this.resumeTime = 0;
      ws.setTime(0);
    });

    ws.on('zoom', (minPxPerSec) => {
      if (generation !== this.generation) return;
      this.zoom = minPxPerSec;
      this.zoomInput.value = String(Math.round(minPxPerSec));
      this.zoomOutput.textContent = minPxPerSec === 0 ? '适应' : `${Math.round(minPxPerSec)} px/s`;
    });

    ws.on('error', (error) => {
      if (generation !== this.generation) return;
      this.fail(error);
    });

    try {
      if (this.file) {
        await ws.loadBlob(this.file);
      } else {
        await ws.load(AUDIO_URL);
      }
    } catch (error) {
      if (generation !== this.generation) return;
      if (error instanceof Error && error.name === 'AbortError') return;
      this.fail(error);
      return;
    }

    if (generation !== this.generation) return;

    this.panel.classList.remove('is-loading');
    this.playButton.disabled = false;
    this.setStatus('就绪');
    this.durationEl.textContent = formatTime(ws.getDuration());
    if (this.trackMetaEl && this.file) {
      const size = this.file.size / 1024 / 1024;
      this.trackMetaEl.textContent = `${formatTime(ws.getDuration())} · ${
        size < 0.1 ? '<0.1' : size.toFixed(1)
      } MB`;
    }
    ws.setVolume(this.volume);
    ws.setPlaybackRate(this.rate);

    if (this.mode === 'regions') this.addRegions(ws);

    if (this.resumeTime > 0) ws.setTime(Math.min(this.resumeTime, ws.getDuration()));
    this.currentEl.textContent = formatTime(ws.getCurrentTime());

    if (this.resumePlaying) {
      this.resumePlaying = false;
      void ws.play().catch(() => undefined);
    }
  }

  private addRegions(ws: WaveSurfer): void {
    if (!this.regions) return;
    const total = ws.getDuration();
    if (!Number.isFinite(total) || total < 2) return;

    const introEnd = Math.min(total * 0.18, 9);
    const dropStart = Math.min(total * 0.28, 12);
    const dropEnd = Math.min(dropStart + total * 0.15, total);

    this.regions.addRegion({
      start: Math.min(total * 0.08, 4),
      end: introEnd,
      content: 'Intro',
      color: 'rgba(255, 90, 54, 0.14)',
      drag: true,
      resize: true,
    });

    if (dropEnd > dropStart) {
      this.regions.addRegion({
        start: dropStart,
        end: dropEnd,
        content: 'Drop',
        color: 'rgba(164, 174, 150, 0.14)',
        drag: true,
        resize: true,
      });
    }

    this.regions.enableDragSelection({ color: 'rgba(255, 90, 54, 0.08)' });
  }

  private fail(error: unknown): void {
    this.panel.classList.remove('is-loading');
    this.playButton.disabled = true;
    this.setStatus('加载失败');
    this.hintEl.textContent = error instanceof Error ? error.message : '无法读取音频';
  }
}

export function initPlayers(): void {
  initHeroPlayer();
  const consoleRoot = document.querySelector<HTMLElement>('.console-section');
  if (consoleRoot) new ConsolePlayer(consoleRoot);
}
