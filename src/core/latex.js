/* ==========================================================================
   YUJIN's Desk — Offline Zero-CDN LaTeX Math Renderer
   Clean recursive-descent parser converting inline ($...$, \(...\)) and
   display ($$...$$, \[...\]) LaTeX into crisp textbook-styled HTML.
   Works 100% offline in Web, Windows .exe, Android .apk, and standalone HTML!
   ========================================================================== */

import { esc } from './utils.js';

export const LATEX_SNIPPETS = [
  { label: 'a/b', tex: '\\frac{a}{b}', title: 'Fraction' },
  { label: '√x', tex: '\\sqrt{x}', title: 'Square root' },
  { label: 'x²', tex: 'x^{2}', title: 'Exponent / power' },
  { label: 'x₁', tex: 'x_{1}', title: 'Subscript' },
  { label: 'd/dx', tex: '\\frac{d}{dx}', title: 'Derivative' },
  { label: '∫', tex: '\\int_{a}^{b} f(x)\\,dx', title: 'Definite integral' },
  { label: 'Σ', tex: '\\sum_{i=1}^{n}', title: 'Summation' },
  { label: 'lim', tex: '\\lim_{x \\to 0}', title: 'Limit' },
  { label: '±', tex: '\\pm ', title: 'Plus-minus' },
  { label: 'Δ', tex: '\\Delta ', title: 'Delta' },
  { label: 'π', tex: '\\pi', title: 'Pi' },
  { label: '$$', tex: '$$  $$', title: 'Display math block' },
];

const SYMBOLS = {
  // Greek lowercase
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ',
  rho: 'ρ', sigma: 'σ', varsigma: 'ς', tau: 'τ', upsilon: 'υ',
  phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  // Greek uppercase
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ',
  Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  // Operators & relations
  pm: '±', mp: '∓', times: '×', div: '÷', cdot: '·', ast: '∗', star: '⋆',
  circ: '∘', bullet: '•', oplus: '⊕', otimes: '⊗',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠',
  approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝',
  ll: '≪', gg: '≫', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇',
  in: '∈', notin: '∉', ni: '∋', cup: '∪', cap: '∩', emptyset: '∅', varnothing: '∅',
  forall: '∀', exists: '∃', neg: '¬', land: '∧', lor: '∨',
  to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔',
  Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', mapsto: '↦',
  infty: '∞', partial: '∂', nabla: '∇', therefore: '∴', because: '∵',
  angle: '∠', perp: '⊥', parallel: '∥', degree: '°', prime: '′',
  ldots: '…', cdots: '⋯', vdots: '⋮', ddots: '⋱',
  hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ',
  langle: '⟨', rangle: '⟩', lceil: '⌈', rceil: '⌉', lfloor: '⌊', rfloor: '⌋',
  quad: '&emsp;', qquad: '&emsp;&emsp;',
  ',': '&thinsp;', ';': '&ensp;', ':': '&thinsp;', '!': '',
  '%': '%', '$': '$', '&': '&amp;', '#': '#', '_': '_', '{': '{', '}': '}',
};

const OPERATORS_ROMAN = new Set([
  'sin', 'cos', 'tan', 'csc', 'sec', 'cot',
  'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
  'ln', 'log', 'exp', 'det', 'dim', 'gcd', 'lcm', 'mod', 'arg', 'deg', 'ker',
]);

const BIG_OPS = {
  sum: '∑',
  prod: '∏',
  int: '∫',
  iint: '∬',
  iiint: '∭',
  oint: '∮',
  bigcup: '⋃',
  bigcap: '⋂',
  lim: 'lim',
  max: 'max',
  min: 'min',
  sup: 'sup',
  inf: 'inf',
};

function tokenizeLatex(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === '\\') {
      if (i + 1 < n && /[a-zA-Z]/.test(src[i + 1])) {
        let j = i + 1;
        while (j < n && /[a-zA-Z]/.test(src[j])) j++;
        tokens.push({ type: 'cmd', val: src.slice(i + 1, j) });
        i = j;
      } else if (i + 1 < n) {
        const next = src[i + 1];
        if (next === '\\') tokens.push({ type: 'newline', val: '\\\\' });
        else tokens.push({ type: 'cmd', val: next });
        i += 2;
      } else {
        i++;
      }
      continue;
    }
    if (ch === '{' || ch === '}' || ch === '^' || ch === '_' || ch === '&' || ch === '[' || ch === ']') {
      tokens.push({ type: ch, val: ch });
      i++;
      continue;
    }
    if (/\d/.test(ch)) {
      let j = i;
      while (j < n && /[\d.]/.test(src[j])) j++;
      tokens.push({ type: 'num', val: src.slice(i, j) });
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      tokens.push({ type: 'var', val: ch });
      i++;
      continue;
    }
    tokens.push({ type: 'sym', val: ch });
    i++;
  }
  return tokens;
}

function parseTokens(tokens, displayMode = false) {
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function readGroupRaw() {
    if (!peek()) return '';
    if (peek().type === '{') {
      next();
      let depth = 1;
      let out = '';
      while (pos < tokens.length && depth > 0) {
        const t = next();
        if (t.type === '{') { depth++; out += '{'; }
        else if (t.type === '}') { depth--; if (depth > 0) out += '}'; }
        else if (t.type === 'cmd') out += (SYMBOLS[t.val] ?? (t.val === ' ' ? ' ' : '\\' + t.val));
        else out += t.val;
      }
      return out;
    }
    return next().val;
  }

  function readArg() {
    if (!peek()) return '';
    if (peek().type === '{') {
      next();
      const html = parseSequence('}');
      if (peek()?.type === '}') next();
      return html;
    }
    return parseAtom();
  }

  function readOptionalBracket() {
    if (peek()?.type !== '[') return null;
    next();
    const html = parseSequence(']');
    if (peek()?.type === ']') next();
    return html;
  }

  function renderMatrix(envName) {
    const rows = [];
    let currentRow = [];
    let currentCell = '';
    while (pos < tokens.length) {
      const t = peek();
      if (t.type === 'cmd' && t.val === 'end') {
        next();
        readGroupRaw();
        break;
      }
      if (t.type === '&') {
        next();
        currentRow.push(currentCell);
        currentCell = '';
        continue;
      }
      if (t.type === 'newline') {
        next();
        currentRow.push(currentCell);
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        continue;
      }
      currentCell += parseUnit();
    }
    if (currentCell || currentRow.length) {
      currentRow.push(currentCell);
      rows.push(currentRow);
    }
    const delims = {
      pmatrix: ['(', ')'],
      bmatrix: ['[', ']'],
      Bmatrix: ['{', '}'],
      vmatrix: ['|', '|'],
      Vmatrix: ['‖', '‖'],
      cases: ['{', ''],
      matrix: ['', ''],
      aligned: ['', ''],
      align: ['', ''],
    }[envName] || ['[', ']'];

    const tableHtml = `<span class="mm-mat-body">${rows.map((r) =>
      `<span class="mm-mat-row">${r.map((c) => `<span class="mm-mat-cell">${c || '&nbsp;'}</span>`).join('')}</span>`
    ).join('')}</span>`;
    return `<span class="mm-mat">${delims[0] ? `<span class="mm-mat-delim">${delims[0]}</span>` : ''}${tableHtml}${delims[1] ? `<span class="mm-mat-delim">${delims[1]}</span>` : ''}</span>`;
  }

  function parseAtom() {
    const t = next();
    if (!t) return '';
    if (t.type === '{') {
      const inner = parseSequence('}');
      if (peek()?.type === '}') next();
      return inner;
    }
    if (t.type === 'num') return `<span class="mm-m-num">${esc(t.val)}</span>`;
    if (t.type === 'var') return `<i class="mm-m-var">${esc(t.val)}</i>`;
    if (t.type === 'newline') return '<br />';
    if (t.type === 'sym') {
      if (t.val === '-') return '<span class="mm-m-op">−</span>';
      if (t.val === '+' || t.val === '=' || t.val === '<' || t.val === '>') return `<span class="mm-m-op">${esc(t.val)}</span>`;
      if (t.val === '\'') return '<span class="mm-m-prime">′</span>';
      return esc(t.val);
    }
    if (t.type === '[' || t.type === ']') return esc(t.val);
    if (t.type === 'cmd') {
      const cmd = t.val;
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
        const num = readArg();
        const den = readArg();
        return `<span class="mm-frac"><span class="mm-frac-num">${num}</span><span class="mm-frac-den">${den}</span></span>`;
      }
      if (cmd === 'sqrt') {
        const deg = readOptionalBracket();
        const rad = readArg();
        return `<span class="mm-sqrt">${deg ? `<sup class="mm-sqrt-deg">${deg}</sup>` : ''}<span class="mm-sqrt-sign">√</span><span class="mm-sqrt-rad">${rad}</span></span>`;
      }
      if (cmd === 'text' || cmd === 'textrm' || cmd === 'mbox') {
        return `<span class="mm-m-text">${esc(readGroupRaw())}</span>`;
      }
      if (cmd === 'mathrm' || cmd === 'operatorname') {
        return `<span class="mm-m-rm">${esc(readGroupRaw())}</span>`;
      }
      if (cmd === 'mathbf' || cmd === 'boldsymbol' || cmd === 'textbf') {
        return `<strong class="mm-m-bf">${readArg()}</strong>`;
      }
      if (cmd === 'mathbb') {
        const raw = readGroupRaw().trim();
        const bb = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', E: '𝔼', P: 'ℙ' };
        return `<span class="mm-m-rm">${esc(bb[raw] || raw)}</span>`;
      }
      if (cmd === 'boxed') {
        return `<span class="mm-m-boxed">${readArg()}</span>`;
      }
      if (cmd === 'overline' || cmd === 'bar') {
        return `<span class="mm-m-over">${readArg()}</span>`;
      }
      if (cmd === 'underline') {
        return `<span class="mm-m-under">${readArg()}</span>`;
      }
      if (cmd === 'vec') {
        return `<span class="mm-m-accent" data-acc="→">${readArg()}</span>`;
      }
      if (cmd === 'hat') {
        return `<span class="mm-m-accent" data-acc="^">${readArg()}</span>`;
      }
      if (cmd === 'dot') {
        return `<span class="mm-m-accent" data-acc="·">${readArg()}</span>`;
      }
      if (cmd === 'left' || cmd === 'right') {
        const d = next();
        if (!d || d.val === '.') return '';
        const ch = d.type === 'cmd' ? (SYMBOLS[d.val] || d.val) : d.val;
        return `<span class="mm-m-delim">${esc(ch)}</span>`;
      }
      if (cmd === 'begin') {
        const env = readGroupRaw().trim();
        return renderMatrix(env);
      }
      if (cmd === 'limits' || cmd === 'displaystyle' || cmd === 'textstyle') {
        return '';
      }
      if (OPERATORS_ROMAN.has(cmd)) {
        return `<span class="mm-m-fn">${esc(cmd)}</span>`;
      }
      if (BIG_OPS[cmd]) {
        return `<span class="mm-m-bigsym" data-bigop="${cmd}">${BIG_OPS[cmd]}</span>`;
      }
      if (SYMBOLS[cmd] !== undefined) {
        return `<span class="mm-m-sym">${SYMBOLS[cmd]}</span>`;
      }
      return `<span class="mm-m-rm">${esc(cmd)}</span>`;
    }
    return '';
  }

  function parseUnit() {
    const isBig = peek()?.type === 'cmd' && Boolean(BIG_OPS[peek().val]);
    const bigCmd = isBig ? peek().val : null;
    const base = parseAtom();
    let sub = null;
    let sup = null;

    while (peek() && (peek().type === '_' || peek().type === '^')) {
      const kind = next().type;
      const arg = readArg();
      if (kind === '_') sub = arg;
      else sup = arg;
    }

    if (sub === null && sup === null) return base;

    if (isBig && (displayMode || bigCmd === 'lim' || bigCmd === 'sum' || bigCmd === 'prod')) {
      return `<span class="mm-bigop">${sup !== null ? `<span class="mm-bigop-sup">${sup}</span>` : ''}<span class="mm-bigop-main">${base}</span>${sub !== null ? `<span class="mm-bigop-sub">${sub}</span>` : ''}</span>`;
    }
    if (sub !== null && sup !== null) {
      return `${base}<span class="mm-subsup"><sup class="mm-m-sup">${sup}</sup><sub class="mm-m-sub">${sub}</sub></span>`;
    }
    if (sup !== null) return `${base}<sup class="mm-m-sup">${sup}</sup>`;
    return `${base}<sub class="mm-m-sub">${sub}</sub>`;
  }

  function parseSequence(stopType = null) {
    let out = '';
    while (pos < tokens.length) {
      if (stopType && peek().type === stopType) break;
      if (peek().type === '}') break;
      out += parseUnit();
    }
    return out;
  }

  return parseSequence(null);
}

/**
 * Renders a standalone LaTeX expression (without surrounding $ delimiters).
 */
export function renderLatexExpr(tex = '', displayMode = false) {
  const cleaned = String(tex || '').trim();
  if (!cleaned) return '';
  try {
    const html = parseTokens(tokenizeLatex(cleaned), displayMode);
    return displayMode
      ? `<div class="mm-math-display"><span class="mm-math">${html}</span></div>`
      : `<span class="mm-math">${html}</span>`;
  } catch {
    return `<code class="mm-mono">${esc(cleaned)}</code>`;
  }
}

/**
 * Safely renders prose containing LaTeX math delimiters:
 * - Display math: $$...$$ or \[...\]
 * - Inline math:  $...$ or \(...\)
 * Escapes all non-math text and preserves currency symbols like $50 or ₱50.
 */
export function renderMathHTML(text = '') {
  const src = String(text ?? '');
  if (!src) return '';

  // Fast path if no math markers present
  if (!/[$\\]/.test(src)) return esc(src);

  const out = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    // Escaped literal dollar \$
    if (src[i] === '\\' && src[i + 1] === '$') {
      out.push('$');
      i += 2;
      continue;
    }

    // Display math: $$...$$
    if (src[i] === '$' && src[i + 1] === '$') {
      const end = src.indexOf('$$', i + 2);
      if (end !== -1) {
        out.push(renderLatexExpr(src.slice(i + 2, end), true));
        i = end + 2;
        continue;
      }
    }

    // Display math: \[...\]
    if (src[i] === '\\' && src[i + 1] === '[') {
      const end = src.indexOf('\\]', i + 2);
      if (end !== -1) {
        out.push(renderLatexExpr(src.slice(i + 2, end), true));
        i = end + 2;
        continue;
      }
    }

    // Inline math: \(...\)
    if (src[i] === '\\' && src[i + 1] === '(') {
      const end = src.indexOf('\\)', i + 2);
      if (end !== -1) {
        out.push(renderLatexExpr(src.slice(i + 2, end), false));
        i = end + 2;
        continue;
      }
    }

    // Inline math: $...$ (single line, non-empty, not starting/ending with space)
    if (src[i] === '$' && src[i + 1] && src[i + 1] !== '$' && src[i + 1] !== ' ' && src[i + 1] !== '\n') {
      let end = -1;
      for (let j = i + 1; j < n; j++) {
        if (src[j] === '\n') break;
        if (src[j] === '\\' && j + 1 < n) { j++; continue; }
        if (src[j] === '$') {
          if (src[j - 1] !== ' ') end = j;
          break;
        }
      }
      if (end !== -1) {
        const inner = src.slice(i + 1, end);
        // Guard against plain currency ranges like "$50 to $60"
        const looksCurrencyRange = /^\d[\d,.]*\s+(?:to|and|or|-|–)\s*$/i.test(inner);
        if (!looksCurrencyRange) {
          out.push(renderLatexExpr(inner, false));
          i = end + 1;
          continue;
        }
      }
    }

    // Accumulate normal character
    out.push(esc(src[i]));
    i++;
  }

  return out.join('');
}

/**
 * Renders a compact clickable LaTeX insert toolbar bound to a target input/textarea selector.
 */
export function renderLatexToolbar(targetId) {
  return `
    <div class="mm-latex-bar" title="Click to insert LaTeX math syntax">
      <span class="mm-muted" style="font-size:12px;font-weight:700;">LaTeX:</span>
      ${LATEX_SNIPPETS.map((s) => `
        <button type="button" class="mm-btn is-sm is-ghost mm-mono" style="padding:2px 6px;font-size:12px;" data-action="insert-latex" data-target="${esc(targetId)}" data-tex="${esc(s.tex)}" title="${esc(s.title)}">${esc(s.label)}</button>
      `).join('')}
    </div>
  `;
}
