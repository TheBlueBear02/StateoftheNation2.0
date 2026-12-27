/**
 * The chart card in portrait, 4:5 (1080×1350), for Instagram and Facebook feeds, the size the
 * committee card already has. It is made from the 16:9 card stored with a draft, so an existing
 * draft gets it too and its numbers stay the ones in the post's text. Pure: no React.
 */
import {
  SHARE_CHART,
  type ShareCardModel,
  type ShareChartModel,
  type ShareMinisterColumn,
} from './shareCardModel.ts'

export const PORTRAIT_CARD_SIZE = { width: 1080, height: 1350 } as const
/** Inside the white margin, the frame and its padding. */
export const PORTRAIT_CONTENT = { width: 988, height: 1262 } as const
export const PORTRAIT_LABEL = 26

const PLOT_RIGHT = 36
/** Room over the highest point for its value and the "שיא" line. */
const PLOT_TOP = 84
const PLOT_BOTTOM = PORTRAIT_LABEL + 18
/** Everything but the title and the chart: logo, office, number, unit, change, ministers, source, gaps. */
const FIXED_HEIGHT = 640
const MIN_CHART = 360
/** How far above its point the 16:9 chart puts a value and the peak's note, and how far here. */
const VALUE_LIFT = { from: 14, to: 18 }
const NOTE_LIFT = { from: 44, to: 52 }
const MIN_FACE_WIDTH = 46
const MIN_NAME_WIDTH = 44

export type PortraitCardModel = Omit<ShareCardModel, 'ministers'> & {
  kind: 'portrait'
  ministers: ShareMinisterColumn[]
}

export function isPortraitCard(model: unknown): model is PortraitCardModel {
  return Boolean(model && typeof model === 'object' && (model as { kind?: unknown }).kind === 'portrait')
}

/** Title type size and line count on the portrait card (Heebo bold runs about half an em a letter). */
export function portraitTitle(title: string): { size: number; lines: number } {
  const length = title.trim().length
  for (const [size, lines] of [[64, 1], [56, 2], [46, 3]] as const) {
    if (length <= Math.floor(PORTRAIT_CONTENT.width / (size * 0.54)) * lines * (lines > 1 ? 0.9 : 1)) return { size, lines }
  }
  return { size: 38, lines: 4 }
}

const round = (n: number) => Math.round(n * 10) / 10

/** The same chart on another box: points are moved, text keeps its distance from them. */
export function relayoutChart(chart: ShareChartModel, width: number, height: number): ShareChartModel {
  const longest = Math.max(0, ...chart.yTicks.map((t) => t.text.length))
  const left = Math.max(56, Math.round(longest * PORTRAIT_LABEL * 0.56) + 18)
  const right = width - PLOT_RIGHT
  const fromTop = SHARE_CHART.top
  const fromBottom = chart.height - SHARE_CHART.labelSize - 16
  const kx = (right - left) / (chart.plotRight - chart.plotLeft)
  const ky = (height - PLOT_BOTTOM - PLOT_TOP) / (fromBottom - fromTop)
  const x = (v: number) => round(left + (v - chart.plotLeft) * kx)
  const y = (v: number) => round(PLOT_TOP + (v - fromTop) * ky)
  const path = (d: string | null) =>
    d?.replace(/([ML])(-?[\d.]+) (-?[\d.]+)/g, (_, cmd: string, px: string, py: string) => `${cmd}${x(Number(px))} ${y(Number(py))}`) ?? null
  return {
    kind: chart.kind,
    width,
    height,
    plotLeft: left,
    plotRight: right,
    baseline: y(chart.baseline),
    yTicks: chart.yTicks.map((t) => ({ ...t, y: y(t.y) })),
    xLabels: chart.xLabels.map((l) => ({ ...l, x: x(l.x) })),
    bars: chart.bars.map((b) => ({ ...b, x: x(b.x), width: round(b.width * kx), y: y(b.y), height: round(b.height * ky) })),
    linePath: path(chart.linePath),
    areaPath: path(chart.areaPath),
    dots: chart.dots.map((d) => ({ ...d, x: x(d.x), y: y(d.y) })),
    labels: chart.labels.map((l) => {
      const lift = l.tone === 'note' ? NOTE_LIFT : VALUE_LIFT
      return { ...l, x: x(l.x), y: round(y(l.y + lift.from) - lift.to) }
    }),
  }
}

export function toPortraitCard(model: ShareCardModel): PortraitCardModel {
  const { size, lines } = portraitTitle(model.title)
  const height = Math.max(MIN_CHART, Math.floor(PORTRAIT_CONTENT.height - FIXED_HEIGHT - size * 1.15 * lines))
  const chart = relayoutChart(model.chart, PORTRAIT_CONTENT.width, height)
  const k = (chart.plotRight - chart.plotLeft) / (model.chart.plotRight - model.chart.plotLeft)
  return {
    ...model,
    kind: 'portrait',
    titleSize: size,
    titleLines: lines,
    chart,
    ministers: model.ministers.map((c) => {
      const width = round(c.width * k)
      return { ...c, width, showFace: !c.gap && width >= MIN_FACE_WIDTH, showName: !c.gap && width >= MIN_NAME_WIDTH }
    }),
  }
}
