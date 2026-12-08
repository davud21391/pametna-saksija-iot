import { Component, computed, effect, input, signal, viewChild, ElementRef } from '@angular/core';
import type { Reading } from '../readings/reading';

type SensorKey = 'moisturePct' | 'lightPct';
type SensorFilter = SensorKey | 'both';
type Period = 'recent' | '1h' | '6h' | '24h';

const HOUR = 60 * 60_000;
const PERIODS = [
  { value: 'recent', label: 'Zadnjih 20' },
  { value: '1h', label: '1 sat' },
  { value: '6h', label: '6 sati' },
  { value: '24h', label: '24 sata' },
] as const;

const PERIOD_HOURS = { '1h': 1, '6h': 6, '24h': 24 } as const;
const SENSORS = [
  { key: 'moisturePct', label: 'Vlažnost zemlje', color: '#16796b' },
  { key: 'lightPct', label: 'Okolno svjetlo', color: '#aa6516' },
] as const;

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

  protected readonly periods = PERIODS;
  protected readonly period = signal<Period>('6h');
  protected readonly sensor = signal<SensorFilter>('both');
  private readonly chart = viewChild<ElementRef<HTMLCanvasElement>>('chart');

  protected readonly samples = computed(() => {
    const readings = [...this.readings()].sort((a, b) => a.updatedAt - b.updatedAt);
    const period = this.period();
    if (period === 'recent') return readings.slice(-20);

    const latest = readings.at(-1)?.updatedAt;
    if (latest === undefined) return [];

    return readings.filter((reading) => reading.updatedAt >= latest - PERIOD_HOURS[period] * HOUR);
  });

  protected readonly series = computed(() => {
    const sensor = this.sensor();
    return SENSORS.filter(({ key }) => sensor === 'both' || key === sensor);
  });

  protected readonly summaries = computed(() => {
    const samples = this.samples();
    if (!samples.length) return [];

    return this.series().map((sensor) => {
      const values = samples.map((reading) => reading[sensor.key]);
      return {
        ...sensor,
        min: Math.min(...values),
        max: Math.max(...values),
        average: Math.round(values.reduce((sum, value) => sum + value, 0) / values.length),
      };
    });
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
      const series = this.series();
      if (!canvas || !samples.length) return;

      const redraw = () => this.drawChart(canvas, samples, series);
      const observer = new ResizeObserver(redraw);
      observer.observe(canvas);
      redraw();
      onCleanup(() => observer.disconnect());
    });
  }

  protected selectSensor(value: string): void {
    if (value === 'both' || value === 'moisturePct' || value === 'lightPct') {
      this.sensor.set(value);
    }
  }

  private drawChart(
    canvas: HTMLCanvasElement,
    samples: readonly Reading[],
    series: readonly (typeof SENSORS)[number][],
  ): void {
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
    context.strokeStyle = '#dce7df';
    for (const mark of [0, 25, 50, 75, 100]) {
      context.moveTo(padding, y(mark));
      context.lineTo(width - padding, y(mark));
    }
    context.stroke();

    for (const sensor of series) {
      context.beginPath();
      context.strokeStyle = sensor.color;
      context.fillStyle = sensor.color;
      context.lineWidth = 2.5;
      context.lineJoin = 'round';
      context.setLineDash(sensor.key === 'lightPct' ? [5, 3] : []);

      if (samples.length === 1) {
        context.arc(x(start), y(samples[0][sensor.key]), 3.5, 0, Math.PI * 2);
        context.fill();
        continue;
      }

      context.moveTo(x(start), y(samples[0][sensor.key]));
      for (const reading of samples.slice(1)) {
        context.lineTo(x(reading.updatedAt), y(reading[sensor.key]));
      }
      context.stroke();
    }
  }
}
