// Turns the Visual Director's flat per-scene answer into the scene data each
// template renders, and checks Kinora Motion scenes before a render.
//
// `buildScene` runs inside the n8n "Assemble & Validate Spec" Code node: the
// workflow builder inlines its source with Function.prototype.toString(), so it
// must stay self-contained (no imports, no outer variables). The renderer-side
// types live in src/spec-video/motion/types.ts; keep the two in sync.

export const MOTION_TEMPLATES = [
  'motion/paper', 'motion/night', 'motion/lecture', 'motion/lecture-light', 'motion/pop', 'motion/magazine',
  'motion/cinema', 'motion/cinema-light', 'motion/calm', 'motion/podcast', 'motion/finance', 'motion/finance-dark',
  'motion/sports', 'motion/travel', 'motion/auto', 'motion/estate', 'motion/beauty', 'motion/product',
  'motion/whiteboard', 'motion/atlas', 'motion/versus', 'motion/space',
];
export const MOTION_KINDS = ['title', 'steps', 'icons', 'stat', 'quote', 'image', 'photo', 'ending', 'chart', 'map', 'compare', 'timeline', 'flow', 'sort', 'trace', 'quiz', 'rank', 'myth', 'diagram', 'formula', 'rule'];
/** Keep in sync with TRACE_ALGORITHMS in src/spec-video/motion/trace-steps.ts. */
export const TRACE_ALGORITHMS = ['linear-search', 'binary-search', 'find-max', 'two-sum', 'reverse', 'bubble-sort', 'is-subsequence', 'bresenham'];
/** What the Director may pick for each family of templates (hook and ending scenes are fixed). */
export const DIRECTOR_KINDS = {
  motion: ['flow', 'diagram', 'formula', 'rule', 'sort', 'trace', 'quiz', 'rank', 'myth', 'steps', 'icons', 'stat', 'quote', 'image', 'photo', 'chart', 'map', 'compare', 'timeline'],
  news: ['text', 'stat', 'chart', 'compare', 'image'],
};

/**
 * One scene for the spec. `v` is the Director's answer for the scene, `media`
 * the image the pipeline fetched for it (or null). Missing or unusable data
 * falls back to a simpler kind instead of failing the run.
 */
export function buildScene(base, v, media, templateId, today) {
  // Small models now and then slip in another script (e.g. "Sô-cô-لا"); the fonts only cover
  // Latin and Vietnamese, so anything else is dropped rather than drawn as missing glyphs.
  // Greek letters, sub/superscripts (pᵢ, d₁) and maths operators (≥, −) stay for diagrams and formulas.
  const clean = (x) => x.replace(/[^\u0009-\u024F\u0300-\u036F\u0370-\u03FF\u1D00-\u1D7F\u1E00-\u1EFF\u2000-\u206F\u2070-\u209F\u20A0-\u20CF\u2190-\u21FF\u2200-\u22FF\u00B0\u00D7]/g, '');
  const str = (x, max) => (typeof x === 'string' ? clean(x).replace(/\s+/g, ' ').trim().slice(0, max) : '');
  // Models slip into LaTeX despite the rules: p_i, p_{i+1}, x^2, \Delta, \cdot become the Unicode the fonts draw.
  // A sub- or superscript with a character Unicode has no small form for is left as written.
  const SUB = {'0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
    a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ', h: 'ₕ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', p: 'ₚ', s: 'ₛ', t: 'ₜ', i: 'ᵢ', r: 'ᵣ', u: 'ᵤ', v: 'ᵥ'};
  const SUP = {'0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ'};
  const TEX = {Delta: 'Δ', delta: 'δ', alpha: 'α', beta: 'β', gamma: 'γ', theta: 'θ', lambda: 'λ', pi: 'π', sigma: 'σ', Sigma: 'Σ', omega: 'ω', cdot: '·', times: '×', div: '÷', pm: '±',
    leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', infty: '∞', sqrt: '√', to: '→', rightarrow: '→', Rightarrow: '⇒', sum: '∑', in: '∈'};
  const small = (map) => (whole, braced, single) => {
    const body = braced === undefined ? single : braced.replace(/\s+/g, '');
    return [...body].every((c) => map[c]) ? [...body].map((c) => map[c]).join('') : whole;
  };
  // A space after a letter command only ends the command in LaTeX ("\\Delta y" is Δy); operators keep theirs.
  const math = (x) => x.replace(/\\([A-Za-z]+)( ?)/g, (whole, name, space) => (TEX[name] ? TEX[name] + (/^[A-Za-z]/.test(name) && TEX[name].toLowerCase() !== TEX[name].toUpperCase() ? '' : space) : whole))
    .replace(/_(?:\{([^{}]{1,8})\}|([0-9a-z+\-−=()]))/g, small(SUB)).replace(/\^(?:\{([^{}]{1,8})\}|([0-9n+\-−=()]))/g, small(SUP));
  const expr = (x, max) => (typeof x === 'string' ? str(math(x), max) : '');
  // Prefix and suffix keep a leading space (" triệu") but not a trailing one.
  const affix = (x, max) => (typeof x === 'string' ? clean(x).replace(/\s+/g, ' ').trimEnd().slice(0, max) : '');
  const list = (x, max) => (Array.isArray(x) ? x.slice(0, max) : []);
  const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
  const raw = str(v.headline, 120) || str(v.text, 120) || 'Kinora';
  // "AI viết {kịch bản}": braces mark the accent phrase in news templates and the highlight in motion ones.
  const plain = raw.replace(/[{}]/g, '');
  const brace = (raw.match(/\{([^}]+)\}/) || [])[1];
  const text = str(v.text, 220);
  const cue = (x) => (str(x, 40) ? {cue: str(x, 40)} : {});
  // A found portrait is cropped from the top, where the face is.
  // Credits are filtered like any text, so an author written in another script ("TV10 (티비텐)") leaves empty brackets
  // and dangling separators behind; tidy them up.
  const credit = str(media && media.credit, 80).replace(/\(\s*\)/g, '').replace(/(\s*·\s*)+/g, ' · ').replace(/^\s*·\s*|\s*·\s*$/g, '').trim();
  const image = media && media.src ? {src: media.src, credit: credit || 'Wikimedia Commons', ...(media.focus === 'top' ? {focus: 'top'} : {})} : null;
  const person = str(v.person, 60);
  const value = num(v.value);

  if (templateId.startsWith('motion/')) {
    // The page or slide the scene's point comes from; the lecture look prints it under the scene.
    if (str(v.source, 80)) base = {...base, source: str(v.source, 80)};
    const icon = str(v.icon, 30) ? {icon: str(v.icon, 30)} : {};
    // Scenes made of words carry the fetched picture beside them; diagrams draw their own.
    const pic = image ? {image} : {};
    const title = {kind: 'title', headline: plain, ...(str(v.highlight, 60) || brace ? {highlight: str(v.highlight, 60) || brace} : {}), ...(text ? {sub: text} : {}), ...icon, ...pic};
    // In a countdown the last entry ("thứ nhất") is the closing scene, so it keeps its rank card.
    const rank = num(v.rank);
    if (base.type === 'ending' && v.kind === 'rank' && rank !== null && rank >= 1 && rank <= 10) return {...base, motion: {kind: 'rank', headline: plain, rank: Math.round(rank), total: Math.min(10, Math.max(Math.round(rank), Math.round(num(v.total) || rank))), ...(text ? {detail: text} : {}), ...icon, ...pic}};
    if (base.type === 'ending') return {...base, motion: {kind: 'ending', headline: plain, ...(text ? {sub: text} : {}), ...icon, ...pic}};
    // A full-frame photo for a real person, place or event; without one the scene becomes a title card.
    const photo = image ? {kind: 'photo', headline: plain, ...(str(v.highlight, 60) || brace ? {highlight: str(v.highlight, 60) || brace} : {}), ...(text ? {caption: text} : {}), ...(person ? {person} : {}), image} : null;
    if (base.type === 'hook') return {...base, motion: image && v.kind === 'image' ? {kind: 'image', headline: plain, caption: text, image} : (v.kind === 'photo' && photo) || title};
    const items = list(v.items, 6).map((item) => ({...item, label: str(item && item.label, 60)})).filter((item) => item.label);
    let motion = null;
    switch (v.kind) {
      case 'steps': if (items.length >= 2) motion = {kind: 'steps', headline: plain, items: items.slice(0, 5).map((i) => ({label: i.label, ...(str(i.detail, 90) ? {detail: str(i.detail, 90)} : {}), ...(str(i.icon, 30) ? {icon: str(i.icon, 30)} : {}), ...cue(i.cue)}))}; break;
      case 'icons': if (items.length >= 2) motion = {kind: 'icons', headline: plain, items: items.map((i) => ({icon: str(i.icon, 30) || 'Sparkles', label: i.label, ...cue(i.cue)}))}; break;
      case 'timeline': if (items.length >= 2) motion = {kind: 'timeline', headline: plain, items: items.map((i) => ({when: str(i.when, 24) || '—', label: i.label, ...cue(i.cue)}))}; break;
      case 'stat': {
        // A prefix is a sign or currency ("$", "~", "≈"), never a word; a suffix is a unit ("%", " mg", " triệu", "/10"),
        // never a second number written into the text ("Cạnh 3 và 4" came out as "Cạnh3 và 4").
        const prefix = affix(v.prefix, 6), suffix = affix(v.suffix, 16);
        const fix = {...(prefix && !/[A-Za-zÀ-ỹ]{3}/.test(prefix) ? {prefix} : {}), ...(suffix && !/\s\S*\d/.test(suffix) ? {suffix} : {})};
        if (value !== null) motion = {kind: 'stat', headline: plain, value, ...fix, label: str(v.label, 80) || text, ...(str(v.context, 100) ? {context: str(v.context, 100)} : {}), ...pic};
        break;
      }
      case 'quote': if (str(v.quote, 220) || text) motion = {kind: 'quote', text: str(v.quote, 220) || text, ...(str(v.author, 60) ? {author: str(v.author, 60)} : {}), ...(str(v.highlight, 60) ? {highlight: str(v.highlight, 60)} : {}), ...pic}; break;
      case 'image': motion = image ? {kind: 'image', headline: plain, ...(text ? {caption: text} : {}), image} : null; break;
      case 'photo': motion = photo; break;
      case 'chart': {
        const points = list(v.points, 8).map((p) => ({label: str(p && p.label, 30), value: num(p && p.value)})).filter((p) => p.label && p.value !== null);
        if (points.length >= 2) motion = {kind: 'chart', headline: plain, chart: v.chart === 'line' ? 'line' : 'bar', ...(str(v.unit, 16) ? {unit: str(v.unit, 16)} : {}), points};
        break;
      }
      case 'compare': {
        const side = (s) => ({label: str(s && s.label, 40), items: list(s && s.items, 5).map((x) => str(x, 70)).filter(Boolean)});
        const left = side(v.left), right = side(v.right);
        if (left.label && right.label && left.items.length && right.items.length) motion = {kind: 'compare', headline: plain, ...(str(v.highlight, 60) || brace ? {highlight: str(v.highlight, 60) || brace} : {}), left, right};
        break;
      }
      case 'flow': if (items.length >= 2) motion = {kind: 'flow', headline: plain, layout: v.layout === 'cycle' ? 'cycle' : 'line', items: items.slice(0, 6).map((i) => ({label: str(i.label, 40), ...(str(i.icon, 30) ? {icon: str(i.icon, 30)} : {}), ...cue(i.cue)}))}; break;
      case 'sort': {
        // Example numbers for the animation (not facts): whole numbers 1–99, and never already in order.
        const values = list(v.values, 8).map(num).filter((x) => x !== null).map((x) => Math.min(99, Math.max(1, Math.round(Math.abs(x)))));
        if (values.every((x, i) => i === 0 || values[i - 1] <= x)) values.reverse();
        const algorithm = ['bubble', 'selection', 'insertion'].includes(v.algorithm) ? v.algorithm : 'bubble';
        if (values.length >= 4 && new Set(values).size > 1) motion = {kind: 'sort', headline: plain, algorithm, values};
        break;
      }
      case 'diagram': {
        // Geometry on a w×h grid with y pointing up. Broken elements are dropped.
        const size = (x, fallback) => Math.min(12, Math.max(1, Math.round(num(x) || fallback)));
        const w = size(v.grid && v.grid.w, 6), h = size(v.grid && v.grid.h, 4);
        const raw = (p) => (Array.isArray(p) && p.length === 2 && num(p[0]) !== null && num(p[1]) !== null
          ? [Math.min(50, Math.max(-50, Math.round(p[0] * 100) / 100)), Math.min(50, Math.max(-50, Math.round(p[1] * 100) / 100))] : null);
        const same = (a, b) => a[0] === b[0] && a[1] === b[1];
        const area = (pts) => Math.abs(pts.reduce((sum, p, k) => { const q = pts[(k + 1) % pts.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
        let shapes = list(v.items, 12).map((i) => {
          if (!i || typeof i !== 'object') return null;
          const label = expr(i.label, 24);
          const extra = {...(label ? {label} : {}), ...(['ink', 'accent', 'accent2', 'muted'].includes(i.tone) ? {tone: i.tone} : {}), ...cue(i.cue)};
          if (['point', 'cell', 'text'].includes(i.type)) {
            const at = raw(i.at);
            if (!at || (i.type === 'text' && !label)) return null;
            return {type: i.type, at, ...(i.type === 'cell' && ['fill', 'outline'].includes(i.style) ? {style: i.style} : {}), ...extra};
          }
          if (['line', 'arrow', 'measure', 'box', 'square'].includes(i.type)) {
            const from = raw(i.from), to = raw(i.to);
            if (!from || !to || same(from, to) || (i.type === 'box' && (from[0] === to[0] || from[1] === to[1]))) return null;
            return {type: i.type, from, to, ...(i.type === 'line' && i.dashed === true ? {dashed: true} : {}), ...extra};
          }
          if (i.type === 'polygon') {
            const points = list(i.points, 6).map(raw).filter(Boolean);
            return points.length >= 3 && area(points) > 0.01 ? {type: 'polygon', points, ...extra} : null;
          }
          return null;
        }).filter(Boolean);
        // A square is asked for by one edge: the server works out its corners, on the side away from the
        // other shapes (the triangle whose sides carry squares), so the model never computes rotated corners.
        const corners = shapes.filter((i) => i.type === 'polygon').flatMap((i) => i.points);
        const inside = corners.length ? [corners.reduce((a, p) => a + p[0], 0) / corners.length, corners.reduce((a, p) => a + p[1], 0) / corners.length] : null;
        shapes = shapes.map((i) => {
          if (i.type !== 'square') return i;
          const {from: a, to: b, type, ...rest} = i;
          let n = [a[1] - b[1], b[0] - a[0]];
          if (inside && (inside[0] - (a[0] + b[0]) / 2) * n[0] + (inside[1] - (a[1] + b[1]) / 2) * n[1] > 0) n = [-n[0], -n[1]];
          return {type: 'polygon', points: [a, b, [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]], ...rest};
        });
        const coords = (i) => (i.points || [i.at, i.from, i.to].filter(Boolean));
        const move = (f) => shapes.map((i) => i.points ? {...i, points: i.points.map(f)} : {...i, ...(i.at ? {at: f(i.at)} : {}), ...(i.from ? {from: f(i.from), to: f(i.to)} : {})});
        const round = (p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100];
        if (shapes.some((i) => i.type === 'polygon')) {
          // Shapes may reach below zero (a square under a triangle): shift everything onto the grid, shrinking it to 12 cells if needed.
          const all = shapes.flatMap(coords);
          const dx = Math.max(0, -Math.floor(Math.min(...all.map((p) => p[0])))), dy = Math.max(0, -Math.floor(Math.min(...all.map((p) => p[1]))));
          const span = Math.max(...all.map((p) => Math.max(p[0] + dx, p[1] + dy)));
          const k = span > 12 ? 12 / span : 1;
          shapes = move((p) => round([(p[0] + dx) * k, (p[1] + dy) * k]));
        }
        // The Director often asks for more cells than it draws on, which leaves half the grid empty: fit it to the drawing,
        // and grow it when the shapes reach past it.
        const reach = (k) => Math.max(...shapes.flatMap((i) => coords(i).map((p) => p[k])));
        // Only shapes grow it; a stray point far off is clamped to the edge as before.
        const grows = shapes.some((i) => i.type === 'polygon');
        const fit = (k, given) => (!shapes.length ? given : grows && reach(k) > given ? Math.min(12, Math.ceil(reach(k))) : Math.min(given, Math.max(2, Math.ceil(reach(k)) + 1)));
        const fitW = fit(0, w), fitH = fit(1, h);
        // Anything still off the grid is kept just past its edge.
        shapes = move((p) => [Math.min(fitW + 0.5, Math.max(-0.5, p[0])), Math.min(fitH + 0.5, Math.max(-0.5, p[1]))]);
        if (shapes.length >= 2) motion = {kind: 'diagram', headline: plain, grid: {w: fitW, h: fitH, ...(v.grid && v.grid.lines === false ? {lines: false} : {})}, ...(v.axes === true ? {axes: true} : {}),
          items: shapes, ...(str(v.text, 90) ? {note: str(v.text, 90)} : {}), ...cue(v.cue)};
        break;
      }
      case 'formula': {
        // A derivation line by line; maths stays plain Unicode text.
        const lines = list(v.lines, 6).map((l) => ({expr: expr(l && l.expr, 60), ...(expr(l && l.note, 60) ? {note: expr(l.note, 60)} : {}), ...cue(l && l.cue)})).filter((l) => l.expr);
        const result = v.result && expr(v.result.expr, 50) ? {expr: expr(v.result.expr, 50), ...(str(v.result.label, 40) ? {label: str(v.result.label, 40)} : {}), ...cue(v.result.cue)} : null;
        // At least two things to show: two lines, or a line and its boxed result.
        if (lines.length >= 1 && lines.length + (result ? 1 : 0) >= 2) motion = {kind: 'formula', headline: plain, lines, ...(result ? {result} : {})};
        break;
      }
      case 'rule': {
        const cases = list(v.cases, 3).map((c) => ({when: expr(c && c.when, 30), then: expr(c && c.then, 40), ...(expr(c && c.detail, 60) ? {detail: expr(c.detail, 60)} : {}), ...cue(c && c.cue)})).filter((c) => c.when && c.then);
        if (cases.length >= 2) motion = {kind: 'rule', headline: plain, ...(str(v.subject, 70) ? {subject: str(v.subject, 70)} : {}), cases};
        break;
      }
      case 'trace': {
        // Example inputs (not facts) for a run the renderer computes itself; repaired so every algorithm has something to show.
        const algorithm = ['linear-search', 'binary-search', 'find-max', 'two-sum', 'reverse', 'bubble-sort', 'is-subsequence', 'bresenham'].includes(v.algorithm) ? v.algorithm : null;
        const word = (x, max) => (typeof x === 'string' ? x.toLowerCase().replace(/[^a-z]/g, '').slice(0, max) : '');
        if (algorithm === 'bresenham') {
          // A line [x0, y0, x1, y1] going right with slope 0–1, at most 8 columns long, so the grid stays readable.
          const ends = list(v.values, 4).map(num).filter((x) => x !== null).map(Math.round);
          let [x0, y0, x1, y1] = ends.length === 4 ? ends : [0, 0, 7, 3];
          if (x1 < x0) [x0, y0, x1, y1] = [x1, y1, x0, y0];
          x0 = Math.min(4, Math.max(0, x0)); y0 = Math.min(4, Math.max(0, y0));
          const dx = Math.min(8, Math.max(2, x1 - x0)), dy = Math.min(dx, Math.max(0, y1 - y0));
          motion = {kind: 'trace', headline: plain, algorithm, values: [x0, y0, x0 + dx, y0 + dy]};
          break;
        }
        if (algorithm === 'is-subsequence') {
          const s = word(v.s, 5), t = word(v.t, 8);
          if (s.length >= 2 && t.length >= Math.max(4, s.length)) motion = {kind: 'trace', headline: plain, algorithm, s, t};
          break;
        }
        let values = list(v.values, 8).map(num).filter((x) => x !== null).map((x) => Math.min(99, Math.max(1, Math.round(Math.abs(x)))));
        if (!algorithm || values.length < 4) break;
        if (algorithm === 'binary-search' || algorithm === 'two-sum') values = values.filter((x, i) => values.indexOf(x) === i).sort((a, b) => a - b);
        if (algorithm === 'bubble-sort' && values.every((x, i) => i === 0 || values[i - 1] <= x)) values.reverse();
        if (values.length < 4) break;
        let target = num(v.target);
        if (algorithm === 'binary-search' || algorithm === 'linear-search') target = target !== null ? Math.round(target) : values[Math.floor(values.length * 0.6)];
        if (algorithm === 'two-sum') target = target !== null ? Math.round(target) : values[1] + values[values.length - 2];
        motion = {kind: 'trace', headline: plain, algorithm, values, ...(target !== null ? {target} : {})};
        break;
      }
      case 'quiz': {
        const options = list(v.options, 4).map((x) => str(x, 50)).filter(Boolean);
        const answer = num(v.answer);
        if (options.length >= 2 && answer !== null && answer >= 0 && answer < options.length) motion = {kind: 'quiz', headline: plain, options, answer: Math.round(answer), ...(str(v.explain, 120) || text ? {explain: str(v.explain, 120) || text} : {}), ...cue(v.cue), ...pic};
        break;
      }
      case 'rank': {
        const rank = num(v.rank), total = num(v.total);
        if (rank !== null && rank >= 1 && rank <= 10) motion = {kind: 'rank', headline: plain, rank: Math.round(rank), total: Math.min(10, Math.max(Math.round(rank), Math.round(total || rank))), ...(text ? {detail: text} : {}), ...icon, ...pic};
        break;
      }
      case 'myth': {
        const myth = str(v.myth, 140) || plain, truth = str(v.truth, 200) || text;
        if (myth && truth) motion = {kind: 'myth', myth, truth, verdict: ['false', 'true', 'partly'].includes(v.verdict) ? v.verdict : 'false', ...cue(v.cue), ...pic};
        break;
      }
      case 'map': {
        const countries = list(v.countries, 8).map((c) => ({name: str(c && c.name, 60), ...(str(c && c.label, 30) ? {label: str(c.label, 30)} : {})})).filter((c) => c.name);
        if (countries.length) motion = {kind: 'map', headline: plain, countries, ...(text ? {note: text} : {})};
        break;
      }
    }
    // A body scene the Director could not fill still gets a picture when it named items: steps, else icons.
    if (!motion && items.length >= 2) motion = {kind: 'steps', headline: plain, items: items.slice(0, 5).map((i) => ({label: i.label, ...(str(i.icon, 30) ? {icon: str(i.icon, 30)} : {}), ...cue(i.cue)}))};
    return {...base, motion: motion || title};
  }

  // News templates: the original text cards, plus a stat, chart, comparison or image when the Director gives one.
  const badge = {type: v.badge || (base.type === 'ending' ? 'ending' : 'update'), date: today};
  const tags = list(v.tags, 3).map((t) => str(t, 30)).filter(Boolean);
  const illustration = {type: v.illustration === 'scanline' ? 'scanline' : 'none'};
  if (base.type === 'hook') return {...base, illustration, hook: {badge, headline: raw, lead: text, tags}};
  if (base.type === 'ending') return {...base, illustration, ending: {headline: raw, body: text}};
  const body = {badge, headline: raw, body: text, tags};
  if (value !== null && (v.kind === 'stat' || !v.kind)) body.stat = {value, suffix: affix(v.suffix, 16), label: str(v.label, 80)};
  if (v.kind === 'chart') {
    const bars = list(v.points, 6).map((p) => ({label: str(p && p.label, 24), value: num(p && p.value)})).filter((p) => p.label && p.value !== null);
    if (bars.length >= 2) body.chart = {bars, ...(str(v.unit, 16) ? {unit: str(v.unit, 16)} : {})};
  }
  if (v.kind === 'compare' && v.left && v.right) {
    const items = (s) => list(s.items, 4).map((x) => str(x, 60)).filter(Boolean);
    if (str(v.left.label, 30) && str(v.right.label, 30) && items(v.left).length && items(v.right).length) {
      body.compare = {leftLabel: str(v.left.label, 30), leftItems: items(v.left), rightLabel: str(v.right.label, 30), rightItems: items(v.right)};
    }
  }
  if (v.kind === 'image' && image) body.image = {src: image.src, credit: image.credit, mediaType: 'ẢNH'};
  return {...base, illustration, body};
}

/** Problems with one Kinora Motion scene's data; empty when it can be rendered. */
export function validateMotionVisual(m) {
  if (!m || typeof m !== 'object') return ['thiếu motion'];
  if (!MOTION_KINDS.includes(m.kind)) return [`motion.kind không hợp lệ: ${m.kind}`];
  const errors = [];
  const text = (x) => typeof x === 'string' && x.trim().length > 0;
  const items = (min, max) => Array.isArray(m.items) && m.items.length >= min && m.items.length <= max;
  if (!['quote', 'myth'].includes(m.kind) && !text(m.headline)) errors.push('thiếu headline');
  if (m.kind === 'steps' && !(items(2, 5) && m.items.every((i) => text(i.label)))) errors.push('steps cần 2–5 bước có label');
  if (m.kind === 'icons' && !(items(2, 6) && m.items.every((i) => text(i.label) && text(i.icon)))) errors.push('icons cần 2–6 mục có icon và label');
  if (m.kind === 'timeline' && !(items(2, 6) && m.items.every((i) => text(i.when) && text(i.label)))) errors.push('timeline cần 2–6 mốc có when và label');
  if (m.kind === 'stat' && !(Number.isFinite(m.value) && text(m.label))) errors.push('stat cần value là số và label');
  if (m.kind === 'quote' && !text(m.text)) errors.push('quote cần text');
  if (m.image && !(text(m.image.src) && text(m.image.credit))) errors.push('ảnh cần src và credit');
  if (m.kind === 'chart' && !(['bar', 'line'].includes(m.chart) && Array.isArray(m.points) && m.points.length >= 2 && m.points.length <= 8 && m.points.every((p) => text(p.label) && Number.isFinite(p.value)))) errors.push('chart cần bar|line và 2–8 điểm số');
  if (m.kind === 'compare' && !(m.left && m.right && text(m.left.label) && text(m.right.label) && m.left.items?.length && m.right.items?.length)) errors.push('compare cần hai bên có label và items');
  if (m.kind === 'flow' && !(['line', 'cycle'].includes(m.layout) && items(2, 6) && m.items.every((i) => text(i.label)))) errors.push('flow cần layout line|cycle và 2–6 khối có label');
  if (m.kind === 'sort' && !(['bubble', 'selection', 'insertion'].includes(m.algorithm) && Array.isArray(m.values) && m.values.length >= 4 && m.values.length <= 8 && m.values.every(Number.isFinite))) errors.push('sort cần thuật toán bubble|selection|insertion và 4–8 số');
  if (m.kind === 'trace' && !(TRACE_ALGORITHMS.includes(m.algorithm) && (m.algorithm === 'is-subsequence'
    ? text(m.s) && text(m.t)
    : Array.isArray(m.values) && m.values.length >= 4 && m.values.length <= 8 && m.values.every(Number.isFinite)))) errors.push('trace cần thuật toán hợp lệ và 4–8 số (hoặc s, t cho is-subsequence)');
  if (m.kind === 'quiz' && !(Array.isArray(m.options) && m.options.length >= 2 && m.options.length <= 4 && m.options.every(text) && Number.isInteger(m.answer) && m.answer >= 0 && m.answer < m.options.length)) errors.push('quiz cần 2–4 đáp án và answer là vị trí đáp án đúng');
  if (m.kind === 'rank' && !(Number.isInteger(m.rank) && Number.isInteger(m.total) && m.rank >= 1 && m.rank <= m.total && m.total <= 10)) errors.push('rank cần rank 1–total và total ≤ 10');
  if (m.kind === 'myth' && !(text(m.myth) && text(m.truth) && ['false', 'true', 'partly'].includes(m.verdict))) errors.push('myth cần myth, truth và verdict false|true|partly');
  if (m.kind === 'map' && !(Array.isArray(m.countries) && m.countries.length >= 1 && m.countries.every((c) => text(c.name)))) errors.push('map cần ít nhất 1 quốc gia');
  if (m.kind === 'formula' && !(Array.isArray(m.lines) && m.lines.length >= 1 && m.lines.length <= 6 && m.lines.every((l) => text(l.expr)) && (m.result === undefined || text(m.result.expr)))) errors.push('formula cần 1–6 dòng có expr');
  if (m.kind === 'rule' && !(Array.isArray(m.cases) && m.cases.length >= 2 && m.cases.length <= 3 && m.cases.every((c) => text(c.when) && text(c.then)))) errors.push('rule cần 2–3 nhánh có when và then');
  if (m.kind === 'diagram') {
    const spot = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
    const size = (x) => Number.isInteger(x) && x >= 1 && x <= 12;
    const shape = (i) => (['point', 'cell'].includes(i.type) && spot(i.at)) || (i.type === 'text' && spot(i.at) && text(i.label))
      || (['line', 'arrow', 'measure', 'box'].includes(i.type) && spot(i.from) && spot(i.to))
      || (i.type === 'polygon' && Array.isArray(i.points) && i.points.length >= 3 && i.points.length <= 6 && i.points.every(spot));
    if (!(m.grid && size(m.grid.w) && size(m.grid.h) && items(1, 12) && m.items.every(shape))) errors.push('diagram cần grid w, h 1–12 và 1–12 phần tử có toạ độ hợp lệ');
  }
  return errors;
}
