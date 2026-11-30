/* ==========================================================================
   Mingming — Financial & Investments Module
   Practical student money desk: Monthly Budget, Safe Daily Spend, Expense
   Ledger, Savings Goals, Investment Portfolio & Compound Growth Toy.
   ========================================================================== */

import { renderFinanceStatsTab } from '../core/stats.js';
import { todayISO } from '../core/store.js';
import { esc, fmtMoney } from '../core/utils.js';

export function renderFinance(state, ui) {
  const sub = ui.financeSub || 'budget';
  const cur = state.settings.currency || '₱';
  const thisMonth = todayISO(0).slice(0, 7);

  const txs = state.finance.transactions || [];
  const monthIn = txs
    .filter((t) => t.type === 'income' && (t.date || '').startsWith(thisMonth))
    .reduce((s, t) => s + Number(t.amount || 0), 0);
  const monthOut = txs
    .filter((t) => t.type === 'expense' && (t.date || '').startsWith(thisMonth))
    .reduce((s, t) => s + Number(t.amount || 0), 0);

  const budget = Number(state.finance.monthlyBudget) || 0;
  const remaining = budget - monthOut;
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
  const safeDaily = Math.max(0, remaining) / daysLeft;
  const spentPct = budget > 0 ? Math.min(100, Math.round((monthOut / budget) * 100)) : 0;

  // Expense breakdown by category
  const catMap = new Map();
  for (const t of txs.filter((x) => x.type === 'expense' && (x.date || '').startsWith(thisMonth))) {
    catMap.set(t.category, (catMap.get(t.category) || 0) + Number(t.amount || 0));
  }
  const catBreakdown = [...catMap.entries()].sort((a, b) => b[1] - a[1]);

  // Investment totals
  const invs = state.finance.investments || [];
  const totalInvested = invs.reduce((s, i) => s + Number(i.invested || 0), 0);
  const totalCurrent = invs.reduce((s, i) => s + Number(i.current || 0), 0);
  const totalGain = totalCurrent - totalInvested;
  const gainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;

  // Compounding toy values
  const simMonthly = Number(ui.simMonthly ?? 1000);
  const simRate = Number(ui.simRate ?? 7);
  const simYears = Number(ui.simYears ?? 5);
  const r = simRate / 100 / 12;
  const months = simYears * 12;
  const fv = r > 0
    ? simMonthly * ((Math.pow(1 + r, months) - 1) / r)
    : simMonthly * months;
  const totalContrib = simMonthly * months;
  const simProfit = fv - totalContrib;

  return `
    <div class="mm-page-head">
      <div>
        <h1 class="mm-page-title">Money &amp; Investments</h1>
        <p class="mm-page-sub">Know your safe daily spend before saying yes to unplanned gastos, and grow small investments early.</p>
      </div>
      <div style="display:flex;gap:6px;align-items:center;">
        <span class="mm-muted" style="font-size:0.78rem;">Currency:</span>
        ${['₱', '$', '€'].map((c) => `
          <button class="mm-btn is-sm ${cur === c ? 'is-primary' : 'is-ghost'}" data-action="set-currency" data-currency="${c}">${c}</button>
        `).join('')}
      </div>
    </div>

    <div class="mm-subtabs">
      <button class="mm-subtab ${sub === 'budget' ? 'is-active' : ''}" data-subtab="financeSub" data-val="budget">Budget &amp; Cashflow</button>
      <button class="mm-subtab ${sub === 'goals' ? 'is-active' : ''}" data-subtab="financeSub" data-val="goals">Savings Goals (${state.finance.goals.length})</button>
      <button class="mm-subtab ${sub === 'invest' ? 'is-active' : ''}" data-subtab="financeSub" data-val="invest">Investments (${invs.length})</button>
      <button class="mm-subtab ${sub === 'stats' ? 'is-active' : ''}" data-subtab="financeSub" data-val="stats">Stats</button>
    </div>

    ${sub === 'stats' ? renderFinanceStatsTab(state) : sub === 'budget' ? `
      <div class="mm-grid-4">
        <div class="mm-stat">
          <div class="mm-stat-label">Safe Daily Spend</div>
          <div class="mm-stat-val" style="color:${safeDaily < 100 ? 'var(--berry)' : 'var(--sage)'};">${esc(fmtMoney(Math.floor(safeDaily), cur))}</div>
          <div class="mm-stat-note">${daysLeft} days left this month</div>
        </div>
        <div class="mm-stat">
          <div class="mm-stat-label">Month Spent</div>
          <div class="mm-stat-val">${esc(fmtMoney(monthOut, cur))}</div>
          <div class="mm-stat-note">${spentPct}% of ${esc(fmtMoney(budget, cur))} cap</div>
        </div>
        <div class="mm-stat">
          <div class="mm-stat-label">Month Income</div>
          <div class="mm-stat-val">${esc(fmtMoney(monthIn, cur))}</div>
          <div class="mm-stat-note">Allowance + side hustles</div>
        </div>
        <div class="mm-stat">
          <div class="mm-stat-label">Budget Left</div>
          <div class="mm-stat-val" style="color:${remaining < 0 ? 'var(--berry)' : 'var(--ink)'};">${esc(fmtMoney(remaining, cur))}</div>
          <div class="mm-stat-note">
            <button class="mm-btn is-sm is-ghost" style="padding:1px 6px;margin-top:2px" data-action="edit-budget">Edit cap</button>
          </div>
        </div>
      </div>

      <div class="mm-grid-2" style="align-items:start;">
        <!-- Quick Add Transaction + Category Bars -->
        <div style="display:flex;flex-direction:column;gap:14px;">
          <section class="mm-card">
            <div class="mm-card-head">
              <h2 class="mm-card-title">Log Expense or Income</h2>
            </div>
            <form data-form="add-tx" style="display:flex;flex-direction:column;gap:8px;">
              <div class="mm-form-row">
                <div class="mm-field">
                  <label class="mm-label">Type</label>
                  <select class="mm-select" name="type">
                    <option value="expense">Expense (-)</option>
                    <option value="income">Income (+)</option>
                  </select>
                </div>
                <div class="mm-field">
                  <label class="mm-label">Amount (${cur})</label>
                  <input class="mm-input" type="number" step="0.01" min="0.01" name="amount" placeholder="120" required />
                </div>
                <div class="mm-field">
                  <label class="mm-label">Date</label>
                  <input class="mm-input" type="date" name="date" value="${todayISO(0)}" required />
                </div>
              </div>
              <div class="mm-form-row">
                <div class="mm-field">
                  <label class="mm-label">Category</label>
                  <select class="mm-select" name="category">
                    <option>Food &amp; Coffee</option>
                    <option>Commute (LRT/Jeep)</option>
                    <option>School / Printing</option>
                    <option>Load / Data</option>
                    <option>Org / Club Fees</option>
                    <option>Personal / Wants</option>
                    <option>Allowance / Baon</option>
                    <option>Side Hustle</option>
                    <option>Scholarship Stipend</option>
                  </select>
                </div>
                <div class="mm-field">
                  <label class="mm-label">Short Note</label>
                  <input class="mm-input" name="note" placeholder="e.g. Siomai rice + iced coffee" />
                </div>
              </div>
              <button class="mm-btn is-primary" type="submit">Record Entry</button>
            </form>
          </section>

          <section class="mm-card">
            <div class="mm-card-head">
              <h2 class="mm-card-title">Where Money Went (${esc(thisMonth)})</h2>
            </div>
            ${catBreakdown.length === 0 ? `<p class="mm-muted">No expenses logged this month yet.</p>` : `
              <div style="display:flex;flex-direction:column;gap:9px;">
                ${catBreakdown.map(([cat, amt]) => {
                  const pct = monthOut > 0 ? Math.round((amt / monthOut) * 100) : 0;
                  return `
                    <div>
                      <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:3px;">
                        <strong>${esc(cat)}</strong>
                        <span class="mm-mono">${esc(fmtMoney(amt, cur))} (${pct}%)</span>
                      </div>
                      <div class="mm-bar-track"><div class="mm-bar-fill" style="width:${pct}%;"></div></div>
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          </section>
        </div>

        <!-- Ledger -->
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Recent Ledger</h2>
            <span class="mm-muted">${txs.length} entries</span>
          </div>
          ${txs.length === 0 ? `<p class="mm-muted">No entries yet.</p>` : `
            <div class="mm-list">
              ${[...txs].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 15).map((t) => `
                <div class="mm-item" style="padding:8px 10px;">
                  <div>
                    <div class="mm-item-title" style="font-size:0.86rem;">${esc(t.note || t.category)}</div>
                    <div class="mm-muted mm-mono" style="font-size:0.75rem;">${esc(t.date)} · ${esc(t.category)}</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <strong class="mm-mono" style="color:${t.type === 'income' ? 'var(--sage)' : 'var(--berry)'};">
                      ${t.type === 'income' ? '+' : '-'}${esc(fmtMoney(t.amount, cur))}
                    </strong>
                    <button class="mm-btn is-sm is-ghost" data-action="delete-tx" data-id="${esc(t.id)}">✕</button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </section>
      </div>
    ` : sub === 'goals' ? `
      <div class="mm-grid-2" style="align-items:start;">
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Add Savings Goal</h2>
          </div>
          <form data-form="add-goal" style="display:flex;flex-direction:column;gap:8px;">
            <div class="mm-field">
              <label class="mm-label">Goal Name</label>
              <input class="mm-input" name="name" placeholder="e.g. Emergency Fund / New Mouse / OJT Outfit" required />
            </div>
            <div class="mm-form-row">
              <div class="mm-field">
                <label class="mm-label">Target (${cur})</label>
                <input class="mm-input" type="number" min="1" name="target" placeholder="5000" required />
              </div>
              <div class="mm-field">
                <label class="mm-label">Already Saved (${cur})</label>
                <input class="mm-input" type="number" min="0" name="saved" value="0" required />
              </div>
            </div>
            <button class="mm-btn is-primary" type="submit">Create Goal</button>
          </form>
        </section>

        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Active Goals</h2>
          </div>
          ${state.finance.goals.length === 0 ? `<p class="mm-muted">No savings goals yet.</p>` : `
            <div class="mm-list">
              ${state.finance.goals.map((g) => {
                const pct = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
                return `
                  <div class="mm-item" style="flex-direction:column;gap:7px;">
                    <div style="width:100%;display:flex;justify-content:space-between;align-items:center;">
                      <strong>${esc(g.name)}</strong>
                      <span class="mm-mono">${esc(fmtMoney(g.saved, cur))} / ${esc(fmtMoney(g.target, cur))} (${pct}%)</span>
                    </div>
                    <div class="mm-bar-track"><div class="mm-bar-fill" style="width:${pct}%;background:var(--sage);"></div></div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      <button class="mm-btn is-sm" data-action="topup-goal" data-id="${esc(g.id)}" data-amt="100">+${cur}100</button>
                      <button class="mm-btn is-sm" data-action="topup-goal" data-id="${esc(g.id)}" data-amt="500">+${cur}500</button>
                      <button class="mm-btn is-sm is-ghost" data-action="delete-goal" data-id="${esc(g.id)}">Remove</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </section>
      </div>
    ` : `
      <!-- Investments Tab -->
      <div class="mm-grid-3">
        <div class="mm-stat">
          <div class="mm-stat-label">Portfolio Value</div>
          <div class="mm-stat-val">${esc(fmtMoney(totalCurrent, cur))}</div>
          <div class="mm-stat-note">Invested: ${esc(fmtMoney(totalInvested, cur))}</div>
        </div>
        <div class="mm-stat">
          <div class="mm-stat-label">Total Gain / Loss</div>
          <div class="mm-stat-val" style="color:${totalGain >= 0 ? 'var(--sage)' : 'var(--berry)'};">
            ${totalGain >= 0 ? '+' : ''}${esc(fmtMoney(totalGain, cur))}
          </div>
          <div class="mm-stat-note">${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(2)}% overall</div>
        </div>
        <div class="mm-stat">
          <div class="mm-stat-label">Holdings</div>
          <div class="mm-stat-val">${invs.length}</div>
          <div class="mm-stat-note">Manual value updates · no bank logins needed</div>
        </div>
      </div>

      <div class="mm-grid-2" style="align-items:start;">
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Your Holdings</h2>
          </div>
          ${invs.length === 0 ? `<p class="mm-muted">No holdings yet. Add Digital Banks, Pag-IBIG MP2, ETFs, or Bonds below.</p>` : `
            <div class="mm-list" style="margin-bottom:12px;">
              ${invs.map((inv) => {
                const diff = Number(inv.current) - Number(inv.invested);
                const pct = inv.invested > 0 ? (diff / inv.invested) * 100 : 0;
                return `
                  <div class="mm-item" style="flex-direction:column;gap:5px;">
                    <div style="width:100%;display:flex;justify-content:space-between;gap:8px;align-items:center;">
                      <div>
                        <strong>${esc(inv.name)}</strong>
                        <span class="mm-tag" style="margin-left:5px;">${esc(inv.type)}</span>
                      </div>
                      <button class="mm-btn is-sm is-ghost" data-action="delete-inv" data-id="${esc(inv.id)}">✕</button>
                    </div>
                    <div style="width:100%;display:flex;justify-content:space-between;font-size:0.83rem;flex-wrap:wrap;gap:6px;">
                      <span class="mm-mono">Cost: ${esc(fmtMoney(inv.invested, cur))} → Now: <strong>${esc(fmtMoney(inv.current, cur))}</strong></span>
                      <span class="mm-mono" style="color:${diff >= 0 ? 'var(--sage)' : 'var(--berry)'};font-weight:700;">
                        ${diff >= 0 ? '+' : ''}${esc(fmtMoney(diff, cur))} (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;width:100%;font-size:0.78rem;">
                      <span class="mm-muted">${esc(inv.note || '')} ${inv.apy ? `· ~${inv.apy}%/yr` : ''}</span>
                      <button class="mm-btn is-sm is-ghost" data-action="update-inv-val" data-id="${esc(inv.id)}">Update value</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}

          <form data-form="add-inv" style="display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1.5px dashed var(--line);">
            <strong style="font-size:0.85rem;">Add Holding</strong>
            <div class="mm-form-row">
              <div class="mm-field">
                <label class="mm-label">Name</label>
                <input class="mm-input" name="name" placeholder="e.g. Pag-IBIG MP2 / SeaBank / VOO" required />
              </div>
              <div class="mm-field">
                <label class="mm-label">Type</label>
                <select class="mm-select" name="type">
                  <option>Digital Bank</option>
                  <option>MP2 / Bond</option>
                  <option>Stocks / ETF</option>
                  <option>Mutual Fund / UITF</option>
                  <option>Crypto</option>
                  <option>Time Deposit</option>
                </select>
              </div>
            </div>
            <div class="mm-form-row">
              <div class="mm-field">
                <label class="mm-label">Invested (${cur})</label>
                <input class="mm-input" type="number" step="0.01" min="0" name="invested" required />
              </div>
              <div class="mm-field">
                <label class="mm-label">Current Value (${cur})</label>
                <input class="mm-input" type="number" step="0.01" min="0" name="current" required />
              </div>
              <div class="mm-field">
                <label class="mm-label">Est. APY (%)</label>
                <input class="mm-input" type="number" step="0.1" min="0" name="apy" value="6" />
              </div>
            </div>
            <input class="mm-input" name="note" placeholder="Optional note (e.g. 5-yr lock-in, dividend ETF)" />
            <button class="mm-btn is-primary" type="submit">Add Investment</button>
          </form>
        </section>

        <!-- Student Compounding Toy -->
        <section class="mm-card">
          <div class="mm-card-head">
            <h2 class="mm-card-title">Student Compounding Simulator</h2>
          </div>
          <p class="mm-muted" style="margin:0 0 12px;">See why starting even with small baon savings during college makes a real difference.</p>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <label class="mm-field">
              <span class="mm-label">Monthly save/invest: <strong id="mm-sim-monthly-out" class="mm-mono">${esc(fmtMoney(simMonthly, cur))}/mo</strong></span>
              <input type="range" min="200" max="10000" step="100" value="${simMonthly}" data-sim="simMonthly" />
            </label>
            <label class="mm-field">
              <span class="mm-label">Est. annual return: <strong id="mm-sim-rate-out" class="mm-mono">${simRate}% / yr</strong> (Digibank ~4%, MP2 ~7%, Index ~8-10%)</span>
              <input type="range" min="1" max="15" step="0.5" value="${simRate}" data-sim="simRate" />
            </label>
            <label class="mm-field">
              <span class="mm-label">Time horizon: <strong id="mm-sim-years-out" class="mm-mono">${simYears} years</strong></span>
              <input type="range" min="1" max="20" step="1" value="${simYears}" data-sim="simYears" />
            </label>
          </div>
          <div class="mm-grid-2" style="margin-top:14px;">
            <div class="mm-stat">
              <div class="mm-stat-label">Projected Total</div>
              <div id="mm-sim-fv-out" class="mm-stat-val" style="color:var(--sage);">${esc(fmtMoney(Math.round(fv), cur))}</div>
              <div id="mm-sim-contrib-out" class="mm-stat-note">You put in ${esc(fmtMoney(totalContrib, cur))}</div>
            </div>
            <div class="mm-stat">
              <div class="mm-stat-label">Compounded Gain</div>
              <div id="mm-sim-profit-out" class="mm-stat-val">+${esc(fmtMoney(Math.round(simProfit), cur))}</div>
              <div class="mm-stat-note">Estimate only · not financial advice</div>
            </div>
          </div>
        </section>
      </div>
    `}
  `;
}
