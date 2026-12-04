'use client';

import React, { useId, useMemo, useRef, useState } from 'react';
import { BarChart3, ChevronDown, ChevronUp } from 'lucide-react';

export interface ComboCategoryItem {
  label: string;
  shortLabel?: string;
  fullLabel?: string;
  key?: string;
}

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
  categories: Array<string | ComboCategoryItem>;
  bars: ComboBarSeries[];
  lines?: ComboLineSeries[];
  collapsible?: boolean;
  defaultOpen?: boolean;
  selectedCategory?: string | null;
  onSelectCategory?: (categoryKey: string | null) => void;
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

function wrapLabelTwoLines(text: string, maxChars = 11): [string, string | null] {
  const clean = text.trim();
  if (clean.length <= maxChars) return [clean, null];

  const tokens = clean.split(/\s+/);
  let line1 = '';
  let idx = 0;
  while (idx < tokens.length) {
    const candidate = line1 ? `${line1} ${tokens[idx]}` : tokens[idx];
    if (candidate.length <= maxChars || !line1) {
      line1 = candidate;
      idx += 1;
    } else {
      break;
    }
  }

  const rest = tokens.slice(idx).join(' ');
  if (!rest) {
    return [line1.slice(0, maxChars), null];
  }
  const line2 = rest.length > maxChars ? `${rest.slice(0, maxChars - 1)}…` : rest;
  return [line1, line2];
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
  selectedCategory = null,
  onSelectCategory,
  formatLeftValue = (v) => formatCompactAxis(v),
  formatRightValue = (v) => `${v.toFixed(1)}%`,
}: ExecutiveComboChartProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [hiddenSeries, setHiddenSeries] = useState<Record<string, boolean>>({});
  const [tooltipPos, setTooltipPos] = useState<{ left: number; top: number } | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const gradId = useId().replace(/:/g, '');

  const normalizedCategories = useMemo(
    () =>
      categories.map((cat) =>
        typeof cat === 'string'
          ? { key: cat, shortLabel: cat, fullLabel: cat }
          : {
              key: cat.key ?? cat.label,
              shortLabel: cat.shortLabel ?? cat.label,
              fullLabel: cat.fullLabel ?? cat.label,
            }
      ),
    [categories]
  );

  const visibleBars = useMemo(
    () => bars.filter((b) => !hiddenSeries[b.name]),
    [bars, hiddenSeries]
  );
  const visibleLines = useMemo(
    () => lines.filter((l) => !hiddenSeries[l.name]),
    [lines, hiddenSeries]
  );

  const PAD = { top: 34, right: 64, bottom: 54, left: 68 };
  const colWidth =
    normalizedCategories.length > 8
      ? Math.max(66, Math.floor(820 / normalizedCategories.length))
      : Math.max(96, Math.floor(740 / Math.max(normalizedCategories.length, 1)));
  const plotWidth = Math.max(normalizedCategories.length, 1) * colWidth;
  const W = PAD.left + plotWidth + PAD.right;
  const H = 330;
  const plotH = H - PAD.top - PAD.bottom;

  const leftScale = useMemo(() => {
    const allBarVals = visibleBars.flatMap((b) => b.values);
    const maxVal = allBarVals.length > 0 ? Math.max(...allBarVals, 0) : 10;
    return computeNiceScale(maxVal * 1.08, 5);
  }, [visibleBars]);

  const rightScale = useMemo(() => {
    const allLineVals = visibleLines.flatMap((l) => l.values);
    const maxVal = allLineVals.length > 0 ? Math.max(...allLineVals, 0) : 100;
    return computeNiceScale(Math.max(maxVal * 1.1, 10), 5);
  }, [visibleLines]);

  const barGroupW = Math.min(54, colWidth * 0.56);
  const barCount = Math.max(visibleBars.length, 1);
  const singleBarW = barCount > 1 ? (barGroupW - 4) / barCount : barGroupW;

  const yLeft = (val: number) => PAD.top + plotH - (Math.max(0, val) / leftScale.max) * plotH;
  const yRight = (val: number) => PAD.top + plotH - (Math.max(0, val) / rightScale.max) * plotH;
  const xCenter = (idx: number) => PAD.left + idx * colWidth + colWidth / 2;

  const hasVisibleLines = visibleLines.length > 0;
  const safeActiveIdx =
    activeIdx !== null && activeIdx >= 0 && activeIdx < normalizedCategories.length
      ? activeIdx
      : null;

  const toggleSeries = (name: string) => {
    setHiddenSeries((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const updateHover = (idx: number, clientX: number, clientY: number) => {
    setActiveIdx(idx);
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rawLeft = clientX - rect.left + 14;
    const clampedLeft = Math.max(12, Math.min(rawLeft, rect.width - 230));
    const rawTop = clientY - rect.top - 12;
    const clampedTop = Math.max(8, Math.min(rawTop, Math.max(8, rect.height - 150)));
    setTooltipPos({ left: clampedLeft, top: clampedTop });
  };

  const handleSelectColumn = (key: string) => {
    if (!onSelectCategory) return;
    onSelectCategory(selectedCategory === key ? null : key);
  };

  const primaryLine = visibleLines[0];
  const primaryLinePoints = primaryLine
    ? normalizedCategories.map((_, idx) => ({
        x: xCenter(idx),
        y: yRight(primaryLine.values[idx] ?? 0),
      }))
    : [];
  const primaryAreaPath =
    primaryLinePoints.length > 1
      ? `M ${primaryLinePoints[0].x},${PAD.top + plotH} ${primaryLinePoints
          .map((p) => `L ${p.x},${p.y}`)
          .join(' ')} L ${primaryLinePoints[primaryLinePoints.length - 1].x},${PAD.top + plotH} Z`
      : '';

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
          {normalizedCategories.length === 0 ? (
            <p className="text-sm text-[#4B555E] text-center py-8">
              Belum ada data grafik untuk ditampilkan.
            </p>
          ) : (
            <div ref={wrapperRef} className="relative">
              <div className="overflow-x-auto">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  style={{ minWidth: '540px' }}
                  className="w-full h-auto select-none"
                  role="img"
                  aria-label={title}
                  onMouseLeave={() => {
                    setActiveIdx(null);
                    setTooltipPos(null);
                  }}
                >
                  <defs>
                    <linearGradient id={`area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor={primaryLine?.color ?? '#FF5A22'}
                        stopOpacity="0.14"
                      />
                      <stop
                        offset="100%"
                        stopColor={primaryLine?.color ?? '#FF5A22'}
                        stopOpacity="0"
                      />
                    </linearGradient>
                  </defs>

                  {/* Axis Unit Headers */}
                  <text
                    x={PAD.left - 8}
                    y={18}
                    textAnchor="end"
                    className="fill-[#4B555E] text-[11px] font-semibold"
                  >
                    {leftAxisUnit}
                  </text>
                  {hasVisibleLines && (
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
                        {hasVisibleLines && (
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

                  {/* Active Selected Column Band */}
                  {normalizedCategories.map((cat, idx) =>
                    selectedCategory === cat.key ? (
                      <rect
                        key={`sel-${cat.key}`}
                        x={PAD.left + idx * colWidth + 4}
                        y={PAD.top}
                        width={colWidth - 8}
                        height={plotH}
                        rx={6}
                        fill="#FF5A22"
                        fillOpacity={0.08}
                        stroke="#FF5A22"
                        strokeOpacity={0.45}
                        strokeWidth={1}
                      />
                    ) : null
                  )}

                  {/* Area Fill under Primary Line */}
                  {primaryAreaPath && <path d={primaryAreaPath} fill={`url(#area-${gradId})`} />}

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

                  {/* Clustered Bars & 2-Line Wrapped X-Axis Labels */}
                  {normalizedCategories.map((cat, idx) => {
                    const cx = xCenter(idx);
                    const groupStart = cx - barGroupW / 2;
                    const [line1, line2] = wrapLabelTwoLines(cat.shortLabel, 11);
                    const isDimmed =
                      (selectedCategory !== null && selectedCategory !== cat.key) ||
                      (safeActiveIdx !== null && safeActiveIdx !== idx);
                    return (
                      <g key={cat.key}>
                        {visibleBars.map((series) => {
                          const origIdx = bars.findIndex((b) => b.name === series.name);
                          const visIdx = visibleBars.findIndex((b) => b.name === series.name);
                          const val = series.values[idx] ?? 0;
                          const y = yLeft(val);
                          const barH = Math.max(0, PAD.top + plotH - y);
                          const bx = groupStart + visIdx * (singleBarW + (barCount > 1 ? 4 : 0));
                          const palette =
                            DEFAULT_BAR_COLORS[(origIdx >= 0 ? origIdx : visIdx) % DEFAULT_BAR_COLORS.length];
                          const fill = series.color ?? palette.fill;
                          const stroke = series.strokeColor ?? palette.stroke;
                          return (
                            <rect
                              key={series.name}
                              x={bx}
                              y={y}
                              width={singleBarW}
                              height={barH}
                              rx={5}
                              fill={fill}
                              stroke={stroke}
                              strokeWidth={1}
                              className="transition-opacity duration-150"
                              opacity={isDimmed ? 0.55 : 1}
                            />
                          );
                        })}

                        <text
                          x={cx}
                          y={H - 30}
                          textAnchor="middle"
                          fontSize="11"
                          fontFamily="Inter, system-ui, sans-serif"
                          fontWeight={selectedCategory === cat.key ? 700 : 500}
                          className={
                            selectedCategory === cat.key ? 'fill-[#C2410C]' : 'fill-[#14171A]'
                          }
                        >
                          <tspan x={cx} dy="0">
                            {line1}
                          </tspan>
                          {line2 && (
                            <tspan x={cx} dy="13">
                              {line2}
                            </tspan>
                          )}
                        </text>
                      </g>
                    );
                  })}

                  {/* Multi-Series Line Overlays (Right Y-Axis) */}
                  {visibleLines.map((line) => {
                    const origIdx = lines.findIndex((l) => l.name === line.name);
                    const stroke =
                      line.color ??
                      DEFAULT_LINE_COLORS[(origIdx >= 0 ? origIdx : 0) % DEFAULT_LINE_COLORS.length];
                    const points = normalizedCategories.map((_, idx) => ({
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
                            className="transition-all duration-150"
                          />
                        ))}
                      </g>
                    );
                  })}

                  {/* Interactive Hit Targets */}
                  {normalizedCategories.map((cat, idx) => (
                    <rect
                      key={`hit-${cat.key}`}
                      x={PAD.left + idx * colWidth}
                      y={PAD.top}
                      width={colWidth}
                      height={plotH + PAD.bottom}
                      fill="transparent"
                      className={onSelectCategory ? 'cursor-pointer' : 'cursor-crosshair'}
                      onMouseMove={(e) => updateHover(idx, e.clientX, e.clientY)}
                      onMouseEnter={(e) => updateHover(idx, e.clientX, e.clientY)}
                      onClick={() => handleSelectColumn(cat.key)}
                    />
                  ))}
                </svg>
              </div>

              {/* Edge-Aware Floating HTML Tooltip */}
              {safeActiveIdx !== null && tooltipPos && (
                <div
                  className="pointer-events-none absolute z-20 rounded-lg border border-[#D4DDD7] bg-[#FFFFFF]/95 px-3.5 py-2.5 shadow-lg text-xs min-w-[210px]"
                  style={{ left: `${tooltipPos.left}px`, top: `${tooltipPos.top}px` }}
                >
                  <p className="font-semibold text-[#14171A] border-b border-[#E5ECE8] pb-1 mb-1.5">
                    {normalizedCategories[safeActiveIdx].fullLabel}
                  </p>
                  <div className="space-y-1">
                    {visibleBars.map((series) => {
                      const origIdx = bars.findIndex((b) => b.name === series.name);
                      const palette =
                        DEFAULT_BAR_COLORS[(origIdx >= 0 ? origIdx : 0) % DEFAULT_BAR_COLORS.length];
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
                    {visibleLines.map((line) => {
                      const origIdx = lines.findIndex((l) => l.name === line.name);
                      const color =
                        line.color ??
                        DEFAULT_LINE_COLORS[(origIdx >= 0 ? origIdx : 0) % DEFAULT_LINE_COLORS.length];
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
                  {onSelectCategory && (
                    <p className="mt-1.5 pt-1 border-t border-[#E5ECE8] text-[10px] font-medium text-[#C2410C]">
                      Klik kolom untuk filter
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Interactive Clickable Bottom Legend */}
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pt-1 text-xs">
            {bars.map((series, bIdx) => {
              const palette = DEFAULT_BAR_COLORS[bIdx % DEFAULT_BAR_COLORS.length];
              const isHidden = Boolean(hiddenSeries[series.name]);
              return (
                <button
                  key={series.name}
                  type="button"
                  onClick={() => toggleSeries(series.name)}
                  aria-pressed={!isHidden}
                  className={`min-h-[32px] px-2.5 py-1 rounded-md inline-flex items-center gap-2 transition-opacity cursor-pointer hover:bg-[#F8FAF9] ${
                    isHidden ? 'opacity-45 line-through' : 'opacity-100'
                  }`}
                >
                  <span
                    className="w-3.5 h-2.5 rounded-xs border shrink-0"
                    style={{
                      backgroundColor: series.color ?? palette.fill,
                      borderColor: series.strokeColor ?? palette.stroke,
                    }}
                  />
                  <span className="font-medium text-[#14171A]">{series.name}</span>
                </button>
              );
            })}
            {lines.map((line, lIdx) => {
              const color = line.color ?? DEFAULT_LINE_COLORS[lIdx % DEFAULT_LINE_COLORS.length];
              const isHidden = Boolean(hiddenSeries[line.name]);
              return (
                <button
                  key={line.name}
                  type="button"
                  onClick={() => toggleSeries(line.name)}
                  aria-pressed={!isHidden}
                  className={`min-h-[32px] px-2.5 py-1 rounded-md inline-flex items-center gap-2 transition-opacity cursor-pointer hover:bg-[#F8FAF9] ${
                    isHidden ? 'opacity-45 line-through' : 'opacity-100'
                  }`}
                >
                  <span className="relative inline-flex items-center w-5 h-2.5 shrink-0">
                    <span className="w-full h-0.5" style={{ backgroundColor: color }} />
                    <span
                      className="absolute left-1/2 -translate-x-1/2 w-2 h-2 rounded-full border-2 bg-[#FFFFFF]"
                      style={{ borderColor: color }}
                    />
                  </span>
                  <span className="font-medium text-[#14171A]">{line.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
