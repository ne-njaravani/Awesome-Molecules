(() => {
'use strict';
const E = window.AuditEngine, KEY = 'auditly-data-v1';
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const gbp = E.gbp;
let data; try { data = JSON.parse(localStorage.getItem(KEY)); } catch { data = null; }
if (!data || !data.tools) data = clone(window.AUDITLY_SEED);
// Migrate data saved by earlier versions so no metric is ever missing (prevents NaN / undefined).
(function migrate() {
  const seed = window.AUDITLY_SEED, num = v => (Number.isFinite(+v) ? +v : 0);
  data.company = seed.company; data.today = seed.today;
  ['tools', 'tasks', 'usage', 'campaigns', 'invoices', 'chats', 'connections'].forEach(k => { if (!Array.isArray(data[k]) || (!data[k].length && seed[k].length && k !== 'connections')) data[k] = clone(seed[k]); });
  data.done = Array.isArray(data.done) ? data.done : [];
  if (data.connVersion !== 2) { // older saved connections had no link to the tool data
    const prev = new Map((data.connections || []).map(c => [c.id, c]));
    data.connections = clone(seed.connections).map(c => ({ ...c, on: prev.has(c.id) ? !!prev.get(c.id).on : c.on }))
      .concat((data.connections || []).filter(c => !seed.connections.some(x => x.id === c.id)).map(c => ({ ...c, tools: c.tools || [], provides: c.provides || 'Usage evidence (demo)' })));
    data.connVersion = 2;
  }
  data.connections.forEach(c => { c.tools = Array.isArray(c.tools) ? c.tools.filter(n => data.tools.some(t => t.name === n)) : []; });
  data.usage = data.usage.map((u, i) => { const sd = seed.usage.find(x => x.week === u.week) || seed.usage[Math.min(i, seed.usage.length - 1)];
    const prompts = num(u.prompts) || sd.prompts, kwh = num(u.kwh) || sd.kwh; return { ...u, week: u.week || sd.week, prompts, tokensK: num(u.tokensK) || sd.tokensK, kwh, waterL: num(u.waterL) || sd.waterL || Math.round(kwh * 3.4 * 10) / 10, credits: Number.isFinite(+u.credits) && u.credits !== '' && u.credits != null ? +u.credits : (sd.credits ?? Math.round(prompts * 0.08)) }; });
  data.tools = data.tools.map(t => ({ ...t, monthlyCost: num(t.monthlyCost), seats: num(t.seats) || 1, activeUsers: num(t.activeUsers), hoursSaved: num(t.hoursSaved) }));
  data.tasks = data.tasks.map(t => { const sd = seed.tasks.find(x => x.name === t.name) || {}; return { ...t, spend: num(t.spend), hoursSaved: num(t.hoursSaved), revenue: num(t.revenue), leads: num(t.leads),
    recs: (t.recs || sd.recs || []).map((r, j) => { const imp = r[2] && typeof r[2] === 'object' ? r[2] : ((sd.recs || [])[j] || [])[2]; return [r[0], r[1], { hours: num(imp && imp.hours), leads: num(imp && imp.leads), revenue: num(imp && imp.revenue) }]; }) }; });
})();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { toast('Browser storage unavailable; changes last until you close the tab.'); } };
let page = location.hash === '#data' ? 'data' : 'workspace', mode = 'ask', chat = [], chatTitle = 'New chat', dsKey = 'tools', hourly = E.HOURLY_VALUE, busy = false, coach = null, filt = 'all';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2800); };


const sh = (k, x, y, sc, c, w = 7) => { const st = `stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="butt" stroke-linejoin="miter"`; const g = { plus: `<path d="M-15 0H15M0 -15V15" ${st}/>`, star: `<path d="M-14 0H14M0 -14V14M-10 -10L10 10M-10 10L10 -10" ${st}/>`, tri: `<polygon points="0,-17 17,13 -17,13" ${st}/>`, pent: `<polygon points="0,-16 15,-5 9,13 -9,13 -15,-5" ${st}/>`, ring: `<circle r="12" ${st}/>` }[k]; return `<g class="fl" transform="translate(${x} ${y}) scale(${sc})">${g}</g>`; };
const SHAPES = `<svg class="shapes" viewBox="0 0 520 300" aria-hidden="true"><g class="spin"><circle cx="360" cy="150" r="105" fill="none" stroke="#b45489" stroke-width="15"/><circle cx="360" cy="150" r="46" fill="none" stroke="#b45489" stroke-width="13"/><circle cx="360" cy="104" r="12" fill="#3e2549" stroke="#b45489" stroke-width="9"/><circle cx="288" cy="212" r="13" fill="#3e2549" stroke="#b45489" stroke-width="9"/></g>${sh('plus', 170, 150, 1.9, '#b45489', 5)}${sh('star', 215, 70, 1.5, '#b45489', 6)}${sh('star', 230, 245, 1.3, '#b45489', 6)}${sh('tri', 455, 60, 1.6, '#b45489', 7)}${sh('pent', 450, 235, 1.4, '#b45489', 7)}${sh('ring', 135, 215, 1, '#62335d', 5)}${sh('tri', 120, 85, .9, '#62335d', 5)}${sh('plus', 300, 28, .9, '#62335d', 5)}${sh('ring', 500, 150, .9, '#62335d', 5)}${sh('pent', 330, 280, .8, '#62335d', 5)}${sh('star', 490, 20, .8, '#b45489', 5)}</svg>`;
function skin() { const v = $('#view'), f = v.firstElementChild; if (!f || !f.classList.contains('eyebrow')) return; const h = f.nextElementSibling, sub = h.nextElementSibling; const ban = document.createElement('div'); ban.className = 'banner'; ban.innerHTML = '<div class="txt"></div>' + SHAPES; ban.firstChild.append(f, h, sub); const pad = document.createElement('div'); pad.className = 'pad'; while (v.firstChild) pad.append(v.firstChild); v.append(ban, pad); }
new MutationObserver(skin).observe($('#view'), { childList: true });

const PAGES = [['workspace', 'Workspace'], ['insights', 'Insights'], ['recs', 'Recommendation Log'], ['connect', 'Connect AI / platforms']];
const DATASETS = {
  tools: { label: 'AI tools', fields: [['name', 'text'], ['category', 'text'], ['monthlyCost', 'number'], ['seats', 'number'], ['activeUsers', 'number'], ['hoursSaved', 'number'], ['renewal', 'date'], ['owner', 'text'], ['dataRisk', ['Low', 'Medium', 'High']], ['approved', ['true', 'false']]] },
  tasks: { label: 'Tasks', fields: [['name', 'text'], ['tool', 'text'], ['spend', 'number'], ['hoursSaved', 'number'], ['revenue', 'number'], ['leads', 'number']] },
  usage: { label: 'Weekly usage', fields: [['week', 'text'], ['prompts', 'number'], ['tokensK', 'number'], ['credits', 'number'], ['kwh', 'number'], ['waterL', 'number']] },
  campaigns: { label: 'Campaigns', fields: [['channel', 'text'], ['spend', 'number'], ['clicks', 'number'], ['leads', 'number'], ['revenue', 'number']] },
  invoices: { label: 'Supplier invoices', fields: [['supplier', 'text'], ['ref', 'text'], ['due', 'date'], ['amount', 'number'], ['status', ['To pay', 'Paid']]] }
};
const analysis = () => E.analyseTools(data.tools, data.today, hourly);

function nav() {
  $('#nav').innerHTML = PAGES.map(([k, l]) => `<button class="${k === page ? 'on' : ''}" data-p="${k}">${l}</button>`).join('');
  $('#co').textContent = data.company;
}
const kpi = (l, v, s = '', cls = '') => `<div class="card kpi"><span>${l}</span><strong class="${cls}">${v}</strong><small>${s}</small></div>`;
const bars = (items) => { const m = Math.max(1, ...items.map(i => i[1])); return `<div class="bars">${items.map(([l, v]) => `<div><i style="height:${Math.round(v / m * 100)}px" title="${v}"></i>${esc(l)}<br><b>${v}</b></div>`).join('')}</div>`; };

/* ---------- Workspace ---------- */
const MODELS = { gpt: 'GPT', claude: 'Claude', gemini: 'Gemini', deepseek: 'DeepSeek' };
const PROFILES = { gpt: { fit: { writing: 4, analysis: 5, research: 4, strategy: 5 }, q: 5, c: 2, sp: 4 }, claude: { fit: { writing: 5, analysis: 4, research: 4, strategy: 4 }, q: 5, c: 3, sp: 3 }, gemini: { fit: { writing: 3, analysis: 4, research: 5, strategy: 4 }, q: 4, c: 4, sp: 5 }, deepseek: { fit: { writing: 3, analysis: 4, research: 3, strategy: 3 }, q: 3, c: 5, sp: 4 } };
const taskType = t => /write|post|email|caption|copy|newsletter/i.test(t) ? 'writing' : /analys|metric|kpi|data|roi|spend|cancel|save|invoice|campaign|audit/i.test(t) ? 'analysis' : /research|compare|competitor|renew|market/i.test(t) ? 'research' : 'strategy';
const rank = text => { const ty = taskType(text); return { type: ty, list: Object.entries(PROFILES).map(([id, p]) => ({ id, score: .45 * p.fit[ty] + .2 * p.q + .25 * p.c + .1 * p.sp })).sort((x, y) => y.score - x.score) }; };
const SUGG = [
  ['Run an AI audit', 'Spend, duplicates, ROI and risks', 'agent', 'Run an AI audit of our tools: spend, ROI, adoption and risks.'],
  ['What can we cancel?', 'Ask about savings', 'ask', 'What can we cancel to save money?'],
  ['Review AI risks', 'Contracts, data, staff dependency', 'ask', 'What are our biggest AI risks?'],
  ['Analyse campaign data', 'Cost per lead and ROAS', 'agent', 'Analyse our campaign channels and create an action brief for next week.'],
  ['Supplier invoice summary', 'What needs paying?', 'agent', 'Summarise supplier invoices and what to pay this week.'],
  ['Upcoming renewals', 'Avoid surprise charges', 'ask', 'Which contracts renew soon?']
];
const MASCOT = `<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="32" rx="30" ry="11" fill="none" stroke="#3e2549" stroke-width="2" transform="rotate(-25 32 32)"/><ellipse cx="32" cy="32" rx="30" ry="11" fill="none" stroke="#b45489" stroke-width="2" transform="rotate(35 32 32)"/><circle cx="32" cy="32" r="15" fill="#b45489"/><circle cx="26" cy="29" r="3.2" fill="#fff"/><circle cx="38" cy="29" r="3.2" fill="#fff"/><circle cx="26.8" cy="29.4" r="1.5" fill="#3e2549"/><circle cx="38.8" cy="29.4" r="1.5" fill="#3e2549"/><path d="M26 37q6 5 12 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="55" cy="22" r="3.5" fill="#3e2549"/></svg>`;
const improve = p => { p = p.trim().replace(/[.!?]+$/, ''); if (/cancel|save|saving/i.test(p)) return 'Which of our AI tools should we cancel before renewal, how much would we save each month, and what should we check first?'; if (p.length < 65) return `Please ${p.charAt(0).toLowerCase() + p.slice(1)}, including who it is for, the tone, the format and the length.`; return `${p}. Please be specific about the audience, the format and how we will measure success.`; };

function workspace() {
  const tasks = [['New chat', null], ...data.chats.map(c => [c.title, c])];
  $('#view').innerHTML = `<span class="eyebrow">WORKSPACE</span><h1 style="${chatTitle.length > 22 ? 'font-size:clamp(28px,3.2vw,44px);line-height:1' : ''}">${esc(chatTitle.toLowerCase() === 'new chat' ? 'ask your AI' : chatTitle)}<em>${chatTitle === 'New chat' ? '.' : ''}</em></h1><p class="sub">Ask a question, or switch to Agent for a multi-step brief with a PDF. Audit.ly picks the best model for each task. (Demo: simulated, no real AI is called.)</p>
  <div class="chat"><div class="rail">${tasks.map(([t], i) => `<button data-c="${i}" class="${t === chatTitle ? 'on' : ''}">${esc(t)}</button>`).join('')}</div>
  <div class="convo"><div class="msgs" id="msgs"></div><div id="coachbox"></div><div class="live" id="live"></div>
  <div class="composer"><div class="seg"><button data-m="ask" class="${mode === 'ask' ? 'on' : ''}">Ask</button><button data-m="agent" class="${mode === 'agent' ? 'on' : ''}">Agent</button></div>
  <select id="msel" title="Model"><option value="auto">Auto model</option>${Object.entries(MODELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
  <textarea id="q" rows="2" placeholder="${mode === 'agent' ? 'Describe a task for the Agent…' : 'Ask about savings, risks, renewals, ROI…'}"></textarea><button class="btn" id="send">Send ↑</button></div>
  <div class="tag">Answers are generated from your sample data with rules, not an AI model.</div></div></div>`;
  paintMsgs(); paintCoach(); if (busy) $('#send').disabled = true;
}
function msgHtml(m, i) { return m.role === 'user' ? `<div class="msg user">${esc(m.text)}</div>` : `<div class="msg ai"><div class="who">${m.model ? esc(MODELS[m.model]).toUpperCase() + ' · AUTO-SELECTED' : 'AUDIT.LY'}</div>${m.steps ? `<ul class="steps">${m.steps.map((x, j) => `<li style="animation-delay:${j * 90}ms">${esc(x)}</li>`).join('')}</ul>` : ''}<span class="txt">${esc(m.text)}</span>${m.report ? `<div class="row" style="margin-top:10px"><button class="btn" data-pdf="${i}">↓ Download PDF</button><button class="btn ghost" data-prev="${i}">Preview</button></div><div class="card flat hidden" id="pv${i}" style="margin-top:10px;white-space:pre-wrap;font-size:13px">${esc(E.reportLines(m.report).join('\n'))}</div>` : ''}<div class="tag">DEMO · simulated routing · no AI model called</div></div>`; }
function paintMsgs() {
  const box = $('#msgs'); if (!box) return;
  if (!chat.length) { box.innerHTML = `<p style="margin:0;color:var(--mut)">What would you like to do?</p><div class="sugg">${SUGG.map((x, i) => `<button data-s="${i}" style="--i:${i}"><strong>${x[0]}</strong><small>${x[1]}</small></button>`).join('')}</div>`; return; }
  box.innerHTML = chat.map(msgHtml).join(''); box.scrollTop = box.scrollHeight;
}
function paintCoach() {
  const box = $('#coachbox'); if (!box) return;
  box.innerHTML = coach ? `<div class="coach">${MASCOT}<div class="bubble"><div class="lbl">AI COACH</div><strong>How to improve your prompt?</strong><p>Add who it's for, the tone and the length. Try: “${esc(coach.improved)}”</p><div class="row"><button class="btn" data-coach="use">✓ Use it</button><button class="btn ghost" data-coach="skip">× No thanks</button></div></div></div>` : '';
  $('#msgs')?.scrollTo({ top: 1e6 });
}

function liveTip(text) {
  const t = text.trim(), a = analysis(); if (t.length < 4) return '';
  const flagged = a.rows.find(r => r.action === 'Cancel' && t.toLowerCase().includes(r.name.toLowerCase()));
  if (flagged) return `${flagged.name} is flagged to cancel. Cancelling saves ${gbp(flagged.monthlyCost)} a month.`;
  if (/card|password|address|iban|sort code/i.test(t)) return 'Careful: do not paste customer card, address or password details into AI tools.';
  if (t.length < 25) return "Add who it's for, the tone and the length for a better answer.";
  if (mode === 'ask' && /invoice|campaign|channel|audit|brief|report/i.test(t)) return 'Tip: switch to Agent to get a step-by-step brief with a PDF.';
  if (!/\b(for|to|about|which|what|how)\b/i.test(t)) return 'Say what outcome you want, for example "so we can decide before renewal".';
  return 'Looks clear. Press Send and Audit.ly will pick the best model.';
}
function send(text) {
  text = (text || '').trim(); if (busy || coach) return; if (!text) return toast('Type a question or task first.');
  chat.push({ role: 'user', text }); if (chatTitle === 'New chat') chatTitle = text.length > 34 ? text.slice(0, Math.max(12, text.lastIndexOf(' ', 34))).replace(/[\s,.;:]+$/, '') + '…' : text;
  coach = { text, improved: improve(text), index: chat.length - 1 };
  workspace();
}
async function run(text) {
  busy = true; const sel = $('#msel')?.value || 'auto'; $('#send').disabled = true;
  const box = $('#msgs'); const el = document.createElement('div'); el.className = 'msg ai think'; box.append(el);
  const scroll = () => { box.scrollTop = box.scrollHeight; };
  const stage = async (label, ms, extra) => { const d = document.createElement('div'); d.className = 'stage now'; d.innerHTML = `<span class="dot"></span><span>${label}<span class="dots"><i></i><i></i><i></i></span></span>`; el.append(d); scroll(); await sleep(ms); d.className = 'stage done'; d.querySelector('.dots')?.remove(); if (extra) extra(d); };
  el.innerHTML = '<div class="who">AUDIT.LY IS WORKING</div>';
  const { type, list } = rank(text), pick = sel === 'auto' ? list[0].id : sel;
  await stage('Reading your request', 700);
  await stage(`Classifying the task as ${type}`, 800);
  if (sel === 'auto') {
    await stage('Comparing models on fit, quality, cost and speed', 500);
    const top = list[0].score; const m = document.createElement('div'); m.className = 'models';
    m.innerHTML = list.map(x => `<div class="mrow ${x.id === pick ? 'win' : ''}"><span>${MODELS[x.id]}</span><div class="tr"><i style="width:${Math.round(x.score / 5 * 100)}%"></i></div><span>${(x.score).toFixed(1)}</span></div>`).join(''); el.append(m); scroll(); await sleep(1500);
  } else await stage(`Using the ${MODELS[sel]} model you selected`, 600);
  const c = document.createElement('div'); c.innerHTML = `<span class="chosen">★ ${MODELS[pick]} selected${sel === 'auto' ? ' · best match for this task' : ''}</span>`; el.append(c); scroll(); await sleep(800);
  let msg;
  if (mode === 'agent') { const r = E.agent(text, data); const a = r.report.a; msg = { role: 'ai', model: pick, steps: r.steps, report: r.report, text: r.kind === 'audit' ? `Audit complete. You spend ${gbp(a.spend)}/month; recommended ${gbp(a.recommended)}. Potential saving ${gbp(a.saving)}/month. ${r.report.risks.length} risks logged.` : r.report.notes.join(' ') };
    for (const st of r.steps) await stage(st, 450);
  } else msg = { role: 'ai', model: pick, text: E.ask(text, data) };
  const nx = recItems().find(x => !data.done.includes(x.id)); if (nx) msg.text += `\n\nSuggested next step: ${nx.title}.${impactText(nx) ? ' Estimated gain: ' + impactText(nx) + '.' : ''}`;
  await stage('Writing the answer', 600);
  const out = document.createElement('div'); out.style.marginTop = '8px'; el.append(out);
  for (let i = 0; i < msg.text.length; i += 3) { out.textContent = msg.text.slice(0, i + 3); scroll(); await sleep(14); }
  chat.push(msg); busy = false; workspace();
}

/* ---------- Insights ---------- */
const FIX = { 'Value for money': 'Cancel overlapping tools and implement the time-saving recommendations.', 'Team adoption': 'Run the five-minute lessons and remove seats nobody uses.', 'Spend efficiency': 'Cancel the tools flagged on the Recommendation Log before they renew.', 'Risk & compliance': 'Approve or stop high-risk tools and add a data-handling checklist.', 'Energy & water': 'Use shorter prompts, reuse templates and avoid image generation for routine tasks.' };
function insights() {
  const a = analysis(), u = data.usage, sum = k => u.reduce((s, x) => s + (+x[k] || 0), 0), last = u.at(-1) || { prompts: 0, tokensK: 0, kwh: 0, waterL: 0 }, prev = u.at(-2);
  const delta = prev && prev.kwh ? Math.round((last.kwh - prev.kwh) / prev.kwh * 100) : 0;
  const rev = data.tasks.reduce((s, t) => s + t.revenue, 0), tspend = data.tasks.reduce((s, t) => s + t.spend, 0), leads = data.tasks.reduce((s, t) => s + t.leads, 0);
  const r = E.rating(a, u, E.riskRegister(a), data.tasks), L = 503;
  $('#view').innerHTML = `<span class="eyebrow">AI USAGE SNAPSHOT</span><h1>your AI, <em>audited</em></h1><p class="sub">How your team really uses AI: prompts, tokens, subscriptions, credits, and the energy and water footprint, rolled into one rating.</p>
  <div class="rate reveal"><div class="ring"><svg width="180" height="180" viewBox="0 0 180 180"><circle class="bg" cx="90" cy="90" r="80"/><circle class="fg" cx="90" cy="90" r="80" style="--len:${L};stroke-dashoffset:${Math.round(L * (1 - r.score / 100))}"/></svg><div class="g"><div><b>${r.grade}</b><small>${r.score} / 100</small></div></div></div>
  <div><h2 style="color:#fff">Your AI usage rating</h2><div class="parts">${r.parts.map(p => `<div class="part"><span>${p.key}</span><div class="meter"><i style="width:${p.score}%"></i></div><b>${p.score}</b><small>${esc(p.note)}</small></div>`).join('')}</div><p style="margin:14px 0 0;color:#e3d6e8"><b>Biggest opportunity:</b> ${r.weakest.key}. ${FIX[r.weakest.key]}</p></div></div>
  <h2 style="margin-top:22px">How your team uses AI</h2><div class="grid g3 reveal">${kpi('Prompts sent', sum('prompts').toLocaleString('en-GB'), 'last ' + u.length + ' weeks')}${kpi('Tokens used', sum('tokensK').toLocaleString('en-GB') + 'k', last.tokensK + 'k this week')}${kpi('Subscriptions', gbp(a.spend), a.rows.length + ' tools a month')}${kpi('Credits spent', gbp(sum('credits')), 'pay-as-you-go, last ' + u.length + ' weeks')}${kpi('Energy', sum('kwh').toFixed(1) + ' kWh', (delta === 0 ? 'no change' : (delta > 0 ? '↑ ' : '↓ ') + Math.abs(delta) + '%') + ' vs last week', delta <= 0 ? 'good' : 'warn')}${kpi('Water', sum('waterL').toFixed(1) + ' L', 'cooling estimate')}</div>
  <div class="grid g2" style="margin-top:14px"><div class="card"><h2>Prompts per week</h2>${bars(u.map(x => [x.week, x.prompts]))}</div><div class="card"><h2>Energy (kWh) per week</h2>${bars(u.map(x => [x.week, x.kwh]))}<p class="tag">Estimates from usage, not metered readings.</p></div><div class="card"><h2>Water (litres) per week</h2>${bars(u.map(x => [x.week, x.waterL]))}</div><div class="card"><h2>Credits (£) per week</h2>${bars(u.map(x => [x.week, x.credits || 0]))}</div></div>
  <h2 style="margin-top:22px">Value of your AI</h2><div class="grid g3 reveal">${kpi('Potential saving', gbp(a.saving), gbp(a.saving * 12) + ' a year', 'good')}${kpi('Staff adoption', a.adoption + '%', a.unusedSeats + ' unused seats', a.adoption < 60 ? 'warn' : 'good')}${kpi('Hours recovered', a.hours + ' h', 'worth ' + gbp(a.timeValue) + ' / month')}${kpi('Net value', gbp(a.netValue), 'time value minus subscriptions', a.netValue >= 0 ? 'good' : 'bad')}${kpi('Leads produced', leads, 'attributed to AI tasks')}${kpi('Revenue produced', gbp(rev), tspend ? (rev / tspend).toFixed(1) + '× task spend' : '')}</div>
  <div class="card" style="margin-top:14px"><h2>Tool scorecard</h2><div class="wrap"><table><thead><tr><th>Tool</th><th>Cost</th><th>Adoption</th><th>Hours saved</th><th>ROI</th><th>Decision</th></tr></thead><tbody>${a.rows.map(x => `<tr><td><b>${esc(x.name)}</b><br><small>${esc(x.category)}</small></td><td>${gbp(x.monthlyCost)}</td><td><div class="meter"><i style="width:${x.util * 100}%"></i></div>${Math.round(x.util * 100)}%</td><td>${x.hoursSaved}</td><td class="${x.roi >= 0 ? 'good' : 'bad'}">${x.roi}%</td><td><span class="pill ${x.action}">${x.action}</span></td></tr>`).join('')}</tbody></table></div>
  <div class="row" style="margin-top:12px"><label>Value of an hour: £<input type="number" id="hv" value="${hourly}" min="0" style="width:80px"></label><button class="btn ghost" id="exp">Export audit PDF</button></div></div>`;
}

/* ---------- Recommendations ---------- */
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48);
function recItems() {
  const a = analysis(), out = [];
  a.rows.filter(r => r.action === 'Cancel').forEach(r => out.push({ t: 'money', icon: '£', title: `Cancel ${r.name}`, detail: r.flags.join(' · '), benefit: `Save ${gbp(r.monthlyCost)} a month (${gbp(r.monthlyCost * 12)} a year)`, effort: 'Low effort', score: 90 + r.monthlyCost / 10, when: r.daysToRenewal >= 0 ? `Before ${r.renewal}` : '', monthly: r.monthlyCost }));
  a.rows.filter(r => r.action === 'Review').forEach(r => out.push({ t: 'money', icon: '£', title: `Review ${r.name} before it renews`, detail: r.flags.join(' · '), benefit: `${gbp(r.monthlyCost)} a month at stake`, effort: 'Low effort', score: 60 + (r.daysToRenewal >= 0 ? 30 - r.daysToRenewal : 0), when: r.daysToRenewal >= 0 ? `Renews ${r.renewal}` : '' }));
  E.riskRegister(a).forEach(r => out.push({ t: 'risk', icon: '!', title: r.risk, detail: r.control, benefit: `${r.level} risk`, effort: 'Medium effort', score: r.level === 'High' ? 85 : r.level === 'Medium' ? 55 : 30, when: '' }));
  data.tasks.forEach(t => (t.recs || []).forEach(r => { const risky = /data|safe|missed|human/i.test(r[0] + r[1]); out.push({ t: risky ? 'risk' : 'time', icon: risky ? '!' : '⏱', title: r[0], detail: 'From task: ' + t.name, benefit: r[1], effort: 'Quick win', score: 45 + (r[2] ? r[2].hours : 0), when: '', impact: r[2] }); }));
  E.lessons(a).forEach(l => out.push({ t: 'learn', icon: '✎', title: `Five-minute lesson: ${l.tool}`, detail: l.lesson, benefit: 'Human check: ' + l.humanCheck, effort: '5 minutes', score: 35, when: '' }));
  out.forEach(x => x.id = x.t + ':' + slug(x.title));
  return out.sort((x, y) => y.score - x.score);
}
const impactText = x => { const m = E.impactOf(x), p = []; if (m.money) p.push('+' + gbp(m.money) + '/mo saved'); if (m.hours) p.push('+' + m.hours + ' h/mo'); if (m.leads) p.push('+' + m.leads + ' leads/mo'); if (m.revenue) p.push('+' + gbp(m.revenue) + ' revenue/mo'); return p.join(' · '); };
const FILTERS = [['all', 'All'], ['money', 'Save money'], ['time', 'Save time'], ['risk', 'Reduce risk'], ['learn', 'Learn']];
function recs() {
  const a = analysis(), all = recItems(), list = filt === 'all' ? all : all.filter(x => x.t === filt), done = data.done;
  const p = E.roiProgress(a, data.tasks, all, done), fit = E.processFit(a), next = all.find(x => !done.includes(x.id));
  const dlt = (n, b, f = v => v) => n === b ? '' : `<span class="delta good">${n > b ? '↑' : '↓'} ${f(Math.abs(n - b))}</span>`;
  $('#view').innerHTML = `<span class="eyebrow">ACTION CENTRE</span><h1>your next <em>moves</em></h1><p class="sub">Which tools suit which process, how to use them better, and what each change is worth. Tick actions as you do them and your ROI updates.</p>
  <div class="tracker reveal"><h2>ROI of your AI, live</h2><p class="tag" style="margin:0">${p.doneCount} of ${all.length} actions implemented. (time saved × ${gbp(a.hourly)}/hour + revenue − AI spend) ÷ AI spend. Estimates, not guarantees.</p>
  <div class="grid g3"><div class="kpi"><span>ROI of your AI</span><strong data-count="${p.roiNow}" data-suf="%">0%</strong><small>was ${p.roiBase}% ${dlt(p.roiNow, p.roiBase, v => v + ' pts')}</small></div><div class="kpi"><span>Time saved / month</span><strong data-count="${p.now.hours}" data-suf=" h">0</strong><small>was ${p.base.hours} h ${dlt(p.now.hours, p.base.hours, v => v + ' h')}</small></div><div class="kpi"><span>Leads produced / month</span><strong data-count="${p.now.leads}">0</strong><small>was ${p.base.leads} ${dlt(p.now.leads, p.base.leads)}</small></div><div class="kpi"><span>Revenue generated / month</span><strong data-count="${p.now.revenue}" data-pre="£">£0</strong><small>was ${gbp(p.base.revenue)} ${dlt(p.now.revenue, p.base.revenue, v => gbp(v))}</small></div><div class="kpi"><span>AI spend / month</span><strong data-count="${p.now.spend}" data-pre="£">£0</strong><small>was ${gbp(p.base.spend)} ${dlt(p.base.spend, p.now.spend, v => gbp(v))}</small></div></div></div>
  <div class="assist">${MASCOT}<div class="bubble"><div class="lbl">AI COACH · LIVE SUGGESTION</div>${next ? `<p style="margin:4px 0 0"><b>Next best step:</b> ${esc(next.title)}. ${esc(impactText(next) || next.benefit)}.</p>` : '<p style="margin:4px 0 0">All actions done. Re-run the audit at day 30 to confirm the results with real numbers.</p>'}</div></div>
  <h2>Best tool for each process</h2><div class="grid g2" style="margin-bottom:22px">${fit.map((f, i) => `<div class="card reveal" style="--i:${Math.min(i, 8)}"><span class="pill Keep">Use</span> <b style="font-size:17px">${esc(f.tool)}</b> <small style="color:var(--mut)">for ${esc(f.process)}</small><p style="margin:8px 0 6px"><b>How to use it better:</b> ${esc(f.tip)}</p><small style="color:var(--mut)">${f.hours} h saved a month · ${f.adoption}% of seats active${f.drop.length ? ' · replaces ' + esc(f.drop.join(', ')) + ' (save ' + gbp(f.saving) + '/mo)' : ''}</small></div>`).join('')}</div>
  <div class="hero"><div><span>You could save</span><strong class="acc" data-count="${a.saving * 12}" data-pre="£">£0</strong><small>a year</small></div><div><span>Actions waiting</span><strong data-count="${all.length - p.doneCount}">0</strong><small>across ${new Set(all.map(x => x.t)).size} areas</small></div><div><span>High-priority risks</span><strong data-count="${all.filter(x => x.benefit === 'High risk' && !done.includes(x.id)).length}">0</strong><small>fix these first</small></div></div>
  <h2>Your 90-day roadmap</h2><div class="road">${[['Week 1', 'Confirm owners, contracts and data permissions'], ['Weeks 2–3', 'Run the five-minute lessons on real work'], ['Day 30', 'Review adoption, hours saved and spend'], ['Day 90', 'Keep, consolidate, renegotiate or stop each tool']].map((x, i) => `<div class="reveal" style="--i:${i}"><b>${x[0]}</b><small>${x[1]}</small></div>`).join('')}</div>
  <div class="chips">${FILTERS.map(([k, l]) => `<button class="chip ${k === filt ? 'on' : ''}" data-f="${k}">${l} (${k === 'all' ? all.length : all.filter(x => x.t === k).length})</button>`).join('')}</div>
  ${list.map((x, i) => `<div class="card rc ${x.t} ${done.includes(x.id) ? 'done' : ''} reveal" style="--i:${Math.min(i, 8)}"><div class="ic">${x.icon}</div><div><h3>${esc(x.title)}</h3><p>${esc(x.detail)}</p><span class="benefit">› ${esc(x.benefit)}</span>${impactText(x) ? `<span class="benefit est">≈ ${esc(impactText(x))}</span>` : ''}</div><div class="meta">${esc(x.effort)}<br>${esc(x.when)}<br><button class="btn ${done.includes(x.id) ? 'ghost' : ''} noarrow" data-done="${esc(x.id)}">${done.includes(x.id) ? '✓ Done' : 'Mark done'}</button></div></div>`).join('') || '<p class="sub">Nothing here yet.</p>'}`;
  countUp();
}
function countUp() { document.querySelectorAll('[data-count]').forEach(el => { const end = +el.dataset.count, pre = el.dataset.pre || '', suf = el.dataset.suf || '', t0 = performance.now(); const tick = n => { const q = Math.min(1, (n - t0) / 1100), v = Math.round(end * (1 - Math.pow(1 - q, 3))); el.textContent = pre + v.toLocaleString('en-GB') + suf; if (q < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }); }

/* ---------- Connections ---------- */
function connect() {
  const a = analysis(), byName = new Map(a.rows.map(r => [r.name, r]));
  const covered = new Set(); data.connections.filter(c => c.on).forEach(c => c.tools.forEach(n => covered.add(n)));
  const cov = a.rows.filter(r => covered.has(r.name)), miss = a.rows.filter(r => !covered.has(r.name));
  const pct = a.spend ? Math.round(cov.reduce((x, r) => x + r.monthlyCost, 0) / a.spend * 100) : 0;
  const fix = miss.map(r => ({ r, c: data.connections.find(c => !c.on && c.tools.includes(r.name)) })).filter(x => x.c);
  const on = data.connections.filter(c => c.on).length;
  const tool = (n, cid) => { const r = byName.get(n); return r ? `<span class="tchip">${esc(n)} <small>${gbp(r.monthlyCost)}/mo · ${Math.round(r.util * 100)}% used</small><button data-unlink="${esc(cid)}|${esc(n)}" title="Unlink ${esc(n)}" aria-label="Unlink ${esc(n)}">×</button></span>` : ''; };
  $('#view').innerHTML = `<span class="eyebrow">INTEGRATION CENTRE</span><h1>connect your <em>tools</em></h1><p class="sub">Add or remove the AI providers and work platforms Audit.ly should audit. Each one is linked to the tools in your inventory. Prototype: nothing is really connected and no data is accessed.</p>
  <div class="hero reveal"><div><span>Audit coverage</span><strong class="acc" data-count="${pct}" data-suf="%">0%</strong><small>of your monthly AI spend</small></div><div><span>Connected sources</span><strong data-count="${on}">0</strong><small>of ${data.connections.length} available</small></div><div><span>Tools covered</span><strong data-count="${cov.length}">0</strong><small>of ${a.rows.length} in your inventory</small></div></div>
  <div class="assist">${MASCOT}<div class="bubble"><div class="lbl">AI COACH · COVERAGE</div>${miss.length ? `<p style="margin:4px 0 0"><b>Not yet covered:</b> ${esc(miss.map(r => r.name + ' (' + gbp(r.monthlyCost) + '/mo)').join(', '))}. ${fix.length ? 'Connecting ' + esc([...new Set(fix.map(x => x.c.name))].join(' or ')) + ' would bring ' + (fix.length === 1 ? 'it' : 'them') + ' into the audit.' : 'Link them to a connection below.'}</p>` : '<p style="margin:4px 0 0">Every tool in your inventory is covered by a connected source.</p>'}</div></div>
  <form id="addconn" class="card flat row" style="margin-bottom:16px"><input name="name" placeholder="Platform or AI name, e.g. Perplexity" required style="flex:1;min-width:200px"><select name="type"><option>AI provider</option><option>Work platform</option></select><button class="btn">+ Add</button></form>
  <div class="nodes">${data.connections.map((c, i) => { const ts = c.tools.map(n => byName.get(n)).filter(Boolean), cost = ts.reduce((x, r) => x + r.monthlyCost, 0), seats = ts.reduce((x, r) => x + r.seats, 0), act = ts.reduce((x, r) => x + r.activeUsers, 0), hrs = ts.reduce((x, r) => x + r.hoursSaved, 0), free = a.rows.filter(r => !c.tools.includes(r.name));
    return `<div class="node ${c.on ? 'on' : ''}" style="--i:${i}"><button class="x" data-rm="${esc(c.id)}" title="Remove ${esc(c.name)}" aria-label="Remove ${esc(c.name)}">×</button><div class="logo">${esc(c.name.charAt(0).toUpperCase())}</div><strong>${esc(c.name)}</strong><br><small style="color:var(--mut)">${esc(c.type)}${c.model ? ' · ' + esc(c.model) + ' model' : ''} · demo</small>
    <p class="prov"><b>Provides:</b> ${esc(c.provides || 'Usage evidence (demo)')}</p>
    ${ts.length ? `<div class="tchips">${c.tools.map(n => tool(n, c.id)).join('')}</div><p class="cstat">${ts.length} tool${ts.length > 1 ? 's' : ''} · ${gbp(cost)}/mo · ${act} of ${seats} seats active · ${hrs} h saved/mo</p>` : '<p class="cstat">No tools linked yet.</p>'}
    ${free.length ? `<select class="linksel" data-link="${esc(c.id)}" aria-label="Link a tool to ${esc(c.name)}"><option value="">+ Link a tool…</option>${free.map(r => `<option>${esc(r.name)}</option>`).join('')}</select>` : ''}
    <div style="margin-top:12px"><button class="btn ${c.on ? '' : 'ghost'}" data-conn="${esc(c.id)}">${c.on ? '● Demo active' : 'Use in demo'}</button></div></div>`; }).join('') || '<p class="sub">No platforms yet. Add one above.</p>'}</div>
  <p class="tag">A real integration would need OAuth permissions, provider usage APIs, secure token storage and an agreed data-retention policy.</p>`;
  countUp();
}

/* ---------- Data ---------- */
function dataPage() {
  const ds = DATASETS[dsKey], rows = data[dsKey];
  const input = ([f, t]) => Array.isArray(t) ? `<label>${f}<select name="${f}">${t.map(o => `<option>${o}</option>`).join('')}</select></label>` : `<label>${f}<input name="${f}" type="${t}" ${t === 'number' ? 'step="any" value="0"' : ''}></label>`;
  $('#view').innerHTML = `<span class="eyebrow">DUMMY DATA</span><h1>data <em>editor</em></h1><p class="sub">Add, import or edit sample data. Every page updates instantly. Saved in this browser only.</p>
  <div class="row"><select id="ds">${Object.entries(DATASETS).map(([k, v]) => `<option value="${k}" ${k === dsKey ? 'selected' : ''}>${v.label} (${data[k].length})</option>`).join('')}</select>
  <button class="btn ghost" id="reset">Reset to sample data</button><button class="btn ghost" id="expjson">Export JSON</button><button class="btn ghost" id="impjson">Import JSON</button><input type="file" id="jsonfile" accept=".json" hidden></div>
  <div class="card" style="margin-top:14px"><h2>Add a row to ${ds.label}</h2><form id="addform"><div class="form">${ds.fields.map(input).join('')}</div><button class="btn">Add row</button></form></div>
  <div class="card" style="margin-top:14px"><h2>Paste CSV</h2><p class="sub" style="margin:0 0 8px">Header row: <code>${ds.fields.map(f => f[0]).join(',')}</code></p><textarea id="csv" rows="4" style="width:100%" placeholder="Paste CSV rows here"></textarea><div class="row" style="margin-top:8px"><button class="btn" id="csvadd">Append rows</button><button class="btn ghost" id="csvrep">Replace all rows</button><button class="btn ghost" id="csvex">Fill with example</button></div></div>
  <div class="card wrap" style="margin-top:14px"><h2>${ds.label}</h2><table><thead><tr>${ds.fields.map(f => `<th>${f[0]}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((r, i) => `<tr>${ds.fields.map(([f]) => `<td>${esc(r[f])}</td>`).join('')}<td><button class="btn danger" data-del="${i}">Delete</button></td></tr>`).join('') || `<tr><td colspan="${ds.fields.length + 1}">No rows yet.</td></tr>`}</tbody></table></div>`;
}
const coerce = (ds, r) => { const o = { ...r }; ds.fields.forEach(([f, t]) => { if (t === 'number') o[f] = Number(String(r[f] ?? '').replace(/[£,]/g, '')) || 0; }); if (dsKey === 'tools') return E.toTool(r); return o; };

/* ---------- Events ---------- */
const render = () => { nav(); ({ workspace, insights, recs, connect, data: dataPage }[page] || workspace)(); };
function download(name, text, type) { const u = URL.createObjectURL(new Blob([text], { type })); const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 15000); }
const pdfFor = r => download('Audit.ly-' + r.kind + '-brief.pdf', E.makePdf(E.reportLines(r)), 'application/pdf');
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if (d.p) { page = d.p; render(); }
  else if (d.m) { if (busy || coach) return; mode = d.m; const v = $('#q')?.value; workspace(); if (v) $('#q').value = v; }
  else if (d.s) { const x = SUGG[d.s]; mode = x[2]; send(x[3]); }
  else if (d.c !== undefined) { if (busy || coach) return; const c = data.chats[d.c - 1]; if (!c) { chat = []; chatTitle = 'New chat'; } else { chatTitle = c.title; chat = [{ role: 'user', text: c.q }, { role: 'ai', text: c.a }]; } workspace(); }
  else if (t.id === 'send') send($('#q').value);
  else if (d.coach) { const c = coach; coach = null; if (d.coach === 'use') chat[c.index].text = c.improved; workspace(); run(chat[c.index].text); }
  else if (d.f) { filt = d.f; recs(); }
  else if (d.done) { const i = data.done.indexOf(d.done); if (i < 0) { data.done.push(d.done); toast('Marked done. ROI estimate updated.'); } else { data.done.splice(i, 1); toast('Marked as not done.'); } save(); recs(); }
  else if (d.unlink) { const [cid, n] = d.unlink.split('|'), c = data.connections.find(x => x.id === cid); c.tools = c.tools.filter(x => x !== n); save(); connect(); toast(n + ' unlinked from ' + c.name + '.'); }
  else if (d.rm) { data.connections = data.connections.filter(x => x.id !== d.rm); save(); connect(); toast('Removed from demo.'); }
  else if (d.pdf) pdfFor(chat[d.pdf].report);
  else if (d.prev) $('#pv' + d.prev).classList.toggle('hidden');
  else if (t.id === 'exp') pdfFor(E.agent('ai audit', data).report);
  else if (d.conn) { const c = data.connections.find(x => x.id === d.conn); c.on = !c.on; save(); connect(); toast(c.on ? 'Demo connection enabled. No account was connected.' : 'Demo connection disabled.'); }
  else if (d.del !== undefined) { data[dsKey].splice(+d.del, 1); save(); dataPage(); toast('Row deleted.'); }
  else if (t.id === 'reset') { if (confirm('Replace all data with the original sample data?')) { data = clone(window.AUDITLY_SEED); data.done = []; save(); dataPage(); toast('Sample data restored.'); } }
  else if (t.id === 'expjson') download('auditly-data.json', JSON.stringify(data, null, 2), 'application/json');
  else if (t.id === 'impjson') $('#jsonfile').click();
  else if (['csvadd', 'csvrep'].includes(t.id)) { try { const rows = E.csvToRows($('#csv').value).map(r => coerce(DATASETS[dsKey], r)); data[dsKey] = t.id === 'csvrep' ? rows : data[dsKey].concat(rows); save(); dataPage(); toast(rows.length + ' row(s) imported.'); } catch (err) { toast(err.message); } }
  else if (t.id === 'csvex') $('#csv').value = DATASETS[dsKey].fields.map(f => f[0]).join(',') + '\n' + ({ tools: 'Chat Helper,General drafting,40,2,2,3,2027-02-01,Operations,Low,yes', tasks: 'Price list update,ChatBot Plus,20,0.5,0,0', usage: 'W47,170,460,28,1.3,2.4', campaigns: 'Events,300,150,12,1500', invoices: 'Seed Co,INV-900,2026-12-02,150,To pay' }[dsKey]);
});
document.addEventListener('submit', e => { if (e.target.id === 'addconn') { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)), name = f.name.trim(); if (!name) return; if (data.connections.some(c => c.name.toLowerCase() === name.toLowerCase())) return toast(name + ' is already in the list.'); data.connections.push({ id: 'c' + Date.now(), name, type: f.type, on: true, provides: f.type === 'AI provider' ? 'Prompts, tokens and credits (demo)' : 'Seats and activity (demo)', tools: [] }); save(); connect(); toast(name + ' added (demo only).'); return; }
  if (e.target.id !== 'addform') return; e.preventDefault(); try { const r = Object.fromEntries(new FormData(e.target)); data[dsKey].push(coerce(DATASETS[dsKey], r)); save(); dataPage(); toast('Row added.'); } catch (err) { toast(err.message); } });
document.addEventListener('change', e => {
  if (e.target.dataset.link !== undefined) { const c = data.connections.find(x => x.id === e.target.dataset.link), n = e.target.value; if (c && n) { c.tools.push(n); save(); connect(); toast(n + ' linked to ' + c.name + '.'); } return; }
  if (e.target.id === 'ds') { dsKey = e.target.value; dataPage(); }
  if (e.target.id === 'hv') { hourly = Math.max(0, Number(e.target.value) || 0); insights(); }
  if (e.target.id === 'jsonfile') { const f = e.target.files[0]; if (!f) return; f.text().then(t => { const j = JSON.parse(t); if (!Array.isArray(j.tools)) throw 0; data = { ...clone(window.AUDITLY_SEED), ...j }; save(); dataPage(); toast('Data imported.'); }).catch(() => toast('That file is not valid Audit.ly JSON.')); }
});
document.addEventListener('input', e => { if (e.target.id !== 'q') return; const l = $('#live'), m = liveTip(e.target.value); if (l && l.dataset.m !== m) { l.dataset.m = m; l.innerHTML = m ? `<b>LIVE TIP</b><span>${esc(m)}</span>` : ''; } });
document.addEventListener('keydown', e => { if (e.target.id === 'q' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(e.target.value); } });
window.addEventListener('hashchange', () => { page = location.hash === '#data' ? 'data' : page; render(); });
render();
})();
