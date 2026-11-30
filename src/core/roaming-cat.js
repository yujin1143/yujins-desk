/* ==========================================================================
   Mingming v3 — Roaming Cat Squad AI Controller
   Swaps dynamically to each section's specialist pixel cat:
   - Desk (home/ai) : Mingming (Orange Tabby · Beanie)
   - Academics      : Mochi    (Calico · Study Specs)
   - Notes & Diary  : Chai     (Chai Siamese · Leaf Sprout)
   - Money & Invest : Oreo     (Tuxedo · Finance Bowtie)
   - Body & Fitness : Matcha   (Matcha Mochi · Gym Sweatband)
   Each cat keeps its own AI chat thread & domain-tailored quick chips!
   ========================================================================== */

import { getCatRemark, getLevelTitle, getSectionCat, renderPixelCatSVG, xpForNextLevel } from './cat.js';
import { renderMathHTML } from './latex.js';
import { chatWithCat } from '../modules/ai.js';
import { sound } from './sound.js';
import { esc } from './utils.js';

function getQuickChipsForCat(catKey) {
  if (catKey === 'health') {
    return [
      { label: 'Readiness & next workout', ask: 'Am I ready to train today and what is my next workout?' },
      { label: '10m Dorm Workout', ask: 'Give me a quick 10 min no equipment dorm workout' },
      { label: 'Fix Desk Posture', ask: 'My neck and back feel stiff from studying, give me a posture reset' },
    ];
  }
  if (catKey === 'finance') {
    return [
      { label: 'Budget status', ask: 'Check my budget and remaining safe spend' },
      { label: 'Check ₱200 gastos', ask: 'Should I buy milk tea for 200?' },
      { label: 'Can I take a gig?', ask: 'Can I handle taking an extra gig or org?' },
    ];
  }
  if (catKey === 'academics') {
    return [
      { label: 'What study next?', ask: 'What should I do right now?' },
      { label: 'GWA Strategy', ask: 'What subject moves my GWA most?' },
      { label: 'Notes → Flashcards', genNotes: true },
    ];
  }
  if (catKey === 'notes') {
    return [
      { label: 'Notes → Flashcards', genNotes: true },
      { label: 'What next?', ask: 'What should I do right now?' },
      { label: "I'm overwhelmed", ask: "I'm feeling overwhelmed and tired" },
    ];
  }
  return [
    { label: 'What next?', ask: 'What should I do right now?' },
    { label: 'GWA Strategy', ask: 'What subject moves my GWA most?' },
    { label: '10m Workout', ask: 'Give me a quick 10 min dorm workout' },
  ];
}

function defaultGreetingForCat(cat) {
  if (cat.key === 'health') return `Coach ${cat.name} on deck! Ready to train, fix desk posture, or check your sleep readiness?`;
  if (cat.key === 'finance') return `${cat.name} here — ask me before buying anything (like "can I buy earbuds for 750?") and I’ll check your real safe spend.`;
  if (cat.key === 'academics') return `${cat.name} here! Want your highest-leverage GWA move, next priority, or flashcards from notes?`;
  if (cat.key === 'notes') return `${cat.name} keeping your notebook tidy. Want me to turn your tagged notes into flashcards?`;
  return `mrrp! I'm ${cat.name} — switch tabs to meet the rest of the cat squad, or ask me anything right here!`;
}

export function createRoamingCat({
  hostEl,
  getState,
  getActiveTab,
  isTimerRunning,
  onPet,
  onFeedTreat,
  onRename,
  onToggleRoam,
  onToggleHide,
  onQuickAction,
}) {
  const CAT_W = 78;
  const CAT_H = 74;

  const sim = {
    x: Math.max(24, (typeof window !== 'undefined' ? window.innerWidth : 900) - 150),
    y: Math.max(80, (typeof window !== 'undefined' ? window.innerHeight : 700) - 96),
    targetX: null,
    targetY: null,
    facingLeft: false,
    mode: 'sit',
    walkFrame: 0,
    tailUp: false,
    blinking: false,
    idleTicks: 0,
    nextDecisionAt: Date.now() + 2600,
    thought: '',
    thoughtUntil: 0,
    chatOpen: false,
    chatLoading: false,
    threads: {}, // per-section-cat conversation memory
    treat: null,
    dragging: false,
    dragStartX: 0,
    dragStartY: 0,
    dragOffsetX: 0,
    dragOffsetY: 0,
    dragMoved: false,
    lastFrameTime: Date.now(),
    stepAccum: 0,
    lastCatKey: 'home',
  };

  function currentCat() {
    return getSectionCat(getState(), getActiveTab());
  }

  function currentThread() {
    const cat = currentCat();
    if (!sim.threads[cat.key]) {
      sim.threads[cat.key] = [{ who: 'cat', text: defaultGreetingForCat(cat), action: null }];
    }
    return sim.threads[cat.key];
  }

  hostEl.innerHTML = `
    <div class="mm-roam-layer">
      <div id="mm-treat-el" class="mm-tossed-treat" style="display:none;">🐟</div>
      <div id="mm-roam-actor" class="mm-roam-actor" title="Click to chat with this section's AI cat · Drag to move">
        <div id="mm-roam-thought" class="mm-roam-thought" style="display:none;"></div>
        <div class="mm-roam-sprite-wrap">
          <div id="mm-roam-sprite"></div>
          <div id="mm-roam-tag" class="mm-roam-tag"></div>
        </div>
      </div>
      <div id="mm-cat-ai-panel" class="mm-cat-ai-panel" style="display:none;"></div>
    </div>
  `;

  const actorEl = hostEl.querySelector('#mm-roam-actor');
  const spriteEl = hostEl.querySelector('#mm-roam-sprite');
  const tagEl = hostEl.querySelector('#mm-roam-tag');
  const thoughtEl = hostEl.querySelector('#mm-roam-thought');
  const panelEl = hostEl.querySelector('#mm-cat-ai-panel');
  const treatEl = hostEl.querySelector('#mm-treat-el');

  let lastSpriteKey = '';

  function isMobileViewport() {
    return typeof window !== 'undefined' && window.innerWidth <= 860;
  }

  function bottomSafeMargin() {
    return isMobileViewport() ? 76 : 12;
  }

  function floorY() {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 700;
    return Math.max(80, vh - CAT_H - bottomSafeMargin());
  }

  function clampPosition(x, y) {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 900;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 700;
    const minBottom = bottomSafeMargin();
    return {
      x: Math.max(10, Math.min(vw - CAT_W - 10, x)),
      y: Math.max(60, Math.min(vh - CAT_H - minBottom, y)),
    };
  }

  function getEffectivePose() {
    if (sim.dragging) return 'drag';
    if (sim.mode === 'happy') return 'happy';
    if (sim.mode === 'think' || sim.chatLoading) return 'think';
    if (sim.mode === 'walk' || sim.mode === 'chase') return sim.walkFrame === 0 ? 'walk0' : 'walk1';
    if (isTimerRunning()) return 'study';
    if (sim.mode === 'sleep') return 'sleep';
    if (sim.blinking) return 'blink';
    return 'sit';
  }

  function renderSprite(force = false) {
    const st = getState();
    actorEl.classList.toggle('is-hidden', Boolean(st.cat.hidden));
    const cat = currentCat();
    const pose = getEffectivePose();
    const key = `${cat.key}|${cat.coat}|${cat.hat}|${pose}|${sim.tailUp}|${cat.name}|${st.cat.level}|${Boolean(st.cat.hidden)}`;
    if (!force && key === lastSpriteKey) return;
    lastSpriteKey = key;

    spriteEl.innerHTML = renderPixelCatSVG({
      coat: cat.coat,
      hat: cat.hat || 'none',
      pose,
      tailUp: sim.tailUp,
      className: 'mm-roam-svg',
    });
    tagEl.innerHTML = `<span class="mm-roam-dot"></span><span>${esc(cat.name)}</span><span class="mm-roam-role"> · ${esc(cat.role)}</span>`;
  }

  function syncActorTransform() {
    const clamped = clampPosition(sim.x, sim.y);
    sim.x = clamped.x;
    sim.y = clamped.y;
    actorEl.style.transform = `translate3d(${Math.round(sim.x)}px, ${Math.round(sim.y)}px, 0)`;
    actorEl.classList.toggle('is-flip', sim.facingLeft);
    actorEl.classList.toggle('is-walking', sim.mode === 'walk' || sim.mode === 'chase');
    actorEl.classList.toggle('is-dragging', sim.dragging);
    if (sim.chatOpen) positionPanel();
  }

  function positionPanel() {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 900;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 700;
    if (vw <= 860) {
      panelEl.style.left = '10px';
      panelEl.style.bottom = `${bottomSafeMargin()}px`;
      return;
    }
    const pw = Math.min(355, vw - 20);
    const left = Math.max(10, Math.min(vw - pw - 10, sim.x + CAT_W / 2 - pw / 2));
    const preferBottom = Math.max(14, vh - sim.y + 10);
    const bottom = Math.min(preferBottom, Math.max(14, vh - 360));
    panelEl.style.left = `${Math.round(left)}px`;
    panelEl.style.bottom = `${Math.round(bottom)}px`;
  }

  function showThought(text, ms = 4200) {
    if (!text) return;
    sim.thought = text;
    sim.thoughtUntil = Date.now() + ms;
    if (!sim.chatOpen) {
      thoughtEl.textContent = text;
      thoughtEl.style.display = 'block';
    }
  }

  function hideThought() {
    sim.thought = '';
    sim.thoughtUntil = 0;
    thoughtEl.style.display = 'none';
  }

  function renderPanel() {
    if (!sim.chatOpen) {
      panelEl.style.display = 'none';
      return;
    }
    const st = getState();
    const cat = currentCat();
    const messages = currentThread();
    const chips = getQuickChipsForCat(cat.key);
    const nextXp = xpForNextLevel(st.cat.level);
    const xpPct = Math.min(100, Math.round((st.cat.xp / nextXp) * 100));

    panelEl.style.display = 'flex';
    panelEl.innerHTML = `
      <div class="mm-cat-ai-head">
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button class="mm-cat-name-btn" data-cat-act="rename" title="Rename ${esc(cat.name)}">${esc(cat.name)}</button>
            <span class="mm-tag" style="font-size:12px;padding:1px 6px;">${esc(cat.role)}</span>
            <span class="mm-mono mm-muted" style="font-size:12px;">Lv.${st.cat.level}</span>
          </div>
          <div class="mm-xp-track" style="height:6px;margin-top:3px;width:150px;" title="${st.cat.xp}/${nextXp} XP · ${esc(getLevelTitle(st.cat.level))}">
            <div class="mm-xp-fill" style="width:${xpPct}%;"></div>
          </div>
        </div>
        <div style="display:flex;gap:4px;align-items:center;">
          <button class="mm-btn is-sm is-ghost" data-cat-act="toggle-roam">${st.cat.roaming ? 'Roam: On' : 'Perched'}</button>
          <button class="mm-btn is-sm is-ghost" data-cat-act="hide-cat" title="Tuck cat away (re-open anytime from Settings or Ask Cat)">Hide</button>
          <button class="mm-btn is-sm is-ghost" data-cat-act="close-chat">✕</button>
        </div>
      </div>

      <div id="mm-cat-chat-body" class="mm-cat-ai-body">
        ${messages.slice(-8).map((m, idx) => `
          <div class="mm-chat-msg ${m.who === 'user' ? 'is-user' : 'is-cat'}">
            <div>${renderMathHTML(m.text)}</div>
            ${m.action ? `
              <div style="margin-top:6px;">
                <button class="mm-btn is-sm is-primary" data-cat-msg-act="${idx}">${esc(m.action.label)} →</button>
              </div>
            ` : ''}
          </div>
        `).join('')}
        ${sim.chatLoading ? `<div class="mm-chat-msg is-cat mm-muted">${esc(cat.name)} is thinking...</div>` : ''}
      </div>

      <div class="mm-cat-ai-chips">
        ${chips.map((c, idx) => `<button class="mm-btn is-sm is-ghost" data-cat-chip="${idx}">${esc(c.label)}</button>`).join('')}
        <button class="mm-btn is-sm" data-cat-act="pet">Pet</button>
        <button class="mm-btn is-sm is-sage" data-cat-act="toss-treat">Toss 🐟 (${st.cat.treats})</button>
      </div>

      <form id="mm-cat-chat-form" class="mm-cat-ai-foot">
        <input id="mm-cat-chat-input" class="mm-input" style="padding:6px 8px;font-size:12.5px;" name="q" placeholder="Ask ${esc(cat.name)} (${esc(cat.role)})..." autocomplete="off" />
        <button class="mm-btn is-sm is-primary" type="submit">Ask</button>
      </form>
    `;

    positionPanel();
    const body = panelEl.querySelector('#mm-cat-chat-body');
    if (body) body.scrollTop = body.scrollHeight;
  }

  async function sendQuestion(text) {
    const q = String(text || '').trim();
    if (!q) return;
    const thread = currentThread();
    thread.push({ who: 'user', text: q, action: null });
    sim.chatLoading = true;
    sim.mode = 'think';
    sound.click();
    renderSprite(true);
    renderPanel();

    try {
      const res = await chatWithCat(getState(), q, getActiveTab());
      thread.push({ who: 'cat', text: res.reply, action: res.action || null });
      sound.meow();
      sim.mode = 'happy';
      setTimeout(() => { if (sim.mode === 'happy') sim.mode = 'sit'; renderSprite(true); }, 1500);
    } catch (err) {
      sound.error();
      thread.push({ who: 'cat', text: `couldn't reach external AI (${err.message}). Switch Provider to Offline Smart Rules or check your key!`, action: { label: 'AI Config', nav: 'ai' } });
      sim.mode = 'sit';
    } finally {
      sim.chatLoading = false;
      renderSprite(true);
      renderPanel();
    }
  }

  function tossTreat() {
    const st = getState();
    if (st.cat.treats <= 0) {
      sound.error();
      showThought('no fish treats left! clear a task, workout, or card to earn 🐟.', 3200);
      return;
    }
    const vw = typeof window !== 'undefined' ? window.innerWidth : 900;
    const offset = (sim.x > vw / 2 ? -1 : 1) * (120 + Math.random() * 140);
    const tx = Math.max(24, Math.min(vw - 44, sim.x + offset));
    const ty = floorY() + 36;
    sim.treat = { x: tx, y: ty };
    treatEl.style.left = `${Math.round(tx)}px`;
    treatEl.style.top = `${Math.round(ty)}px`;
    treatEl.style.display = 'block';

    sim.chatOpen = false;
    panelEl.style.display = 'none';
    sim.targetX = Math.max(12, Math.min(vw - CAT_W - 12, tx - CAT_W / 2));
    sim.targetY = floorY();
    sim.mode = 'chase';
    sound.tab();
    showThought('FISH!! 🐟', 2000);
  }

  function celebrate(msg) {
    sim.mode = 'happy';
    sim.nextDecisionAt = Date.now() + 2600;
    showThought(msg || getCatRemark(getState(), { event: 'task_done', tab: getActiveTab() }), 3800);
    renderSprite(true);
    if (sim.chatOpen) renderPanel();
  }

  function notifyTabChange(tab) {
    const st = getState();
    const nextCat = getSectionCat(st, tab);
    const swapped = nextCat.key !== sim.lastCatKey;
    sim.lastCatKey = nextCat.key;

    // Immediately swap the visible roaming cat to this section's specialist!
    renderSprite(true);
    if (sim.chatOpen) renderPanel();

    if (swapped) {
      sound.meow();
      if (st.cat.roaming && sim.mode !== 'chase' && !sim.dragging) {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 900;
        sim.targetX = Math.max(20, Math.min(vw - CAT_W - 20, 60 + Math.random() * Math.max(80, vw - 220)));
        sim.targetY = floorY();
        sim.mode = 'walk';
      } else {
        sim.mode = 'happy';
        sim.nextDecisionAt = Date.now() + 1800;
      }
      showThought(getCatRemark(st, { tab }), 4600);
    }
  }

  function callCat() {
    if (getState().cat.hidden && onToggleHide) onToggleHide(false);
    sim.chatOpen = true;
    hideThought();
    sound.meow();
    if (sim.mode === 'sleep') sim.mode = 'sit';
    renderSprite(true);
    renderPanel();
    panelEl.querySelector('#mm-cat-chat-input')?.focus();
  }

  actorEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#mm-roam-thought')) { callCat(); return; }
    sim.dragging = true;
    sim.dragMoved = false;
    sim.dragStartX = e.clientX;
    sim.dragStartY = e.clientY;
    sim.dragOffsetX = e.clientX - sim.x;
    sim.dragOffsetY = e.clientY - sim.y;
    actorEl.setPointerCapture?.(e.pointerId);
    renderSprite(true);
    syncActorTransform();
  });

  actorEl.addEventListener('pointermove', (e) => {
    if (!sim.dragging) return;
    if (Math.hypot(e.clientX - sim.dragStartX, e.clientY - sim.dragStartY) > 6) {
      if (!sim.dragMoved) {
        sim.dragMoved = true;
        showThought(getCatRemark(getState(), { event: 'drag', tab: getActiveTab() }), 2200);
      }
      sim.x = e.clientX - sim.dragOffsetX;
      sim.y = e.clientY - sim.dragOffsetY;
      syncActorTransform();
    }
  });

  actorEl.addEventListener('pointerup', (e) => {
    if (!sim.dragging) return;
    sim.dragging = false;
    actorEl.releasePointerCapture?.(e.pointerId);
    if (!sim.dragMoved) {
      sim.chatOpen = !sim.chatOpen;
      if (sim.chatOpen) {
        hideThought();
        sound.meow();
        if (sim.mode === 'sleep') sim.mode = 'sit';
        renderPanel();
        panelEl.querySelector('#mm-cat-chat-input')?.focus();
      } else {
        sound.click();
        panelEl.style.display = 'none';
      }
    } else {
      sound.boop();
      sim.mode = 'sit';
      sim.nextDecisionAt = Date.now() + 3500;
      showThought(getCatRemark(getState(), { event: 'drop', tab: getActiveTab() }), 3200);
    }
    renderSprite(true);
    syncActorTransform();
  });

  panelEl.addEventListener('click', (e) => {
    const actBtn = e.target.closest('[data-cat-act]');
    if (actBtn) {
      const a = actBtn.dataset.catAct;
      if (a === 'close-chat') { sim.chatOpen = false; sound.click(); panelEl.style.display = 'none'; }
      else if (a === 'hide-cat') {
        sim.chatOpen = false;
        panelEl.style.display = 'none';
        if (onToggleHide) onToggleHide(true);
        renderSprite(true);
      }
      else if (a === 'pet') {
        onPet();
        sim.mode = 'happy';
        currentThread().push({ who: 'cat', text: getCatRemark(getState(), { event: 'pet', tab: getActiveTab() }), action: null });
        renderSprite(true);
        renderPanel();
      } else if (a === 'toss-treat') {
        tossTreat();
      } else if (a === 'rename') {
        onRename(currentCat().key);
      } else if (a === 'toggle-roam') {
        onToggleRoam();
        if (!getState().cat.roaming) {
          const vw = typeof window !== 'undefined' ? window.innerWidth : 900;
          sim.targetX = vw - CAT_W - 18;
          sim.targetY = floorY();
          sim.mode = 'walk';
        }
        renderPanel();
      }
      return;
    }

    const chipBtn = e.target.closest('[data-cat-chip]');
    if (chipBtn) {
      const chips = getQuickChipsForCat(currentCat().key);
      const ch = chips[Number(chipBtn.dataset.catChip)];
      if (ch?.genNotes) {
        onQuickAction({ genNotes: true });
        currentThread().push({ who: 'cat', text: 'turned your notes into flashcards! open Academics → Flashcards to drill them.', action: { label: 'Open Flashcards', nav: 'academics', sub: 'study' } });
        renderPanel();
      } else if (ch?.ask) {
        sendQuestion(ch.ask);
      }
      return;
    }

    const msgAct = e.target.closest('[data-cat-msg-act]');
    if (msgAct) {
      const msg = currentThread().slice(-8)[Number(msgAct.dataset.catMsgAct)];
      if (msg?.action) {
        onQuickAction(msg.action);
        sim.chatOpen = false;
        panelEl.style.display = 'none';
      }
    }
  });

  panelEl.addEventListener('submit', (e) => {
    if (e.target.id !== 'mm-cat-chat-form') return;
    e.preventDefault();
    const inp = panelEl.querySelector('#mm-cat-chat-input');
    const q = inp?.value.trim();
    if (!q) return;
    inp.value = '';
    sendQuestion(q);
  });

  const loopId = setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.12, (now - sim.lastFrameTime) / 1000);
    sim.lastFrameTime = now;
    const st = getState();

    if (sim.thoughtUntil && now > sim.thoughtUntil) hideThought();
    if (sim.dragging) return;

    if ((sim.mode === 'walk' || sim.mode === 'chase') && sim.targetX !== null) {
      const speed = sim.mode === 'chase' ? 145 : 54;
      const dx = sim.targetX - sim.x;
      const dy = (sim.targetY ?? floorY()) - sim.y;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dx) > 2) sim.facingLeft = dx < 0;

      if (dist <= speed * dt + 2) {
        sim.x = sim.targetX;
        sim.y = sim.targetY ?? floorY();
        sim.targetX = null;
        sim.targetY = null;
        if (sim.mode === 'chase' && sim.treat) {
          sim.treat = null;
          treatEl.style.display = 'none';
          onFeedTreat();
          sim.mode = 'happy';
          sim.nextDecisionAt = now + 2600;
          showThought(getCatRemark(getState(), { event: 'treat', tab: getActiveTab() }), 3600);
        } else {
          sim.mode = 'sit';
          sim.nextDecisionAt = now + 4500 + Math.random() * 6500;
        }
      } else {
        sim.x += (dx / dist) * speed * dt;
        sim.y += (dy / dist) * speed * dt;
        sim.stepAccum += dt;
        if (sim.stepAccum >= (sim.mode === 'chase' ? 0.14 : 0.24)) {
          sim.stepAccum = 0;
          sim.walkFrame = sim.walkFrame === 0 ? 1 : 0;
          if (st.settings.pawSfx && st.settings.sfxEnabled) sound.paw();
        }
      }
      renderSprite();
      syncActorTransform();
      return;
    }

    sim.idleTicks += 1;
    if (sim.mode === 'sit') {
      if (sim.idleTicks % 36 === 0) { sim.tailUp = !sim.tailUp; renderSprite(); }
      if (sim.idleTicks % 75 === 0) {
        sim.blinking = true;
        renderSprite();
        setTimeout(() => { sim.blinking = false; renderSprite(); }, 170);
      }
    }

    if (!sim.chatOpen && now >= sim.nextDecisionAt) {
      if (sim.mode === 'happy') { sim.mode = 'sit'; sim.nextDecisionAt = now + 4000; renderSprite(); return; }
      if (!st.cat.roaming) {
        sim.mode = isTimerRunning() ? 'sit' : (Math.random() < 0.35 ? 'sleep' : 'sit');
        sim.nextDecisionAt = now + 8000;
        renderSprite();
        return;
      }
      const roll = Math.random();
      const vw = typeof window !== 'undefined' ? window.innerWidth : 900;
      const hr = new Date().getHours();
      if (roll < 0.58 && !isTimerRunning()) {
        sim.targetX = Math.max(18, Math.min(vw - CAT_W - 18, 24 + Math.random() * Math.max(60, vw - CAT_W - 48)));
        sim.targetY = floorY();
        sim.mode = 'walk';
      } else if (roll < 0.80 || hr >= 23 || hr < 5) {
        sim.mode = 'sleep';
        sim.nextDecisionAt = now + 7000 + Math.random() * 6000;
      } else {
        sim.mode = 'sit';
        sim.nextDecisionAt = now + 4000 + Math.random() * 4000;
      }
      renderSprite();
    }
  }, 50);

  const onResize = () => {
    if (!sim.dragging) { sim.y = Math.min(sim.y, floorY()); syncActorTransform(); }
  };
  if (typeof window !== 'undefined') window.addEventListener('resize', onResize);

  function closeChat() {
    if (!sim.chatOpen) return false;
    sim.chatOpen = false;
    panelEl.style.display = 'none';
    return true;
  }

  sim.y = floorY();
  renderSprite(true);
  syncActorTransform();
  setTimeout(() => showThought(`mrrp! switch tabs to meet all 5 specialist cats — tap me anytime!`, 5200), 900);

  return {
    refresh() { renderSprite(true); if (sim.chatOpen) renderPanel(); },
    celebrate,
    tossTreat,
    callCat,
    closeChat,
    isChatOpen() { return sim.chatOpen; },
    notifyTabChange,
    destroy() {
      clearInterval(loopId);
      if (typeof window !== 'undefined') window.removeEventListener('resize', onResize);
    },
  };
}
