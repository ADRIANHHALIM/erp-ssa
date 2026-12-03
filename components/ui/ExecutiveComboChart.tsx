'use client';

import React, { useMemo, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';

export interface ComboBarSeries {
  name: string;
  values: number[];
  color?: string;
  strokeColor?: string;
}

export interface ComboLineSeries {
  name: string;
  values: number[];
  color?: string;
}

export interface ExecutiveComboChartProps {
  title: string;
  subtitle?: string;
  leftAxisUnit: string;
  rightAxisUnit?: string;
  categories: string[];
  bars: ComboBarSeries[];
  lines?: ComboLineSeries[];
  collapsible?: boolean;
  defaultOpen?: boolean;
  formatLeftValue?: (val: number) => string;
  formatRightValue?: (val: number) => string;
}

const DEFAULT_BAR_COLORS = [
  { fill: '#1E293B', stroke: '#0F172A' },
  { fill: '#FF9A00', stroke: '#D97706' },
];
const DEFAULT_LINE_COLORS = ['#FF5A22', '#0F766E'];

function computeNiceScale(rawMax: number, steps = 5): { max: number; ticks: number[] } {
  const safeMax = rawMax > 0 ? rawMax : 10;
  const roughStep = safeMax / steps;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const residual = roughStep / magnitude;

  let niceFraction = 1;
  if (residual <= 1) niceFraction = 1;
  else if (residual <= 2) niceFraction = 2;
  else if (residual <= 2.5) niceFraction = 2.5;
  else if (residual <= 5) niceFraction = 5;
  else niceFraction = 10;

  const step = niceFraction * magnitude;
  const niceMax = Math.ceil(safeMax / step) * step;
  const ticks: number[] = [];
  for (let i = 0; i <= steps; i++) {
    ticks.push(Number(((niceMax / steps) * i).toFixed(4)));
  }
  return { max: niceMax, ticks };
}

function formatCompactAxis(val: number): string {
  if (Math.abs(val) >= 1000) {
    return val.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  }
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export function ExecutiveComboChart({
  title,
  subtitle,
  leftAxisUnit,
  rightAxisUnit = '%',
  categories,
  bars,
  lines = [],
  collapsible = true,
  defaultOpen = true,
  formatLeftValue = (v) => formatCompactAxis(v),
  formatRightValue = (v) => `${v.toFixed(1)}%`,
}: ExecutiveComboChartProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const W = 860;
  const H = 320;
  const PAD = { top: 36, right: 64, bottom: 48, left: 68 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const leftScale = useMemo(() => {
    const allBarVals = bars.flatMap((b) => b.values);
    const maxVal = allBarVals.length > 0 ? Math.max(...allBarVals, 0) : 10;
    return computeNiceScale(maxVal * 1.08, 5);
  }, [bars]);

  const rightScale = useMemo(() => {
    const allLineVals = lines.flatMap((l) => l.values);
    const maxVal = allLineVals.length > 0 ? Math.max(...allLineVals, 0) : 100;
    return computeNiceScale(Math.max(maxVal * 1.1, 10), 5);
  }, [lines]);

  const count = Math.max(categories.length, 1);
  const slotW = plotW / count;
  const barGroupW = Math.min(54, slotW * 0.56);
  const barCount = Math.max(bars.length, 1);
  const singleBarW = barCount > 1 ? (barGroupW - 4) / barCount : barGroupW;

  const yLeft = (val: number) => PAD.top + plotH - (Math.max(0, val) / leftScale.max) * plotH;
  const yRight = (val: number) => PAD.top + plotH - (Math.max(0, val) / rightScale.max) * plotH;
  const xCenter = (idx: number) => PAD.left + idx * slotW + slotW / 2;

  const hasLines = lines.length > 0;
  const safeActiveIdx =
    activeIdx !== null && activeIdx >= 0 && activeIdx < categories.length ? activeIdx : null;

  return (
    <section className="rounded-xl border border-[#D4DDD7] bg-[#FFFFFF] overflow-hidden">
      <div className="px-5 py-4 border-b border-[#E5ECE8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#FFF7ED] border border-[#FDBA74] flex items-center justify-center shrink-0 mt-0.5">
            <BarChart3 size={16} className="text-[#C2410C]" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#14171A]">{title}</h3>
            {subtitle && <p className="text-xs text-[#4B555E] mt-0.5">{subtitle}</p>}
          </div>
        </div>

        {collapsible && (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((prev) => !prev)}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#D4DDD7] bg-[#F8FAF9] hover:bg-[#F1F5F3] text-xs font-semibold text-[#14171A] inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
          >
            {isOpen ? (
              <>
                <ChevronUp size={14} aria-hidden="true" />
                <span>Sembunyikan Grafik</span>
              </>
            ) : (
              <>
                <ChevronDown size={14} aria-hidden="true" />
                <span>Tampilkan Grafik</span>
              </>
            )}
          </button>
        )}
      </div>

      {isOpen && (
        <div className="p-4 sm:p-5 space-y-3">
          {categories.length === 0 ? (
            <p className="text-sm text-[#4B555E] text-center py-8">
              Belum ada data grafik untuk ditampilkan.
            </p>
          ) : (
            <div className="relative overflow-x-auto">
              <div className="min-w-[540px] relative">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-auto select-none"
                  role="img"
                  aria-label={title}
                  onMouseLeave={() => setActiveIdx(null)}
                >
                  {/* Axis Unit Headers */}
                  <text
                    x={PAD.left - 8}
                    y={18}
                    textAnchor="end"
                    className="fill-[#4B555E] text-[11px] font-semibold"
                  >
                    {leftAxisUnit}
                  </text>
                  {hasLines && (
                    <text
                      x={W - PAD.right + 8}
                      y={18}
                      textAnchor="start"
                      className="fill-[#4B555E] text-[11px] font-semibold"
                    >
                      {rightAxisUnit}
                    </text>
                  )}

                  {/* Horizontal Gridlines & Left/Right Y-Axis Ticks */}
                  {leftScale.ticks.map((tickVal, i) => {
                    const y = yLeft(tickVal);
                    const rightTickVal = rightScale.ticks[i] ?? 0;
                    return (
                      <g key={i}>
                        <line
                          x1={PAD.left}
                          x2={W - PAD.right}
                          y1={y}
                          y2={y}
                          stroke={i === 0 ? '#94A3B8' : '#E5ECE8'}
                          strokeWidth={i === 0 ? 1.2 : 1}
                        />
                        <text
                          x={PAD.left - 10}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-[#4B555E] text-[11px] font-mono tabular-nums"
                        >
                          {formatCompactAxis(tickVal)}
                        </text>
                        {hasLines && (
                          <text
                            x={W - PAD.right + 10}
                            y={y + 4}
                            textAnchor="start"
                            className="fill-[#4B555E] text-[11px] font-mono tabular-nums"
                          >
                            {formatCompactAxis(rightTickVal)}
                          </text>
                        )}
                      </g>
                    );
                  })}

                  {/* Vertical Hover Crosshair */}
                  {safeActiveIdx !== null && (
                    <line
                      x1={xCenter(safeActiveIdx)}
                      x2={xCenter(safeActiveIdx)}
                      y1={PAD.top}
                      y2={PAD.top + plotH}
                      stroke="#94A3B8"
                      strokeWidth={1}
                      strokeDasharray="4 4"
                    />
                  )}

                  {/* Clustered Bars */}
                  {categories.map((cat, idx) => {
                    const cx = xCenter(idx);
                    const groupStart = cx - barGroupW / 2;
                    return (
                      <g key={cat}>
                        {bars.map((series, bIdx) => {
                          const val = series.values[idx] ?? 0;
                          const y = yLeft(val);
                          const barH = Math.max(0, PAD.top + plotH - y);
                          const bx = groupStart + bIdx * (singleBarW + (barCount > 1 ? 4 : 0));
                          const palette = DEFAULT_BAR_COLORS[bIdx % DEFAULT_BAR_COLORS.length];
                          const fill = series.color ?? palette.fill;
                          const stroke = series.strokeColor ?? palette.stroke;
                          return (
                            <rect
                              key={series.name}
                              x={bx}
                              y={y}
                              width={singleBarW}
                              height={barH}
                              rx={2}
                              fill={fill}
                              stroke={stroke}
                              strokeWidth={1}
                              opacity={safeActiveIdx === null || safeActiveIdx === idx ? 1 : 0.65}
                            />
                          );
                        })}

                        {/* Single-Row X-Axis Label */}
                        <text
                          x={cx}
                          y={H - 18}
                          textAnchor="middle"
                          className="fill-[#14171A] text-[11px] font-mono font-medium"
                        >
                          {cat}
                        </text>
                      </g>
                    );
                  })}

                  {/* Multi-Series Line Overlays (Right Y-Axis) */}
                  {lines.map((line, lIdx) => {
                    const stroke = line.color ?? DEFAULT_LINE_COLORS[lIdx % DEFAULT_LINE_COLORS.length];
                    const points = categories.map((_, idx) => ({
                      x: xCenter(idx),
                      y: yRight(line.values[idx] ?? 0),
                    }));
                    const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
                    return (
                      <g key={line.name}>
                        {points.length > 1 && (
                          <polyline
                            fill="none"
                            stroke={stroke}
                            strokeWidth={2.5}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            points={polylinePoints}
                          />
                        )}
                        {points.map((pt, idx) => (
                          <circle
                            key={idx}
                            cx={pt.x}
                            cy={pt.y}
                            r={safeActiveIdx === idx ? 5.5 : 4}
                            fill="#FFFFFF"
                            stroke={stroke}
                            strokeWidth={2.5}
                          />
                        ))}
                      </g>
                    );
                  })}

                  {/* Invisible Interactive Hit Targets per Category */}
                  {categories.map((cat, idx) => (
                    <rect
                      key={`hit-${cat}`}
                      x={PAD.left + idx * slotW}
                      y={PAD.top}
                      width={slotW}
                      height={plotH + PAD.bottom}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => setActiveIdx((prev) => (prev === idx ? null : idx))}
                    />
                  ))}
                </svg>

                {/* Floating Tooltip */}
                {safeActiveIdx !== null && (
                  <div
                    className="pointer-events-none absolute top-2 z-20 rounded-lg border border-[#D4DDD7] bg-[#FFFFFF]/95 px-3.5 py-2.5 shadow-md text-xs min-w-[190px]"
                    style={{
                      left:
                        safeActiveIdx >= categories.length / 2
                          ? 'auto'
                          : `${((xCenter(safeActiveIdx) + 12) / W) * 100}%`,
                      right:
                        safeActiveIdx >= categories.length / 2
                          ? `${((W - xCenter(safeActiveIdx) + 12) / W) * 100}%`
                          : 'auto',
                    }}
                  >
                    <p className="font-mono font-bold text-[#14171A] border-b border-[#E5ECE8] pb-1 mb-1.5">
                      {categories[safeActiveIdx]}
                    </p>
                    <div className="space-y-1">
                      {bars.map((series, bIdx) => {
                        const palette = DEFAULT_BAR_COLORS[bIdx % DEFAULT_BAR_COLORS.length];
                        const val = series.values[safeActiveIdx] ?? 0;
                        return (
                          <div key={series.name} className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 text-[#4B555E]">
                              <span
                                className="w-2.5 h-2.5 rounded-xs shrink-0"
                                style={{ backgroundColor: series.color ?? palette.fill }}
                              />
                              {series.name}
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-[#14171A]">
                              {formatLeftValue(val)}
                            </span>
                          </div>
                        );
                      })}
                      {lines.map((line, lIdx) => {
                        const color =
                          line.color ?? DEFAULT_LINE_COLORS[lIdx % DEFAULT_LINE_COLORS.length];
                        const val = line.values[safeActiveIdx] ?? 0;
                        return (
                          <div key={line.name} className="flex items-center justify-between gap-4">
                            <span className="inline-flex items-center gap-1.5 text-[#4B555E]">
                              <span
                                className="w-2.5 h-2.5 rounded-full border-2 bg-[#FFFFFF] shrink-0"
                                style={{ borderColor: color }}
                              />
                              {line.name}
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-[#14171A]">
                              {formatRightValue(val)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Centered Bottom Legend */}
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-1 text-xs text-[#4B555E]">
            {bars.map((series, bIdx) => {
              const palette = DEFAULT_BAR_COLORS[bIdx % DEFAULT_BAR_COLORS.length];
              return (
                <div key={series.name} className="inline-flex items-center gap-2">
                  <span
                    className="w-3.5 h-2.5 rounded-xs border shrink-0"
                    style={{
                      backgroundColor: series.color ?? palette.fill,
                      borderColor: series.strokeColor ?? palette.stroke,
                    }}
                  />
                  <span className="font-medium text-[#14171A]">{series.name}</span>
                </div>
              );
            })}
            {lines.map((line, lIdx) => {
              const color = line.color ?? DEFAULT_LINE_COLORS[lIdx % DEFAULT_LINE_COLORS.length];
              return (
                <div key={line.name} className="inline-flex items-center gap-2">
                  <span className="relative inline-flex items-center w-5 h-2.5 shrink-0">
                    <span className="w-full h-0.5" style={{ backgroundColor: color }} />
                    <span
                      className="absolute left-1/2 -translate-x-1/2 w-2 h-2 rounded-full border-2 bg-[#FFFFFF]"
                      style={{ borderColor: color }}
                    />
                  </span>
                  <span className="font-medium text-[#14171A]">{line.name}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
