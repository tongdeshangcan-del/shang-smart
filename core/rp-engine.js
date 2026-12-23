(function (global) {
  'use strict';

  /* ---------- 通用小工具 ---------- */
  function arr(v) {
    if (Array.isArray(v)) return v;
    if (v == null) return [];
    return [v];
  }
  function num(v, d) {
    if (v == null || v === '') return d;
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
  }
  function str(v, d) {
    if (v == null) return d || '';
    return String(v);
  }

  /* ---------- 9. 粗略 token 估算 ---------- */
  function estTokens(text) {
    if (!text) return 0;
    const s = String(text);
    let cjk = 0, other = 0;
    for (const ch of s) {
      const c = ch.codePointAt(0);
      if ((c >= 0x4E00 && c <= 0x9FFF) ||
          (c >= 0x3400 && c <= 0x4DBF) ||
          (c >= 0x3000 && c <= 0x303F) ||
          (c >= 0xFF00 && c <= 0xFFEF) ||
          (c >= 0xAC00 && c <= 0xD7AF) ||
          (c >= 0xF900 && c <= 0xFAFF)) {
        cjk++;
      } else {
        other++;
      }
    }
    return Math.ceil(cjk + other / 4);
  }

  /* ---------- 5. 宏替换 ---------- */
  function macro(text, ctx) {
    if (text == null) return '';
    const char = (ctx && ctx.char) || '';
    const user = (ctx && ctx.user) || '';
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const time = pad(now.getHours()) + ':' + pad(now.getMinutes());
    const date = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    return String(text)
      .replace(/\{\{char\}\}/gi, () => char)
      .replace(/\{\{user\}\}/gi, () => user)
      .replace(/\{\{time\}\}/gi, () => time)
      .replace(/\{\{date\}\}/gi, () => date);
  }

  /* ---------- 世界书条目归一化 ---------- */
  function normalizeEntry(e) {
    if (!e || typeof e !== 'object') return null;
    const ext = (e.extensions && typeof e.extensions === 'object') ? e.extensions : {};
    const keys = arr(e.keys != null ? e.keys : e.key)
      .filter(k => k != null && String(k).trim() !== '')
      .map(k => String(k));
    const secondaryKeys = arr(e.secondary_keys != null ? e.secondary_keys
                          : e.secondaryKeys != null ? e.secondaryKeys
                          : e.keysecondary != null ? e.keysecondary
                          : e.keySecondary)
      .filter(k => k != null && String(k).trim() !== '')
      .map(k => String(k));

    const constant = !!e.constant;
    const enabled = e.enabled !== false && e.disable !== true;
    const order = num(e.insertion_order != null ? e.insertion_order
                   : e.order != null ? e.order
                   : e.priority, 100);
    const depth = num(ext.depth != null ? ext.depth : e.depth, 4);
    const position = e.position != null ? e.position
                    : ext.position != null ? ext.position : 'before_char';
    const probability = num(e.probability != null ? e.probability
                          : ext.probability, 100);
    const rawScan = e.scan_depth != null ? e.scan_depth
                   : ext.scan_depth != null ? ext.scan_depth : null;
    const scanDepth = rawScan != null ? num(rawScan, 4) : null;
    const recursive = !!(e.recursive != null ? e.recursive
                       : ext.recursive != null ? ext.recursive
                       : (ext.prevent_recursion === false));
    const comment = str(e.comment || e.name || e.memo || '');
    const content = str(e.content != null ? e.content
                     : e.value != null ? e.value
                     : e.entry != null ? e.entry : '');

    return {
      keys,
      secondaryKeys,
      content,
      constant,
      enabled,
      order,
      depth,
      position,
      probability,
      scanDepth,
      recursive,
      comment
    };
  }

  /* ---------- 正则脚本归一化 ---------- */
  function normalizeRegex(s) {
    if (!s || typeof s !== 'object') return null;
    let placement = s.placement;
    if (placement == null) placement = [2];
    else if (!Array.isArray(placement)) placement = [placement];
    placement = placement.map(Number).filter(n => Number.isFinite(n));

    return {
      findRegex: s.findRegex != null ? s.findRegex
                : s.find_regex != null ? s.find_regex : '',
      replaceString: s.replaceString != null ? s.replaceString
                    : s.replace_string != null ? s.replace_string : '',
      placement,
      disabled: !!s.disabled,
      markdownOnly: !!(s.markdownOnly != null ? s.markdownOnly : s.markdown_only),
      promptOnly: !!(s.promptOnly != null ? s.promptOnly : s.prompt_only)
    };
  }

  /* ---------- 1. 角色卡解析 ---------- */
  function parseCard(jsonText) {
    let raw;
    if (typeof jsonText === 'string') {
      try { raw = JSON.parse(jsonText); }
      catch (e) { throw new Error('parseCard: invalid JSON'); }
    } else {
      raw = jsonText || {};
    }
    const data = (raw.data && typeof raw.data === 'object') ? raw.data : raw;

    const ext = (data.extensions && typeof data.extensions === 'object')
              ? data.extensions
              : (raw.extensions && typeof raw.extensions === 'object') ? raw.extensions : {};

    const cb = data.character_book || raw.character_book || {};
    const wbRaw = arr(cb.entries);
    const worldbook = wbRaw.map(normalizeEntry).filter(Boolean);

    const regexRaw = arr(
      ext.regex_scripts != null ? ext.regex_scripts :
      data.regex_scripts != null ? data.regex_scripts :
      raw.regex_scripts
    );
    const regex = regexRaw.map(normalizeRegex).filter(Boolean);

    const tags = arr(data.tags != null ? data.tags : raw.tags).map(String);

    return {
      name: str(data.name != null ? data.name : raw.name),
      description: str(data.description != null ? data.description : raw.description),
      personality: str(data.personality != null ? data.personality : raw.personality),
      scenario: str(data.scenario != null ? data.scenario : raw.scenario),
      firstMes: str(data.first_mes != null ? data.first_mes
                 : data.firstMes != null ? data.firstMes
                 : raw.first_mes != null ? raw.first_mes : raw.firstMes),
      altGreetings: arr(data.alternate_greetings != null ? data.alternate_greetings
                        : data.altGreetings != null ? data.altGreetings
                        : raw.alternate_greetings != null ? raw.alternate_greetings
                        : raw.altGreetings).map(String),
      mesExample: str(data.mes_example != null ? data.mes_example
                   : data.mesExample != null ? data.mesExample
                   : raw.mes_example != null ? raw.mes_example : raw.mesExample),
      systemPrompt: str(data.system_prompt != null ? data.system_prompt
                      : data.systemPrompt != null ? data.systemPrompt
                      : raw.system_prompt != null ? raw.system_prompt : raw.systemPrompt),
      postHistory: str(data.post_history_instructions != null ? data.post_history_instructions
                      : data.postHistory != null ? data.postHistory
                      : raw.post_history_instructions != null ? raw.post_history_instructions
                      : raw.postHistory),
      creatorNotes: str(data.creator_notes != null ? data.creator_notes
                      : data.creatorNotes != null ? data.creatorNotes
                      : raw.creator_notes != null ? raw.creator_notes : raw.creatorNotes),
      tags,
      worldbook,
      regex,
      extensions: ext
    };
  }

  /* ---------- 2. 世界书扫描 ---------- */
  function scanWorldbook(entries, historyTexts, opts) {
    const o = opts || {};
    const scanDepth = num(o.scanDepth, 4);
    const budgetChars = num(o.budgetChars, 4000);

    const list = arr(entries).filter(e => e && e.enabled !== false);
    const histArr = (Array.isArray(historyTexts) ? historyTexts : [historyTexts || ''])
      .filter(s => typeof s === 'string');
    const recent = histArr.slice(-scanDepth).join('\n').toLowerCase();

    const activated = [];
    const seen = new Set();
    let probe = recent;

    // 蓝灯常驻
    for (const e of list) {
      if (e.constant && !seen.has(e)) {
        seen.add(e);
        activated.push(e);
        probe += '\n' + str(e.content).toLowerCase();
      }
    }

    // 绿灯递归触发，最多 3 轮
    const MAX_ROUNDS = 3;
    for (let round = 0; round < MAX_ROUNDS; round++) {
      let added = 0;
      for (const e of list) {
        if (seen.has(e) || e.constant) continue;
        const keys = e.keys || [];
        if (!keys.length) continue;

        const hitKey = keys.some(k => k && probe.indexOf(String(k).toLowerCase()) >= 0);
        if (!hitKey) continue;

        const sec = e.secondaryKeys || [];
        if (sec.length) {
          const hitSec = sec.some(k => k && probe.indexOf(String(k).toLowerCase()) >= 0);
          if (!hitSec) continue;
        }

        const p = (e.probability == null ? 100 : Number(e.probability));
        if (p < 100 && Math.random() * 100 >= p) continue;

        seen.add(e);
        activated.push(e);
        probe += '\n' + str(e.content).toLowerCase();
        added++;
      }
      if (!added) break;
    }

    activated.sort((a, b) => (a.order == null ? 100 : a.order) - (b.order == null ? 100 : b.order));

    // 预算截断
    let text = '';
    const out = [];
    for (const e of activated) {
      const c = str(e.content);
      if (!c) continue;
      const sep = text ? '\n' : '';
      if (text.length + sep.length + c.length > budgetChars) {
        const remain = budgetChars - text.length - sep.length;
        if (remain > 0) {
          text += sep + c.slice(0, remain);
          out.push(e);
        }
        break;
      }
      text += sep + c;
      out.push(e);
    }

    return { activated: out, text };
  }

  /* ---------- 3. 正则应用 ---------- */
  function parseFindRegex(findRegex) {
    if (!findRegex) return null;
    const s = String(findRegex);
    const m = /^\/([\s\S]*)\/([gimsuy]*)$/.exec(s);
    if (m) {
      try { return new RegExp(m[1], m[2] || 'g'); }
      catch (e) { return null; }
    }
    try { return new RegExp(s, 'g'); }
    catch (e) { return null; }
  }

  function shouldRunRegex(s, phase) {
    if (s.disabled) return false;
    const p = arr(s.placement).map(Number);
    const has2 = p.indexOf(2) >= 0;
    if (phase === 'display') return s.markdownOnly || has2;
    if (phase === 'prompt') return s.promptOnly || has2;
    return false;
  }

  function applyRegex(scripts, text, phase) {
    if (text == null) return '';
    const list = arr(scripts).map(normalizeRegex).filter(Boolean);
    let out = String(text);
    for (const s of list) {
      if (!shouldRunRegex(s, phase)) continue;
      const re = parseFindRegex(s.findRegex);
      if (!re) continue;
      let rep = String(s.replaceString == null ? '' : s.replaceString);
      // {{match}} -> $& 交给原生替换
      rep = rep.replace(/\{\{match\}\}/g, '$$&');
      try { out = out.replace(re, rep); }
      catch (e) { /* 坏正则跳过 */ }
    }
    return out;
  }

  /* ---------- 4. 组装 Prompt ---------- */
  function assemblePrompt(opts) {
    const o = opts || {};
    const card = o.card || {};
    const persona = o.persona;
    const history = arr(o.history);
    const worldText = o.worldText || '';
    const presetEntries = arr(o.presetEntries);
    const authorNote = o.authorNote || '';
    const params = o.params || {};

    const charName = str(card.name, 'Assistant') || 'Assistant';
    let userName = 'User';
    if (typeof persona === 'string' && persona) userName = persona;
    else if (persona && typeof persona === 'object') userName = str(persona.name, 'User') || 'User';

    const m = { char: charName, user: userName };
    const messages = [];

    // 主 system
    const sysParts = [];
    if (card.systemPrompt && String(card.systemPrompt).trim()) {
      sysParts.push(macro(String(card.systemPrompt), m));
    } else {
      sysParts.push('你正在扮演' + charName + '。请保持角色设定，自然地回应用户。');
    }
    if (card.description) sysParts.push(macro(String(card.description), m));
    if (card.personality) sysParts.push('性格：' + macro(String(card.personality), m));
    if (card.scenario) sysParts.push('场景：' + macro(String(card.scenario), m));
    if (worldText) sysParts.push(String(worldText));
    messages.push({ role: 'system', content: sysParts.join('\n\n') });

    // preset 条目
    const presets = presetEntries
      .filter(e => e && e.enabled !== false)
      .slice()
      .sort((a, b) => num(a.order, 0) - num(b.order, 0));
    for (const p of presets) {
      const content = macro(str(p.content), m).trim();
      if (!content) continue;
      messages.push({ role: str(p.role, 'system') || 'system', content });
    }

    // history
    const hist = history.map(h => {
      const r = h && h.role;
      let role = 'user';
      if (r === 'assistant' || r === 'ai' || r === 'bot' || r === 'char' || r === 'character') role = 'assistant';
      else if (r === 'system') role = 'system';
      return { role, content: macro(str(h && h.content), m) };
    });

    let all = messages.concat(hist);

    // authorNote 插在倒数第 2 条前
    if (authorNote && String(authorNote).trim()) {
      const an = { role: 'system', content: macro(String(authorNote), m) };
      if (all.length >= 2) all.splice(all.length - 2, 0, an);
      else all.push(an);
    }

    // postHistory 最后 system
    if (card.postHistory && String(card.postHistory).trim()) {
      all.push({ role: 'system', content: macro(String(card.postHistory), m) });
    }

    let charCount = 0;
    let tokens = 0;
    for (const msg of all) {
      const c = msg.content || '';
      charCount += c.length;
      tokens += estTokens(c);
    }

    return { messages: all, charCount, estTokens: tokens };
  }

  /* ---------- 6. 流式三层渲染器 ---------- */
  function createStreamRenderer(root) {
    if (!root) throw new Error('createStreamRenderer: root required');
    root.textContent = '';

    const bodyLayer = document.createElement('div');
    bodyLayer.className = 'stream-body';
    const bubbleLayer = document.createElement('div');
    bubbleLayer.className = 'stream-bubbles';
    const liveLayer = document.createElement('div');
    liveLayer.className = 'stream-live';

    root.appendChild(bodyLayer);
    root.appendChild(bubbleLayer);
    root.appendChild(liveLayer);

    let buffer = '';
    let pos = 0;
    let atLineStart = true;
    let lineBuf = '';
    let textNode = null;

    let inDialogue = false;
    let dlgName = '';
    let dlgText = '';
    let liveBubble = null;

    function ensureTextNode() {
      if (!textNode) {
        textNode = document.createTextNode('');
        bodyLayer.appendChild(textNode);
      }
      return textNode;
    }

    function appendBody(text) {
      if (!text) return;
      ensureTextNode().data += text;
    }

    function lineBreak() {
      textNode = null;
      bodyLayer.appendChild(document.createElement('br'));
      atLineStart = true;
      lineBuf = '';
    }

    function makeBubble(name, text, isLive) {
      const el = document.createElement('div');
      el.className = isLive ? 'dlg-bubble dlg-live' : 'dlg-bubble';
      const nameEl = document.createElement('span');
      nameEl.className = 'dlg-name';
      nameEl.textContent = name;
      const txtEl = document.createElement('span');
      txtEl.className = 'dlg-txt';
      txtEl.textContent = text;
      el.appendChild(nameEl);
      el.appendChild(txtEl);
      return { el, nameEl, txtEl };
    }

    function process() {
      while (pos < buffer.length) {
        const ch = buffer[pos];
        pos++;

        if (inDialogue) {
          if (ch === '”' || ch === '"') {
            // 引号闭合：live 升级为正式气泡
            inDialogue = false;
            if (liveBubble) {
              if (liveBubble.el.parentNode) liveBubble.el.parentNode.removeChild(liveBubble.el);
              liveBubble = null;
            }
            const b = makeBubble(dlgName, dlgText, false);
            bubbleLayer.appendChild(b.el);
            dlgName = '';
            dlgText = '';
            atLineStart = false;
            lineBuf = '';
            continue;
          }
          dlgText += ch;
          if (liveBubble) liveBubble.txtEl.textContent = dlgText;
          continue;
        }

        if (ch === '\n') {
          if (lineBuf) { appendBody(lineBuf); lineBuf = ''; }
          lineBreak();
          continue;
        }

        if (atLineStart) {
          lineBuf += ch;
          const m = /^([^：:\n]{1,20})[：:]\s*[“"]/.exec(lineBuf);
          if (m) {
            dlgName = m[1].trim();
            dlgText = lineBuf.slice(m[0].length);
            lineBuf = '';
            atLineStart = false;
            inDialogue = true;
            liveBubble = makeBubble(dlgName, dlgText, true);
            liveLayer.appendChild(liveBubble.el);
            continue;
          }
          // 判断是否已不可能为台词
          let impossible = false;
          const colonIdx = lineBuf.search(/[：:]/);
          if (colonIdx >= 0) {
            const after = lineBuf.slice(colonIdx + 1);
            if (after.length > 0 && !/^[“"]/.test(after)) impossible = true;
          }
          if (lineBuf.length > 25) impossible = true;
          if (impossible) {
            appendBody(lineBuf);
            lineBuf = '';
            atLineStart = false;
          }
          continue;
        }

        appendBody(ch);
      }

      if (pos > 4096) {
        buffer = buffer.slice(pos);
        pos = 0;
      }
    }

    function push(delta) {
      if (delta == null) return;
      buffer += String(delta);
      process();
    }

    function end() {
      if (lineBuf) { appendBody(lineBuf); lineBuf = ''; }
      // 未闭合台词保留在 live 层
      buffer = '';
      pos = 0;
    }

    return { push, end };
  }

  /* ---------- 7. 思维链分离 ---------- */
  function splitCot(text) {
    if (!text) return { cot: '', body: '' };
    let cot = '';
    let body = String(text);

    body = body.replace(/<think>([\s\S]*?)<\/think>/gi, function (_, inner) {
      cot += inner + '\n';
      return '';
    });
    body = body.replace(/<思考>([\s\S]*?)<\/思考>/g, function (_, inner) {
      cot += inner + '\n';
      return '';
    });

    return { cot: cot.trim(), body: body.trim() };
  }

  /* ---------- 8. 参数包 ---------- */
  const PACKS = {
    稳定叙事: {
      temperature: 0.7, topP: 0.9, topK: 40, minP: 0.05,
      repeatPenalty: 1.1, freqPenalty: 0.0, presencePenalty: 0.0,
      context: 8192, maxTokens: 1024, think: false, stream: true,
      wbBudgetPct: 25, summaryEvery: 20
    },
    活泼发散: {
      temperature: 1.0, topP: 0.95, topK: 60, minP: 0.02,
      repeatPenalty: 1.05, freqPenalty: 0.1, presencePenalty: 0.1,
      context: 8192, maxTokens: 1024, think: false, stream: true,
      wbBudgetPct: 25, summaryEvery: 20
    },
    长文沉浸: {
      temperature: 0.85, topP: 0.92, topK: 50, minP: 0.03,
      repeatPenalty: 1.08, freqPenalty: 0.05, presencePenalty: 0.05,
      context: 16384, maxTokens: 2048, think: false, stream: true,
      wbBudgetPct: 30, summaryEvery: 30
    },
    省额度: {
      temperature: 0.7, topP: 0.9, topK: 30, minP: 0.05,
      repeatPenalty: 1.1, freqPenalty: 0.0, presencePenalty: 0.0,
      context: 4096, maxTokens: 512, think: false, stream: true,
      wbBudgetPct: 15, summaryEvery: 15
    },
    大卡兼容: {
      temperature: 0.75, topP: 0.9, topK: 40, minP: 0.05,
      repeatPenalty: 1.08, freqPenalty: 0.0, presencePenalty: 0.0,
      context: 32768, maxTokens: 1536, think: false, stream: true,
      wbBudgetPct: 20, summaryEvery: 25
    }
  };

  /* ---------- 挂载 ---------- */
  global.RPEngine = {
    parseCard,
    scanWorldbook,
    applyRegex,
    assemblePrompt,
    macro,
    createStreamRenderer,
    splitCot,
    estTokens,
    PACKS
  };
})(typeof window !== 'undefined' ? window : this);
