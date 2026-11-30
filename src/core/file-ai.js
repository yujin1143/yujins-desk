/* ==========================================================================
   YUJIN's Desk — Student File Upload Extractor & AI Study Integrator
   Supports:
   - Text/Markdown/CSV/JSON/HTML/LaTeX (.txt, .md, .csv, .json, .html, .tex)
   - Word (.docx) & PowerPoint (.pptx) via native browser DecompressionStream
   - PDF (.pdf) text streams (+ base64 pass-through for multimodal AI!)
   - Lecture/board photos (.png, .jpg, .webp) via Vision AI (Gemini/OpenAI)
   Generates Tagged Notes, Flashcards (with LaTeX), and Practice Problems!
   ========================================================================== */

import { todayISO, uid } from './store.js';
import { esc } from './utils.js';

function arrayBufferToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

async function inflateBytes(bytes, format = 'deflate-raw') {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser DecompressionStream not available.');
  }
  const ds = new DecompressionStream(format);
  const writer = ds.writable.getWriter();
  writer.write(bytes);
  writer.close();
  const out = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(out);
}

/**
 * Minimal pure-JS ZIP entry reader (for .docx & .pptx archives).
 */
async function readZipTextEntries(arrayBuffer, filterFn) {
  const u8 = new Uint8Array(arrayBuffer);
  const dv = new DataView(arrayBuffer);
  const dec = new TextDecoder('utf-8', { fatal: false });

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) return [];

  const totalEntries = dv.getUint16(eocd + 10, true);
  let offset = dv.getUint32(eocd + 16, true);
  const results = [];

  for (let idx = 0; idx < totalEntries && offset + 46 <= u8.length; idx++) {
    if (dv.getUint32(offset, true) !== 0x02014b50) break;
    const method = dv.getUint16(offset + 10, true);
    const compSize = dv.getUint32(offset + 20, true);
    const nameLen = dv.getUint16(offset + 28, true);
    const extraLen = dv.getUint16(offset + 30, true);
    const commentLen = dv.getUint16(offset + 32, true);
    const localHeaderOff = dv.getUint32(offset + 42, true);
    const name = dec.decode(u8.subarray(offset + 46, offset + 46 + nameLen));
    offset += 46 + nameLen + extraLen + commentLen;

    if (!filterFn(name)) continue;
    if (localHeaderOff + 30 > u8.length || dv.getUint32(localHeaderOff, true) !== 0x04034b50) continue;

    const lNameLen = dv.getUint16(localHeaderOff + 26, true);
    const lExtraLen = dv.getUint16(localHeaderOff + 28, true);
    const dataStart = localHeaderOff + 30 + lNameLen + lExtraLen;
    const raw = u8.subarray(dataStart, dataStart + compSize);

    try {
      let plain;
      if (method === 0) plain = raw;
      else if (method === 8) plain = await inflateBytes(raw, 'deflate-raw');
      else continue;
      results.push({ name, text: dec.decode(plain) });
    } catch {
      // Skip unreadable entry
    }
  }
  return results;
}

function xmlParagraphsToText(xml) {
  return String(xml || '')
    .replace(/<\/w:p>|<\/a:p>|<w:br\s*\/?>|<a:br\s*\/?>/gi, '\n')
    .replace(/<\/w:tc>|<\/a:tc>/gi, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function unescapePdfString(s) {
  return s
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\n')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function extractPdfOperatorsText(contentStr) {
  const chunks = [];
  const btBlocks = contentStr.match(/BT[\s\S]*?ET/g) || [contentStr];
  for (const blk of btBlocks) {
    // Match TJ arrays [(...) -10 (...)] TJ and single (...) Tj
    const tjArrRe = /\[([\s\S]*?)\]\s*TJ/g;
    let m;
    while ((m = tjArrRe.exec(blk)) !== null) {
      const parts = [];
      const strRe = /\((?:\\.|[^\\)])*\)/g;
      let sm;
      while ((sm = strRe.exec(m[1])) !== null) {
        parts.push(unescapePdfString(sm[0].slice(1, -1)));
      }
      if (parts.length) chunks.push(parts.join(''));
    }
    const tjSingleRe = /\((?:\\.|[^\\)])*\)\s*Tj/g;
    while ((m = tjSingleRe.exec(blk)) !== null) {
      const inner = m[0].replace(/\)\s*Tj$/, '').slice(1);
      chunks.push(unescapePdfString(inner));
    }
  }
  return chunks.join('\n').replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u024F]/g, '').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Pure-JS PDF text extractor (supports uncompressed and FlateDecode streams).
 */
export async function extractPdfText(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const latin = new TextDecoder('latin1').decode(bytes);
  const parts = [];

  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let m;
  while ((m = streamRe.exec(latin)) !== null) {
    const headerSlice = latin.slice(Math.max(0, m.index - 220), m.index);
    const startIdx = m.index + m[0].indexOf('\n') + 1;
    const endIdx = m.index + m[0].lastIndexOf('endstream');
    let rawSlice = bytes.subarray(startIdx, endIdx);
    // Trim trailing CR/LF before endstream
    while (rawSlice.length > 0 && (rawSlice[rawSlice.length - 1] === 10 || rawSlice[rawSlice.length - 1] === 13)) {
      rawSlice = rawSlice.subarray(0, rawSlice.length - 1);
    }

    let decodedStr = '';
    if (/\/FlateDecode\b/.test(headerSlice)) {
      try {
        const inflated = await inflateBytes(rawSlice, 'deflate');
        decodedStr = new TextDecoder('latin1').decode(inflated);
      } catch {
        continue;
      }
    } else if (!/\/DCTDecode|\/JPXDecode|\/Image\b/.test(headerSlice)) {
      decodedStr = new TextDecoder('latin1').decode(rawSlice);
    }

    if (decodedStr && /T[jJ]\b/.test(decodedStr)) {
      const txt = extractPdfOperatorsText(decodedStr);
      if (txt.length > 2) parts.push(txt);
    }
  }

  // Fallback scan on raw PDF text
  if (!parts.length && /T[jJ]\b/.test(latin)) {
    const fallback = extractPdfOperatorsText(latin);
    if (fallback) parts.push(fallback);
  }
  return parts.join('\n\n').trim();
}

/**
 * Extracts text (and optional base64 for multimodal AI) from any uploaded study file.
 */
export async function extractStudyFile(file) {
  const name = file?.name || 'uploaded-study-file.txt';
  const ext = (name.split('.').pop() || '').toLowerCase();
  const mime = file?.type || '';
  const size = file?.size || 0;

  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    const buf = await file.arrayBuffer();
    const imgMime = mime || (ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg');
    return {
      name,
      ext,
      kind: 'image',
      mime: imgMime,
      size,
      text: '',
      base64: arrayBufferToBase64(buf),
    };
  }

  if (ext === 'docx') {
    const buf = await file.arrayBuffer();
    const entries = await readZipTextEntries(buf, (n) => /^word\/(document|footnotes)\.xml$/i.test(n));
    const text = entries.map((e) => xmlParagraphsToText(e.text)).filter(Boolean).join('\n\n');
    return { name, ext, kind: 'docx', mime, size, text, base64: '' };
  }

  if (ext === 'pptx') {
    const buf = await file.arrayBuffer();
    const entries = await readZipTextEntries(buf, (n) => /^ppt\/slides\/slide\d+\.xml$/i.test(n));
    entries.sort((a, b) => {
      const na = Number(a.name.match(/slide(\d+)/)?.[1] || 0);
      const nb = Number(b.name.match(/slide(\d+)/)?.[1] || 0);
      return na - nb;
    });
    const text = entries
      .map((e, i) => `Slide ${i + 1}:\n${xmlParagraphsToText(e.text)}`)
      .filter(Boolean)
      .join('\n\n');
    return { name, ext, kind: 'pptx', mime, size, text, base64: '' };
  }

  if (ext === 'pdf' || mime === 'application/pdf') {
    const buf = await file.arrayBuffer();
    const text = await extractPdfText(buf);
    // Keep base64 (under 8MB) so Gemini can read scanned PDFs natively when configured!
    const base64 = buf.byteLength <= 8 * 1024 * 1024 ? arrayBufferToBase64(buf) : '';
    return { name, ext: 'pdf', kind: 'pdf', mime: 'application/pdf', size, text, base64 };
  }

  const rawText = await file.text();
  if (ext === 'html' || ext === 'htm') {
    const cleaned = rawText
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, '')
      .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    return { name, ext, kind: 'html', mime, size, text: cleaned, base64: '' };
  }

  return { name, ext: ext || 'txt', kind: ext === 'csv' || ext === 'tsv' ? 'csv' : 'text', mime, size, text: rawText.trim(), base64: '' };
}

/**
 * Lightly wraps bare math expressions in inline LaTeX ($...$) if not already formatted.
 */
function autoLatexify(str = '') {
  const s = String(str || '').trim();
  if (!s || /\$|\\\(|\\\[/.test(s)) return s;
  // Convert pure formula lines like "d/dx [x^n] = n*x^(n-1)" or "a^2 + b^2 = c^2"
  if (/^[^a-z]*[a-zA-Z0-9_()\[\]\s+\-*/^=.,]+$/.test(s) && /[=^]/.test(s) && s.length < 95) {
    const tex = s
      .replace(/\bd\/dx\b/g, '\\frac{d}{dx}')
      .replace(/\*/g, ' \\cdot ')
      .replace(/\^(\([^)]+\))/g, (_, g) => `^{${g.slice(1, -1)}}`)
      .replace(/\^([a-zA-Z0-9-]+)/g, '^{$1}');
    return `$${tex}$`;
  }
  return s;
}

function inferTagsFromContent(title, text) {
  const combined = `${title} ${text.slice(0, 1500)}`.toLowerCase();
  const tags = new Set(['uploaded']);
  const rules = [
    ['math', /\b(derivative|integral|calculus|limit|matrix|algebra|equation|quadratic|theorem|sin|cos|tan|polynomial)\b/],
    ['formula', /=|\bformula|equation|law of|rule\b|\\frac|\\int|\\sum/],
    ['econ', /\b(elasticity|demand|supply|gdp|inflation|marginal|utility|microecon|macroecon)\b/],
    ['cs', /\b(algorithm|big-o|binary search|linked list|tree|graph|sql|python|javascript|complexity|recursion)\b/],
    ['physics', /\b(velocity|acceleration|newton|force|kinematics|momentum|voltage|ohm|joule|thermodynamics)\b/],
    ['chem', /\b(molarity|stoichiometry|molecule|electron|enthalpy|acid|base|pH|covalent)\b/],
    ['exam', /\b(reviewer|midterm|final|quiz|exam|practice)\b/],
  ];
  for (const [tag, re] of rules) {
    if (re.test(combined)) tags.add(tag);
  }
  return [...tags].slice(0, 5);
}

/**
 * Built-in Offline AI Study Integrator: converts extracted file text into
 * a clean Tagged Note, LaTeX Flashcards, and LaTeX Practice Problems!
 */
export function integrateStudyTextOffline(extracted, { targetDeck = '', makeNote = true, makeCards = true, makeProblems = true } = {}) {
  const baseTitle = (extracted.name || 'Uploaded File').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Uploaded Study File';
  const deck = (targetDeck || baseTitle.split(/[:–-]/)[0] || 'UPLOAD').trim().toUpperCase().slice(0, 16);
  const rawText = String(extracted.text || '').replace(/\r/g, '').trim();

  if (!rawText) {
    return {
      mode: 'offline',
      warning: extracted.kind === 'image'
        ? 'Image uploaded! Connect a free Gemini or OpenAI API key in AI Lab to transcribe photos & handwritten equations automatically.'
        : 'No selectable text was found in this file (it may be a scanned image PDF). Connect Gemini API in AI Lab for OCR/Vision integration, or upload a .txt / .md / .docx / .pptx / text .pdf file.',
      note: null,
      flashcards: [],
      problems: [],
    };
  }

  const lines = rawText.split('\n').map((l) => l.trim()).filter(Boolean);
  const tags = inferTagsFromContent(baseTitle, rawText);
  const flashcards = [];
  const problems = [];

  // 1. Parse Q:/A: blocks
  for (let i = 0; i < lines.length; i++) {
    const qm = lines[i].match(/^(?:Q|Question)\s*\d*\s*[:.)-]\s*(.+)$/i);
    if (qm && i + 1 < lines.length) {
      const am = lines[i + 1].match(/^(?:A|Answer|Sol|Solution)\s*[:.)-]\s*(.+)$/i);
      if (am) {
        const qText = qm[1].trim();
        const aText = autoLatexify(am[1].trim());
        if (/\b(find|solve|compute|calculate|evaluate|derive|integrate|differentiate|determine)\b|\d+\s*[+\-*/^=]/i.test(qText)) {
          problems.push({ topic: `${deck} · File Drill`, question: qText, hint: `Use the key concepts from "${baseTitle}".`, solution: aText, timeMins: 5 });
        } else {
          flashcards.push({ deck, front: qText, back: aText });
        }
        i++;
      }
    }
  }

  // 2. Parse CSV / TSV 2-column flashcards or lines
  if (extracted.kind === 'csv') {
    for (const line of lines) {
      if (/^(front|term|question)\s*[,\t|]/i.test(line)) continue;
      const parts = line.includes('\t') ? line.split('\t') : line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
      if (parts.length >= 2) {
        const front = parts[0].replace(/^"|"$/g, '').trim();
        const back = autoLatexify(parts.slice(1).join(', ').replace(/^"|"$/g, '').trim());
        if (front.length >= 2 && back.length >= 2) flashcards.push({ deck, front, back });
      }
    }
  }

  // 3. Parse standard lecture notes: Term: Definition, Formula = RHS, Problem prompts
  for (let i = 0; i < lines.length; i++) {
    const clean = lines[i].replace(/^[-*•\d.)\s]+/, '').trim();
    if (clean.length < 6) continue;
    if (/^(slide\s*\d+|page\s*\d+|chapter\s*\d+|table of contents|references?|extra resource)\s*:?$/i.test(clean)) continue;

    // Detect explicit math/computation problem prompts
    if (/^(?:problem\s*\d*\s*[:.-]\s*)?(?:find|solve|compute|calculate|evaluate|differentiate|integrate|prove|determine)\b/i.test(clean)) {
      let hint = '';
      let solution = '';
      for (let k = 1; k <= 3 && i + k < lines.length; k++) {
        const nxt = lines[i + k];
        const hm = nxt.match(/^hint\s*[:.-]\s*(.+)$/i);
        const sm = nxt.match(/^(?:ans|answer|sol|solution)\s*[:.-]\s*(.+)$/i);
        if (hm) hint = hm[1].trim();
        if (sm) solution = autoLatexify(sm[1].trim());
      }
      problems.push({
        topic: `${deck} · Practice`,
        question: clean.replace(/^problem\s*\d*\s*[:.-]\s*/i, '').trim(),
        hint: hint || `Break down the known values and apply the main ${deck} formula.`,
        solution: solution || `Work through step-by-step using your "${baseTitle}" notes.`,
        timeMins: 5,
      });
      continue;
    }

    // Pattern A: "Term: Definition / Formula"
    const colonIdx = clean.indexOf(':');
    if (colonIdx > 2 && colonIdx < 70) {
      const front = clean.slice(0, colonIdx).trim();
      const back = autoLatexify(clean.slice(colonIdx + 1).trim());
      if (back.length >= 3 && !/^https?$/i.test(front)) {
        flashcards.push({ deck, front, back });
        if (/\$|\\frac|\\int|\\sum|[=^]|derivative|integral|elasticity|velocity|molarity/i.test(back)) {
          problems.push({
            topic: `${deck} · Formula Drill`,
            question: `State and apply **${front}** on a concrete numeric example.`,
            hint: `Recall the exact expression for ${front}.`,
            solution: `${front}:\n${back}`,
            timeMins: 4,
          });
        }
        continue;
      }
    }

    // Pattern B: "Term — explanation"
    const dashM = clean.match(/^([^—–]{3,60})\s+[—–]\s+(.{4,})$/);
    if (dashM) {
      flashcards.push({ deck, front: dashM[1].trim(), back: autoLatexify(dashM[2].trim()) });
      continue;
    }

    // Pattern C: "LHS = RHS" equation line
    const eqIdx = clean.indexOf('=');
    if (eqIdx > 1 && eqIdx < 48 && !clean.startsWith('http')) {
      const lhs = clean.slice(0, eqIdx).trim();
      const rhs = clean.slice(eqIdx + 1).trim();
      if (rhs.length >= 2) {
        const latexEq = autoLatexify(clean);
        flashcards.push({ deck, front: `Formula for ${lhs}`, back: latexEq });
        problems.push({
          topic: `${deck} · Equation Drill`,
          question: `Write the formula for ${lhs} and plug in sample values to compute a result.`,
          hint: `Check the relationship between ${lhs} and each variable on the right-hand side.`,
          solution: `Formula: ${latexEq}`,
          timeMins: 4,
        });
      }
    }
  }

  // Deduplicate & cap cleanly so one giant PDF doesn't flood the desk
  const dedupCards = [];
  const seenF = new Set();
  for (const c of flashcards) {
    const key = c.front.toLowerCase();
    if (!seenF.has(key)) { seenF.add(key); dedupCards.push(c); }
    if (dedupCards.length >= 16) break;
  }

  const dedupProbs = [];
  const seenQ = new Set();
  for (const p of problems) {
    const key = p.question.toLowerCase();
    if (!seenQ.has(key)) { seenQ.add(key); dedupProbs.push(p); }
    if (dedupProbs.length >= 10) break;
  }

  // Fallback card if file was prose paragraphs without colons/equals
  if (makeCards && dedupCards.length === 0 && lines.length > 0) {
    dedupCards.push({
      deck,
      front: `Summarize the core ideas from "${baseTitle}"`,
      back: lines.slice(0, 4).join('\n'),
    });
  }

  // Build concise structured note (preserving up to 6,000 chars)
  const noteBody = rawText.length > 6000
    ? `${rawText.slice(0, 6000)}\n\n... [trimmed from ${rawText.length.toLocaleString()} chars]`
    : rawText;

  return {
    mode: 'offline',
    warning: '',
    note: makeNote ? { title: baseTitle, tags, body: noteBody } : null,
    flashcards: makeCards ? dedupCards : [],
    problems: makeProblems ? dedupProbs : [],
  };
}

function parseJsonFromAiText(raw) {
  const cleaned = String(raw || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('AI response was not valid JSON.');
  }
}

/**
 * Integrates an uploaded study file using the user's configured AI provider
 * (Gemini / OpenAI / Ollama) when available, or seamlessly runs the built-in
 * offline study integrator when in Local mode!
 */
export async function integrateStudyFile(state, extracted, options = {}) {
  const { targetDeck = '', makeNote = true, makeCards = true, makeProblems = true, extraFocus = '' } = options;
  const { aiProvider, aiApiKey, aiModel, aiEndpoint } = state.settings || {};

  // Use built-in offline integrator when Local mode (or missing API key for cloud providers)
  const canUseRealAi =
    (aiProvider === 'gemini' && Boolean(aiApiKey)) ||
    (aiProvider === 'openai' && Boolean(aiApiKey)) ||
    aiProvider === 'ollama';

  if (!canUseRealAi) {
    return integrateStudyTextOffline(extracted, options);
  }

  const baseTitle = (extracted.name || 'Study Upload').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const deckHint = (targetDeck || baseTitle.slice(0, 16)).toUpperCase();
  const trimmedText = String(extracted.text || '').slice(0, 14000);

  const instruction = `You are a sharp college study coach helping a student turn an uploaded lecture/reviewer file into active-recall study materials.
File name: "${extracted.name}"
Target deck/subject: "${deckHint}"
${extraFocus ? `Student focus instruction: "${extraFocus}"` : ''}

Return ONLY valid JSON (no markdown commentary outside the JSON) matching this exact schema:
{
  "note": ${makeNote ? '{"title": "string", "tags": ["tag1", "tag2"], "body": "concise bullet-point cheat sheet using LaTeX $...$ or $$...$$ for all math equations"}' : 'null'},
  "flashcards": ${makeCards ? `[{"deck": "${deckHint}", "front": "definition or formula prompt (use $...$ for math)", "back": "clear concise answer with LaTeX $...$ for formulas"}] (5 to 10 high-yield cards)` : '[]'},
  "problems": ${makeProblems ? `[{"topic": "${deckHint} · Topic", "question": "computation/application problem using LaTeX $...$ or $$...$$", "hint": "short helpful hint", "solution": "step-by-step worked solution using LaTeX $...$ / $$...$$", "timeMins": 5}] (3 to 6 drills)` : '[]'}
}

IMPORTANT:
- Wrap ALL mathematical formulas, fractions, powers, derivatives, integrals, and variables in LaTeX ($...$ inline or $$...$$ display).
- Escape backslashes properly for valid JSON (e.g. "\\\\frac{d}{dx}").
- Keep everything grounded in the uploaded content.`;

  let rawReply = '';

  if (aiProvider === 'gemini') {
    const model = aiModel || 'gemini-2.0-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(aiApiKey)}`;
    const parts = [{ text: trimmedText ? `${instruction}\n\n--- UPLOADED CONTENT ---\n${trimmedText}` : instruction }];
    if (extracted.base64 && (extracted.kind === 'image' || (extracted.kind === 'pdf' && trimmedText.length < 120))) {
      parts.push({ inlineData: { mimeType: extracted.mime || 'application/pdf', data: extracted.base64 } });
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) throw new Error(`Gemini API HTTP ${res.status}`);
    const data = await res.json();
    rawReply = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  } else if (aiProvider === 'openai') {
    const endpoint = aiEndpoint || 'https://api.openai.com/v1/chat/completions';
    const userContent = extracted.kind === 'image' && extracted.base64
      ? [
          { type: 'text', text: instruction },
          { type: 'image_url', image_url: { url: `data:${extracted.mime};base64,${extracted.base64}` } },
        ]
      : `${instruction}\n\n--- UPLOADED CONTENT ---\n${trimmedText}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aiApiKey}` },
      body: JSON.stringify({
        model: aiModel || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: 'Return strict valid JSON only. Use LaTeX math formatting ($...$ and $$...$$) for all equations.' },
          { role: 'user', content: userContent },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenAI API HTTP ${res.status}`);
    const data = await res.json();
    rawReply = data.choices?.[0]?.message?.content || '';
  } else if (aiProvider === 'ollama') {
    const endpoint = aiEndpoint || 'http://localhost:11434/api/chat';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: aiModel || 'llama3.2',
        stream: false,
        format: 'json',
        messages: [{ role: 'user', content: `${instruction}\n\n--- UPLOADED CONTENT ---\n${trimmedText}` }],
      }),
    });
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
    const data = await res.json();
    rawReply = data.message?.content || '';
  }

  const parsed = parseJsonFromAiText(rawReply);
  return {
    mode: aiProvider,
    warning: '',
    note: makeNote && parsed.note?.body ? {
      title: String(parsed.note.title || baseTitle).trim(),
      tags: Array.isArray(parsed.note.tags) ? parsed.note.tags.map((t) => String(t).replace(/^#/, '').trim()).filter(Boolean) : ['uploaded', 'ai'],
      body: String(parsed.note.body).trim(),
    } : null,
    flashcards: makeCards && Array.isArray(parsed.flashcards) ? parsed.flashcards
      .filter((c) => c && c.front && c.back)
      .map((c) => ({ deck: String(c.deck || deckHint).trim(), front: String(c.front).trim(), back: String(c.back).trim() })) : [],
    problems: makeProblems && Array.isArray(parsed.problems) ? parsed.problems
      .filter((p) => p && p.question && p.solution)
      .map((p) => ({
        topic: String(p.topic || `${deckHint} · AI Drill`).trim(),
        question: String(p.question).trim(),
        hint: String(p.hint || '').trim(),
        solution: String(p.solution).trim(),
        timeMins: Math.max(1, Number(p.timeMins) || 5),
      })) : [],
  };
}

/**
 * Commits generated Note, Flashcards, and Practice Problems directly into app state.
 */
export function applyStudyIntegrationToState(state, result) {
  let addedNote = false;
  let addedCards = 0;
  let addedProblems = 0;

  if (result.note && result.note.body) {
    state.notes.items.unshift({
      id: uid('n'),
      title: result.note.title || 'Uploaded Note',
      tags: result.note.tags?.length ? result.note.tags : ['uploaded'],
      body: result.note.body,
      updatedAt: todayISO(0),
    });
    addedNote = true;
  }

  for (const c of result.flashcards || []) {
    const dup = state.academics.flashcards.some((x) => x.front.toLowerCase() === c.front.toLowerCase());
    if (!dup) {
      state.academics.flashcards.push({
        id: uid('fc'),
        deck: c.deck || 'UPLOAD',
        front: c.front,
        back: c.back,
        nextReview: todayISO(0),
        box: 1,
      });
      addedCards++;
    }
  }

  for (const p of result.problems || []) {
    const dup = state.academics.practiceProblems.some((x) => x.question.toLowerCase() === p.question.toLowerCase());
    if (!dup) {
      state.academics.practiceProblems.push({
        id: uid('pp'),
        topic: p.topic || 'UPLOAD · Drill',
        question: p.question,
        hint: p.hint || '',
        solution: p.solution,
        timeMins: p.timeMins || 5,
        solvedCount: 0,
      });
      addedProblems++;
    }
  }

  return { addedNote, addedCards, addedProblems };
}

/**
 * Shared cozy File-to-AI Study Uploader card used across Notes, Flashcards & Practice, and AI Lab.
 */
export function renderFileStudyUploader(state, ui, { compact = false, defaultNote = true, defaultCards = true, defaultProblems = true } = {}) {
  const provider = state.settings?.aiProvider || 'local';
  const hasRealKey = (provider === 'gemini' || provider === 'openai') ? Boolean(state.settings?.aiApiKey) : provider === 'ollama';
  const modeLabel = hasRealKey ? `AI Mode: ${provider.toUpperCase()}` : 'Offline Smart Parser (Plug in Gemini/OpenAI in AI Lab for deeper AI + Photo OCR)';
  const busy = !!ui.fileUploadBusy;
  const status = ui.fileUploadStatus || '';

  return `
    <section class="mm-card" style="background:var(--sky-tint);border-color:var(--sky);">
      <div class="mm-card-head" style="margin-bottom:8px;">
        <div>
          <h2 class="mm-card-title">Upload File → AI Notes, Flashcards &amp; Practice Problems</h2>
          <p class="mm-muted" style="margin:2px 0 0;font-size:0.8rem;">Drop lecture handouts, slides, or reviewers (<code>.pdf</code>, <code>.docx</code>, <code>.pptx</code>, <code>.txt</code>, <code>.md</code>, <code>.csv</code>, <code>.tex</code>, or photos with Gemini/OpenAI) — equations auto-format in LaTeX!</p>
        </div>
        <span class="mm-pill is-${hasRealKey ? 'sage' : 'honey'}">${esc(hasRealKey ? provider.toUpperCase() + ' AI' : 'Offline Smart AI')}</span>
      </div>

      <form data-form="upload-study-file" style="display:flex;flex-direction:column;gap:8px;">
        <div class="mm-form-row" style="grid-template-columns:${compact ? '1fr 1fr' : '2fr 1fr 1fr'};">
          <div class="mm-field">
            <label class="mm-label">Choose Study File</label>
            <input class="mm-input" type="file" name="studyFile" accept=".pdf,.docx,.pptx,.txt,.md,.csv,.tsv,.tex,.html,.json,image/png,image/jpeg,image/webp" required />
          </div>
          <div class="mm-field">
            <label class="mm-label">Deck / Subject Label (optional)</label>
            <input class="mm-input" name="deck" placeholder="e.g. MATH 014, ECON 101" />
          </div>
          ${!compact ? `
            <div class="mm-field">
              <label class="mm-label">Focus Hint for AI (optional)</label>
              <input class="mm-input" name="focus" placeholder="e.g. Focus on integration formulas" />
            </div>
          ` : ''}
        </div>

        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
          <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:0.82rem;font-weight:700;">
            <label style="display:flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" name="makeNote" ${defaultNote ? 'checked' : ''} /> Tagged Note</label>
            <label style="display:flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" name="makeCards" ${defaultCards ? 'checked' : ''} /> Flashcards</label>
            <label style="display:flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" name="makeProblems" ${defaultProblems ? 'checked' : ''} /> Practice Problems</label>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button class="mm-btn is-sm is-primary" type="submit" ${busy ? 'disabled' : ''}>${busy ? 'Reading & Integrating...' : 'Upload & Integrate with AI'}</button>
            ${!hasRealKey ? `<button type="button" class="mm-btn is-sm is-ghost" data-nav="ai">Connect Gemini / OpenAI →</button>` : ''}
          </div>
        </div>
        <div class="mm-muted" style="font-size:12px;">${esc(modeLabel)}</div>
      </form>

      ${status ? `
        <div style="margin-top:9px;padding:8px 10px;border-radius:var(--radius-sm);background:var(--bg-paper);border:1.5px solid var(--line-strong);font-size:0.82rem;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center;">
          <span>${esc(status)}</span>
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            <button class="mm-btn is-sm is-ghost" data-nav="notes" data-sub="notes">View Notes</button>
            <button class="mm-btn is-sm is-sage" data-nav="academics" data-sub="study">Open Cards &amp; Drills →</button>
          </div>
        </div>
      ` : ''}
    </section>
  `;
}
