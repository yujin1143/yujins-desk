/* ==========================================================================
   Mingming — Notes & Daily Journal Module
   Supports Tip #12 (Tag notes) and Tip #16 (make a daily journal).
   ========================================================================== */

import { renderFileStudyUploader } from '../core/file-ai.js';
import { renderLatexToolbar, renderMathHTML } from '../core/latex.js';
import { renderNotesStatsTab } from '../core/stats.js';
import { todayISO } from '../core/store.js';
import { esc } from '../core/utils.js';

export function renderNotes(state, ui) {
  const sub = ui.notesSub || 'notes';
  const activeTag = ui.noteTag || '';
  const query = (ui.noteQuery || '').toLowerCase();

  // Gather all unique tags
  const tagCounts = new Map();
  for (const n of state.notes.items) {
    for (const tg of n.tags || []) {
      const clean = tg.toLowerCase();
      tagCounts.set(clean, (tagCounts.get(clean) || 0) + 1);
    }
  }
  const allTags = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]);

  const filtered = state.notes.items.filter((n) => {
    const tagOk = !activeTag || (n.tags || []).map((t) => t.toLowerCase()).includes(activeTag);
    const qOk = !query || n.title.toLowerCase().includes(query) || n.body.toLowerCase().includes(query);
    return tagOk && qOk;
  });

  const editingNote = ui.editingNoteId
    ? state.notes.items.find((n) => n.id === ui.editingNoteId)
    : null;

  const todayEntry = state.notes.journal.find((j) => j.date === todayISO(0));

  return `
    <div class="mm-page-head">
      <div>
        <h1 class="mm-page-title">Notes &amp; Journal</h1>
        <p class="mm-page-sub">Tag lecture cheat sheets (#math, #formula) with LaTeX equations, upload files for AI integration, and clear your head nightly.</p>
      </div>
    </div>

    <div class="mm-subtabs">
      <button class="mm-subtab ${sub === 'notes' ? 'is-active' : ''}" data-subtab="notesSub" data-val="notes">Tagged Notes (${state.notes.items.length})</button>
      <button class="mm-subtab ${sub === 'journal' ? 'is-active' : ''}" data-subtab="notesSub" data-val="journal">Daily Journal (${state.notes.journal.length})</button>
      <button class="mm-subtab ${sub === 'stats' ? 'is-active' : ''}" data-subtab="notesSub" data-val="stats">Stats</button>
    </div>

    ${sub === 'stats' ? renderNotesStatsTab(state) : sub === 'notes' ? `
      ${renderFileStudyUploader(state, ui, { compact: true, defaultNote: true, defaultCards: true, defaultProblems: true })}

      <div class="mm-grid-2" style="align-items:start;">
        <!-- Left: Create / Edit Note -->
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">${editingNote ? 'Edit Note' : 'New Tagged Note'}</h2>
            ${editingNote ? `<button class="mm-btn is-sm is-ghost" data-action="cancel-edit-note">New Note</button>` : ''}
          </div>
          <form data-form="save-note" style="display:flex;flex-direction:column;gap:9px;">
            <input type="hidden" name="id" value="${esc(editingNote?.id || '')}" />
            <div class="mm-field">
              <label class="mm-label">Title</label>
              <input class="mm-input" name="title" placeholder="e.g. ECON 101 Elasticity Notes" value="${esc(editingNote?.title || '')}" required />
            </div>
            <div class="mm-field">
              <label class="mm-label">Tags (comma or space separated — Tip #12)</label>
              <input class="mm-input" name="tags" placeholder="math, formula, exam, resource" value="${esc((editingNote?.tags || []).join(', '))}" />
            </div>
            <div class="mm-field">
              <label class="mm-label">Body (bullet points, formulas in LaTeX <code>$...$</code> / <code>$$...$$</code>, links)</label>
              ${renderLatexToolbar('mm-note-body')}
              <textarea id="mm-note-body" class="mm-textarea" style="min-height:140px;" name="body" placeholder="- Key idea...\n- Formula: $\\frac{d}{dx}[x^n] = nx^{n-1}$\n- Questions to ask prof..." required>${esc(editingNote?.body || '')}</textarea>
            </div>
            <div style="display:flex;gap:8px;">
              <button class="mm-btn is-primary" type="submit">${editingNote ? 'Save Changes' : 'Add Note'}</button>
            </div>
          </form>
        </section>

        <!-- Right: Search, Tags & Saved Notes -->
        <section class="mm-card">
          <div class="mm-card-head" style="margin-bottom:8px;">
            <h2 class="mm-card-title">Notebook</h2>
            <span class="mm-muted">${filtered.length} shown</span>
          </div>

          <input class="mm-input" style="margin-bottom:8px;" placeholder="Search notes..." value="${esc(ui.noteQuery || '')}" data-filter="noteQuery" />

          ${allTags.length ? `
            <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px;">
              <button class="mm-btn is-sm ${!activeTag ? 'is-primary' : 'is-ghost'}" data-action="filter-note-tag" data-tag="">All</button>
              ${allTags.map(([tg, count]) => `
                <button class="mm-btn is-sm ${activeTag === tg ? 'is-primary' : 'is-ghost'}" data-action="filter-note-tag" data-tag="${esc(tg)}">#${esc(tg)} (${count})</button>
              `).join('')}
            </div>
          ` : ''}

          ${filtered.length === 0 ? `<p class="mm-muted">No notes match. Write one on the left!</p>` : `
            <div class="mm-list">
              ${filtered.map((n) => `
                <article class="mm-item" style="flex-direction:column;gap:6px;">
                  <div style="width:100%;display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
                    <div>
                      <div class="mm-item-title">${esc(n.title)}</div>
                      <div class="mm-muted" style="font-size:0.75rem;">Updated ${esc(n.updatedAt || '')}</div>
                    </div>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                      <button class="mm-btn is-sm is-sage" data-action="gen-note-study" data-id="${esc(n.id)}" title="Generate flashcards & practice drills from this note">Make Cards</button>
                      <button class="mm-btn is-sm is-ghost" data-action="edit-note" data-id="${esc(n.id)}">Edit</button>
                      <button class="mm-btn is-sm is-ghost" data-action="delete-note" data-id="${esc(n.id)}" title="Delete">✕</button>
                    </div>
                  </div>
                  <div style="font-size:0.86rem;white-space:pre-wrap;color:var(--ink);line-height:1.55;">${renderMathHTML(n.body)}</div>
                  <div class="mm-item-meta">
                    ${(n.tags || []).map((t) => `<button class="mm-tag" style="border:none;cursor:pointer;" data-action="filter-note-tag" data-tag="${esc(t.toLowerCase())}">#${esc(t)}</button>`).join('')}
                  </div>
                </article>
              `).join('')}
            </div>
          `}
        </section>
      </div>
    ` : `
      <!-- Daily Journal Tab (Tip #16) -->
      <div class="mm-grid-2" style="align-items:start;">
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Today's Journal · ${esc(todayISO(0))}</h2>
          </div>
          <form data-form="save-journal" style="display:flex;flex-direction:column;gap:9px;">
            <div class="mm-field">
              <label class="mm-label">Mood snapshot</label>
              <select class="mm-select" name="mood">
                ${['energized', 'calm', 'okay', 'tired', 'overwhelmed'].map((m) => `<option value="${m}" ${(todayEntry?.mood || 'okay') === m ? 'selected' : ''}>${m}</option>`).join('')}
              </select>
            </div>
            <div class="mm-field">
              <label class="mm-label">What actually got done today?</label>
              <textarea class="mm-textarea" style="min-height:68px;" name="done" placeholder="Even small wins count...">${esc(todayEntry?.done || '')}</textarea>
            </div>
            <div class="mm-field">
              <label class="mm-label">What's on my mind right now?</label>
              <textarea class="mm-textarea" style="min-height:68px;" name="mind" placeholder="Unfiltered thoughts...">${esc(todayEntry?.mind || '')}</textarea>
            </div>
            <div class="mm-field">
              <label class="mm-label">One thing to make tomorrow easier</label>
              <input class="mm-input" name="tomorrow" placeholder="e.g. Pack bag tonight, do 2 calc problems first" value="${esc(todayEntry?.tomorrow || '')}" />
            </div>
            <button class="mm-btn is-primary" type="submit">Save Today's Page (+10 XP)</button>
          </form>
        </section>

        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Past Pages</h2>
          </div>
          ${state.notes.journal.length === 0 ? `<p class="mm-muted">No entries yet. Three honest lines a day is plenty.</p>` : `
            <div class="mm-list">
              ${[...state.notes.journal].sort((a, b) => b.date.localeCompare(a.date)).map((j) => `
                <article class="mm-item" style="flex-direction:column;gap:5px;">
                  <div style="width:100%;display:flex;justify-content:space-between;align-items:center;">
                    <strong class="mm-mono">${esc(j.date)}</strong>
                    <div style="display:flex;gap:6px;align-items:center;">
                      <span class="mm-tag">${esc(j.mood || 'okay')}</span>
                      <button class="mm-btn is-sm is-ghost" data-action="delete-journal" data-id="${esc(j.id)}">✕</button>
                    </div>
                  </div>
                  ${j.done ? `<div style="font-size:0.84rem;"><strong>Done:</strong> ${esc(j.done)}</div>` : ''}
                  ${j.mind ? `<div style="font-size:0.84rem;"><strong>Mind:</strong> ${esc(j.mind)}</div>` : ''}
                  ${j.tomorrow ? `<div style="font-size:0.84rem;color:var(--sage);"><strong>Tomorrow:</strong> ${esc(j.tomorrow)}</div>` : ''}
                </article>
              `).join('')}
            </div>
          `}
        </section>
      </div>
    `}
  `;
}
