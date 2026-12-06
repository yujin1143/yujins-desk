/* ==========================================================================
   YUJIN's Desk v5.1 — Money & Vault (Ledger, Budgets, Holdings Editor & Stats)
   - Fixed Peso Sign (₱) in pixel numerals & typography
   - Finance & Savings Snapshot lives HERE cleanly (moved out of Grades!)
   - Full Edit Holding + Edit Budget Limit controls
   - Live Glass Coin Jar fills dynamically to your real Savings Rate %
   ========================================================================== */

import { esc, fmtMoney } from '../core/utils.js';
import { renderPixelNum, pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';
import { todayISO } from '../core/store.js';

function packHoldingsForRust(holdings) {
  const list = Array.isArray(holdings) && holdings.length ? holdings.slice(0, 4) : [{ value: 1 }];
  const maxVal = Math.max(1, ...list.map((h) => Number(h.value || 0)));
  const vals = [];
  for (let i = 0; i < 4; i++) {
    const h = list[Math.min(i, list.length - 1)];
    const pct = Math.round((Number(h?.value || 0) / maxVal) * 80 + 15);
    vals.push(Math.max(15, Math.min(95, pct)));
  }
  return (((vals[0] & 0xFF) << 24) | ((vals[1] & 0xFF) << 16) | ((vals[2] & 0xFF) << 8) | (vals[3] & 0xFF)) >>> 0;
}

export function renderFinanceView(state, snap, ui) {
  const fin = snap?.finance || {};
  const sub = ui.finSub || 'cashflow';
  const cur = state.settings?.currency || '₱';
  const txs = state.finance?.transactions || [];
  const budgets = Array.isArray(fin.budgets) ? fin.budgets : [];
  const holdings = Array.isArray(fin.holdings) ? fin.holdings : [];
  const allocation = Array.isArray(fin.allocation) ? fin.allocation : [];
  const savRate = Math.max(0, Math.min(100, Math.round(fin.savingsRate || 0)));
  const pnlSign = (fin.portfolioPnl || 0) >= 0 ? '+' : '';

  const presets = Array.isArray(state.finance?.quickPresets) ? state.finance.quickPresets : [];
  const waitlist = Array.isArray(state.finance?.waitlist) ? state.finance.waitlist : [];
  const waitingItems = waitlist.filter((w) => w.status === 'waiting');
  const skippedTotal = waitlist
    .filter((w) => w.status === 'skipped')
    .reduce((sum, w) => sum + Number(w.price || 0), 0);

  let bodyHtml = '';
  if (sub === 'cashflow') {
    bodyHtml = `
      <section class="yd-card yd-notch" style="margin-bottom:14px;">
        <div class="yd-card-head" style="margin-bottom:8px;">
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">1-TAP QUICK EXPENSES</div>
            <div class="yd-caption yd-muted">Tap once to log daily essentials instantly — no typing needed.</div>
          </div>
          <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="open-add-preset">${pixelIcon('plus', 12)} Preset</button>
        </div>
        <div class="yd-preset-strip">
          ${presets.length === 0 ? `<div class="yd-caption yd-muted">Add quick buttons like Jeep ₱35 or Lunch ₱95.</div>` : presets.map((p) => `
            <div class="yd-preset-chip">
              <button type="button" class="yd-preset-tap yd-money" data-action="tap-expense-preset" data-id="${esc(p.id)}" title="Tap to log ${esc(p.label)} (${esc(fmtMoney(p.amount, cur))})">
                <span>${esc(p.label)}</span>
                <strong class="yd-accent-text">${esc(fmtMoney(p.amount, cur))}</strong>
              </button>
              <button type="button" class="yd-preset-del" data-action="delete-preset" data-id="${esc(p.id)}" aria-label="Remove preset">×</button>
            </div>
          `).join('')}
        </div>
      </section>

      <div class="yd-fin-grid">
        <section class="yd-card yd-notch">
          <div class="yd-label yd-muted" style="margin-bottom:10px;">QUICK LOG ENTRY</div>
          <form class="yd-form-stack" data-form="add-tx">
            <div class="yd-form-row">
              <select class="yd-select" name="type">
                <option value="expense">Expense (-)</option>
                <option value="income">Income (+)</option>
              </select>
              <input class="yd-input" type="number" step="1" min="1" name="amount" placeholder="Amount (${esc(cur)})" required/>
            </div>
            <div class="yd-form-row">
              <select class="yd-select" name="category">
                ${['Food', 'Commute', 'School', 'Org', 'Personal', 'Allowance', 'Freelance', 'Scholarship', 'Other'].map((c) => `<option value="${c}">${c}</option>`).join('')}
              </select>
              <input class="yd-input" type="date" name="date" value="${todayISO(0)}"/>
            </div>
            <input class="yd-input" type="text" name="note" placeholder="Short note (e.g. Campus lunch, Beep load)"/>
            <button class="yd-btn yd-btn-accent" type="submit">${pixelIcon('plus', 14)} Record Entry</button>
          </form>
        </section>

        <section class="yd-card yd-notch">
          <div class="yd-card-head" style="margin-bottom:10px;">
            <span class="yd-label yd-muted">MONTHLY BUDGET METERS</span>
            <span class="yd-caption yd-muted">Tap limit to edit</span>
          </div>
          <div class="yd-budget-list">
            ${budgets.map((b) => `
              <div class="yd-budget-row">
                <div class="yd-card-head" style="margin-bottom:4px;">
                  <span class="yd-caption" style="font-weight:700;">${esc(b.category)}</span>
                  <button type="button" class="yd-link-btn yd-caption yd-money" data-action="edit-budget" data-cat="${esc(b.category)}" data-limit="${esc(b.limit)}" title="Edit monthly budget limit">
                    ${esc(fmtMoney(b.spent, cur))} / ${esc(fmtMoney(b.limit, cur))} ${pixelIcon('edit', 12)}
                  </button>
                </div>
                <div class="yd-progress-track">
                  <div class="yd-progress-fill is-${esc(b.tone)}" style="width:${Math.min(100, Number(b.pct || 0))}%"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>

      <!-- 48-Hour Impulse Pause Waitlist -->
      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-card-head" style="margin-bottom:10px;">
          <div class="yd-grow">
            <div class="yd-label yd-accent-text">48-HOUR IMPULSE PAUSE WAITLIST</div>
            <div class="yd-caption yd-muted">Park non-essential wants for 48 hours before buying — keep the money if the urge fades!</div>
          </div>
          ${skippedTotal > 0 ? `<span class="yd-pill yd-pill-good yd-money">Saved ${esc(fmtMoney(skippedTotal, cur))}</span>` : ''}
        </div>
        <form class="yd-waitlist-form" data-form="add-waitlist">
          <input class="yd-input yd-input-sm" type="text" name="item" placeholder="Want to pause (e.g. Keyboard, Milk tea tumbler)" required/>
          <input class="yd-input yd-input-sm" type="number" step="1" min="1" name="price" placeholder="Price (${esc(cur)})" required/>
          <input class="yd-input yd-input-sm" type="text" name="note" placeholder="Optional note (why I want it)"/>
          <button type="submit" class="yd-btn yd-btn-ghost yd-btn-sm">Pause 48h</button>
        </form>
        <div class="yd-tx-list" style="margin-top:10px;">
          ${waitingItems.length === 0 ? `
            <div class="yd-caption yd-muted">No impulses waiting right now. Clean wallet discipline!</div>
          ` : waitingItems.map((w) => {
            const elapsedHrs = Math.max(0, (Date.now() - Number(w.addedAt || Date.now())) / 3600000);
            const leftHrs = Math.max(0, Math.ceil(48 - elapsedHrs));
            const ready = leftHrs === 0;
            return `
              <div class="yd-tx-row yd-wrap">
                <div class="yd-grow">
                  <div class="yd-due-title">${esc(w.item)} <span class="yd-money yd-accent-text">· ${esc(fmtMoney(w.price, cur))}</span></div>
                  <div class="yd-caption yd-muted">
                    ${ready ? '<strong class="yd-good">48h cooled off — ready to decide ✓</strong>' : `Cooling off · ${leftHrs}h remaining`}${w.note ? ` · ${esc(w.note)}` : ''}
                  </div>
                </div>
                <div class="yd-row-gap yd-wrap">
                  <button type="button" class="yd-btn yd-btn-accent yd-btn-xs" data-action="waitlist-skip" data-id="${esc(w.id)}">Skipped! Save</button>
                  <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="waitlist-buy" data-id="${esc(w.id)}">Buy &amp; Log</button>
                  <button type="button" class="yd-icon-btn yd-icon-btn-sm" data-action="waitlist-del" data-id="${esc(w.id)}" aria-label="Remove item">×</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-card-head">
          <span class="yd-label yd-muted">RECENT LEDGER (${txs.length})</span>
        </div>
        <div class="yd-tx-list" style="margin-top:10px;">
          ${txs.slice(0, 20).map((tx) => `
            <div class="yd-tx-row">
              <div class="yd-grow">
                <div class="yd-due-title">${esc(tx.note || tx.category)}</div>
                <div class="yd-caption yd-muted">${esc(tx.category)} · ${esc(tx.date || '')}</div>
              </div>
              <div class="yd-row-gap">
                <span class="yd-money ${tx.type === 'income' ? 'yd-good' : 'yd-bad'}" style="font-weight:700;">
                  ${tx.type === 'income' ? '+' : '-'}${esc(fmtMoney(tx.amount, cur))}
                </span>
                <button type="button" class="yd-icon-btn" data-action="delete-tx" data-id="${esc(tx.id)}" aria-label="Delete transaction">×</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  } else {
    bodyHtml = `
      <div class="yd-fin-grid">
        <section class="yd-card yd-notch">
          <div class="yd-label yd-muted">PORTFOLIO SUMMARY</div>
          <div class="yd-overall-num yd-money" style="margin-top:6px;">${esc(fmtMoney(fin.portfolioValue || 0, cur))}</div>
          <div class="yd-caption yd-money ${(fin.portfolioPnl || 0) >= 0 ? 'yd-good' : 'yd-bad'}" style="font-weight:700;">
            ${pnlSign}${esc(fmtMoney(fin.portfolioPnl || 0, cur))} (${pnlSign}${fin.portfolioPnlPct || 0}%) vs cost ${esc(fmtMoney(fin.portfolioCost || 0, cur))}
          </div>
          <div class="yd-dist-list" style="margin-top:14px;">
            ${allocation.map((a) => `
              <div class="yd-dist-row">
                <span class="yd-caption">${esc(a.type)}</span>
                <div class="yd-dist-track"><div class="yd-dist-fill is-accent" style="width:${a.pct}%"></div></div>
                <span class="yd-caption yd-mono">${a.pct}%</span>
              </div>
            `).join('')}
          </div>
        </section>

        <section class="yd-card yd-notch">
          <div class="yd-label yd-muted" style="margin-bottom:10px;">ADD HOLDING / SAVINGS VAULT</div>
          <form class="yd-form-stack" data-form="add-inv">
            <input class="yd-input" type="text" name="name" placeholder="Name (e.g. Pag-IBIG MP2, SeaBank, ETF)" required/>
            <select class="yd-select" name="type">
              ${['Savings', 'Digital Bank', 'ETF', 'Stocks', 'Crypto', 'Bonds'].map((k) => `<option value="${k}">${k}</option>`).join('')}
            </select>
            <div class="yd-form-row">
              <input class="yd-input" type="number" step="1" min="0" name="cost" placeholder="Cost (${esc(cur)})" required/>
              <input class="yd-input" type="number" step="1" min="0" name="value" placeholder="Current value (${esc(cur)})" required/>
            </div>
            <input class="yd-input" type="text" name="note" placeholder="Optional note (e.g. Dividend rate / goal)"/>
            <button class="yd-btn yd-btn-accent" type="submit">${pixelIcon('plus', 14)} Add to Vault</button>
          </form>
        </section>
      </div>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-card-head" style="margin-bottom:10px;">
          <span class="yd-label yd-muted">HOLDINGS (${holdings.length})</span>
          <span class="yd-caption yd-muted">Tap Edit to update value or cost</span>
        </div>
        <div class="yd-tx-list">
          ${holdings.map((h) => `
            <div class="yd-tx-row">
              <div class="yd-grow">
                <div class="yd-due-title">${esc(h.name)} <span class="yd-tag-mini">${esc(h.type)}</span></div>
                <div class="yd-caption yd-muted yd-money">Cost ${esc(fmtMoney(h.cost, cur))}</div>
              </div>
              <div class="yd-row-gap">
                <div style="text-align:right;">
                  <div class="yd-money" style="font-weight:700;">${esc(fmtMoney(h.value, cur))}</div>
                  <div class="yd-caption ${h.pnl >= 0 ? 'yd-good' : 'yd-bad'}">${h.pnl >= 0 ? '+' : ''}${h.pnlPct}%</div>
                </div>
                <button type="button" class="yd-btn yd-btn-ghost yd-btn-xs" data-action="edit-inv" data-id="${esc(h.id)}">Edit</button>
                <button type="button" class="yd-icon-btn" data-action="delete-inv" data-id="${esc(h.id)}" aria-label="Delete holding">×</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  }

  return `
    <div class="yd-page">
      <header class="yd-page-head">
        <div class="yd-grow">
          <h1 class="yd-title">Money & Vault</h1>
          <div class="yd-caption yd-muted yd-money">Net worth ${esc(fmtMoney(fin.netWorth || 0, cur))} · Coin jar synced to ${savRate}% savings</div>
        </div>
      </header>

      ${renderDeskBanner('finance', {
        badgeText: `SAVINGS ${savRate}%`,
        metricPct: savRate,
        itemCount: txs.length,
        accentCount: (fin.portfolioPnl || 0) >= 0 ? 1 : 0,
        trendPacked: packHoldingsForRust(holdings),
        timeOverride: state.settings?.timeOverride || 'auto',
      })}

      <!-- Finance & Savings Snapshot (Lives cleanly inside Money!) -->
      <section class="yd-card yd-notch yd-hero-card">
        <div class="yd-card-head">
          <div class="yd-label yd-muted">FINANCE &amp; SAVINGS SNAPSHOT</div>
          <span class="yd-caption yd-muted">Monthly Net Cashflow</span>
        </div>
        <div class="yd-accent-text" style="margin:8px 0 14px;">
          ${renderPixelNum(`${cur}${Math.round(fin.netCashflow || 0).toLocaleString()}`, { height: 32 })}
        </div>
        <div class="yd-fin-stat-row">
          <div class="yd-fin-kpi-box"><div class="yd-label yd-muted">INCOME</div><div class="yd-stat-val yd-money yd-good">${esc(fmtMoney(fin.income || 0, cur))}</div></div>
          <div class="yd-fin-kpi-box"><div class="yd-label yd-muted">SPENT</div><div class="yd-stat-val yd-money yd-bad">${esc(fmtMoney(fin.expense || 0, cur))}</div></div>
          <div class="yd-fin-kpi-box"><div class="yd-label yd-muted">SAVINGS RATE</div><div class="yd-stat-val yd-accent-text">${savRate}%</div></div>
          <div class="yd-fin-kpi-box"><div class="yd-label yd-muted">NET WORTH</div><div class="yd-stat-val yd-money">${esc(fmtMoney(fin.netWorth || 0, cur))}</div></div>
        </div>
      </section>

      <div class="yd-subtabs">
        <button type="button" class="yd-subtab ${sub === 'cashflow' ? 'is-active' : ''}" data-action="fin-sub" data-sub="cashflow">Cashflow & Budgets</button>
        <button type="button" class="yd-subtab ${sub === 'invest' ? 'is-active' : ''}" data-action="fin-sub" data-sub="invest">Holdings & Vault (${holdings.length})</button>
      </div>

      ${bodyHtml}
    </div>
  `;
}
