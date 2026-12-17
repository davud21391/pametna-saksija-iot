import { toSignal } from '@angular/core/rxjs-interop';
import { interval, map } from 'rxjs';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
  ElementRef,
} from '@angular/core';
import { DashboardTheme } from '../dashboard/dashboard-header/dashboard-theme';
import type { Reading } from '../readings/reading';

type MoistureReading = Reading & { readonly moisturePct: number };

type Period = 'recent' | '1h' | '6h' | '24h';

const HOUR = 60 * 60_000;
const PERIODS = [
  { value: 'recent', label: 'Zadnjih 20' },
  { value: '1h', label: '1 sat' },
  { value: '6h', label: '6 sati' },
  { value: '24h', label: '24 sata' },
] as const;

const PERIOD_HOURS = { '1h': 1, '6h': 6, '24h': 24 } as const;
const timeFormatter = new Intl.DateTimeFormat('bs-BA', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

@Component({
  selector: 'app-statistics',
  templateUrl: './statistics.html',
  styleUrl: './statistics.css',
})
export class Statistics {
  readonly readings = input.required<readonly Reading[]>();
  readonly isDemo = input(false);
  readonly status = input<'loading' | 'ready' | 'error'>('ready');
  private readonly theme = inject(DashboardTheme);
  private readonly now = toSignal(interval(60_000).pipe(map(() => Date.now())), {
    initialValue: Date.now(),
  });

  protected readonly periods = PERIODS;
  protected readonly period = signal<Period>('6h');
  private readonly chart = viewChild<ElementRef<HTMLCanvasElement>>('chart');

  protected readonly samples = computed(() => {
    const readings = this.readings()
      .filter((reading): reading is MoistureReading => reading.moisturePct !== undefined)
      .sort((a, b) => a.updatedAt - b.updatedAt);
    const period = this.period();
    if (period === 'recent') return readings.slice(-20);

    const cutoff = this.now() - PERIOD_HOURS[period] * HOUR;
    return readings.filter((reading) => reading.updatedAt >= cutoff);
  });

  protected readonly summary = computed(() => {
    const values = this.samples().map((reading) => reading.moisturePct);
    if (!values.length) return null;

    return {
      min: Math.min(...values),
      max: Math.max(...values),
      average: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length),
    };
  });

  protected readonly timeLabels = computed(() => {
    const samples = this.samples();
    if (samples.length < 2) return [];

    const start = samples[0].updatedAt;
    const end = samples[samples.length - 1].updatedAt;
    return [start, (start + end) / 2, end].map((time) => timeFormatter.format(time));
  });

  constructor() {
    effect((onCleanup) => {
      const canvas = this.chart()?.nativeElement;
      const samples = this.samples();
      const dark = this.theme.dark();
      if (!canvas || !samples.length) return;

      const redraw = () => this.drawChart(canvas, samples, dark);
      const observer = new ResizeObserver(redraw);
      observer.observe(canvas);
      redraw();
      onCleanup(() => observer.disconnect());
    });
  }

  private drawChart(canvas: HTMLCanvasElement, samples: readonly MoistureReading[], dark: boolean): void {
    const { width, height } = canvas.getBoundingClientRect();
    const context = canvas.getContext('2d');
    if (!context || !width || !height) return;

    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.scale(scale, scale);

    const padding = 5;
    const plotWidth = width - 2 * padding;
    const plotHeight = height - 2 * padding;
    const start = samples[0].updatedAt;
    const duration = samples[samples.length - 1].updatedAt - start;
    const x = (time: number) => padding + (duration ? (time - start) / duration : 0.5) * plotWidth;
    const y = (value: number) => padding + (1 - value / 100) * plotHeight;

    context.beginPath();
    context.strokeStyle = dark ? '#40544b' : '#dce7df';
    for (const mark of [0, 25, 50, 75, 100]) {
      context.moveTo(padding, y(mark));
      context.lineTo(width - padding, y(mark));
    }
    context.stroke();

    context.beginPath();
    context.strokeStyle = dark ? '#7ed8c5' : '#16796b';
    context.fillStyle = context.strokeStyle;
    context.lineWidth = 2.5;
    context.lineJoin = 'round';

    if (samples.length === 1) {
      context.arc(x(start), y(samples[0].moisturePct), 3.5, 0, Math.PI * 2);
      context.fill();
      return;
    }

    context.moveTo(x(start), y(samples[0].moisturePct));
    for (const reading of samples.slice(1)) {
      context.lineTo(x(reading.updatedAt), y(reading.moisturePct));
    }
    context.stroke();
  }
}
