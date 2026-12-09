/* Reads a character sheet written in the "D&D format" Google Doc layout (pasted or exported as text)
   and returns the fields Campaign Table uses. Works in the page and in Node. */
(function (root) {
  const ABS = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
  const LONG = { strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
  const MARKS = [
    ['ov', /^Character Overview\b/], ['pb', /^PROFICIENCY BONUS\b/], ['ac', /^ARMOR CLASS \(AC\)/], ['speed', /^SPEED\b/],
    ['abil', /^Ability Scores\b/], ['profsec', /^Proficiencies & Languages\b/], ['prof', /^PROFICIENCIES\b/], ['lang', /^LANGUAGES\b/],
    ['itemsec', /^Items & Gold\b/], ['gold', /^GOLD & CURRENCY\b/], ['items', /^EQUIPMENT & ITEMS\b/], ['racial', /^RACIAL TRAITS\b/],
    ['traits', /^TRAITS\b/], ['backstory', /^CHARACTER BACKSTORY\b/], ['past10', /^BACKSTORY FOR PAST 10 YEARS\b/],
    ['features', /^(?:[-*•]\s*)?CLASS FEATURES\b/], ['spellsec', /^Spells? & Slots\b/], ['appsec', /^Character Appearance\b/], ['appearance', /^APPEARANCE\b/],
  ];
  const clean = s => String(s || '').replace(/﻿/g, '').replace(/\r/g, '').replace(/\[([^\]]*)\]/g, '$1');
  const trimLines = s => s.split('\n').map(l => l.replace(/\s+$/, '').replace(/^\t+/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();

  function parseSheet(text, rules) {
    const lines = clean(text).split(/\n|\t/).map(l => l.replace(/\t/g, ' ').trim());
    const out = { doc: { extra: [] }, scores: {}, classes: [], skills: [], saveProf: [] };
    const nonEmpty = lines.filter(Boolean);
    // Title line: Name Hp: 28/28
    const t = nonEmpty[0] || '';
    const hm = t.match(/^(.*?)\s*Hp:\s*(\d+)\s*\/\s*(\d+)/i);
    out.name = (hm ? hm[1] : t).replace(/^#+\s*/, '').trim();
    if (hm) { out.hp = +hm[2]; out.maxHp = +hm[3]; }
    // Class line
    const cl = (nonEmpty[1] || '').replace(/\*/g, '');
    const parts = cl.split('|').map(s => s.trim());
    const known = rules ? Object.keys(rules.classes) : [];
    const extraCls = ['Artificer', 'Gunslinger', 'Blood Hunter', 'BattleSmith', 'Battle Smith'];
    const head = parts[0] || '';
    const found = [];
    [...known, ...extraCls].forEach(c => { const m = head.match(new RegExp('\\b' + c.replace(' ', '\\s*') + '\\b', 'i')); if (m) found.push({ c: c.replace('BattleSmith', 'Battle Smith'), i: m.index }); });
    found.sort((a, b) => a.i - b.i);
    const nums = (head.match(/\d+/g) || []).map(Number);
    const realCls = found.filter(f => !/battle\s*smith/i.test(f.c));
    if (realCls.length) {
      out.species = head.slice(0, realCls[0].i).replace(/[\[\]]/g, '').trim();
      const total = nums.reduce((a, b) => a + b, 0) || 1;
      realCls.forEach((f, i) => out.classes.push({ name: f.c.replace(/^./, x => x.toUpperCase()), level: realCls.length === nums.length ? nums[i] : (i === 0 ? (nums.length === 1 ? nums[0] : total) : 0), sub: '' }));
      out.classes = out.classes.filter(c => c.level > 0);
      if (found.some(f => /battle\s*smith/i.test(f.c))) { const a = out.classes.find(c => c.name === 'Artificer'); if (a) a.sub = 'Battle Smith'; }
    } else out.species = head;
    out.species = out.species.replace(/\s*\/\s*/g, ' + ').replace(/\s+/g, ' ').trim();
    parts.slice(1).forEach(p => {
      const m = p.match(/^(Alignment|Background|Exp)\s*:\s*(.*)$/i); if (!m) return;
      const v = m[2].replace(/[()]/g, '').trim(); if (/current|nan/i.test(v) && /exp/i.test(m[1])) return;
      out.doc[m[1].toLowerCase()] = v; if (/background/i.test(m[1])) out.background = v;
    });
    // Split into sections by markers
    const segs = {}; let cur = 'pre', extraTitle = null;
    const extras = [];
    lines.slice(lines.indexOf(nonEmpty[1]) + 1).forEach(l => {
      const hit = MARKS.find(([, re]) => re.test(l));
      if (hit) { cur = hit[0]; const rest = l.replace(hit[1], '').trim(); segs[cur] = (segs[cur] || '') + (rest ? rest + '\n' : ''); return; }
      // a short all-caps or title-cased standalone heading we don't know starts an extra box
      if (cur !== 'pre' && !/^(STR|DEX|CON|INT|WIS|CHA|CANTRIPS|SPELLBOOK|OTHER SPELLS|\d+(ST|ND|RD|TH) LEVEL.*)$/i.test(l) && /^[A-Z][A-Za-z '&]{2,40}$/.test(l) && !/:/.test(l) && (l === l.toUpperCase() || /^(Class Abilities|Open Palm|Prism|Sorcery Points|Sorcerous Origins)/i.test(l))) {
        cur = 'x' + extras.length; extras.push({ title: l, key: cur }); segs[cur] = ''; return;
      }
      segs[cur] = (segs[cur] || '') + l + '\n';
    });
    const g = k => trimLines(segs[k] || '');
    const first = s => (s.match(/[+-]?\d+/) || [])[0];
    if (segs.ac) out.ac = +first(g('ac')) || null;
    if (segs.speed) out.speed = g('speed').split('\n').filter(Boolean).join(', ').replace(/ft\.?\s*ft\.?/i, 'ft').replace(/\s+/g, ' ').trim();
    // Ability scores: handles "STR 12 (+1)", "Str: 13", "Dex: 15+1", "DEX 14(+1) (+2)"
    const ab = g('abil');
    const re = /\b(STR|DEX|CON|INT|WIS|CHA)\b\s*:?\s*(\d{1,2})(\(\+\d+\))?(\s*)(?:\+\s*(\d+))?\s*(?:\(?\s*([+-]\d+)\s*\)?)?/gi;
    const md = v => Math.floor((v - 10) / 2);
    let m;
    while ((m = re.exec(ab.replace(/\n/g, ' ')))) {
      const k = m[1].toLowerCase(); if (out.scores[k]) continue;
      const v = +m[2], tight = m[3] ? +m[3].replace(/[()+]/g, '') : 0, plus = m[5] != null ? +m[5] : tight, hint = m[6] != null ? +m[6] : null;
      const cands = plus ? (tight || !m[4] ? [v + plus, v] : [v, v + plus]) : [v];
      let pick = hint != null ? cands.find(c => md(c) === hint) : null;
      if (pick == null) pick = plus && (tight || !m[4]) ? v + plus : v;
      out.scores[k] = pick;
    }
    // Proficiencies
    const prof = g('prof');
    out.doc.prof = prof;
    const line = (txt, label) => { const x = txt.match(new RegExp('^' + label + '\\s*:\\s*(.*)$', 'im')); return x ? x[1].trim() : ''; };
    const skillTxt = line(prof, 'Skills');
    if (rules) Object.keys(rules.skills).forEach(s => { if (new RegExp('\\b' + s + '\\b', 'i').test(skillTxt)) out.skills.push(s); });
    const saveTxt = line(prof, 'Saving Throws');
    Object.entries(LONG).forEach(([n, k]) => { if (new RegExp('\\b' + n + '\\b', 'i').test(saveTxt)) out.saveProf.push(k); });
    out.doc.lang = g('lang');
    out.doc.gold = g('gold');
    const gp = out.doc.gold.match(/(\d[\d,]*)\s*gp/i); out.gp = gp ? +gp[1].replace(/,/g, '') : 0;
    out.doc.items = g('items');
    out.doc.racial = g('racial'); out.doc.traits = g('traits'); out.doc.backstory = g('backstory'); out.doc.past10 = g('past10');
    out.doc.features = g('features'); out.doc.appearance = g('appearance') || g('appsec');
    // Spells
    const sp = g('spellsec');
    const sm = sp.match(/Spellcasting modifier:\s*([+-]?\d+)/i); out.doc.spellmod = sm ? sm[1] : '';
    out.doc.spells = {}; const slots = [];
    const blocks = sp.split(/\n(?=(?:CANTRIPS|\d+(?:ST|ND|RD|TH) LEVEL|SPELLBOOK|OTHER SPELLS|Mink)\b)/i);
    blocks.forEach(b => {
      const h = b.match(/^(CANTRIPS|(\d+)(?:ST|ND|RD|TH) LEVEL|SPELLBOOK|OTHER SPELLS)[^\n]*/i); if (!h) return;
      const n = h[2] ? +h[2] : null; const s = h[0].match(/\((\d+)\s*Slots?\)/i);
      if (n && s) slots[n - 1] = +s[1];
      const body = b.slice(h[0].length).split('\n').map(x => x.replace(/^\d+\\?\.\s*/, '').trim()).filter(x => x && !/^\d+\\?\.$/.test(x)).join('\n');
      out.doc.spells[n ? 'l' + n : h[1].toLowerCase().replace(/\s+/g, '')] = body;
    });
    while (slots.length && !slots[slots.length - 1]) slots.pop();
    out.slotsOverride = slots.some(Boolean) ? slots.map(x => x || 0).join(',') : '';
    // Things the template doesn't name
    extras.forEach(x => { const body = g(x.key); if (body) out.doc.extra.push({ title: x.title, text: body }); });
    const pre = g('pre'); if (pre) out.doc.extra.unshift({ title: 'Notes', text: pre });
    return out;
  }
  root.parseSheet = parseSheet;
  if (typeof module !== 'undefined') module.exports = parseSheet;
})(typeof window !== 'undefined' ? window : globalThis);
