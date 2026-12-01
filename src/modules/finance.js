/* ==========================================================================
   YUJIN's Desk v5 — Finance & Investments (Ledger & Coin Vault Corner)
   All cashflow, savings rate, net worth, and investment P/L computed in Rust!
   The 60fps Pixel Glass Coin Jar visually fills to your live Savings Rate %.
   ========================================================================== */

import { esc, fmtMoney } from '../core/utils.js';
import { renderPixelNum, pixelIcon } from '../core/pixel-art.js';
import { renderDeskBanner } from './desk-banner.js';
import { todayISO } from '../core/store.js';

export function renderFinanceView(state, snap, ui) {
  const fin = snap?.finance || {};
  const sub = ui.finSub || 'cashflow';
  const cur = state.settings?.currency || '₱';
  const txs = state.finance?.transactions || [];
  const budgets = Array.isArray(fin.budgets) ? fin.budgets : [];
  const holdings = Array.isArray(fin.holdings) ? fin.holdings : [];
  const allocation = Array.isArray(fin.allocation) ? fin.allocation : [];
  const savRate = Math.max(0, Math.min(100, Math.round(fin.savingsRate || 0)));

  let bodyHtml = '';
  if (sub === 'cashflow') {
    bodyHtml = `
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
          <div class="yd-label yd-muted" style="margin-bottom:10px;">MONTHLY BUDGET METERS</div>
          <div class="yd-budget-list">
            ${budgets.map((b) => `
              <div class="yd-budget-row">
                <div class="yd-card-head" style="margin-bottom:4px;">
                  <span class="yd-caption" style="font-weight:600;">${esc(b.category)}</span>
                  <span class="yd-caption yd-mono">${esc(fmtMoney(b.spent, cur))} / ${esc(fmtMoney(b.limit, cur))}</span>
                </div>
                <div class="yd-progress-track">
                  <div class="yd-progress-fill is-${esc(b.tone)}" style="width:${Math.min(100, Number(b.pct || 0))}%"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </section>
      </div>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-card-head">
          <span class="yd-label yd-muted">RECENT LEDGER (${txs.length})</span>
        </div>
        <div class="yd-tx-list">
          ${txs.slice(0, 20).map((tx) => `
            <div class="yd-tx-row">
              <div>
                <div class="yd-due-title">${esc(tx.note || tx.category)}</div>
                <div class="yd-caption yd-muted">${esc(tx.category)} · ${esc(tx.date || '')}</div>
              </div>
              <div class="yd-row-gap">
                <span class="yd-mono ${tx.type === 'income' ? 'yd-good' : 'yd-bad'}" style="font-weight:700;">
                  ${tx.type === 'income' ? '+' : '-'}${esc(fmtMoney(tx.amount, cur))}
                </span>
                <button class="yd-icon-btn" data-action="delete-tx" data-id="${esc(tx.id)}" aria-label="Delete transaction">×</button>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;
  } else {
    // Investments & Savings Vault
    const pnlSign = (fin.portfolioPnl || 0) >= 0 ? '+' : '';
    bodyHtml = `
      <div class="yd-fin-grid">
        <section class="yd-card yd-notch">
          <div class="yd-label yd-muted">PORTFOLIO SUMMARY</div>
          <div class="yd-overall-num" style="margin-top:6px;">${esc(fmtMoney(fin.portfolioValue || 0, cur))}</div>
          <div class="yd-caption ${(fin.portfolioPnl || 0) >= 0 ? 'yd-good' : 'yd-bad'}" style="font-weight:700;">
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
            <button class="yd-btn yd-btn-accent" type="submit">${pixelIcon('plus', 14)} Add to Vault</button>
          </form>
        </section>
      </div>

      <section class="yd-card yd-notch" style="margin-top:14px;">
        <div class="yd-label yd-muted" style="margin-bottom:10px;">HOLDINGS (${holdings.length})</div>
        <div class="yd-tx-list">
          ${holdings.map((h) => `
            <div class="yd-tx-row">
              <div>
                <div class="yd-due-title">${esc(h.name)} <span class="yd-tag-mini">${esc(h.type)}</span></div>
                <div class="yd-caption yd-muted">Cost ${esc(fmtMoney(h.cost, cur))}</div>
              </div>
              <div class="yd-row-gap">
                <div style="text-align:right;">
                  <div class="yd-mono" style="font-weight:700;">${esc(fmtMoney(h.value, cur))}</div>
                  <div class="yd-caption ${h.pnl >= 0 ? 'yd-good' : 'yd-bad'}">${h.pnl >= 0 ? '+' : ''}${h.pnlPct}%</div>
                </div>
                <button class="yd-icon-btn" data-action="delete-inv" data-id="${esc(h.id)}" aria-label="Delete holding">×</button>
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
        <div>
          <h1 class="yd-title">Finance & Vault</h1>
          <div class="yd-caption yd-muted">Net worth ${esc(fmtMoney(fin.netWorth || 0, cur))} · Savings jar synced to ${savRate}%</div>
        </div>
      </header>

      ${renderDeskBanner('finance', {
        badgeText: `SAVINGS ${savRate}% · NET ${fmtMoney(fin.netWorth || 0, cur)}`,
        metricPct: savRate,
      })}

      <section class="yd-card yd-notch yd-hero-card">
        <div class="yd-fin-hero-grid">
          <div>
            <div class="yd-label yd-muted">MONTHLY NET CASHFLOW</div>
            <div class="yd-accent-text" style="margin-top:6px;">
              ${renderPixelNum(`${cur}${Math.round(fin.netCashflow || 0).toLocaleString()}`, { height: 34 })}
            </div>
          </div>
          <div class="yd-fin-kpis">
            <div><div class="yd-label yd-muted">INCOME</div><div class="yd-good yd-mono" style="font-weight:700;">${esc(fmtMoney(fin.income || 0, cur))}</div></div>
            <div><div class="yd-label yd-muted">EXPENSES</div><div class="yd-bad yd-mono" style="font-weight:700;">${esc(fmtMoney(fin.expense || 0, cur))}</div></div>
            <div><div class="yd-label yd-muted">SAVINGS RATE</div><div class="yd-accent-text yd-mono" style="font-weight:700;">${savRate}%</div></div>
          </div>
        </div>
      </section>

      <div class="yd-subtabs">
        <button class="yd-subtab ${sub === 'cashflow' ? 'is-active' : ''}" data-action="fin-sub" data-sub="cashflow">Cashflow & Budgets</button>
        <button class="yd-subtab ${sub === 'invest' ? 'is-active' : ''}" data-action="fin-sub" data-sub="invest">Investments & Vault (${holdings.length})</button>
      </div>

      ${bodyHtml}
    </div>
  `;
}
