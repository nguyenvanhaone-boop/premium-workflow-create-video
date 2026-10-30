/**
 * Adapts the news-format scenes the Director emits (hook / body / ending) to the
 * health-briefing-light template, so it can run in the n8n pipeline without its own spec shape.
 */
import type {AutoScene} from './SpecVideo';
import type {HealthSceneProps} from '../templates/news/health-briefing-light/types';

const BADGES: Record<string, string> = {
  breaking: 'TIN NÓNG', event: 'SỰ KIỆN', analysis: 'PHÂN TÍCH', exclusive: 'ĐỘC QUYỀN', update: 'CẬP NHẬT', summary: 'TÓM TẮT', ending: 'KHUYẾN CÁO',
};

/** "Uống đủ {2 lít} nước" → headline without markers and the marked phrases as accent words. Older specs mark with *…*. */
export function splitAccent(raw: string): {headline: string; accentWords: string[]} {
  const accentWords = [...raw.matchAll(/\{([^}]+)\}|\*([^*]+)\*/g)].map((m) => (m[1] ?? m[2]).trim()).filter(Boolean);
  return {headline: raw.replace(/[{}*]/g, '').replace(/\s+/g, ' ').trim(), accentWords};
}

const hashtags = (tags?: string[]) => (tags?.length ? tags.map((t) => `#${t.replace(/^#/, '')}`).join(' ') : undefined);
const formatValue = (value: number) => value.toLocaleString('vi-VN', {maximumFractionDigits: 2});

export function toHealthScene(scene: AutoScene, date: string): HealthSceneProps {
  const meta = (badge?: string) => [BADGES[badge || ''] || 'SỨC KHOẺ', date].filter(Boolean).join(' · ');
  if (scene.type === 'hook' && scene.hook) {
    return {variant: 'opening', meta: meta(scene.hook.badge?.type), ...splitAccent(scene.hook.headline), body: scene.hook.lead || undefined, hashtags: hashtags(scene.hook.tags)};
  }
  if (scene.type === 'ending' && scene.ending) {
    return {variant: 'closing', meta: meta('ending'), ...splitAccent(scene.ending.headline), body: scene.ending.body || undefined};
  }
  const body = scene.body;
  if (!body) return {variant: 'evidence', meta: meta(), headline: scene.audioSegment?.text?.slice(0, 80) || ''};
  const base = {meta: meta(body.badge?.type), ...splitAccent(body.headline), body: body.body || undefined, hashtags: hashtags(body.tags)};
  if (body.stat) {
    const value = body.stat.displayValue || `${body.stat.prefix || ''}${formatValue(body.stat.value)}`;
    return {...base, variant: 'stat', stat: {value, unit: body.stat.suffix?.trim() || undefined, label: body.stat.label, note: body.stat.context}};
  }
  if (body.image) {
    return {...base, variant: 'evidence', media: {src: body.image.src, credit: body.image.credit, mediaType: body.image.mediaType || 'ẢNH'}};
  }
  // The health template has no chart or comparison card (its item lists carry fixed titles such as
  // "Khuyến cáo"), so their data becomes a second line of text.
  if (body.compare) {
    const side = (label: string, items: string[]) => `${label}: ${items.join(', ')}`;
    return {...base, variant: 'evidence', body2: `${side(body.compare.leftLabel, body.compare.leftItems)} · ${side(body.compare.rightLabel, body.compare.rightItems)}`};
  }
  if (body.chart?.bars?.length) {
    const unit = body.chart.unit ? ` ${body.chart.unit}` : '';
    return {...base, variant: 'evidence', body2: body.chart.bars.map((b) => `${b.label}: ${formatValue(b.value)}${unit}`).join(' · ')};
  }
  return {...base, variant: 'evidence'};
}
