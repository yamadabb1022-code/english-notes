// ユニットページ共通
// 1) <section class="panel" data-tab="a" data-label="Section A"> からタブを自動生成する
// 2) <div class="quiz" data-unit="27" data-section="A" data-next="B"><script type="application/json">[...]</script></div> を確認テストにする
(function () {
  /* ---------------- tabs ---------------- */
  const panels = Array.from(document.querySelectorAll('section.panel[data-tab]'));
  const bar = document.querySelector('.tabs .wrap');
  if (panels.length && bar) {
    bar.setAttribute('role', 'tablist');
    const tabs = panels.map((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab';
      p.id = 'panel-' + p.dataset.tab; b.id = 'tab-' + p.dataset.tab;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', p.id);
      b.textContent = p.dataset.label || p.dataset.tab;
      b.addEventListener('click', () => { show(p.dataset.tab); history.replaceState(null, '', '#' + p.dataset.tab); window.scrollTo(0, 0); });
      bar.appendChild(b);
      p.setAttribute('role', 'tabpanel');
      p.setAttribute('aria-labelledby', b.id);
      return b;
    });
    bar.addEventListener('keydown', (e) => {
      const i = tabs.indexOf(document.activeElement);
      if (i < 0 || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      e.preventDefault();
      const j = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[j].focus();
      tabs[j].click();
    });
    function show(id) {
      // ハッシュがなければ、最初のタブ（概要）を開く
      if (!panels.some((p) => p.dataset.tab === id)) id = panels[0].dataset.tab;
      panels.forEach((p, i) => {
        const on = p.dataset.tab === id;
        p.hidden = !on;
        tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
        tabs[i].tabIndex = on ? 0 : -1;
        if (on) { // タブ列だけを横にスクロールして、選択中のタブを見せる（ページは縦に動かさない）
          const t = tabs[i];
          if (t.offsetLeft < bar.scrollLeft || t.offsetLeft + t.offsetWidth > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = t.offsetLeft - 16;
        }
      });
    }
    // ハッシュ（#a など）と同じ id の要素は置かないので、ブラウザは勝手にスクロールしない
    show(location.hash.slice(1));
    window.addEventListener('hashchange', () => { show(location.hash.slice(1)); window.scrollTo(0, 0); });
  }

  /* ---------------- quiz ---------------- */
  // 打ち込み問題の照合: 大文字小文字・短縮形・句読点・余分な空白の揺れを許す。's は is / has の両方に展開する
  function variants(s) {
    let t = s.toLowerCase().replace(/[’‘`]/g, "'").replace(/[.!?,]+$/g, '').replace(/\s+/g, ' ').trim();
    t = t.replace(/\bcan't\b/g, 'cannot').replace(/\bcan not\b/g, 'cannot')
      .replace(/\bwon't\b/g, 'will not').replace(/\bshan't\b/g, 'shall not')
      .replace(/n't\b/g, ' not').replace(/'ve\b/g, ' have').replace(/'re\b/g, ' are')
      .replace(/'m\b/g, ' am').replace(/'ll\b/g, ' will').replace(/'d\b/g, ' would');
    let out = [t];
    if (/'s\b/.test(t)) out = [t.replace(/'s\b/g, ' is'), t.replace(/'s\b/g, ' has'), t];
    return out.map((x) => x.replace(/\s+/g, ' ').trim());
  }
  function matches(input, answers) {
    const a = new Set(answers.flatMap(variants));
    return variants(input).some((v) => a.has(v));
  }
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function comment(n, total) {
    if (n === total) return '全問正解です。';
    if (n >= total - 2) return 'おおむね理解できています。間違えた問題の解説を読み直してから進みましょう。';
    if (n >= Math.ceil(total / 2) - 1) return '半分ほどの理解です。基本ルールと教科書の例文をもう一度確認してください。';
    return 'まだ定着していません。このセクションを読み直してから、もう一度解いてください。';
  }

  // セクションごとに問題を並べて、セクションごとに採点する
  function renderAll(root, body, qs, unit) {
    root.classList.add('all');
    const secs = [];
    qs.forEach((q) => { let g = secs.find((x) => x.sec === q.sec); if (!g) { g = { sec: q.sec, qs: [] }; secs.push(g); } g.qs.push(q); });
    const SK = (sec) => 'giu:t:' + unit + ':' + sec;
    const sload = (sec) => { try { return JSON.parse(localStorage.getItem(SK(sec)) || 'null') || { a: {}, graded: false }; } catch (e) { return { a: {}, graded: false }; } };
    const ssave = (sec, st) => { try { localStorage.setItem(SK(sec), JSON.stringify(st)); } catch (e) {} };
    secs.forEach((g) => {
      const st = sload(g.sec);
      const wrap = el('div', 'qgroup');
      wrap.appendChild(el('h3', 'qsec', 'Section ' + g.sec));
      const items = [];
      g.qs.forEach((q, i) => {
        const card = el('div', 'qcard');
        card.appendChild(el('div', 'qno', '問' + (i + 1) + (q.review ? '（復習）' : '')));
        card.appendChild(el('div', 'qtext', q.q));
        if (q.hint) card.appendChild(el('div', 'hint', q.hint));
        let get;
        if (q.type === 'choice') {
          const opts = el('div', 'opts'); let sel = (typeof st.a[i] === 'number') ? st.a[i] : -1;
          const btns = q.choices.map((c, k) => {
            const b = el('button', 'opt', ['a', 'b', 'c', 'd'][k] + '. ' + c); b.type = 'button';
            b.addEventListener('click', () => { sel = k; btns.forEach((x, j) => x.classList.toggle('sel', j === k)); st.a[i] = k; ssave(g.sec, st); });
            if (sel === k) b.classList.add('sel');
            opts.appendChild(b); return b;
          });
          card.appendChild(opts);
          get = { ok: () => sel === q.answer, mark: (ok) => { btns.forEach((x) => { x.disabled = true; }); btns[q.answer].classList.add('ok'); if (sel >= 0 && !ok) btns[sel].classList.add('ng'); }, reset: () => { sel = -1; btns.forEach((x) => { x.disabled = false; x.className = 'opt'; }); }, show: null };
        } else {
          const inp = el('input'); inp.type = 'text'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('aria-label', '答え');
          if (typeof st.a[i] === 'string') inp.value = st.a[i];
          inp.addEventListener('input', () => { st.a[i] = inp.value; ssave(g.sec, st); });
          card.appendChild(inp);
          get = { ok: () => !!inp.value.trim() && matches(inp.value, q.answers), mark: (ok) => { inp.readOnly = true; inp.classList.add(ok ? 'ok' : 'ng'); }, reset: () => { inp.value = ''; inp.readOnly = false; inp.className = ''; }, show: '正解: ' + q.answers[0] };
        }
        const res = el('div', 'result'); res.hidden = true; card.appendChild(res);
        get.res = res; get.q = q;
        wrap.appendChild(card); items.push(get);
      });
      const out = el('div', 'final'); const nav = el('div', 'nav');
      const grade = el('button', 'primary', 'Section ' + g.sec + ' を採点する'); grade.type = 'button';
      const again = el('button', 'secondary', 'やり直す'); again.type = 'button'; again.hidden = true;
      nav.append(again, grade); wrap.append(nav, out); body.appendChild(wrap);
      function doGrade() {
        let score = 0; const wrong = [];
        items.forEach((x, i) => {
          const ok = x.ok(); if (ok) score++; else wrong.push(i + 1);
          x.mark(ok); x.res.hidden = false; x.res.replaceChildren();
          x.res.appendChild(el('span', 'verdict ' + (ok ? 'ok' : 'ng'), ok ? '正解' : '不正解'));
          if (!ok && x.show) x.res.appendChild(el('div', null, x.show));
          x.res.appendChild(document.createTextNode(x.q.explain));
        });
        grade.hidden = true; again.hidden = false;
        let text = 'Unit ' + unit + ' の Section ' + g.sec + ' のテスト結果は ' + score + ' / ' + items.length + ' でした。';
        if (wrong.length) text += '\n間違えた問題: ' + wrong.map((n) => '問' + n).join('、');
        out.replaceChildren(el('div', 'score', score + ' / ' + items.length + ' 点'), el('p', null, comment(score, items.length)));
        const msg = el('div', 'msg', text); msg.style.whiteSpace = 'pre-line'; out.appendChild(msg);
        st.graded = true; ssave(g.sec, st);
      }
      grade.addEventListener('click', () => { doGrade(); out.scrollIntoView({ block: 'center' }); });
      again.addEventListener('click', () => {
        items.forEach((x) => { x.reset(); x.res.hidden = true; });
        out.replaceChildren(); grade.hidden = false; again.hidden = true; wrap.scrollIntoView({ block: 'start' });
        st.a = {}; st.graded = false; ssave(g.sec, st);
      });
      if (st.graded) doGrade();
    });
  }

  document.querySelectorAll('.quiz').forEach((root) => {
    const src = root.querySelector('script[type="application/json"]');
    let qs;
    try { qs = JSON.parse(src.textContent); } catch (e) { root.textContent = 'テストのデータを読み込めませんでした。'; return; }
    const unit = root.dataset.unit, sec = root.dataset.section, next = root.dataset.next;
    const body = el('div');
    root.appendChild(body);
    if (root.dataset.all) { renderAll(root, body, qs, root.dataset.unit); return; }
    let i, score, wrong;

    function start() { i = 0; score = 0; wrong = []; render(); }

    function header() {
      const h = el('div', 'head');
      const b = el('div', 'bar'); const fill = el('i'); fill.style.width = (i / qs.length * 100) + '%'; b.appendChild(fill);
      h.append(b, el('span', 'badge', score + ' / ' + qs.length));
      return h;
    }

    function render() {
      body.replaceChildren();
      if (i >= qs.length) return finish();
      const q = qs[i];
      body.appendChild(header());
      body.appendChild(el('div', 'qno', '問' + (i + 1) + (q.review ? '（復習）' : '')));
      body.appendChild(el('div', 'qtext', q.q));
      if (q.hint) body.appendChild(el('div', 'hint', q.hint));
      const after = el('div');

      if (q.type === 'choice') {
        const opts = el('div', 'opts');
        const btns = q.choices.map((c, k) => {
          const b = el('button', 'opt', ['a', 'b', 'c', 'd'][k] + '. ' + c);
          b.type = 'button';
          b.addEventListener('click', () => {
            const ok = k === q.answer;
            btns.forEach((x) => { x.disabled = true; });
            b.classList.add(ok ? 'ok' : 'ng');
            if (!ok) btns[q.answer].classList.add('ok');
            done(ok, after);
          });
          opts.appendChild(b);
          return b;
        });
        body.append(opts, after);
        if (i > 0) btns[0].focus({ preventScroll: true });
      } else {
        const row = el('form', 'row');
        const inp = el('input'); inp.type = 'text'; inp.id = 'quiz-' + sec + '-' + i; inp.autocomplete = 'off';
        inp.setAttribute('autocapitalize', 'off'); inp.spellcheck = false; inp.setAttribute('aria-label', '答え');
        const send = el('button', 'primary', '答える'); send.type = 'submit';
        const warn = el('div', 'warn'); warn.hidden = true;
        row.append(inp, send);
        row.addEventListener('submit', (e) => {
          e.preventDefault();
          if (!inp.value.trim()) { warn.textContent = '答えを入力してください'; warn.hidden = false; inp.focus(); return; }
          warn.hidden = true;
          const ok = matches(inp.value, q.answers);
          inp.readOnly = true; send.disabled = true;
          inp.classList.add(ok ? 'ok' : 'ng');
          done(ok, after, ok ? null : '正解: ' + q.answers[0]);
        });
        body.append(row, warn, after);
        if (i > 0) inp.focus({ preventScroll: true });
      }
    }

    function done(ok, after, extra) {
      if (ok) score++; else wrong.push(i + 1);
      body.querySelector('.badge').textContent = score + ' / ' + qs.length;
      body.querySelector('.bar i').style.width = ((i + 1) / qs.length * 100) + '%';
      const r = el('div', 'result');
      r.appendChild(el('span', 'verdict ' + (ok ? 'ok' : 'ng'), ok ? '正解' : '不正解'));
      if (extra) r.appendChild(el('span', null, extra)), r.appendChild(document.createElement('br'));
      r.appendChild(document.createTextNode(qs[i].explain));
      const nav = el('div', 'nav');
      const nx = el('button', 'primary', i + 1 < qs.length ? '次へ' : '結果を見る'); nx.type = 'button';
      nx.addEventListener('click', () => { i++; render(); });
      nav.appendChild(nx);
      after.append(r, nav);
      nx.focus({ preventScroll: true });
    }

    function finish() {
      body.appendChild(header());
      body.appendChild(el('div', 'score', score + ' / ' + qs.length));
      body.appendChild(el('p', null, comment(score, qs.length)));
      const tail = next ? 'Section ' + next + ' に進んでください。' : '次のユニットに進んでください。';
      let text = 'Unit ' + unit + ' の Section ' + sec + ' のテスト結果は ' + score + ' / ' + qs.length + ' でした。' + tail;
      if (wrong.length) text += '\n間違えた問題: ' + wrong.map((n) => '問' + n).join('、');
      const msg = el('div', 'msg'); msg.style.whiteSpace = 'pre-line'; msg.textContent = text;
      const note = el('div', 'copied', '下のボタンでコピーして、会話に貼り付けて送ってください。');
      const nav = el('div', 'nav');
      const again = el('button', 'secondary', 'もう一度解く'); again.type = 'button'; again.addEventListener('click', start);
      const copy = el('button', 'primary', '結果をコピー'); copy.type = 'button';
      copy.addEventListener('click', () => {
        const fallback = () => {
          const r = document.createRange(); r.selectNodeContents(msg);
          const s = getSelection(); s.removeAllRanges(); s.addRange(r);
          note.textContent = '文章を選択しました。コピーして会話に貼り付けてください。';
        };
        try {
          navigator.clipboard.writeText(text).then(() => { note.textContent = 'コピーしました。会話に貼り付けて送ってください。'; }, fallback);
        } catch (e) { fallback(); }
      });
      nav.append(again, copy);
      body.append(msg, note, nav);
    }

    start();
  });
})();

// ページ上部へ戻るボタン（一覧ページでも使う。index.html からも読み込む）
(function () {
  var b = document.createElement('button');
  b.type = 'button';
  b.className = 'to-top';
  b.setAttribute('aria-label', 'ページの上部へ戻る');
  b.textContent = '↑';
  b.hidden = true;
  b.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  document.body.appendChild(b);
  function sync() { b.hidden = window.scrollY < 400; }
  window.addEventListener('scroll', sync, { passive: true });
  sync();
  /* ---------------- 和文英訳: ボタンで回答例と解説を開閉 ---------------- */
  document.querySelectorAll('.tr-item .tr-btn').forEach((b) => {
    const ans = b.nextElementSibling;
    b.addEventListener('click', () => {
      const open = ans.hidden;
      ans.hidden = !open;
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      b.textContent = open ? '回答例と解説を隠す' : '回答例と解説を表示';
    });
  });
})();
