// Audit.ly engine: pure, deterministic, no network. Works in browser and Node.
(function (root) {
  const HOURLY_VALUE = 25; // £/hour assumed value of staff time (editable in app)
  const round = (n, d = 2) => Number(Number(n).toFixed(d));
  const gbp = n => '£' + Number(n).toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);

  function analyseTools(tools, today, hourly = HOURLY_VALUE) {
    const byCat = {};
    tools.forEach(t => (byCat[t.category] = byCat[t.category] || []).push(t));
    const rows = tools.map(t => {
      const util = t.seats ? t.activeUsers / t.seats : 0;
      const value = t.hoursSaved * hourly;
      const roi = t.monthlyCost ? round((value - t.monthlyCost) / t.monthlyCost * 100, 0) : 0;
      const peers = byCat[t.category].filter(p => p !== t);
      const best = byCat[t.category].slice().sort((a, b) => b.hoursSaved - a.hoursSaved)[0];
      const duplicate = peers.length > 0 && best !== t;
      const flags = [];
      if (duplicate) flags.push('Duplicate of ' + best.name);
      if (util < 0.5) flags.push('Low adoption (' + Math.round(util * 100) + '%)');
      if (value < t.monthlyCost) flags.push('Costs more than time saved');
      if (t.dataRisk === 'High' && !t.approved) flags.push('High data risk, not approved');
      const days = daysBetween(today, t.renewal);
      if (days >= 0 && days <= 30) flags.push('Renews in ' + days + ' days');
      let action = 'Keep';
      const keeper = peers.length > 0 && best === t;
      if (keeper) flags.unshift('Keep as the one shared ' + t.category.toLowerCase() + ' tool');
      if (duplicate || (!keeper && value < t.monthlyCost && util <= 0.5)) action = 'Cancel';
      else if (flags.some(f => !f.startsWith('Keep as'))) action = 'Review';
      return { ...t, util: round(util, 2), value, roi, flags, action, daysToRenewal: days };
    });
    const spend = rows.reduce((s, r) => s + r.monthlyCost, 0);
    const saving = rows.filter(r => r.action === 'Cancel').reduce((s, r) => s + r.monthlyCost, 0);
    const hours = rows.reduce((s, r) => s + r.hoursSaved, 0);
    const seats = rows.reduce((s, r) => s + r.seats, 0), active = rows.reduce((s, r) => s + r.activeUsers, 0);
    return { rows, spend, saving, recommended: spend - saving, hours, timeValue: hours * hourly,
      netValue: hours * hourly - spend, adoption: seats ? Math.round(active / seats * 100) : 0,
      unusedSeats: seats - active, hourly };
  }

  function riskRegister(a) {
    const r = [];
    a.rows.filter(x => x.dataRisk === 'High' && !x.approved).forEach(x => r.push({ level: 'High', risk: x.name + ' handles high-risk data but is not approved', control: 'Approve with a data-handling checklist, or stop using it. Owner: ' + x.owner + '.' }));
    a.rows.filter(x => x.daysToRenewal >= 0 && x.daysToRenewal <= 30).forEach(x => r.push({ level: x.action === 'Cancel' ? 'High' : 'Medium', risk: x.name + ' renews on ' + x.renewal + ' (' + x.daysToRenewal + ' days)', control: x.action === 'Cancel' ? 'Give notice before renewal. Saves ' + gbp(x.monthlyCost) + '/month.' : 'Confirm it is still needed before renewal.' }));
    const owners = {}; a.rows.forEach(x => owners[x.owner] = (owners[x.owner] || 0) + 1);
    Object.entries(owners).filter(([, n]) => n >= 3).forEach(([o, n]) => r.push({ level: 'Medium', risk: o + ' owns ' + n + ' tools (staff dependency)', control: 'Document prompts and pair a second person with each tool.' }));
    a.rows.filter(x => x.activeUsers === 1 && x.seats > 1).forEach(x => r.push({ level: 'Low', risk: 'Only one person actively uses ' + x.name, control: 'Run a five-minute lesson for the other seat holders or reduce seats.' }));
    const order = { High: 0, Medium: 1, Low: 2 };
    return r.sort((p, q) => order[p.level] - order[q.level]);
  }

  function scorecard(a) {
    const target = Math.min(100, a.adoption + 28);
    return [
      { metric: 'Monthly AI spend', baseline: gbp(a.spend), target: gbp(a.recommended), day30: gbp(Math.round((a.spend + a.recommended) / 2)), day90: 'Pending' },
      { metric: 'Weekly staff adoption', baseline: a.adoption + '%', target: target + '%', day30: Math.round((a.adoption + target) / 2) + '%', day90: 'Pending' },
      { metric: 'Hours recovered / month', baseline: a.hours + '', target: Math.round(a.hours * 1.5) + '', day30: Math.round(a.hours * 1.25) + '', day90: 'Pending' },
      { metric: 'Net value of AI / month', baseline: gbp(a.netValue), target: gbp(Math.round(a.netValue + a.saving + a.hours * 0.5 * a.hourly)), day30: 'Measure', day90: 'Pending' }
    ];
  }

  const lessons = a => a.rows.filter(r => r.action !== 'Cancel' && r.util < 0.8).slice(0, 3).map(r => ({ tool: r.name, lesson: 'Five minutes: use the role, context, task, format prompt pattern on a real ' + r.category.toLowerCase() + ' task.', humanCheck: 'staff member checks facts and confidential data before sharing' }));

  function campaign(rows) {
    const t = { spend: 0, clicks: 0, leads: 0, revenue: 0 };
    const ch = rows.map(r => { Object.keys(t).forEach(k => t[k] += +r[k] || 0); return { ...r, cpl: r.leads ? round(r.spend / r.leads) : null, roas: r.spend ? round(r.revenue / r.spend) : null }; });
    t.cpl = t.leads ? round(t.spend / t.leads) : null; t.roas = t.spend ? round(t.revenue / t.spend) : null;
    return { channels: ch, total: t };
  }

  function invoices(rows, today) {
    const open = rows.filter(r => r.status !== 'Paid').map(r => ({ ...r, days: daysBetween(today, r.due) })).sort((a, b) => a.days - b.days);
    return { open, overdue: open.filter(r => r.days < 0), dueSoon: open.filter(r => r.days >= 0 && r.days <= 7), totalOpen: open.reduce((s, r) => s + r.amount, 0) };
  }


  // ---- Which tool suits which process, and how to use it better ----
  const TIPS = { 'General drafting': 'Save a brand-voice prompt. Always state audience, tone and length, then edit before sending.', 'Meeting notes': 'Use one agenda template. Mark decisions separately from ideas and have the owner approve.', 'Reporting': 'Keep KPI definitions fixed each week and ask for "what changed and what to do next".', 'Social media': 'Plan a week of posts in one sitting; reuse a caption format with one call to action.', 'Customer email': 'Draft replies to common questions, then have a person check before sending. Never paste card or address details.', 'Finance admin': 'Match every extracted figure to the invoice and keep a human approval before payment reminders.' };
  function processFit(a) {
    const g = {}; a.rows.forEach(r => (g[r.category] = g[r.category] || []).push(r));
    return Object.entries(g).map(([process, tools]) => {
      const best = tools.slice().sort((x, y) => (y.hoursSaved - x.hoursSaved) || (x.monthlyCost - y.monthlyCost))[0];
      const drop = tools.filter(t => t !== best);
      return { process, tool: best.name, hours: best.hoursSaved, adoption: Math.round(best.util * 100), drop: drop.map(t => t.name), saving: drop.reduce((s, t) => s + t.monthlyCost, 0), tip: TIPS[process] || 'Write down the steps, add one real example to the prompt and check outputs before use.' };
    }).sort((x, y) => y.hours - x.hours);
  }

  // ---- ROI: baseline vs after the recommended changes are implemented ----
  function impactOf(item) {
    if (item.impact) return { hours: item.impact.hours || 0, leads: item.impact.leads || 0, revenue: item.impact.revenue || 0, money: 0 };
    if (item.t === 'money' && item.title.startsWith('Cancel')) return { hours: 0, leads: 0, revenue: 0, money: item.monthly || 0 };
    if (item.t === 'learn') return { hours: 2, leads: 0, revenue: 0, money: 0 };
    return { hours: 0, leads: 0, revenue: 0, money: 0 };
  }
  function roiProgress(a, tasks, items, done) {
    const base = { hours: a.hours, leads: tasks.reduce((s, t) => s + (t.leads || 0), 0), revenue: tasks.reduce((s, t) => s + (t.revenue || 0), 0), spend: a.spend };
    const add = { hours: 0, leads: 0, revenue: 0, money: 0 };
    items.filter(i => done.includes(i.id)).forEach(i => { const m = impactOf(i); Object.keys(add).forEach(k => add[k] += m[k]); });
    const roi = (hours, revenue, spend) => spend ? round(((hours * a.hourly + revenue) - spend) / spend * 100, 0) : 0;
    const now = { hours: base.hours + add.hours, leads: base.leads + add.leads, revenue: base.revenue + add.revenue, spend: base.spend - add.money };
    return { base, add, now, roiBase: roi(base.hours, base.revenue, base.spend), roiNow: roi(now.hours, now.revenue, now.spend), doneCount: items.filter(i => done.includes(i.id)).length };
  }

  // ---- Usage rating: how the team really uses AI (0-100 and A-E) ----
  function rating(a, usage, risks, tasks) {
    const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
    const l0 = usage.at(-1) || {}, last = { prompts: Number(l0.prompts) || 1, kwh: Number(l0.kwh) || 0, waterL: Number(l0.waterL) || 0 };
    const rev = (tasks || []).reduce((s, t) => s + (t.revenue || 0), 0);
    const roi = a.spend ? ((a.timeValue + rev) - a.spend) / a.spend * 100 : 0;
    const whPer = last.kwh * 1000 / Math.max(1, last.prompts), mlPer = last.waterL * 1000 / Math.max(1, last.prompts);
    const risk = clamp(100 - risks.filter(r => r.level === 'High').length * 15 - risks.filter(r => r.level === 'Medium').length * 6 - risks.filter(r => r.level === 'Low').length * 2);
    const parts = [
      { key: 'Value for money', w: .25, score: Math.round(clamp(roi / 6)), note: 'ROI of ' + Math.round(roi) + '%' },
      { key: 'Team adoption', w: .2, score: a.adoption, note: a.adoption + '% of seats active' },
      { key: 'Spend efficiency', w: .15, score: Math.round(100 - (a.spend ? a.saving / a.spend * 100 : 0)), note: gbp(a.saving) + ' a month looks wasted' },
      { key: 'Risk & compliance', w: .15, score: Math.round(risk), note: risks.length + ' open risks' },
      { key: 'Energy & water', w: .25, score: Math.round((clamp(100 - (whPer - 3) * 10) + clamp(100 - (mlPer - 8) * 3)) / 2), note: whPer.toFixed(1) + ' Wh and ' + mlPer.toFixed(0) + ' ml per prompt' }
    ];
    const score = Math.round(parts.reduce((s, p) => s + p.score * p.w, 0));
    const grade = score >= 85 ? 'A' : score >= 70 ? 'B' : score >= 55 ? 'C' : score >= 40 ? 'D' : 'E';
    const weakest = parts.slice().sort((x, y) => x.score - y.score)[0];
    return { score, grade, parts, weakest };
  }

  function csvToRows(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) throw new Error('Add a header row and at least one data row.');
    const split = l => { const out = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(c.trim()); c = ''; } else c += ch; } out.push(c.trim()); return out; };
    const head = split(lines[0]);
    return lines.slice(1).map(l => Object.fromEntries(split(l).map((v, i) => [head[i], v])));
  }
  function toTool(r) {
    const n = k => { const v = Number(String(r[k] ?? '').replace(/[£,]/g, '')); return Number.isFinite(v) ? v : 0; };
    if (!r.name) throw new Error('Each tool needs a name.');
    return { name: r.name, category: r.category || 'Other', monthlyCost: n('monthlyCost'), seats: n('seats') || 1, activeUsers: n('activeUsers'), hoursSaved: n('hoursSaved'),
      renewal: r.renewal || '2027-01-01', owner: r.owner || 'Unassigned', dataRisk: ['Low', 'Medium', 'High'].includes(r.dataRisk) ? r.dataRisk : 'Medium', approved: /^(true|yes|y|1)$/i.test(String(r.approved ?? 'false')) };
  }

  // Local "Ask": answers from the user's own data using keyword rules. No AI involved.
  function ask(q, data) {
    const a = analyseTools(data.tools, data.today), s = q.toLowerCase();
    const cancel = a.rows.filter(r => r.action === 'Cancel');
    if (/cancel|save|saving|waste|duplicate|cut/.test(s)) return cancel.length ? `Based on your tool list, you could cancel ${cancel.map(r => r.name).join(', ')} and save about ${gbp(a.saving)} a month (${gbp(a.saving * 12)} a year). ${cancel.map(r => r.name + ': ' + r.flags.join('; ')).join('. ')}.` : 'No clear cancellations. Every tool earns its cost or has no overlapping alternative.';
    if (/risk|safe|data|privacy|gdpr/.test(s)) { const r = riskRegister(a).slice(0, 3); return 'Top risks right now: ' + r.map(x => x.risk).join('; ') + '. Start with the first one.'; }
    if (/renew|contract/.test(s)) { const r = a.rows.filter(x => x.daysToRenewal >= 0).sort((p, q) => p.daysToRenewal - q.daysToRenewal).slice(0, 3); return 'Next renewals: ' + r.map(x => `${x.name} on ${x.renewal} (${gbp(x.monthlyCost)}/month, suggested: ${x.action})`).join('; ') + '.'; }
    if (/adopt|staff|train|lesson/.test(s)) return `Weekly adoption is ${a.adoption}% with ${a.unusedSeats} unused seat(s). Weakest: ${a.rows.slice().sort((p, q) => p.util - q.util).slice(0, 2).map(r => r.name + ' (' + Math.round(r.util * 100) + '%)').join(', ')}. Run five-minute lessons on those first.`;
    if (/roi|worth|value|return|hours|time/.test(s)) return `Your tools recover about ${a.hours} hours a month, worth roughly ${gbp(a.timeValue)} at ${gbp(a.hourly)}/hour, against ${gbp(a.spend)} spend: net ${gbp(a.netValue)}. These are estimates to validate, not guarantees.`;
    if (/invoice|supplier|pay/.test(s)) { const i = invoices(data.invoices, data.today); return `${i.open.length} open invoice(s) totalling ${gbp(i.totalOpen)}. ${i.overdue.length ? 'Overdue: ' + i.overdue.map(x => x.supplier).join(', ') + '. ' : ''}${i.dueSoon.length ? 'Due within 7 days: ' + i.dueSoon.map(x => x.supplier).join(', ') + '.' : ''}`; }
    if (/campaign|channel|lead|market/.test(s)) { const c = campaign(data.campaigns), b = c.channels.filter(x => x.cpl).sort((p, q) => p.cpl - q.cpl); return `Overall cost per lead is ${gbp(c.total.cpl)} and ROAS ${c.total.roas}. Best: ${b[0].channel} (${gbp(b[0].cpl)}/lead). Weakest: ${b.at(-1).channel} (${gbp(b.at(-1).cpl)}/lead).`; }
    return `Audit.ly summary: you spend ${gbp(a.spend)}/month on ${a.rows.length} AI tools, adoption is ${a.adoption}%, and ${gbp(a.saving)}/month could be saved. Try asking about savings, risks, renewals, adoption, ROI, invoices or campaigns.`;
  }

  function auditReport(data, goal) {
    const a = analyseTools(data.tools, data.today);
    return { kind: 'audit', title: 'Audit.ly AI Audit Brief', objective: goal, company: data.company, a, risks: riskRegister(a), score: scorecard(a), lessons: lessons(a),
      plan: [['Week 1', 'Confirm owners, contracts and data permissions.'], ['Weeks 2-3', 'Run the five-minute lessons on real work with a human check.'], ['Day 30', 'Review adoption, hours saved, spend and quality.'], ['Day 90', 'Decide: keep, consolidate, renegotiate or stop each tool.']],
      disclaimer: 'Sample data. Savings and time value are estimates at ' + gbp(a.hourly) + '/hour; validate against invoices and real usage before acting.' };
  }
  function campaignReport(data, goal) {
    const c = campaign(data.campaigns), b = c.channels.filter(x => x.cpl).sort((p, q) => p.cpl - q.cpl);
    return { kind: 'campaign', title: 'Audit.ly Campaign Brief', objective: goal, company: data.company, c,
      notes: [`Lowest cost per lead: ${b[0].channel} (${gbp(b[0].cpl)}). Highest: ${b.at(-1).channel} (${gbp(b.at(-1).cpl)}).`, 'Descriptive comparison only; it does not prove a channel caused the result.'],
      plan: [['Monday', 'Validate data and KPI definitions.'], ['Tue-Wed', `Learn from ${b[0].channel}; investigate ${b.at(-1).channel}.`], ['Thursday', 'Test one focused change.'], ['Friday', 'Review results and decide next week.']], disclaimer: 'Calculated from supplied figures. Guidance, not causal findings.' };
  }
  function invoiceReport(data, goal) {
    const i = invoices(data.invoices, data.today);
    return { kind: 'invoice', title: 'Audit.ly Supplier Payments Brief', objective: goal, company: data.company, i,
      notes: [`${i.open.length} open invoices totalling ${gbp(i.totalOpen)}.`, i.overdue.length ? 'Overdue: ' + i.overdue.map(x => `${x.supplier} ${x.ref}`).join(', ') : 'Nothing overdue.'],
      plan: [['Today', 'Pay or query overdue invoices.'], ['This week', 'Schedule invoices due within 7 days.'], ['Weekly', 'Flag unpaid invoices 3 days before due date; human approves reminders.']], disclaimer: 'Calculated from supplied invoice rows.' };
  }
  function agent(prompt, data) {
    const s = prompt.toLowerCase();
    const kind = /invoice|supplier|payment/.test(s) ? 'invoice' : /campaign|channel|marketing|lead/.test(s) ? 'campaign' : 'audit';
    const steps = { audit: ['Load tool inventory', 'Score utilisation, duplicates and ROI', 'Build risk register', 'Build KPI scorecard and lessons', 'Create audit brief'],
      campaign: ['Load campaign rows', 'Calculate cost per lead and ROAS', 'Rank channels', 'Create action brief'], invoice: ['Load supplier invoices', 'Find overdue and upcoming payments', 'Create payments brief'] }[kind];
    const report = { audit: auditReport, campaign: campaignReport, invoice: invoiceReport }[kind](data, prompt);
    return { kind, steps, report };
  }
  function reportLines(r) {
    const L = [r.title, r.company, '', 'Objective: ' + r.objective, ''];
    if (r.kind === 'audit') { const a = r.a;
      L.push('SUMMARY', `Spend ${gbp(a.spend)}/mo | Recommended ${gbp(a.recommended)}/mo | Saving ${gbp(a.saving)}/mo`, `Hours recovered ${a.hours}/mo | Adoption ${a.adoption}% | Net value ${gbp(a.netValue)}/mo`, '', 'TOOL DECISIONS');
      a.rows.forEach(x => L.push(`${x.name} [${x.action}] ${gbp(x.monthlyCost)}/mo, ${Math.round(x.util * 100)}% adoption${x.flags.length ? ' - ' + x.flags.join('; ') : ''}`));
      L.push('', 'KPI SCORECARD'); r.score.forEach(x => L.push(`${x.metric}: baseline ${x.baseline} | target ${x.target} | day 30 ${x.day30} | day 90 ${x.day90}`));
      L.push('', 'RISKS'); r.risks.forEach(x => L.push(`[${x.level}] ${x.risk} - ${x.control}`));
      L.push('', 'FIVE-MINUTE LESSONS'); r.lessons.forEach(x => L.push(`${x.tool}: ${x.lesson} Human check: ${x.humanCheck}`));
    } else if (r.kind === 'campaign') { L.push('CHANNELS'); r.c.channels.forEach(x => L.push(`${x.channel}: spend ${gbp(x.spend)} | leads ${x.leads} | CPL ${x.cpl == null ? '-' : gbp(x.cpl)} | ROAS ${x.roas ?? '-'}`)); L.push(`Total: spend ${gbp(r.c.total.spend)} | leads ${r.c.total.leads} | CPL ${gbp(r.c.total.cpl)} | ROAS ${r.c.total.roas}`, '', 'OBSERVATIONS', ...r.notes); }
    else { L.push('OPEN INVOICES'); r.i.open.forEach(x => L.push(`${x.supplier} ${x.ref}: ${gbp(x.amount)} due ${x.due} (${x.days < 0 ? Math.abs(x.days) + ' days overdue' : x.days + ' days'})`)); L.push('', 'OBSERVATIONS', ...r.notes); }
    L.push('', 'ACTION PLAN', ...r.plan.map(p => p[0] + ': ' + p[1]), '', r.disclaimer); return L;
  }
  function makePdf(lines) {
    const wrapped = [];
    lines.forEach(raw => { let t = String(raw).normalize('NFKD').replace(/£/g, 'GBP ').replace(/[^\x20-\x7e]/g, '?'); if (!t) return wrapped.push(''); while (t.length > 92) { let i = t.lastIndexOf(' ', 92); if (i < 20) i = 92; wrapped.push(t.slice(0, i)); t = t.slice(i).trimStart(); } wrapped.push(t); });
    const pages = []; while (wrapped.length) pages.push(wrapped.splice(0, 56));
    const objs = ['']; const put = b => (objs.push(b), objs.length - 1);
    const cat = put(''), pg = put(''), font = put('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'), kids = [];
    const esc = s => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    pages.forEach(p => { const c = ['BT', '/F1 10 Tf', '45 800 Td', '14 TL', ...p.map(l => `(${esc(l)}) '`), 'ET'].join('\n'); const cid = put(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`); kids.push(put(`<< /Type /Page /Parent ${pg} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${cid} 0 R >>`)); });
    objs[pg] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`; objs[cat] = `<< /Type /Catalog /Pages ${pg} 0 R >>`;
    let pdf = '%PDF-1.4\n'; const off = []; objs.slice(1).forEach((o, i) => { off.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const x = pdf.length; pdf += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length} /Root ${cat} 0 R >>\nstartxref\n${x}\n%%EOF`;
    return pdf;
  }

  const api = { processFit, impactOf, roiProgress, rating, analyseTools, riskRegister, scorecard, lessons, campaign, invoices, csvToRows, toTool, ask, agent, reportLines, makePdf, gbp, HOURLY_VALUE };
  if (typeof module !== 'undefined') module.exports = api; else root.AuditEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
