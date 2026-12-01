/* ==========================================================================
   YUJIN's Desk v5 — Notes & Daily Journal (Open Notebook & Reading Nook)
   Features:
     - Tagged study notes with instant search, #tag filtering, and subject link
     - Interactive [ ] / [x] checklists clickable directly on cards
     - Clean LaTeX math formatting ($...$ and $$...$$) for formulas
     - 1-click Markdown (.md) export + cozy 3-line Daily Journal
   ========================================================================== */

import { esc } from '../core/utils.js';
import { renderMathHTML } from '../core/latex.js';
import { pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';
import { todayISO } from '../core/store.js';

function renderNoteBody(note) {
  const lines = String(note.body || '').split('\n');
  return lines.map((line, idx) => {
    const chk = line.match(/^\s*-\s*\[( |x|X)\]\s*(.*)$/);
    if (chk) {
      const checked = chk[1].toLowerCase() === 'x';
      return `
        <label class="yd-note-check">
          <input type="checkbox" class="yd-pix-check" data-action="toggle-note-check" data-id="${esc(note.id)}" data-line="${idx}" ${checked ? 'checked' : ''}/>
          <span class="${checked ? 'yd-strike yd-muted' : ''}">${renderMathHTML(chk[2])}</span>
        </label>
      `;
    }
    return `<div class="yd-note-line">${renderMathHTML(line)}</div>`;
  }).join('');
}

export function renderNotesView(state, snap, ui) {
  const sub = ui.notesSub || 'notes';
  const notes = state.notes?.items || [];
  const journal = state.notes?.journal || [];
  const query = (ui.noteQuery || '').trim().toLowerCase();
  const tagFilter = ui.noteTag || 'all';

  let bodyHtml = '';
  if (sub === 'notes') {
    const allTags = [...new Set(notes.flatMap((n) => n.tags || []))];
    const filtered = notes.filter((n) => {
      if (tagFilter !== 'all' && !(n.tags || []).includes(tagFilter)) return false;
      if (!query) return true;
      return (n.title || '').toLowerCase().includes(query)
        || (n.body || '').toLowerCase().includes(query)
        || (n.tags || []).some((t) => t.toLowerCase().includes(query));
    });

    bodyHtml = `
      <div class="yd-toolbar-row">
        <input class="yd-input" type="search" placeholder="Search notes, formulas, or #tags..." value="${esc(ui.noteQuery || '')}" data-action="note-search" style="max-width:340px;"/>
        <div class="yd-row-gap">
          <button class="yd-btn yd-btn-ghost yd-btn-sm" data-action="export-notes-md">Export .md</button>
          <button class="yd-btn yd-btn-accent yd-btn-sm" data-action="open-add-note">${pixelIcon('plus', 14)} New Note</button>
        </div>
      </div>

      <div class="yd-chip-strip">
        <button class="yd-chip ${tagFilter === 'all' ? 'is-active' : ''}" data-action="note-tag" data-tag="all">All (${notes.length})</button>
        ${allTags.map((tg) => `
          <button class="yd-chip ${tagFilter === tg ? 'is-active' : ''}" data-action="note-tag" data-tag="${esc(tg)}">#${esc(tg)}</button>
        `).join('')}
      </div>

      <div class="yd-notes-grid">
        ${filtered.length === 0 ? `
          <div class="yd-card yd-empty-card">
            <div class="yd-hero-title">No matching notes</div>
            <div class="yd-caption yd-muted">Create a tagged note with formulas ($...$) or checklists (- [ ]).</div>
          </div>
        ` : filtered.map((n) => `
          <article class="yd-card yd-notch yd-note-card">
            <div class="yd-card-head">
              <div>
                <div class="yd-hero-title" style="font-size:16px;">${esc(n.title)}</div>
                <div class="yd-caption yd-muted">${n.subject ? `${esc(n.subject)} · ` : ''}Updated ${esc(n.updatedAt || '')}</div>
              </div>
              <div class="yd-row-gap">
                <button class="yd-link-btn yd-accent-text" data-action="edit-note" data-id="${esc(n.id)}">Edit</button>
                <button class="yd-icon-btn" data-action="delete-note" data-id="${esc(n.id)}" aria-label="Delete note">×</button>
              </div>
            </div>
            <div class="yd-chip-strip" style="margin:6px 0 10px;">
              ${(n.tags || []).map((tg) => `<span class="yd-tag-mini">#${esc(tg)}</span>`).join('')}
            </div>
            <div class="yd-note-body">${renderNoteBody(n)}</div>
          </article>
        `).join('')}
      </div>
    `;
  } else {
    // Cozy 3-line Daily Journal
    bodyHtml = `
      <section class="yd-card yd-notch">
        <div class="yd-label yd-muted" style="margin-bottom:10px;">TODAY'S 3-LINE JOURNAL (${todayISO(0)})</div>
        <form class="yd-form-stack" data-form="add-journal">
          <div class="yd-form-row">
            <input class="yd-input" type="date" name="date" value="${todayISO(0)}"/>
            <select class="yd-select" name="mood">
              <option value="focused">Focused</option>
              <option value="calm">Calm</option>
              <option value="okay">Okay</option>
              <option value="tired">Tired</option>
              <option value="stressed">Overwhelmed</option>
            </select>
          </div>
          <input class="yd-input" type="text" name="done" placeholder="1. What got done today?" required/>
          <input class="yd-input" type="text" name="mind" placeholder="2. What's on my mind?"/>
          <input class="yd-input" type="text" name="tomorrow" placeholder="3. One clear priority for tomorrow"/>
          <button class="yd-btn yd-btn-accent" type="submit">Save Journal Entry</button>
        </form>
      </section>

      <div class="yd-journal-list" style="margin-top:14px;">
        ${journal.map((j) => `
          <article class="yd-card yd-notch">
            <div class="yd-card-head">
              <span class="yd-label yd-accent-text">${esc(j.date)}</span>
              <div class="yd-row-gap">
                <span class="yd-pill yd-pill-muted">${esc(j.mood || 'calm')}</span>
                <button class="yd-icon-btn" data-action="delete-journal" data-id="${esc(j.id)}" aria-label="Delete journal">×</button>
              </div>
            </div>
            <div class="yd-journal-lines">
              <div><strong>Done:</strong> ${esc(j.done || '')}</div>
              ${j.mind ? `<div><strong>Mind:</strong> ${esc(j.mind)}</div>` : ''}
              ${j.tomorrow ? `<div><strong>Next:</strong> ${esc(j.tomorrow)}</div>` : ''}
            </div>
          </article>
        `).join('')}
      </div>
    `;
  }

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div>
          <h1 class="yd-title">Notes & Journal</h1>
          <div class="yd-caption yd-muted">${notes.length} notes · ${journal.length} journal entries · LaTeX math ready</div>
        </div>
      </header>

      ${renderDeskBanner('notes', {
        badgeText: `${notes.length} NOTES · ${journal.length} JOURNAL`,
        metricPct: Math.min(100, notes.length * 18 + 24),
      })}

      <div class="yd-subtabs">
        <button class="yd-subtab ${sub === 'notes' ? 'is-active' : ''}" data-action="notes-sub" data-sub="notes">Tagged Notes (${notes.length})</button>
        <button class="yd-subtab ${sub === 'journal' ? 'is-active' : ''}" data-action="notes-sub" data-sub="journal">Daily Journal (${journal.length})</button>
      </div>

      ${bodyHtml}
    </div>
  `;
}
