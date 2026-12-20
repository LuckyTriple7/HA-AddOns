// TUIWatch Frontend — ausgelagert aus templates/index.html (Backlog #12).
// Erwartet window.G (Ingress-Base, Intervall, KI-Flag, Heimatort) aus dem
// kleinen Inline-Script im Template — NUR dort steckt Jinja.
// Cache-Busting über ?v=<APP_VERSION> im <script src>.

// Hüllt einen Timer-Callback so ein, dass er bei verstecktem Tab nichts tut —
// niemand sieht das Ergebnis, der Server soll nicht umsonst gefragt werden. Der
// Timer selbst läuft weiter; nach dem Zurückwechseln greift der nächste Tick.
function whenVisible(fn){ return function(...a){ if(!document.hidden) return fn.apply(this, a); }; }

// ── Abgelaufene Cloudflare-Access-Sitzung automatisch abfangen ──
// Laeuft die Seite hinter Cloudflare Access und dessen Sitzung ab, beantwortet
// Cloudflare jeden /api/-Aufruf mit einem 302 auf den Login unter
// *.cloudflareaccess.com. Ein fetch() sieht davon nur einen CORS-Fehler
// (TypeError); die Oberflaeche blieb dadurch still leer, bis von Hand Strg+R
// gedrueckt wurde — eine Navigation darf dem Redirect folgen und holt sich
// dabei eine frische Access-Sitzung.
// Erkennung: nach einem fehlgeschlagenen fetch einmal /health mit
// redirect:'manual' nachfragen. Antwortet der Server mit 3xx, liefert fetch
// eine Response vom Typ 'opaqueredirect' — nur dann wird neu geladen. Ohne
// Cloudflare (Ingress, LAN) kommt ein normales 200 zurueck, bei echtem
// Verbindungsverlust wirft die Probe selbst: in beiden Faellen passiert nichts.
(function(){
  const origFetch = window.fetch.bind(window);
  let reloading = false, probe = null;

  function reloadForAccess(){
    if (reloading) return;
    // Reload-Schleife verhindern, falls Access dauerhaft klemmt: hoechstens
    // ein automatischer Reload pro 30 Sekunden.
    try {
      const last = +(sessionStorage.getItem('tw-access-reload') || 0);
      if (Date.now() - last < 30000) return;
      sessionStorage.setItem('tw-access-reload', String(Date.now()));
    } catch(_){ }
    reloading = true;
    const n = document.createElement('div');
    n.textContent = 'Sitzung abgelaufen — Seite wird neu geladen \u2026';
    n.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;padding:10px;'
                    + 'text-align:center;font:14px system-ui;background:#b45309;color:#fff';
    (document.body || document.documentElement).appendChild(n);
    setTimeout(function(){ location.reload(); }, 600);
  }

  // Mehrere gleichzeitig scheiternde Aufrufe teilen sich eine Probe.
  function accessRedirectPending(){
    if (probe) return probe;
    probe = origFetch(((window.G && window.G.base) || '') + '/health',
                      { method:'GET', cache:'no-store', redirect:'manual' })
      .then(function(r){ return r.type === 'opaqueredirect'; },
            function(){ return false; });   // wirklich offline — kein Reload
    probe.then(function(){ setTimeout(function(){ probe = null; }, 3000); });
    return probe;
  }

  window.fetch = async function(input, init){
    try {
      const res = await origFetch(input, init);
      if (res.type === 'opaqueredirect') reloadForAccess();
      return res;
    } catch(err){
      if (!reloading && err instanceof TypeError && await accessRedirectPending()) {
        reloadForAccess();
      }
      throw err;
    }
  };
})();

// ── Hintergrund-Konsole ──
  (function(){
    var _open=false,_seen=0,_timer=null;
    var panel=document.getElementById('tw-console');
    var header=document.getElementById('tw-console-header');
    var body=document.getElementById('tw-console-body');
    var _dx=0,_dy=0,_drag=false;
    header.addEventListener('mousedown',function(e){ if(e.target.id==='tw-console-close')return; _drag=true;_dx=e.clientX-panel.offsetLeft;_dy=e.clientY-panel.offsetTop;e.preventDefault(); });
    document.addEventListener('mousemove',function(e){ if(!_drag)return; panel.style.left=Math.max(0,Math.min(e.clientX-_dx,window.innerWidth-panel.offsetWidth))+'px'; panel.style.top=Math.max(0,Math.min(e.clientY-_dy,window.innerHeight-panel.offsetHeight))+'px'; panel.style.right='auto';panel.style.bottom='auto'; });
    document.addEventListener('mouseup',function(){_drag=false;});
    function _setOpen(v){ _open=v; panel.classList.toggle('open',_open); try{localStorage.setItem('tw-console-open',_open?'1':'0');}catch(e){} if(_open){_poll();_timer=setInterval(whenVisible(_poll),2000);} else {clearInterval(_timer);_timer=null;} }
    function consoleToggle(){ if(window.innerWidth<768)return; _setOpen(!_open); }
    window.consoleToggle=consoleToggle;
    try{ if(localStorage.getItem('tw-console-open')==='1') setTimeout(function(){_setOpen(true);},100); }catch(e){}
    function _cls(l){ return (l==='WARNING'||l==='WARN')?'twc-warn':(l==='ERROR'||l==='CRITICAL')?'twc-error':(l==='DEBUG')?'twc-debug':'twc-info'; }
    // Stufen des Python-Loggings auf die vier Filterknöpfe abbilden: CRITICAL läuft
    // unter ERROR mit, alles Unbekannte unter INFO — sonst verschwände eine Zeile
    // still, nur weil ihre Stufe keinen eigenen Knopf hat.
    function _grp(l){ return (l==='CRITICAL')?'ERROR':(l==='WARN')?'WARNING':((l==='ERROR'||l==='WARNING'||l==='DEBUG')?l:'INFO'); }
    // Live-Ticker: nur die letzten 500 Zeilen. Der Puffer fasst 2000, die hier alle
    // zwei Sekunden komplett neu zu rendern wäre Verschwendung — wer im ganzen Log
    // suchen will, nimmt den Konsolen-Tab unter „Meldungen & Fehler" (mit Filter).
    var _CONSOLE_TAIL=500;
    // Zeilen aufheben, damit ein Filterwechsel auch auf die bereits geholten
    // Meldungen wirkt und nicht erst auf die nächsten.
    var _lines=[],_older=0;
    var _levels={ERROR:true,WARNING:true,INFO:true,DEBUG:true};
    try{
      var _saved=JSON.parse(localStorage.getItem('tw-console-levels')||'null');
      if(_saved)['ERROR','WARNING','INFO','DEBUG'].forEach(function(l){ if(l in _saved) _levels[l]=!!_saved[l]; });
    }catch(e){}
    var _search='';
    var searchEl=document.getElementById('tw-console-search');
    var countEl=document.getElementById('tw-console-count');
    function _matches(e){
      if(!_levels[_grp(e.level)])return false;
      if(_search&&(e.msg||'').toLowerCase().indexOf(_search)<0)return false;
      return true;
    }
    function _render(){
      var atBottom=body.scrollHeight-body.scrollTop-body.clientHeight<40;
      body.innerHTML='';
      if(_older>0){
        var h=document.createElement('div'); h.className='twc-debug';
        h.textContent='… ältere '+_older+' Zeilen: Konsolen-Tab unter „Meldungen & Fehler"';
        body.appendChild(h);
      }
      var shown=0;
      _lines.forEach(function(e){
        if(!_matches(e))return;
        shown++;
        var d2=document.createElement('div'); d2.className=_cls(e.level); d2.textContent=e.msg; body.appendChild(d2);
      });
      if(countEl)countEl.textContent=shown+'/'+_lines.length;
      if(atBottom)body.scrollTop=body.scrollHeight;
    }
    Array.prototype.forEach.call(document.querySelectorAll('#tw-console-filter button'),function(btn){
      var lvl=btn.dataset.lvl;
      btn.classList.toggle('on',!!_levels[lvl]);
      btn.addEventListener('click',function(){
        _levels[lvl]=!_levels[lvl];
        btn.classList.toggle('on',_levels[lvl]);
        try{localStorage.setItem('tw-console-levels',JSON.stringify(_levels));}catch(e){}
        _render();
      });
    });
    if(searchEl)searchEl.addEventListener('input',function(){ _search=searchEl.value.trim().toLowerCase(); _render(); });
    async function _poll(){
      try{
        var base=(window.G&&G.base)||'';
        var d=await fetch(base+'/api/console?limit='+_CONSOLE_TAIL).then(function(r){return r.json();});
        var lines=d.lines||[];
        var sig=lines.length+':'+(lines.length?lines[lines.length-1].ts:0);
        if(sig===_seen)return;            // nichts Neues
        _seen=sig;
        _lines=lines;
        _older=Math.max(0,(d.total||0)-lines.length);
        _render();
      }catch(e){}
    }
  })();

// ── App ──
    const api = (p) => (G.base || '') + p;
    const $ = (s) => document.querySelector(s);

    (function(){ const t=localStorage.getItem('tw-theme')||'dark'; document.documentElement.setAttribute('data-theme',t); })();
    function toggleTheme(){ const c=document.documentElement.getAttribute('data-theme')||'dark'; const n=c==='dark'?'light':'dark'; document.documentElement.setAttribute('data-theme',n); localStorage.setItem('tw-theme',n); setTimeout(()=>{ if(curOffers) renderAll(curOffers); },50); }
    function logout(){ window.location.href = api('/logout'); }

    function eur(v){ if(v==null) return '–'; return v.toLocaleString('de-DE',{maximumFractionDigits:0}) + ' €'; }
    function ago(ts){ if(!ts) return 'noch nie geprüft'; const s=Math.floor(Date.now()/1000)-ts; if(s<60) return 'gerade eben'; if(s<3600) return 'vor '+Math.floor(s/60)+' Min'; if(s<86400) return 'vor '+Math.floor(s/3600)+' Std'; return 'vor '+Math.floor(s/86400)+' Tg'; }
    function cssvar(n){ return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

    let toastTimer;
    function toast(msg){ const el=$('#toast'); el.textContent=msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),2500); }
    function fmtUsd(v){ v = v||0; return '$' + v.toFixed(v > 0 && v < 0.01 ? 4 : 2); }

    let curOffers = null, lastSig = null, searchTerm = '', activeTags = new Set();
    let showArchived = localStorage.getItem('tw-show-archived')==='1';
    let showHistOnly = localStorage.getItem('tw-show-histonly')==='1';
    let sortMode = localStorage.getItem('tw-sort') || 'added';

    // Aufgeklappte fremde Angebote. In localStorage, damit weder das periodische
    // Neurendern (loadOffers alle 5 s) noch ein Reload die Karte wieder zuklappt.
    let openForeign = new Set();
    try { openForeign = new Set(JSON.parse(localStorage.getItem('tw-foreign-open')||'[]')); } catch(e){}
    function foreignOpen(o){ return openForeign.has(o.id); }
    function toggleForeignOpen(id){
      if(openForeign.has(id)) openForeign.delete(id); else openForeign.add(id);
      try { localStorage.setItem('tw-foreign-open', JSON.stringify([...openForeign])); } catch(e){}
      lastSig = null; renderAll(curOffers||[]);
    }
    // „Fremd" = Angebot ist nicht für mich (Vorschlag für andere). Solche
    // Angebote stehen in einer frei benannten Liste; der Server schaltet dabei
    // beide Glocken stumm, Einschalten bleibt manuell möglich.
    const FL_DEFAULT = 'Für andere', FL_ICON_DEFAULT = '👥';
    function foreignListOf(o){ return (o.foreign_list||'').trim() || FL_DEFAULT; }
    function foreignIconOf(o){ return (o.foreign_icon||'').trim() || FL_ICON_DEFAULT; }
    // Vorhandene Listen aus den geladenen Angeboten: Name → Symbol (alphabetisch)
    function foreignLists(){
      const m = new Map();
      (curOffers||[]).filter(o=>o.is_foreign).forEach(o=>{
        if(!m.has(foreignListOf(o))) m.set(foreignListOf(o), foreignIconOf(o)); });
      return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0],'de'));
    }
    // Listennamen sind frei gewählter Text und stehen deshalb NIE als Argument in
    // einem onclick-Attribut (Anführungszeichen, Klammern, Umlaute → kaputtes
    // Inline-Script), sondern in data-list. Geklickt wird über Delegation.
    document.addEventListener('click', e=>{
      const t = e.target.closest && e.target.closest('[data-fl-action]');
      if(!t) return;
      const name = t.dataset.list || '';
      const act = t.dataset.flAction;
      if(act==='rename') renameForeignList(name);
      else if(act==='dissolve') dissolveForeignList(name);
      else if(act==='icon') changeForeignListIcon(name);
      else if(act==='seticon') pickIcon(t.dataset.icon||'');
      else if(act==='pick') setForeignList(name);
    });

    // Listen-Auswahl: bestehende Liste wählen, neue anlegen oder Angebot(e) aus
    // der Liste nehmen. Ziel sind ein Angebot (Karte) oder die Sammelauswahl.
    let flIds = [], flFromBulk = false;
    function openForeignPicker(ids, fromBulk){
      flIds = (ids||[]).slice(); flFromBulk = !!fromBulk;
      if(!flIds.length) return;
      const picked = (curOffers||[]).filter(o=>flIds.includes(o.id));
      const one = flIds.length===1 ? (picked[0]||{}) : null;
      const curName = (one && one.is_foreign) ? foreignListOf(one) : '';
      // Bei einer Sammelauswahl reicht ein einziges einsortiertes Angebot, damit
      // „herausnehmen" Sinn ergibt.
      const anyForeign = picked.some(o=>o.is_foreign);
      const lists = foreignLists();
      $('#fl-sub').textContent = (flIds.length===1
          ? 'Das Angebot wandert eingeklappt ans Ende der Liste; '
          : flIds.length+' Angebote wandern eingeklappt ans Ende der Liste; ')
        + 'Benachrichtigungen und Kalender-Meldungen werden stummgeschaltet.';
      $('#fl-body').innerHTML =
        (lists.length
          ? `<div class="fl-list">` + lists.map(([n, ic]) =>
              `<button class="btn sec fl-pick${n===curName?' active':''}" data-fl-action="pick" data-list="${esc(n)}">${esc(ic)} ${esc(n)}${n===curName?' ✓':''}</button>`
            ).join('') + `</div>`
          : `<div class="hint">Noch keine Liste vorhanden — leg die erste an.</div>`)
        + `<div class="fl-new"><button id="fl-icon-btn" class="fl-icon-btn" onclick="openIconPicker('new')"
             title="Symbol der neuen Liste wählen">${esc(flNewIcon)}</button>
           <input id="fl-name" maxlength="40" placeholder="Neue Liste, z. B. Oma und Opa"
             onkeydown="if(event.key==='Enter')setForeignListFromInput()">
           <button class="btn" onclick="setForeignListFromInput()">Anlegen</button></div>`
        + (anyForeign
          ? `<div class="fl-off"><button class="btn sec" onclick="setForeignList('')">${curName
              ? 'Aus „'+esc(curName)+'" nehmen'
              : 'Aus der Liste nehmen'} — zurück in die normale Liste</button></div>`
          : '');
      $('#fl-bg').classList.add('show');
      setTimeout(()=>{ const el=$('#fl-name'); if(el && !lists.length) el.focus(); }, 50);
    }
    function closeForeignPicker(){ $('#fl-bg').classList.remove('show'); }
    function setForeignListFromInput(){
      const v = ($('#fl-name').value||'').trim();
      if(!v){ toast('Bitte einen Namen eingeben'); return; }
      // Symbol nur bei einer neu angelegten Liste mitschicken — bei einer
      // bestehenden erbt der Server das dort schon gesetzte.
      setForeignList(v, flNewIcon);
    }
    async function setForeignList(name, icon){
      const ids = flIds.slice(); if(!ids.length) return;
      closeForeignPicker();
      toast(ids.length+' Angebot(e) '+(name?'werden einsortiert…':'werden zurückgeholt…'));
      const body = {foreign_list: name};
      if(name && icon) body.foreign_icon = icon;
      for(const id of ids){
        try {
          await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'},
                                               body: JSON.stringify(body)});
        } catch(e){ toast('Änderung fehlgeschlagen'); return; }
      }
      if(flFromBulk) bulkClear();
      toast(name ? ('In „'+name+'" gelegt — Benachrichtigungen aus') : 'Zurück in der normalen Liste');
      lastSig = null; loadOffers();
    }
    $('#fl-bg').addEventListener('click', e=>{ if(e.target.id==='fl-bg') closeForeignPicker(); });

    // ── Symbol-Auswahl ────────────────────────────────────────────────────────
    // Vorschläge fürs Reise-Umfeld; alles andere geht über das Freitextfeld
    // (jedes Emoji, auch zusammengesetzte wie 👨‍👩‍👧, oder ein Zeichen wie ★).
    const FL_ICONS = ['👥','👫','👬','👭','👨‍👩‍👧','👵','👴','🧓','👶','🧑‍🤝‍🧑',
                      '❤️','💛','💚','💙','💜','🧡','🎁','🎂','🎉','💍',
                      '⭐','✨','🍀','🔖','📌','🏷️','🌍','🗺️','🧳','✈️',
                      '🏖️','🏝️','🌴','⛱️','🏨','🚢','⚓','🚗','🏔️','⛺',
                      '☀️','🌙','🍹','🐣','🐶','🐱','🏡','🎓','⚽','🎣'];
    let fliMode = null, fliName = '', flNewIcon = FL_ICON_DEFAULT;
    function openIconPicker(mode, name){
      fliMode = mode; fliName = name || '';
      const cur = mode==='new' ? flNewIcon
        : (foreignLists().find(([n])=>n===fliName)||[null, FL_ICON_DEFAULT])[1];
      $('#fli-sub').textContent = mode==='new'
        ? 'Symbol für die neue Liste'
        : 'Symbol der Liste „'+fliName+'" — gilt für alle Angebote darin';
      $('#fli-body').innerHTML =
        `<div class="fl-emoji-grid">` + FL_ICONS.map(ic =>
            `<button class="fl-emoji${ic===cur?' active':''}" data-fl-action="seticon" data-icon="${esc(ic)}">${ic}</button>`
          ).join('') + `</div>`
        + `<div class="fl-new" style="margin-top:14px">
             <input id="fli-custom" maxlength="12" placeholder="Eigenes Zeichen, z. B. ★ oder ein Emoji"
               onkeydown="if(event.key==='Enter')pickIconFromInput()">
             <button class="btn" onclick="pickIconFromInput()">Übernehmen</button></div>`;
      $('#fli-bg').classList.add('show');
    }
    function closeIconPicker(){ $('#fli-bg').classList.remove('show'); }
    $('#fli-bg').addEventListener('click', e=>{ if(e.target.id==='fli-bg') closeIconPicker(); });
    function pickIconFromInput(){
      const v = ($('#fli-custom').value||'').trim();
      if(!v){ toast('Bitte ein Zeichen eingeben'); return; }
      pickIcon(v);
    }
    async function pickIcon(icon){
      closeIconPicker();
      if(fliMode==='new'){            // nur vormerken, gesetzt wird beim Anlegen
        flNewIcon = icon;
        const btn = $('#fl-icon-btn');
        if(btn) btn.textContent = icon;
        return;
      }
      try {
        const r = await fetch(api('/api/foreign-lists/icon'), {method:'POST',
          headers:{'Content-Type':'application/json'},
          body: JSON.stringify({name: fliName, icon})});
        if(!r.ok) throw new Error('http');
      } catch(e){ toast('Symbol ändern fehlgeschlagen'); return; }
      toast('Symbol geändert');
      lastSig = null; loadOffers();
    }
    function changeForeignListIcon(name){ openIconPicker('list', name); }

    async function renameForeignList(name){
      const v = prompt('Neuer Name für die Liste „'+name+'":', name);
      if(v===null) return;
      const to = v.trim();
      if(!to || to===name) return;
      try {
        const r = await fetch(api('/api/foreign-lists/rename'), {method:'POST',
          headers:{'Content-Type':'application/json'}, body: JSON.stringify({from:name, to})});
        if(!r.ok) throw new Error('http');
      } catch(e){ toast('Umbenennen fehlgeschlagen'); return; }
      toast('Liste heißt jetzt „'+to+'"');
      lastSig = null; loadOffers();
    }
    async function dissolveForeignList(name){
      if(!confirm('Liste „'+name+'" auflösen? Die Angebote wandern zurück in die normale Liste '
                  + '(sie bleiben stummgeschaltet, bis du die Glocken wieder einschaltest).')) return;
      try {
        const r = await fetch(api('/api/foreign-lists/'+encodeURIComponent(name)), {method:'DELETE'});
        if(!r.ok) throw new Error('http');
      } catch(e){ toast('Auflösen fehlgeschlagen'); return; }
      toast('Liste „'+name+'" aufgelöst');
      lastSig = null; loadOffers();
    }

    function startDateOf(o){ const s=urlParam(o.url,'startDate'); return /^\d{4}-\d{2}-\d{2}/.test(s)?s:''; }
    function sortOffers(list){
      const arr = list.slice();
      const num = (v, d) => (v==null ? d : v);
      if(sortMode==='price') arr.sort((a,b)=>num(a.price,Infinity)-num(b.price,Infinity));
      else if(sortMode==='delta') arr.sort((a,b)=>Math.abs(num(b.delta,0))-Math.abs(num(a.delta,0)));
      else if(sortMode==='rating') arr.sort((a,b)=>num(b.rating,-1)-num(a.rating,-1));
      else if(sortMode==='name') arr.sort((a,b)=>((a.label||a.hotel||'').localeCompare(b.label||b.hotel||'','de')));
      else if(sortMode==='location') arr.sort((a,b)=>{ const x=(a.location||'').trim(), y=(b.location||'').trim(); if(!x&&!y) return a.id-b.id; if(!x) return 1; if(!y) return -1; return x.localeCompare(y,'de')||a.id-b.id; });  // Ort A–Z, ohne Ort ans Ende
      else if(sortMode==='start') arr.sort((a,b)=>{ const x=startDateOf(a)||'9999', y=startDateOf(b)||'9999'; return x<y?-1:x>y?1:a.id-b.id; });  // Reisebeginn, ohne Datum ans Ende
      else arr.sort((a,b)=>a.id-b.id);  // 'added'
      return arr;
    }

    // Logo-Signal: färbt Schrift + Flieger bernsteinfarben, solange im Hintergrund
    // etwas läuft (Preis-Checks, Suchabos, Kalender, Backup …). Der Tooltip nennt
    // die laufenden Aufgaben im Klartext, sonst steht dort wieder der Konsolen-Hinweis.
    const LOGO_TITLE = 'Doppelklick: Konsole · Rechtsklick: nächste Läufe';
    function setBusy(labels){
      const el = document.querySelector('header .logo');
      if(!el) return;
      const on = labels.length > 0;
      el.classList.toggle('busy', on);
      el.title = on ? ('Läuft gerade: ' + labels.join(', ')) : LOGO_TITLE;
    }

    // ── Zeitplan der Hintergrund-Aufgaben (Rechtsklick aufs Logo) ──────────────
    function inWords(sec){
      if(sec < 60) return 'unter 1 Min';
      if(sec < 3600) return Math.round(sec/60) + ' Min';
      if(sec < 86400){ const h=Math.floor(sec/3600), m=Math.round((sec%3600)/60);
                       return h + ' Std' + (m ? ' ' + m + ' Min' : ''); }
      const d=Math.floor(sec/86400), h=Math.round((sec%86400)/3600);
      return d + ' Tg' + (h ? ' ' + h + ' Std' : '');
    }
    function schedWhen(t, now){
      if(t.disabled) return '<span class="sched-off">abgeschaltet</span>';
      if(t.next === null || t.next === undefined) return '<span class="sched-off">nichts geplant</span>';
      if(t.next <= now) return '<span class="sched-due">beim nächsten Durchlauf</span>';
      const at = new Date(t.next*1000);
      const day = at.toDateString()===new Date(now*1000).toDateString() ? ''
                : (' · ' + at.toLocaleDateString('de-DE', {weekday:'short', day:'2-digit', month:'2-digit'}));
      return 'in ' + inWords(t.next-now) + '<span class="sched-at"> (' +
             at.toLocaleTimeString('de-DE', {hour:'2-digit', minute:'2-digit'}) + day + ')</span>';
    }
    function renderSchedule(d){
      const now = d.now;
      $('#sched-sub').innerHTML = 'Alle Angaben sind Frühestens-Zeiten: der Poller wacht in seinem Takt auf ('
        + inWords(d.poll_interval) + ') und startet dann, was fällig ist.'
        + (d.busy.length ? ' <b>Läuft gerade:</b> ' + esc(d.busy.join(', ')) + '.' : '');
      $('#sched-body').innerHTML = d.tasks.map(t => `
        <div class="hc-row">
          <div><b>${esc(t.label)}</b>${t.note?`<div class="sched-note">${esc(t.note)}</div>`:''}</div>
          <div style="text-align:right;white-space:nowrap">${schedWhen(t, now)}</div>
        </div>`).join('');
    }
    async function loadSchedule(){
      try {
        const r = await fetch(api('/api/schedule'));
        if(!r.ok) throw new Error(r.status);
        renderSchedule(await r.json());
      } catch(e) {
        $('#sched-body').innerHTML = '<div class="sched-note">Zeitplan nicht abrufbar.</div>';
      }
    }
    // bewusst synchron: der Rechtsklick-Handler braucht sofort `false` zurück, sonst
    // käme mit dem Promise einer async-Funktion das Kontextmenü des Browsers durch.
    function openSchedule(){
      $('#sched-bg').classList.add('show');
      $('#sched-body').innerHTML = '<div class="sched-note">lädt…</div>';
      $('#sched-sub').textContent = '';
      loadSchedule();
      return false;
    }
    window.openSchedule = openSchedule;

    // Stand der zuletzt geholten Angebotsliste. Schickt der Browser ihn mit und der
    // Server hat nichts Neues, kommt ein 304 ohne Rumpf zurueck — dann ist hier
    // sofort Schluss, ohne JSON zu parsen und ohne die Signatur zu vergleichen.
    let offersEtag = '';
    async function loadOffers(){
      try {
        const r = await fetch(api('/api/offers'),
          offersEtag ? {headers:{'If-None-Match': offersEtag}} : undefined);
        // Session abgelaufen (nur bei direktem Zugriff, nie unter Ingress):
        // Reload führt serverseitig zur Login-Seite statt stiller Fehler bei jedem Klick.
        if(r.status===401){ location.reload(); return; }
        if(r.status===304){ _offlineFails = 0; hideOfflineBanner(); return; }
        if(!r.ok) return;
        offersEtag = r.headers.get('ETag') || '';
        const d = await r.json();
        _offlineFails = 0; hideOfflineBanner();
        curOffers = d.offers;
        // vor dem Signatur-Vergleich: das Busy-Signal muss auch dann aktuell bleiben,
        // wenn sich an den Angeboten selbst nichts geändert hat (früher Ausstieg unten).
        setBusy(d.busy || []);
        setIssues(d.issues);
        // Nur neu rendern, wenn sich wirklich etwas geändert hat — verhindert das
        // periodische Neuzeichnen (Flackern) der Preisdiagramme alle 5 s.
        const sig = JSON.stringify(d.offers);
        const ae = document.activeElement;
        const editing = ae && ae.id && ae.id.indexOf('tgt-')===0;
        if(editing || sig === lastSig) return;
        lastSig = sig;
        renderAll(d.offers);
      } catch(e){ _offlineFails++; if(_offlineFails>=3) showOfflineBanner(); }
    }

    // ── Startzustand ───────────────────────────────────────────────────────────
    // Direkt nach dem Add-on-Start läuft der Poller sofort los und hält dabei die
    // SQLite-Datei; die erste /api/offers-Antwort kann deshalb einige Sekunden
    // brauchen. Der Startblock aus dem HTML bleibt so lange stehen und sagt, worauf
    // gewartet wird — abgefragt über /api/busy, das ohne DB-Zugriff auskommt und
    // deshalb auch bei gesperrter Datenbank sofort antwortet.
    let bootDone = false, bootTimer = null, bootStart = Date.now();
    function bootFinish(){
      bootDone = true;
      if(bootTimer){ clearInterval(bootTimer); bootTimer = null; }
    }
    async function bootTick(){
      const note = document.getElementById('boot-note');
      if(bootDone || !note){ bootFinish(); return; }
      let busy = [];
      try { busy = (await fetch(api('/api/busy')).then(r=>r.json())).busy || []; } catch(e){ return; }
      if(bootDone) return;
      const secs = Math.round((Date.now()-bootStart)/1000);
      note.textContent = busy.length
        ? 'Läuft gerade: ' + busy.join(' · ')
        : (secs >= 6 ? 'Die Datenbank ist noch belegt — gleich geht es weiter.'
                     : 'Angebote werden geladen.');
    }
    function startBootWatch(){
      if(!document.getElementById('boot-note')) return;
      bootTimer = setInterval(bootTick, 1500);
      bootTick();
    }

    // ── Start-Ablauf (Leiste unten) ────────────────────────────────────────────
    // Nach einem (Neu-)Start arbeitet TUIWatch seine Start-Jobs nacheinander ab
    // (siehe _startup_sequence in app.py). Die Leiste zeigt alle Jobs mit Stand,
    // der laufende hervorgehoben; danach kurz „abgeschlossen“ und weg.
    let startupTimer = null;
    const SB_ICON = {wait: '○', run: '▶', done: '✓', error: '✕'};
    async function startupTick(){
      let d;
      try { d = await fetch(api('/api/startup')).then(r=>r.json()); } catch(e){ return; }
      const bar = $('#startup-bar'); if(!bar) return;
      const jobs = (d.jobs || []).filter(j => j.state !== 'skip');
      const renderJobs = () => { $('#sb-jobs').innerHTML = jobs.map(j =>
        `<span class="sb-job ${esc(j.state)}">${SB_ICON[j.state] || ''} ${esc(j.label)}`
        + (j.secs != null ? ` <small>${esc(String(j.secs))} s</small>` : '') + '</span>').join(''); };
      if(!d.active){
        if(startupTimer){ clearInterval(startupTimer); startupTimer = null; }
        if(bar.style.display === 'block'){       // lief gerade noch → kurz Abschluss zeigen
          $('#sb-title').textContent = '✓ Start abgeschlossen';
          $('#sb-now').textContent = '';
          renderJobs();
          setTimeout(() => { bar.style.display = 'none'; }, 4000);
        }
        return;
      }
      const cur = jobs.find(j => j.state === 'run');
      const done = jobs.filter(j => j.state === 'done' || j.state === 'error').length;
      $('#sb-title').textContent = `TUIWatch startet (${done}/${jobs.length})`;
      $('#sb-now').textContent = cur ? `— ${cur.label}${cur.running_s ? ' · ' + cur.running_s + ' s' : ''}` : '';
      renderJobs();
      bar.style.display = 'block';
    }
    function startStartupWatch(){
      startupTick();
      startupTimer = setInterval(whenVisible(startupTick), 2000);
    }

    // ── Verbindungsabbruch-Erkennung ───────────────────────────────────────────
    let _offlineFails = 0;
    function showOfflineBanner(){ $('#offline-banner').style.display = 'flex'; }
    function hideOfflineBanner(){ $('#offline-banner').style.display = 'none'; }
    window.addEventListener('online',  () => { _offlineFails = 0; loadOffers(); });
    window.addEventListener('offline', () => showOfflineBanner());
    document.addEventListener('visibilitychange', () => { if(!document.hidden) loadOffers(); });
    if(!navigator.onLine) showOfflineBanner();

    function deltaBadge(o){
      if(o.ok===false) return '<span class="delta none"><svg class="i"><use href="#i-warn"/></svg> Abruf fehlgeschlagen</span>';
      if(o.delta==null) return '<span class="delta flat">Basiswert</span>';
      if(o.delta>0) return '<span class="delta up">▲ +'+eur(o.delta)+'</span>';
      if(o.delta<0) return '<span class="delta down">▼ '+eur(o.delta)+'</span>';
      return '<span class="delta flat">unverändert</span>';
    }
    // Tendenz aus dem bisherigen Verlauf (kein Orakel, nur ein Hinweis)
    function trendBadge(o){
      const t=o.trend; if(!t || !t.dir) return '';
      const pct = (t.pct!=null && Math.abs(t.pct)>=0.5) ? (' '+(t.pct>0?'+':'−')+Math.abs(t.pct).toLocaleString('de-DE',{maximumFractionDigits:1})+' %') : '';
      if(t.dir==='down') return '<span class="trend down" title="Tendenz aus dem bisherigen Verlauf">↘ fällt'+pct+'</span>';
      if(t.dir==='up')   return '<span class="trend up" title="Tendenz aus dem bisherigen Verlauf">↗ steigt'+pct+'</span>';
      return '<span class="trend flat" title="Tendenz aus dem bisherigen Verlauf">→ stabil</span>';
    }
    // Buchungszeitpunkt-Ampel aus der Booking-Kurve des Preisbarometers. Nur ein Icon
    // auf der Kachel — die Herleitung steht im Barometer-Fenster; hier soll die Kachel
    // nicht mit einer dritten Prozentzahl zugestellt werden.
    function bookingBadge(o){
      const b = o.booking; if(!b || !b.ampel) return '';
      const icon = {green:'<span class="ampel g"></span>', yellow:'<span class="ampel y"></span>', red:'<span class="ampel r"></span>'}[b.ampel];
      const txt = {green:'guter Buchungszeitpunkt', yellow:'neutraler Buchungszeitpunkt',
                   red:'eher noch warten'}[b.ampel];
      const bits = [`${txt} (Score ${b.score>0?'+':''}${b.score})`];
      if(b.days_to_dep!=null) bits.push(`noch ${b.days_to_dep} Tage bis Abreise`);
      if(b.expected_pct!=null) bits.push(`bis dahin erwartet: ${b.expected_pct>0?'+':'−'}${Math.abs(b.expected_pct).toLocaleString('de-DE',{maximumFractionDigits:1})} %`);
      if(b.rank!=null) bits.push(`Perzentil ${b.rank} im bisherigen Verlauf`);
      bits.push(`Messreihe: ${b.basket}`);
      return `<span class="trend flat" title="${esc(bits.join(' · '))}">${icon}</span>`;
    }

    function renderTagPills(offers){
      const el = $('#tag-pills');
      // Nur Tags der aktuell sichtbaren Ansicht: Preisverlauf und Archiv sind
      // exklusive Filter, sonst stehen hier Pills für Angebote, die gar nicht in
      // der Liste sind — und Tags der sichtbaren Liste fehlen.
      const vis = (offers||[]).filter(o => showHistOnly ? o.history_only
        : showArchived ? (o.archived && !o.history_only)
        : (!o.archived && !o.history_only));
      const all = new Set();
      vis.forEach(o => (o.tags||[]).forEach(t => all.add(t)));
      // Aktive Filter-Tags, die es in dieser Ansicht nicht gibt, abwählen — ein
      // unsichtbarer Tag-Filter würde die Liste sonst kommentarlos leeren.
      activeTags.forEach(t => { if(!all.has(t)) activeTags.delete(t); });
      if(!all.size){ el.style.display = 'none'; el.innerHTML = ''; return; }
      el.style.display = 'flex';
      el.innerHTML = Array.from(all).sort((a,b)=>a.localeCompare(b,'de')).map(t =>
        `<span class="tag-pill${activeTags.has(t)?' active':''}" onclick="toggleTagFilter('${jsArg(t)}')">${esc(t)}</span>`
      ).join('');
    }
    function toggleTagFilter(tag){
      if(activeTags.has(tag)) activeTags.delete(tag); else activeTags.add(tag);
      renderAll(curOffers||[]);
    }

    function renderAll(offers){
      bootFinish();          // erste echte Liste ersetzt den Startblock
      renderOverview(offers);
      renderTagPills(offers);
      // Nicht neu rendern, während der Nutzer einen Wunschpreis eingibt
      const ae = document.activeElement;
      if(ae && ae.id && ae.id.indexOf('tgt-')===0) return;
      $('#iv').textContent = Math.round(G.iv/3600*10)/10 + ' Std';
      const box = $('#offers');
      if(!offers.length){ box.innerHTML = '<div class="empty">Noch keine Angebote. Füge oben eine TUI-URL hinzu.</div>'; return; }
      // Schnellsuche über die geladenen Angebote (Hotel, Label, Ziel, Details)
      const q = (searchTerm||'').trim().toLowerCase();
      const list = q ? offers.filter(o =>
        ((o.label||'')+' '+(o.hotel||'')+' '+(o.location||'')+' '+(o.details||'')+' '+(o.dep_airport||'')+' '+(o.room||'')).toLowerCase().includes(q)
      ) : offers;
      const list2 = activeTags.size ? list.filter(o => (o.tags||[]).some(t=>activeTags.has(t))) : list;
      if(!list2.length){
        const parts = [];
        if(q) parts.push('„'+esc(searchTerm.trim())+'"');
        if(activeTags.size) parts.push('Tag „'+Array.from(activeTags).map(esc).join('/')+'"');
        box.innerHTML = '<div class="empty">Keine Treffer für '+parts.join(' + ')+'.</div>'; return;
      }
      // Abgelaufene Preisverlauf-Angebote archiviert _auto_archive_expired (keine
      // Live-Abfrage mehr möglich); sie bleiben aber in der Preisverlauf-Ansicht —
      // das Archiv ist für gebuchte Reisen da.
      const hist = sortOffers(list2.filter(o=>o.history_only));
      let html;
      if(showHistOnly){
        // Preisverlauf-Filter ist exklusiv: nur diese Angebote, sonst nichts.
        html = hist.length ? hist.map(offerCard).join('')
          : '<div class="empty">Keine Angebote im Preisverlauf-Tracking.</div>';
      } else if(showArchived){
        // Archiv-Filter ebenso exklusiv: nur archivierte Angebote, sonst nichts.
        const arch = sortOffers(list2.filter(o=>o.archived && !o.history_only));
        html = arch.length
          ? `<div class="arch-head"><svg class="i"><use href="#i-archive"/></svg> Archiv (${arch.length}) — abgelaufene oder manuell archivierte Reisen (keine Live-Abfragen)</div>`
            + arch.map(offerCard).join('')
          : '<div class="empty">Keine archivierten Angebote.</div>';
      } else {
        // Fremde Angebote (nicht für mich) stehen immer am Ende — unabhängig von
        // der gewählten Sortierung, die innerhalb der Blöcke gilt. Je Liste ein
        // eigener Block, Listen alphabetisch.
        const activeAll = list2.filter(o=>!o.archived && !o.history_only);
        const active = sortOffers(activeAll.filter(o=>!o.is_foreign));
        const foreign = activeAll.filter(o=>o.is_foreign);
        const arch = sortOffers(list2.filter(o=>o.archived && !o.history_only));
        html = active.map(offerCard).join('');
        const groups = new Map();
        foreign.forEach(o=>{ const n = foreignListOf(o);
          if(!groups.has(n)) groups.set(n, []); groups.get(n).push(o); });
        [...groups.keys()].sort((a,b)=>a.localeCompare(b,'de')).forEach(name=>{
          const g = sortOffers(groups.get(name));
          html += `<div class="arch-head" title="Angebote in dieser Liste melden nicht — Benachrichtigungen und Kalender-Meldungen sind stumm">`
            + `<button class="fl-head-icon" data-fl-action="icon" data-list="${esc(name)}" title="Symbol der Liste ändern">${esc(foreignIconOf(g[0]))}</button>`
            + ` ${esc(name)} (${g.length})`
            + `<button class="rename-btn" data-fl-action="rename" data-list="${esc(name)}" title="Liste umbenennen"><svg class="i"><use href="#i-pencil"/></svg></button>`
            + `<button class="rename-btn" data-fl-action="dissolve" data-list="${esc(name)}" title="Liste auflösen — Angebote zurück in die normale Liste">✖</button>`
            + `</div>` + g.map(offerCard).join('');
        });
        if(!active.length && !foreign.length && arch.length){
          html = `<div class="empty">Keine aktiven Angebote — ${arch.length} im Archiv. „Archiv" oben anhaken.</div>`;
        }
      }
      box.innerHTML = html;
      pruneSelection();
    }

    // ── Sammelaktionen ────────────────────────────────────────────────────────
    let selected = new Set();
    function bulkToggle(id, on){ if(on) selected.add(id); else selected.delete(id); renderBulkBar(); }
    function pruneSelection(){
      const ids = new Set((curOffers||[]).map(o=>o.id));
      selected.forEach(id=>{ if(!ids.has(id)) selected.delete(id); });
      renderBulkBar();
    }
    function renderBulkBar(){
      const bar=$('#bulk-bar'); if(!bar) return;
      if(!selected.size){ bar.style.display='none'; return; }
      bar.style.display='flex';
      $('#bulk-count').textContent = selected.size+' ausgewählt';
    }
    function bulkClear(){ selected.clear(); document.querySelectorAll('.bulk-check').forEach(c=>c.checked=false); renderBulkBar(); }
    async function bulkRun(fn, msg){
      const ids=[...selected]; if(!ids.length) return;
      toast(msg);
      for(const id of ids){ try{ await fn(id); }catch(e){} }
      selected.clear(); lastSig=null; loadOffers();
    }
    function bulkCheck(){ bulkRun(id=>fetch(api('/api/check/'+id),{method:'POST'}), ids_msg('werden geprüft…')); }
    function bulkArchive(){
      if(!confirm(selected.size+' Angebot(e) ins Archiv legen?')) return;
      bulkRun(id=>fetch(api('/api/offers/'+id),{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({archived:true})}), ids_msg('werden archiviert…'));
    }
    function bulkDelete(){
      if(!confirm(selected.size+' Angebot(e) inklusive Verlauf unwiderruflich löschen?' + DEL_HINT
        + ' Wenn du die Daten behalten willst, archiviere sie stattdessen.')) return;
      bulkRun(id=>fetch(api('/api/offers/'+id),{method:'DELETE'}), ids_msg('werden gelöscht…'));
    }
    function bulkForeign(){
      if(!selected.size) return;
      openForeignPicker([...selected], true);
    }
    function ids_msg(t){ return selected.size+' Angebot(e) '+t; }
    async function bulkEmail(){
      const ids=[...selected]; if(!ids.length) return;
      await openEmailModal(ids);
    }

    // Schlanke Karte für history_only-Angebote (nur Preisverlauf/Preiskalender, keine
    // Benachrichtigungen/Buchungs-UI) — separat von offerCard(), damit die normale
    // Karte unverändert bleibt. Archivierte history_only-Angebote (Reise vorbei) laufen
    // über den Archiv-Zweig in offerCard(), stehen aber in der Preisverlauf-Ansicht.
    function historyOfferCard(o){
        const hotel = o.hotel || '';
        const title = o.label || hotel || 'TUI-Angebot #'+o.id;
        const hasPrice = o.price!=null;
        const priceNow = hasPrice ? eur(o.price) : (o.checking?'…'
          : (o.last_ok_price!=null ? `<span class="old" title="Letzter bekannter Preis — aktueller Abruf fehlgeschlagen">${eur(o.last_ok_price)}</span>` : '–'));
        const stars = o.stars ? `<span class="stars">${'★'.repeat(Math.round(o.stars))}</span>` : '';
        let statsLine = '';
        if(o.min_price!=null && o.samples>1){
          statsLine = `<div class="stats">Tief ${eur(o.min_price)} · Hoch ${eur(o.max_price)} · Ø ${eur(o.avg_price)}</div>`;
        }
        return `<div class="offer" data-id="${o.id}">
          <div class="offer-top">
            <div class="offer-main">
              <div class="offer-label">${esc(title)} <button class="rename-btn" onclick="renameOffer(${o.id})" title="Umbenennen"><svg class="i"><use href="#i-pencil"/></svg></button><span class="tag-row card-tags inline">${(o.tags||[]).map(t =>
                `<span class="tag-pill" onclick="removeTag(${o.id}, '${jsArg(t)}')" title="Entfernen">${esc(t)} ×</span>`
              ).join('')}<span class="tag-pill add" onclick="addTag(${o.id}, event)" title="Tag hinzufügen">＋</span></span></div>
              ${o.location?`<a class="offer-loc" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(((o.hotel||o.label||'')+' '+o.location).trim())}" target="_blank" rel="noopener" title="In Google Maps öffnen"><svg class="i"><use href="#i-pin"/></svg> ${esc(o.location)} ↗</a>`:''}
              ${stars?`<div class="meta">${stars}</div>`:''}
              <a class="offer-url" href="${esc(o.url)}" target="_blank" rel="noopener">Angebot auf tui.com öffnen ↗</a>
              ${o.ok===false?`<div class="err-note"><svg class="i"><use href="#i-warn"/></svg> ${esc(o.note||'Preis konnte nicht gelesen werden')}</div>`:''}
            </div>
            <div class="price-box">
              <div class="price-now"${o.checking&&hasPrice?' style="opacity:.5"':''}>${priceNow}</div>
              <div class="price-pp">pro Person</div>
              <div>${deltaBadge(o)} ${trendBadge(o)} ${bookingBadge(o)}</div>
              ${o.image_url?`<img class="offer-img" src="${esc(o.image_url)}" loading="lazy" alt="" onerror="this.remove()">`:''}
            </div>
          </div>
          ${statsLine}
          <div class="offer-foot">
            <div class="when"><span class="paused-badge" title="Nur Preisverlauf-Tracking, keine Benachrichtigungen"><svg class="i"><use href="#i-chart"/></svg> Preisverlauf</span>${o.checking?' · wird geprüft…':(' · Zuletzt: '+ago(o.last_ts))}</div>
            <div class="offer-actions">
              <button class="btn sec" onclick="openHistory(${o.id})">Verlauf</button>
              <button class="btn sec${o.calendar_alert?' cal-alert':''}" onclick="openCalendar(${o.id})" title="Preis je Abreisetag (Preiskalender)">Kalender</button>
              <button class="btn sec" onclick="setHistoryOnly(${o.id}, false)" title="Zurück in die normalen Angebote — mit Benachrichtigungen und normalem Prüftakt">Zu den Angeboten</button>
              <button class="icon-btn notify-bell" onclick="toggleCardCalMuted(${o.id}, ${!!o.notify_calendar_muted})" title="${o.notify_calendar_muted?'Kalender-Benachrichtigungen (HA/Telegram) stummgeschaltet – klicken zum Aktivieren':'Kalender-Benachrichtigungen (HA/Telegram) aktiv – klicken zum Stummschalten'}"><svg class="i"><use href="#i-bell${o.notify_calendar_muted?'-off':''}"/></svg></button>
              <button class="icon-btn" style="color:var(--red)" onclick="delOffer(${o.id})" title="Löschen">
                <svg class="i"><use href="#i-trash"/></svg>
              </button>
            </div>
          </div>
        </div>`;
    }

    function offerCard(o){
        if(o.history_only && !o.archived) return historyOfferCard(o);
        const hotel = o.hotel || '';
        const title = o.label || hotel || 'TUI-Angebot #'+o.id;
        // Untertitel: Hotel (falls eigenes Label gesetzt) + Reise-Eckdaten
        const subParts = [];
        if(o.label && hotel) subParts.push(hotel);
        if(o.details) subParts.push(o.details);
        const sub = subParts.join(' — ');
        let priceSub = '';
        if(o.old_price && o.old_price>o.price){ priceSub = '<span class="old">'+eur(o.old_price)+'</span>' + (o.discount?'<span class="disc">-'+o.discount+'%</span>':''); }
        const hasPrice = o.price!=null;
        const perNight = (o.nights && hasPrice) ? (o.price/o.nights) : null;
        const priceNow = hasPrice ? eur(o.price) : (o.checking?'…'
          : (o.last_ok_price!=null ? `<span class="old" title="Letzter bekannter Preis — aktueller Abruf fehlgeschlagen">${eur(o.last_ok_price)}</span>` : '–'));
        const plane = '<svg viewBox="0 0 24 24"><path d="M21 16v-2l-8-5V3.5A1.5 1.5 0 0 0 11.5 2 1.5 1.5 0 0 0 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>';
        let flights = '';
        if(o.flight_out || o.flight_ret){
          const fl = (label, v) => v?`<div class="flight">${plane}<span><span class="fdir">${label}:</span> ${esc(v).replace(/\b(\d{1,2}:\d{2}|[A-Z]{3}→[A-Z]{3})\b/g,'<span class="mono">$1</span>')}</span></div>`:'';
          flights = `<div class="flights">${fl('Hin',o.flight_out)}${fl('Rück',o.flight_ret)}</div>`;
        }
        // Flugvarianten: TUI liefert für denselben Zeitraum oft mehrere Angebote, die
        // sich nur im Flug unterscheiden (früher/mehr Stopps = billiger). Getrackt wird
        // der günstigste — hier steht, was die anderen kosten würden.
        let flightAlts = '';
        const fopts = o.flight_options || [];
        if(fopts.length > 1){
          const rows = fopts.map(v => {
            const cur = o.flight_pin ? (v.key===o.flight_pin) : !!v.selected;
            const d = v.delta;
            const dTxt = (d==null || Math.abs(d)<0.5) ? '<span class="fv-d">±0 €</span>'
              : `<span class="fv-d ${d>0?'up':'down'}">${d>0?'+':'−'}${eur(Math.abs(d))}</span>`;
            const btn = cur
              ? (o.flight_pin?`<button class="btn sec" onclick="pinFlight(${o.id},'')" title="Fixierung lösen – wieder günstigster Flug"><svg class="i"><use href="#i-pin"/></svg> fixiert ✕</button>`
                             :'<span class="fv-cur" title="Dieser Flug wird aktuell verfolgt">✓ verfolgt</span>')
              : `<button class="btn sec" onclick="pinFlight(${o.id},'${jsArg(v.key)}')" title="Diesen Flug verfolgen statt des günstigsten"><svg class="i"><use href="#i-pin"/></svg> verfolgen</button>`;
            return `<div class="fv-row${cur?' cur':''}">
              <div class="fv-price">${eur(v.price)} ${dTxt}</div>
              <div class="fv-legs">${plane}<span>${esc(v.out)}</span><br>${plane}<span>${esc(v.ret)}</span></div>
              <div class="fv-act">${btn}</div>
            </div>`;
          }).join('');
          const pinNote = o.flight_pin ? ' · <span class="fv-pin"><svg class="i"><use href="#i-bookmark"/></svg> Flug fixiert</span>' : '';
          flightAlts = `<details class="flight-vars"><summary><svg class="i"><use href="#i-plane"/></svg> ${fopts.length} Flugvarianten${pinNote}</summary>${rows}</details>`;
        }
        let availBadge = '';
        if(o.available===true){
          // vac_ok = Live-Bestätigung aus dem Buchungssystem (vacancy-check);
          // FAILED überschreibt available nicht, wird aber als Warnung gezeigt
          if(o.vac_ok===true)
            availBadge = '<div><span class="avail yes dotted" title="Vom TUI-Buchungssystem live bestätigt (letzte Prüfung)">verfügbar · bestätigt</span></div>';
          else if(o.vac_ok===false)
            availBadge = '<div><span class="avail yes dotted">verfügbar</span> <span class="avail warn dotted" title="Das Buchungssystem bestätigt dieses Angebot aktuell nicht — evtl. vorübergehend oder ausgebucht">nicht bestätigt</span></div>';
          else
            availBadge = '<div><span class="avail yes dotted">verfügbar</span></div>';
        }
        else if(o.available===false) availBadge = '<div><span class="avail no dotted">nicht verfügbar</span></div>';
        // Sterne + HolidayCheck-Bewertung + kostenlose Stornierung
        const metaParts = [];
        if(o.stars) metaParts.push(`<span class="stars">${'★'.repeat(Math.round(o.stars))}</span>`);
        if(o.rating!=null){
          let rt = 'HolidayCheck '+o.rating.toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1})+'/6';
          if(o.rating_count) rt += ' · '+o.rating_count.toLocaleString('de-DE')+' Bew.';
          // Das Symbol muss außerhalb von esc() bleiben, sonst landet das Markup
          // als sichtbarer Text in der Zeile.
          let recIcon = '';
          if(o.recommendation!=null){ rt += ' · '+o.recommendation+'%'; recIcon = ' <svg class="i"><use href="#i-thumbup"/></svg>'; }
          const hcq = ('site:holidaycheck.de '+(o.hotel||o.label||'')+' '+(o.region||o.country||'')).trim();
          const hc = 'https://www.google.com/search?q='+encodeURIComponent(hcq);
          metaParts.push('<a class="rating" href="'+esc(hc)+'" target="_blank" rel="noopener" title="HolidayCheck-Bewertungen suchen (über Google)">'+esc(rt)+recIcon+' ↗</a>');
        }
        if(o.cancellation) metaParts.push('<span class="canc dotted">'+esc(o.cancellation)+'</span>');
        const metaLine = metaParts.length?`<div class="meta">${metaParts.join('')}</div>`:'';
        // Buchungscodes (zum Buchen/Anrufen bei TUI)
        const codeParts = [];
        if(o.booking_code) codeParts.push('Buchungscode <b>'+esc(o.booking_code)+'</b>');
        if(o.room_booking_code) codeParts.push('Zimmer '+esc(o.room_booking_code));
        if(o.giata){
          const giataUrl = 'https://hg15.giatamedia.com/index2.php?uid=782&com=sc&gid='+encodeURIComponent(o.giata)+'&frame=0&from=ks&catlang[]=de';
          codeParts.push('<a href="'+esc(giataUrl)+'" target="_blank" rel="noopener" title="GIATA-Hoteldetails öffnen">GIATA '+esc(o.giata)+' ↗</a>'
            +' <a href="#" onclick="event.preventDefault();openGiataGallery(\''+jsArg(o.giata)+'\')" title="Hotelfotos (GIATA) anzeigen"><svg class="i"><use href="#i-image"/></svg> Fotos</a>');
        }
        const codesLine = codeParts.length?`<div class="codes"><svg class="i"><use href="#i-receipt"/></svg> ${codeParts.join(' · ')}</div>`:'';
        let statsLine = '';
        if(o.min_price!=null && o.samples>1){
          const best = (o.price!=null && o.price<=o.min_price);
          // Einordnung zum 30-Tage-Schnitt (erst ab ±1 % — sonst nur Rauschen)
          let vs30 = '';
          if(o.vs_avg30!=null && Math.abs(o.vs_avg30)>=1){
            const under = o.vs_avg30<0;
            vs30 = ` · <span class="vs30 ${under?'down':'up'}" title="Aktueller Preis im Vergleich zum Durchschnitt der letzten 30 Tage (${eur(o.avg30_price)})">${Math.abs(o.vs_avg30).toLocaleString('de-DE')} % ${under?'unter':'über'} Ø 30 T</span>`;
          }
          statsLine = `<div class="stats">Tief ${eur(o.min_price)} · Hoch ${eur(o.max_price)} · Ø ${eur(o.avg_price)}${vs30}${best?' · <span class="best">✓ Bestpreis</span>':''}</div>`;
        }
        const tgt = o.target_price!=null ? Math.round(o.target_price) : '';
        const tgtLabel = o.target_price!=null ? `<span class="target-set"><svg class="i"><use href="#i-target"/></svg> Wunschpreis ${eur(o.target_price)}</span>` : '<svg class="i"><use href="#i-target"/></svg> Wunschpreis:';
        const targetRow = `<div class="target-row">${tgtLabel}
            <input type="number" id="tgt-${o.id}" placeholder="z. B. 1800" value="${tgt}" onkeydown="if(event.key==='Enter')setTarget(${o.id})">
            <button class="btn sec" onclick="setTarget(${o.id})">setzen</button></div>`;
        const bk = o.booked_price!=null ? Math.round(o.booked_price) : '';
        // Fremdes Angebot (nicht für mich): Kopf der Karte + Preis, sonst nichts.
        // Aufgebaut aus denselben Bausteinen wie die volle Karte, damit beide
        // Darstellungen nicht auseinanderlaufen.
        const labelRow = `<div class="offer-label"><input type="checkbox" class="bulk-check" ${selected.has(o.id)?'checked':''} onclick="bulkToggle(${o.id}, this.checked)" title="Für Sammelaktion auswählen"> ${esc(title)} <button class="rename-btn" onclick="renameOffer(${o.id})" title="Umbenennen"><svg class="i"><use href="#i-pencil"/></svg></button>${
          o.is_foreign?`<button class="rename-btn foreign-toggle" onclick="toggleForeignOpen(${o.id})" title="${foreignOpen(o)?'Einklappen':'Aufklappen'}">${foreignOpen(o)?'▴':'▾'}</button>`:''}<span class="tag-row card-tags inline">${(o.tags||[]).map(t =>
            `<span class="tag-pill" onclick="removeTag(${o.id}, '${jsArg(t)}')" title="Entfernen">${esc(t)} ×</span>`
          ).join('')}<span class="tag-pill add" onclick="addTag(${o.id}, event)" title="Tag hinzufügen">＋</span></span></div>`;
        const locRow = o.location?`<a class="offer-loc" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(((o.hotel||o.label||'')+' '+o.location).trim())}" target="_blank" rel="noopener" title="In Google Maps öffnen"><svg class="i"><use href="#i-pin"/></svg> ${esc(o.location)} ↗</a>`:'';
        const bellBtn = o.archived?'':`<button class="icon-btn notify-bell" onclick="toggleNotifyMuted(${o.id}, ${!!o.notify_muted})" title="${o.notify_muted?'Benachrichtigungen (HA/Telegram) stummgeschaltet – klicken zum Aktivieren':'Benachrichtigungen (HA/Telegram) aktiv – klicken zum Stummschalten'}">${o.notify_muted?'<svg class="i"><use href="#i-bell-off"/></svg>':'<svg class="i"><use href="#i-bell"/></svg>'}</button>`;
        if(o.is_foreign && !foreignOpen(o)){
          return `<div class="offer foreign collapsed${o.paused?' paused':''}${o.archived?' archived':''}" data-id="${o.id}">
            <div class="offer-top">
              <div class="offer-main">
                ${labelRow}
                ${locRow}
                ${sub?`<div class="offer-details">${esc(sub)}</div>`:''}
              </div>
              <div class="price-box">
                ${bellBtn}
                <div class="price-now">${priceNow}</div>
                <div class="price-pp">pro Person</div>
                ${priceSub?`<div class="price-sub">${priceSub}</div>`:''}
              </div>
            </div>
          </div>`;
        }
        const bkLabel = o.booked_price!=null ? `<span class="booked-set"><svg class="i"><use href="#i-bookmark"/></svg> Gebucht für ${eur(o.booked_price)}</span>` : '<svg class="i"><use href="#i-bookmark"/></svg> Gebuchter Preis:';
        const bookedRow = `<div class="target-row booked-row">${bkLabel}
            <input type="number" id="book-${o.id}" placeholder="z. B. 1750" value="${bk}" onkeydown="if(event.key==='Enter')setBooked(${o.id})">
            <button class="btn sec" onclick="setBooked(${o.id})">setzen</button></div>`;
        let bookedSince = '';
        if(o.booked_price!=null && o.price!=null && o.booked_room_differs){
          // Anderes Zimmer als gebucht: die Differenz wäre ein Zimmer- statt Preisvergleich
          bookedSince = `<span class="booked-since flat" title="Gebucht: ${esc(o.booked_room)}"><svg class="i"><use href="#i-bookmark"/></svg> anderes Zimmer als gebucht</span>`;
        } else if(o.booked_price!=null && o.price!=null){
          const d = Math.round(o.price - o.booked_price);
          if(d<0) bookedSince = `<span class="booked-since down" title="seit deiner Buchung"><svg class="i"><use href="#i-bookmark"/></svg> ${eur(d)} seit Buchung</span>`;
          else if(d>0) bookedSince = `<span class="booked-since up" title="seit deiner Buchung"><svg class="i"><use href="#i-bookmark"/></svg> +${eur(d)} seit Buchung</span>`;
          else bookedSince = `<span class="booked-since flat" title="seit deiner Buchung"><svg class="i"><use href="#i-bookmark"/></svg> wie gebucht</span>`;
        }
        return `<div class="offer${o.is_foreign?' foreign':''}${o.paused?' paused':''}${o.archived?' archived':''}" data-id="${o.id}">
          <div class="offer-top">
            <div class="offer-main">
              ${labelRow}
              ${locRow}
              ${sub?`<div class="offer-details">${esc(sub)}</div>`:''}
              ${metaLine}
              ${flights}
              ${flightAlts}
              ${codesLine}
              <a class="offer-url" href="${esc(o.url)}" target="_blank" rel="noopener">Angebot auf tui.com öffnen ↗</a>
              ${o.pdf_url?`<a class="offer-url pdf" href="${esc(o.pdf_url)}" target="_blank" rel="noopener"><svg class="i"><use href="#i-doc"/></svg> Hotelbeschreibung (PDF)</a>`:''}
              ${o.ok===false?`<div class="err-note"><svg class="i"><use href="#i-warn"/></svg> ${esc(o.note||'Preis konnte nicht gelesen werden')}</div>`:''}
            </div>
            <div class="price-box">
              ${bellBtn}
              <div class="price-now${(!o.archived&&G.check24)?' check24-feature check24-trigger':''}"${o.checking&&hasPrice?' style="opacity:.5"':''}${o.archived?'':` oncontextmenu="return openPriceSplit(${o.id})"`}${(!o.archived&&G.check24)?` onclick="${o.check24_linked?`openCheck24(${o.id})`:`linkCheck24(${o.id})`}" title="Preisvergleich über Check24 (andere Reiseveranstalter) · Rechtsklick: Preis-Aufschlüsselung Hotel/Flug"`:(o.archived?'':' title="Rechtsklick: Preis-Aufschlüsselung Hotel/Flug"')}>${priceNow}</div>
              <div class="price-pp">pro Person</div>
              ${priceSub?`<div class="price-sub">${priceSub}</div>`:''}
              ${perNight!=null?`<div class="price-sub">${eur(perNight)}/Nacht</div>`:''}
              ${(o.travellers_count>1 && o.total_price!=null)?`<div class="price-total">Gesamt ${eur(o.total_price)} · ${o.travellers_count} Reisende</div>`:''}
              <div>${deltaBadge(o)} ${o.archived?'':trendBadge(o)} ${o.archived?'':bookingBadge(o)}</div>
              ${bookedSince?`<div>${bookedSince}</div>`:''}
              ${availBadge}
              ${o.image_url?`<img class="offer-img" src="${esc(o.image_url)}" loading="lazy" alt="" onerror="this.remove()">`:''}
            </div>
            <div class="offer-extra">
              ${statsLine}
              ${o.archived?'':`<div class="price-rows">${targetRow}${bookedRow}</div>`}
            </div>
          </div>
          <div class="offer-foot">
            <div class="when">${o.archived
              ? `<span class="archived-badge"><svg class="i"><use href="#i-archive"/></svg> archiviert</span>${o.return_date?(' · Reise bis '+fmtD(o.return_date)):''}${o.price!=null?(' · letzter Preis '+eur(o.price)):''}`
              : (o.paused?'<span class="paused-badge"><svg class="i"><use href="#i-pause"/></svg> pausiert</span>':(o.checking?'<span class="badge-checking">wird geprüft…</span>':('Zuletzt: '+ago(o.last_ts))))}</div>
            <div class="offer-actions">
            ${o.archived
              ? `<button class="btn sec" onclick="openHistory(${o.id})">Verlauf</button>
                 <button class="btn sec${o.calendar_paused?' cal-paused':''}" onclick="openCalendar(${o.id})" title="${o.calendar_paused
                    ? 'Kalender pausiert (Abrufe schlugen wiederholt fehl) — Fenster öffnen zum Reaktivieren'
                    : 'Preis je Abreisetag — läuft für archivierte Angebote weiter und baut den Langzeitverlauf dieses Hotels auf'}">Kalender</button>
                 <button class="btn sec" onclick="unarchiveOffer(${o.id})" title="Wieder aktiv verfolgen">Reaktivieren</button>
                 <details class="row-more">
                   <summary class="icon-btn" title="Weitere Aktionen"><svg class="i"><use href="#i-dots"/></svg></summary>
                   <div class="row-menu">
                     ${o.history_only
                       ? `<button class="mm-item" onclick="setHistoryOnly(${o.id}, false)" title="Aus dem Preisverlauf ins Archiv (für gebuchte Reisen)"><svg class="i"><use href="#i-archive"/></svg> Ins Archiv verschieben</button>`
                       : `<button class="mm-item" onclick="setHistoryOnly(${o.id}, true, true)" title="Aus dem Archiv in den Preisverlauf; ist die Reise noch nicht vorbei, läuft die Messreihe weiter (1× am Tag, ohne Benachrichtigungen)"><svg class="i"><use href="#i-chart"/></svg> In den Preisverlauf verschieben</button>`}
                     <button class="mm-item" onclick="resetOffer(${o.id})" title="Verlauf löschen und neu bei null beginnen"><svg class="i"><use href="#i-reset"/></svg> Zurücksetzen</button>
                     <button class="mm-item danger" onclick="delOffer(${o.id})"><svg class="i"><use href="#i-trash"/></svg> Löschen</button>
                   </div>
                 </details>`
              : `<button class="btn sec" onclick="openHistory(${o.id})">Verlauf</button>
                 <button class="btn sec${o.calendar_alert?' cal-alert':''}" onclick="openCalendar(${o.id})" title="${o.calendar_alert?'Preisänderung im Kalender seit letztem Öffnen! · ':''}Preis je Abreisetag (Preiskalender)">Kalender</button>
                 <button class="btn sec" onclick="pendingStartId=null;openRooms(${o.id})" title="Zimmerkategorie wählen (Standard = günstigstes)">Zimmer</button>
                 ${o.comparable?`<button class="btn sec" onclick="openCompare(${o.id})" title="Preis pro Person für andere Reisendenzahl vergleichen">Vergleich</button>`:''}
                 <button class="btn sec ai-feature" onclick="openBookingScore(${o.id})" title="KI-Buchungsscore: jetzt buchen, beobachten oder warten?">Buchungsscore</button>
                 <button class="btn sec" onclick="openNights(${o.id})" title="Preise für kürzere/längere Reisedauern vergleichen">Nächte</button>
                 <button class="btn sec" onclick="openSearchFromOffer(${o.id})" title="Weitere Hotels dieser Region suchen (Filter aus dem Angebot)">Region</button>
                 <button class="btn sec ai-feature${offerHasClimate(o)?' has-climate':''}" onclick="openClimateFromOffer(${o.id})" title="${offerHasClimate(o)
                    ? 'Klimatabelle zu diesem Ziel liegt gespeichert vor — Öffnen kostet nichts'
                    : 'Klimatabelle des Reiseziels: Temperatur, Wassertemperatur, Regentage und Sonnenstunden je Monat. Wird beim ersten Öffnen von der KI erstellt.'}">Klima</button>
                 <button class="btn sec ai-feature${offerHasGuide(o)?' has-guide':''}" onclick="openGuideFromOffer(${o.id})" title="${offerHasGuide(o)
                    ? 'Reiseführer zu diesem Ziel liegt gespeichert vor — Öffnen kostet nichts'
                    : 'Reiseführer zum Reiseziel: Einreise, Gesundheit, Geld, Mobilität, Sicherheit, Kultur, Don\'t Dos, Insider-Tipps — inklusive Klimatabelle. Wird beim ersten Öffnen von der KI erstellt.'}">Reiseführer</button>
                 <!-- Alles Unbeschriftete liegt hinter den drei Punkten: oben die
                      beiden Prüf-Aktionen, darunter Verwaltendes und Unwiderrufliches.
                      So besteht die Zeile nur noch aus beschrifteten Knöpfen, und
                      „Löschen" liegt nicht direkt neben „Prüfen". -->
                 <details class="row-more">
                   <summary class="icon-btn" title="Weitere Aktionen"><svg class="i"><use href="#i-dots"/></svg></summary>
                   <div class="row-menu">
                     <div class="mm-group">
                     <button class="mm-item" onclick="checkOne(${o.id})" title="Preis sofort abrufen, unabhängig vom Prüfrhythmus"><svg class="i"><use href="#i-search"/></svg> Jetzt prüfen</button>
                     <button class="mm-item" onclick="togglePause(${o.id}, ${o.paused})" title="${o.paused?'Automatische Prüfung fortsetzen':'Automatische Prüfung aussetzen'}">${o.paused
                        ? '<svg class="i"><use href="#i-play"/></svg> Fortsetzen'
                        : '<svg class="i"><use href="#i-pause"/></svg> Pausieren'}</button>
                     </div>
                     <div class="mm-group">
                     <button class="mm-item" onclick="archiveOffer(${o.id})" title="Ins Archiv legen — keine Live-Abfragen mehr"><svg class="i"><use href="#i-archive"/></svg> Archivieren</button>
                     <button class="mm-item" onclick="setHistoryOnly(${o.id}, true)" title="Messreihe läuft weiter (1× am Tag), ohne Benachrichtigungen — Schalter „Preisverlauf“ oben"><svg class="i"><use href="#i-chart"/></svg> In den Preisverlauf verschieben</button>
                     <button class="mm-item${o.is_foreign?' foreign-on':''}" onclick="openForeignPicker([${o.id}])" title="${o.is_foreign
                        ? esc('In Liste „'+foreignListOf(o)+'“ — klicken zum Wechseln oder Entfernen')
                        : 'Rutscht eingeklappt ans Listenende, Benachrichtigungen und Kalender-Meldungen werden stummgeschaltet'}"><svg class="i"><use href="#i-list"/></svg> ${o.is_foreign?esc('Liste: '+foreignListOf(o)):'In Liste verschieben'}</button>
                     <button class="mm-item" onclick="resetOffer(${o.id})" title="Verlauf löschen und neu bei null beginnen"><svg class="i"><use href="#i-reset"/></svg> Zurücksetzen</button>
                     <button class="mm-item danger" onclick="delOffer(${o.id})"><svg class="i"><use href="#i-trash"/></svg> Löschen</button>
                     </div>
                   </div>
                 </details>`}
            </div>
          </div>
        </div>`;
    }

    // String(s||'') statt (s||'') -- Werte aus JSON-APIs sind nicht immer schon
    // String (z. B. rein numerische Flugnummern kommen als JS-Number an, siehe
    // str_flights_client.py) -- (s||'').replace crasht dann mit "not a function",
    // String(...) macht daraus zuerst zuverlässig einen String.
    function esc(s){ return String(s||'').replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

    function drawChart(cv, pts, full, opts){
      opts = opts || {};
      const dpr = window.devicePixelRatio||1;
      const w = cv.clientWidth, h = cv.clientHeight;
      cv.width = w*dpr; cv.height = h*dpr;
      const ctx = cv.getContext('2d'); ctx.scale(dpr,dpr);
      ctx.clearRect(0,0,w,h);
      const muted = cssvar('--muted'), accent = cssvar('--accent'), border = cssvar('--border');
      const green = cssvar('--green'), amber = cssvar('--amber');
      const ff = getComputedStyle(document.body).fontFamily;
      if(pts.length===0){ ctx.fillStyle=muted; ctx.font='12px '+ff; ctx.fillText('Noch keine Messpunkte',8,h/2); return; }
      const padL = full?52:6, padR=6, padT=full?14:8, padB=full?22:8;
      // Prognosepunkte (gestrichelt) erweitern den Wertebereich mit
      const fc = (full && opts.forecast && opts.forecast.length) ? opts.forecast : [];
      const xs = pts.map(p=>p.ts).concat(fc.map(f=>f.ts));
      const ys = pts.map(p=>p.price).concat(fc.map(f=>f.price));
      // Wertebereich auf den echten Preisverlauf zoomen (+ Wunsch-/Buchungspreis als
      // Referenz). Der Vergleichspreis fließt NICHT ein, damit kleine Änderungen sichtbar
      // bleiben — er steht weiterhin in der Verlaufstabelle.
      const extra = [];
      if(opts.target) extra.push(opts.target);
      if(opts.booked) extra.push(opts.booked);
      let minY=Math.min(...ys, ...extra), maxY=Math.max(...ys, ...extra);
      if(minY===maxY){ minY-=50; maxY+=50; }
      else { const pad=(maxY-minY)*0.12; minY-=pad; maxY+=pad; }
      const minX=Math.min(...xs), maxX=Math.max(...xs);
      const X = t => padL + (maxX===minX?0.5:(t-minX)/(maxX-minX))*(w-padL-padR);
      const Y = v => padT + (1-(v-minY)/(maxY-minY))*(h-padT-padB);
      if(full){
        ctx.strokeStyle=border; ctx.fillStyle=muted; ctx.font='11px '+ff; ctx.lineWidth=1;
        for(let i=0;i<=3;i++){ const v=minY+(maxY-minY)*i/3; const y=Y(v); ctx.beginPath(); ctx.moveTo(padL,y); ctx.lineTo(w-padR,y); ctx.stroke(); ctx.fillText(Math.round(v).toLocaleString('de-DE')+' €',4,y-2); }
      }
      // Preis-Linie
      ctx.strokeStyle=accent; ctx.lineWidth=2; ctx.beginPath();
      pts.forEach((p,i)=>{ const x=X(p.ts),y=Y(p.price); i?ctx.lineTo(x,y):ctx.moveTo(x,y); });
      ctx.stroke();
      // Fläche — nur unter dem echten Verlauf, nicht unter der Prognose
      const realMaxX = pts.length ? pts[pts.length-1].ts : maxX;
      ctx.lineTo(X(realMaxX),h-padB); ctx.lineTo(X(minX),h-padB); ctx.closePath();
      ctx.fillStyle = accent+'22'; ctx.fill();
      // Prognose (heuristisch): gestrichelte Fortsetzung ab dem letzten Messpunkt
      if(fc.length && pts.length){
        const lastP = pts[pts.length-1];
        ctx.save(); ctx.strokeStyle=amber; ctx.setLineDash([6,5]); ctx.lineWidth=1.6;
        ctx.beginPath(); ctx.moveTo(X(lastP.ts), Y(lastP.price));
        fc.forEach(f=>ctx.lineTo(X(f.ts), Y(f.price)));
        ctx.stroke(); ctx.restore();
        ctx.fillStyle=amber;
        fc.forEach(f=>{ ctx.beginPath(); ctx.arc(X(f.ts),Y(f.price),3,0,7); ctx.fill(); });
        const fl = fc[fc.length-1];
        ctx.font='10px '+ff;
        ctx.fillText('≈ '+Math.round(fl.price).toLocaleString('de-DE')+' €',
                     Math.min(X(fl.ts)+4, w-64), Y(fl.price)-5);
      }
      // Wunschpreis-Linie
      if(opts.target){
        const ty=Y(opts.target);
        ctx.save(); ctx.strokeStyle=amber; ctx.setLineDash([5,4]); ctx.lineWidth=1.2;
        ctx.beginPath(); ctx.moveTo(padL,ty); ctx.lineTo(w-padR,ty); ctx.stroke(); ctx.restore();
        if(full){
          // Zielscheibe zeichnen — Canvas kennt kein HTML, ein <svg>-String landet sonst als Text im Bild
          ctx.save(); ctx.strokeStyle=amber; ctx.fillStyle=amber; ctx.lineWidth=1.2;
          ctx.beginPath(); ctx.arc(padL+7, ty-7, 4, 0, 7); ctx.stroke();
          ctx.beginPath(); ctx.arc(padL+7, ty-7, 1.4, 0, 7); ctx.fill(); ctx.restore();
          ctx.fillStyle=amber; ctx.font='10px '+ff;
          ctx.fillText(Math.round(opts.target).toLocaleString('de-DE')+' €', padL+14, ty-3);
        }
      }
      // Gebuchter-Preis-Linie (gezahlter Preis seit Buchung)
      if(opts.booked){
        const by=Y(opts.booked); const violet=cssvar('--text');
        ctx.save(); ctx.strokeStyle=violet; ctx.setLineDash([2,3]); ctx.lineWidth=1.4;
        ctx.beginPath(); ctx.moveTo(padL,by); ctx.lineTo(w-padR,by); ctx.stroke(); ctx.restore();
        if(full){
          // Lesezeichen zeichnen statt <svg>-Markup in fillText zu stecken
          const gx=padL+3, gy=by+4;
          ctx.save(); ctx.fillStyle=violet; ctx.beginPath();
          ctx.moveTo(gx,gy); ctx.lineTo(gx+7,gy); ctx.lineTo(gx+7,gy+8);
          ctx.lineTo(gx+3.5,gy+5.5); ctx.lineTo(gx,gy+8); ctx.closePath(); ctx.fill(); ctx.restore();
          ctx.fillStyle=violet; ctx.font='10px '+ff;
          ctx.fillText(Math.round(opts.booked).toLocaleString('de-DE')+' €', padL+14, by+11);
        }
      }
      // Änderungs-Marker (Events): senkrechte Linie + Fähnchen; Trefferflächen für Tooltip
      cv._events = [];
      if(full && opts.events && opts.events.length){
        const evcol = muted;
        opts.events.forEach(ev=>{
          let x = X(ev.ts); x = Math.max(padL, Math.min(w-padR, x));
          ctx.save(); ctx.strokeStyle=evcol; ctx.globalAlpha=.75; ctx.setLineDash([3,3]); ctx.lineWidth=1;
          ctx.beginPath(); ctx.moveTo(x,padT); ctx.lineTo(x,h-padB); ctx.stroke(); ctx.restore();
          ctx.fillStyle=evcol; ctx.beginPath(); ctx.moveTo(x,padT); ctx.lineTo(x+7,padT); ctx.lineTo(x,padT+7); ctx.closePath(); ctx.fill();
          const date = new Date(ev.ts*1000).toLocaleString('de-DE');
          cv._events.push({x, html:'<div class="tt-date">'+esc(date)+'</div>'+esc(ev.text||'')});
        });
      }
      // Punkte; Preisrückgänge grün markiert
      pts.forEach((p,i)=>{
        const drop = i>0 && p.price < pts[i-1].price;
        ctx.fillStyle = drop ? green : accent;
        ctx.beginPath(); ctx.arc(X(p.ts),Y(p.price), drop?(full?4:3):(full?3:2), 0, 7); ctx.fill();
      });
    }

    let histId = null;
    async function openHistory(id){
      histId = id;
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      $('#modal-title').textContent = o.label || o.hotel || ('TUI-Angebot #'+id);
      $('#modal-sub').textContent = [o.label&&o.hotel?o.hotel:'', o.details||''].filter(Boolean).join(' — ');
      $('#modal-bg').classList.add('show');
      const r = await fetch(api('/api/history/'+id));
      const hd = await r.json();
      const hist = hd.history;
      const pts = hist.filter(h=>h.ok && h.price!=null);
      // Heuristische Prognose (Kalender-Vorlaufzeitkurve + Markttrend) dazuholen —
      // scheitert leise, der Verlauf funktioniert auch ohne
      let fc = null;
      if(!o.archived){
        try { fc = await fetch(api('/api/forecast/'+id)).then(x=>x.json()); } catch(e){}
      }
      const fpts = (fc && fc.ok) ? fc.points : [];
      drawChart($('#hist-canvas'), pts, true, {target: o.target_price, booked: o.booked_price, events: hd.events||[], forecast: fpts});
      const fbox = $('#hist-forecast');
      if(fbox){
        if(fc && fc.ok && fpts.length){
          const p = fpts.find(x=>x.days===14) || fpts[fpts.length-1];
          const d = p.price - fc.price;
          const basis = [];
          if(fc.basis.calendar_dates) basis.push('Kalenderhistorie ('+fc.basis.calendar_dates+' Reisetermine)');
          if(fc.basis.market_pct!=null) basis.push('Markttrend '+(fc.basis.market_pct>0?'+':'')+fc.basis.market_pct.toLocaleString('de-DE')+' %/14 T');
          fbox.innerHTML = `<svg class="i"><use href="#i-ai"/></svg> Prognose: in ${p.days} Tagen ≈ <b>${eur(p.price)}</b> `
            + `(<span class="hist-diff ${d<0?'down':'up'}">${d>0?'+':''}${eur(d)}</span>)`
            + ` · Abreise in ${fc.days_to_departure} Tagen · Basis: ${basis.join(' + ')}`
            + ` · <span title="Heuristik aus der bisherigen Preisentwicklung dieses Ziels — eine Annahme, keine Garantie">Annahme ⓘ</span>`;
          fbox.style.display = 'block';
        } else fbox.style.display = 'none';
      }
      // Zimmerwechsel als eigene Hinweiszeile in den Verlauf einblenden: ein
      // Angebot ohne fixiertes Zimmer verfolgt immer das günstigste — ist das
      // ausgebucht, rückt das nächstteurere nach und der Preis springt, ohne dass
      // sich am Markt etwas bewegt hätte. Ohne diesen Hinweis sah der Sprung in
      // der Tabelle wie eine reine Preiserhöhung aus.
      // Jedes Ereignis hängt am jüngsten Messpunkt, der nicht nach ihm liegt — beim
      // automatischen Wechsel ist das exakt der Messpunkt mit dem gesprungenen Preis
      // (gleicher Zeitstempel), bei von Hand gewähltem Zimmer der davor. Ereignisse
      // vor dem ersten Messpunkt hängen am ersten.
      const notesFor = new Map();
      (hd.events||[]).filter(e=>e.type==='room'||e.type==='room_auto').forEach(e=>{
        let idx = 0;
        for(let j=0;j<hist.length;j++){ if(hist[j].ts<=e.ts) idx = j; else break; }
        if(!notesFor.has(idx)) notesFor.set(idx, []);
        notesFor.get(idx).push(e);
      });
      const rows = hist.map((h,i)=>{
        const d = new Date(h.ts*1000).toLocaleString('de-DE');
        const evHtml = (notesFor.get(i)||[]).map(e=>
          `<tr class="hist-note"><td colspan="4"><svg class="i"><use href="#i-warn"/></svg> ${esc(e.text)}</td></tr>`).join('');
        if(!h.ok) return {keep:true, html:`<tr><td>${d}</td><td colspan="3" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> ${esc(h.note||'fehlgeschlagen')}</td></tr>`+evHtml};
        const prev = hist[i-1];
        let diff = '', unchanged = false;
        if(prev && prev.ok && prev.price!=null){
          const delta = h.price - prev.price;
          if(delta>0) diff = ` <span class="hist-diff up">▲ +${eur(delta)}</span>`;
          else if(delta<0) diff = ` <span class="hist-diff down">▼ ${eur(delta)}</span>`;
          else unchanged = true;
        }
        // unveränderte Preise ausblenden (Rauschen) — außer dem jüngsten Eintrag,
        // der zeigt, wann zuletzt geprüft wurde
        // Hinweiszeilen halten ihren Messpunkt fest, auch wenn dessen Preis sich
        // nicht geändert hat (sonst verschwände der Zimmerwechsel mit der Zeile).
        const keep = !unchanged || i === hist.length - 1 || !!evHtml;
        // Aufschlüsselung Hotel/Flüge (vacancy-check), sofern für den Messpunkt vorhanden
        const split = (h.price_hotel!=null || h.price_flight_out!=null || h.price_flight_ret!=null)
          ? `${eur(h.price_hotel)} / ${eur(h.price_flight_out)} / ${eur(h.price_flight_ret)}` : '';
        // Die Tabelle steht neueste Zeile oben; der Hinweis kommt deshalb UNTER
        // seinen Messpunkt — genau an die Stelle zwischen altem und neuem Preis,
        // an der der Sprung passiert ist.
        const html = `<tr><td>${d}</td><td><b>${eur(h.price)}</b>${diff}</td><td>${h.old_price?('<span class="old">'+eur(h.old_price)+'</span>'+(h.discount?' -'+h.discount+'%':'')):''}</td><td class="split-muted">${split}</td></tr>`+evHtml;
        return {keep, html};
      }).filter(r=>r.keep).map(r=>r.html).reverse().join('');
      $('#hist-table').innerHTML = hist.length?`<table class="hist"><tr><th>Zeitpunkt</th><th>Preis</th><th>Vergleich</th><th title="Aufschlüsselung aus dem Buchungssystem">Hotel / Hin / Rück</th></tr>${rows}</table>`:'';
    }
    function closeModal(){ $('#modal-bg').classList.remove('show'); }
    $('#modal-bg').addEventListener('click', e=>{ if(e.target.id==='modal-bg') closeModal(); });
    // Tooltip für Änderungs-Marker im Verlauf-Diagramm
    (function(){
      const cv=$('#hist-canvas'), tip=$('#hist-tip'); if(!cv||!tip) return;
      cv.addEventListener('mousemove', e=>{
        const rect=cv.getBoundingClientRect(); const mx=e.clientX-rect.left;
        const evs=cv._events||[]; let hit=null, best=18;   // nächsten Marker in Reichweite
        for(const m of evs){ const dx=Math.abs(mx-m.x); if(dx<best){ best=dx; hit=m; } }
        if(hit){ tip.innerHTML=hit.html; tip.style.left=hit.x+'px'; tip.style.display='block'; }
        else tip.style.display='none';
      });
      cv.addEventListener('mouseleave', ()=>{ tip.style.display='none'; });
    })();

    // ── Pro-Person-Vergleich (gespeichert) ────────────────────────────────────
    let cmpTimer = null, cmpId = null;
    function progBar(label, done, total){
      if(total){ const pct=Math.max(4,Math.round(done/total*100));
        return `<div class="cmp-load">${esc(label)} (${done}/${total})<div class="twprog"><i style="width:${pct}%"></i></div></div>`; }
      return `<div class="cmp-load">${esc(label)}<div class="twprog indet"><i></i></div></div>`;
    }
    function cmpSpinner(){ $('#cmp-body').innerHTML = progBar('Live-Abruf läuft… einen Moment.'); }
    function startCmpPolling(){ clearInterval(cmpTimer); cmpPoll(); cmpTimer = setInterval(whenVisible(cmpPoll), 2000); }

    async function openCompare(id){
      cmpId = id;
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      $('#cmp-sub').textContent = o.label || o.hotel || ('TUI-Angebot #'+id);
      $('#cmp-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      $('#cmp-bg').classList.add('show');
      clearInterval(cmpTimer); cmpTimer=null;
      let job;
      try { job = await fetch(api('/api/compare/'+id)).then(r=>r.json()); } catch(e){ job={status:'idle',rows:[]}; }
      if(job.status==='running'){ cmpSpinner(); startCmpPolling(); }
      else if(job.status==='done' && job.rows && job.rows.length){ renderCompare(job); }  // gespeichert → anzeigen, nicht neu abfragen
      else { refreshCompare(); }                                                          // noch nie abgefragt → einmalig starten
    }
    async function refreshCompare(){
      if(cmpId==null) return;
      cmpSpinner();
      try { await fetch(api('/api/compare/'+cmpId), {method:'POST'}); } catch(e){}
      startCmpPolling();
    }
    function closeCompare(){ clearInterval(cmpTimer); cmpTimer=null; cmpId=null; $('#cmp-bg').classList.remove('show'); }
    $('#cmp-bg').addEventListener('click', e=>{ if(e.target.id==='cmp-bg') closeCompare(); });

    async function cmpPoll(){
      if(cmpId==null) return;
      let job;
      try { job = await fetch(api('/api/compare/'+cmpId)).then(r=>r.json()); } catch(e){ return; }
      if(job.status==='running') return;   // weiter warten
      clearInterval(cmpTimer); cmpTimer=null;
      renderCompare(job);
    }

    function cmpFooter(job){
      const when = job.ts ? ('Abgefragt: '+new Date(job.ts*1000).toLocaleString('de-DE')+' — gespeichert.')
                          : 'Live abgefragt.';
      const err = job.error ? '<div class="hint" style="color:var(--amber);margin-top:6px"><svg class="i"><use href="#i-warn"/></svg> Letzte Aktualisierung fehlgeschlagen — angezeigt wird das vorherige Ergebnis.</div>' : '';
      return `<div class="cmp-foot">
          <span class="hint" style="flex:1;min-width:180px">${esc(when)} „Gesamt" = Preis p. P. × Reisende.</span>
          <button class="btn sec" onclick="refreshCompare()">Neu abfragen</button>
        </div>${err}`;
    }

    function renderCompare(job){
      if(!(job.rows && job.rows.length)){
        const msg = job.error || job.note || 'Vergleich fehlgeschlagen';
        $('#cmp-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> '+esc(msg)+'</div>' + cmpFooter(job);
        return;
      }
      const ok = job.rows.filter(r=>r.ok && r.price!=null);
      const cheapest = ok.length ? Math.min(...ok.map(r=>r.price)) : null;
      const baseRow = job.rows.find(r=>r.is_base && r.price!=null);
      const basePrice = baseRow ? baseRow.price : null;
      const rows = job.rows.map(r=>{
        if(!r.ok || r.price==null) return `<tr><td>${r.travellers} ${r.travellers===1?'Person':'Personen'}${r.is_base?' <span class="cmp-base">(aktuell)</span>':''}</td><td colspan="3" style="color:var(--amber)">nicht abrufbar</td></tr>`;
        const best = (cheapest!=null && r.price<=cheapest);
        let diff = '';
        if(basePrice!=null && !r.is_base){
          const d = r.price - basePrice;
          diff = d===0 ? '±0' : (d<0 ? '<span class="cmp-down">▼ '+eur(Math.abs(d))+'</span>' : '<span class="cmp-up">▲ +'+eur(d)+'</span>');
        } else if(r.is_base){ diff = '<span style="color:var(--muted)">Basis</span>'; }
        return `<tr${best?' class="cmp-best"':''}>
          <td>${r.travellers} ${r.travellers===1?'Person':'Personen'}${r.is_base?' <span class="cmp-base">(aktuell)</span>':''}</td>
          <td><b>${eur(r.price)}</b>${best?' <span class="best">✓</span>':''}</td>
          <td>${eur(r.total)}</td>
          <td>${diff}</td></tr>`;
      }).join('');
      $('#cmp-body').innerHTML =
        `<table class="hist"><tr><th>Reisende</th><th>Preis p.&nbsp;P.</th><th>Gesamt</th><th>Diff. p.&nbsp;P.</th></tr>${rows}</table>`
        + cmpFooter(job);
    }

    // ── Nächte-Vergleich (Reisedauer ±N, gespeichert) ─────────────────────────
    let nigTimer = null, nigId = null;
    let nightsSpan = Math.max(1, Math.min(7, parseInt(localStorage.getItem('tw-nights-span')||'3',10)||3));
    function nigSpinner(){ $('#nig-body').innerHTML = progBar('Live-Abruf läuft… mehrere Dauern werden geprüft.'); }
    function nigSetSpan(v){ nightsSpan = Math.max(1, Math.min(7, v)); $('#nig-span').textContent = nightsSpan; localStorage.setItem('tw-nights-span', String(nightsSpan)); }
    function nightsStep(d){ nigSetSpan(nightsSpan + d); }
    function startNigPolling(){ clearInterval(nigTimer); nigPoll(); nigTimer = setInterval(whenVisible(nigPoll), 2000); }

    async function openNights(id){
      nigId = id;
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      $('#nig-sub').textContent = o.label || o.hotel || ('TUI-Angebot #'+id);
      $('#nig-span').textContent = nightsSpan;
      $('#nig-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      $('#nig-bg').classList.add('show');
      clearInterval(nigTimer); nigTimer=null;
      let job;
      try { job = await fetch(api('/api/nights/'+id)).then(r=>r.json()); } catch(e){ job={status:'idle',rows:[]}; }
      if(job.status==='running'){ nigSpinner(); startNigPolling(); }
      else if(job.status==='done' && job.rows && job.rows.length){ if(job.span) nigSetSpan(job.span); renderNights(job); }
      else { $('#nig-body').innerHTML = '<div class="cmp-load">Spanne einstellen und auf <b>Vergleichen</b> klicken.</div>'; }
    }
    async function runNights(){
      if(nigId==null) return;
      nigSpinner();
      try { await fetch(api('/api/nights/'+nigId), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({span: nightsSpan})}); } catch(e){}
      startNigPolling();
    }
    function closeNights(){ clearInterval(nigTimer); nigTimer=null; nigId=null; $('#nig-bg').classList.remove('show'); }
    $('#nig-bg').addEventListener('click', e=>{ if(e.target.id==='nig-bg') closeNights(); });

    async function nigPoll(){
      if(nigId==null) return;
      let job;
      try { job = await fetch(api('/api/nights/'+nigId)).then(r=>r.json()); } catch(e){ return; }
      if(job.status==='running'){ $('#nig-body').innerHTML = progBar('Dauern werden geprüft…', job.done||0, job.total||0); return; }
      clearInterval(nigTimer); nigTimer=null;
      renderNights(job);
    }
    function nigFooter(job){
      const when = job.ts ? ('Abgefragt: '+new Date(job.ts*1000).toLocaleString('de-DE')+' — gespeichert.') : 'Live abgefragt.';
      const err = job.error ? '<div class="hint" style="color:var(--amber);margin-top:6px"><svg class="i"><use href="#i-warn"/></svg> Letzte Aktualisierung fehlgeschlagen — angezeigt wird das vorherige Ergebnis.</div>' : '';
      return `<div class="cmp-foot">
          <span class="hint" style="flex:1;min-width:180px">${esc(when)} „Gesamt" = Preis p. P. × Reisende. Nicht jede Dauer hat Flüge.</span>
          <button class="btn sec" onclick="runNights()">Neu abfragen</button>
        </div>${err}`;
    }
    function renderNights(job){
      if(!(job.rows && job.rows.length)){
        const msg = job.error || job.note || 'Nächte-Vergleich fehlgeschlagen';
        $('#nig-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> '+esc(msg)+'</div>' + nigFooter(job);
        return;
      }
      const ok = job.rows.filter(r=>r.ok && r.price!=null);
      const cheapest = ok.length ? Math.min(...ok.map(r=>r.price)) : null;
      const baseRow = job.rows.find(r=>r.is_base && r.price!=null);
      const basePrice = baseRow ? baseRow.price : null;
      const rows = job.rows.map(r=>{
        const lbl = `${r.nights} Nächte${r.is_base?' <span class="cmp-base">(aktuell)</span>':''}`;
        if(!r.ok || r.price==null) return `<tr><td>${lbl}</td><td colspan="4" style="color:var(--amber)">nicht abrufbar</td></tr>`;
        const best = (cheapest!=null && r.price<=cheapest);
        let diff = '';
        if(r.is_base){ diff = '<span style="color:var(--muted)">Basis</span>'; }
        else if(basePrice!=null){
          const d = r.price - basePrice;
          diff = d===0 ? '±0' : (d<0 ? '<span class="cmp-down">▼ '+eur(Math.abs(d))+'</span>' : '<span class="cmp-up">▲ +'+eur(d)+'</span>');
        }
        return `<tr${best?' class="cmp-best"':''}>
          <td>${lbl}</td>
          <td><b>${eur(r.price)}</b>${best?' <span class="best">✓</span>':''}</td>
          <td>${eur(r.per_night)}</td>
          <td>${eur(r.total)}</td>
          <td>${diff}</td></tr>`;
      }).join('');
      $('#nig-body').innerHTML =
        `<table class="hist"><tr><th>Dauer</th><th>Preis p.&nbsp;P.</th><th>€/Nacht</th><th>Gesamt</th><th>Diff. p.&nbsp;P.</th></tr>${rows}</table>`
        + nigFooter(job);
    }

    // ── Check24-Vergleich (andere Reiseveranstalter, gespeichert) ─────────────
    let c24Timer = null, c24Id = null;
    const C24_NOTES = {
      not_available_exact_dates: 'Für diese genauen Reisedaten aktuell kein Check24-Angebot (Hotel evtl. ausgebucht).',
      no_offer_link_found: 'Kein Angebotslink auf Check24 gefunden (Layout geändert oder Hotel nicht gelistet).',
      no_offers_parsed: 'Angebote gefunden, aber keine auslesbaren Preise (Layout geändert).',
      no_offers_for_board: 'Kein Check24-Angebot mit passender Verpflegung an diesen Terminen.',
      Check24_nicht_erreichbar: 'Check24 nicht erreichbar.',
    };
    function c24Spinner(){ $('#c24-body').innerHTML = progBar('Check24 wird abgefragt… dauert meist unter 15 Sekunden.'); }
    function startC24Polling(){ clearInterval(c24Timer); c24Poll(); c24Timer = setInterval(whenVisible(c24Poll), 2000); }

    // Sucht automatisch mit dem TUI-Hotelnamen (kein Eintippen nötig) und zeigt
    // Treffer zum Anklicken; bei genau einem eindeutigen Treffer wird direkt
    // verknüpft und sofort der Preisvergleich gestartet.
    async function linkCheck24(id){
      c24Id = id;
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      const name = o.hotel || o.label || '';
      $('#c24-sub').textContent = name || ('TUI-Angebot #'+id);
      $('#c24-body').innerHTML = progBar('Check24 wird nach „'+name+'" durchsucht…');
      $('#c24-bg').classList.add('show');
      let data;
      try { data = await fetch(api('/api/check24/search?q='+encodeURIComponent(name))).then(r=>r.json()); }
      catch(e){ data = {error:'search_failed'}; }
      if(data.error){
        $('#c24-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Check24-Suche fehlgeschlagen. Bitte später erneut versuchen.</div>';
        return;
      }
      const cands = data.candidates || [];
      if(cands.length === 1){ pickCheck24Hotel(id, cands[0].hotel_id, cands[0].name); return; }
      if(cands.length === 0){
        $('#c24-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Kein passendes Hotel bei Check24 gefunden.</div>';
        return;
      }
      const rows = cands.map(c=>
        `<tr style="cursor:pointer" onclick="pickCheck24Hotel(${id}, '${jsArg(c.hotel_id)}', '${jsArg(c.name)}')">
          <td><b>${esc(c.name)}</b></td><td>${esc(c.location)}</td></tr>`).join('');
      $('#c24-body').innerHTML = `<div class="hint" style="margin-bottom:6px">Mehrere Treffer — richtiges Hotel anklicken:</div>
        <table class="hist"><tr><th>Hotel</th><th>Ort</th></tr>${rows}</table>`;
    }
    function pickCheck24Hotel(id, hotelId, name){
      $('#c24-body').innerHTML = progBar('Verknüpfe „'+name+'"…');
      fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({check24_hotel_id: hotelId, check24_hotel_name: name})})
        .then(()=>{ loadOffers(); openCheck24(id); });
    }
    function unlinkCheck24(id){
      fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({check24_hotel_id: ''})})
        .then(()=>{ toast('Check24-Verknüpfung entfernt'); loadOffers(); });
    }

    async function openCheck24(id){
      c24Id = id;
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      $('#c24-sub').textContent = o.label || o.hotel || ('TUI-Angebot #'+id);
      $('#c24-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      $('#c24-bg').classList.add('show');
      clearInterval(c24Timer); c24Timer=null;
      let job;
      try { job = await fetch(api('/api/check24/'+id)).then(r=>r.json()); } catch(e){ job={status:'idle',rows:[]}; }
      if(job.status==='running'){ c24Spinner(); startC24Polling(); }
      else if(job.status==='done'){ renderCheck24(job); }
      else { refreshCheck24(); }
    }
    async function refreshCheck24(){
      if(c24Id==null) return;
      c24Spinner();
      let r;
      try { r = await fetch(api('/api/check24/'+c24Id), {method:'POST'}); } catch(e){ r=null; }
      if(r && r.status===409){ $('#c24-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Dieses Angebot ist noch nicht mit Check24 verknüpft.</div>'; return; }
      if(r && r.status===404){ $('#c24-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Check24-Vergleich ist deaktiviert.</div>'; return; }
      if(r && r.status===429){ $('#c24-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Bitte kurz warten, bevor erneut abgefragt wird.</div>'; return; }
      startC24Polling();
    }
    function closeCheck24(){ clearInterval(c24Timer); c24Timer=null; c24Id=null; $('#c24-bg').classList.remove('show'); }
    $('#c24-bg').addEventListener('click', e=>{ if(e.target.id==='c24-bg') closeCheck24(); });

    async function c24Poll(){
      if(c24Id==null) return;
      let job;
      try { job = await fetch(api('/api/check24/'+c24Id)).then(r=>r.json()); } catch(e){ return; }
      if(job.status==='running') return;   // weiter warten
      clearInterval(c24Timer); c24Timer=null;
      renderCheck24(job);
    }

    function c24Footer(job){
      const when = job.ts ? ('Abgefragt: '+new Date(job.ts*1000).toLocaleString('de-DE')+' — gespeichert.') : 'Live abgefragt.';
      const err = job.error ? '<div class="hint" style="color:var(--amber);margin-top:6px"><svg class="i"><use href="#i-warn"/></svg> Letzte Aktualisierung fehlgeschlagen — angezeigt wird das vorherige Ergebnis.</div>' : '';
      const link = job.offer_url ? `<a class="btn sec" href="${esc(job.offer_url)}" target="_blank" rel="noopener">Auf Check24 ansehen ↗</a>` : '';
      return `<div class="cmp-foot">
          <span class="hint" style="flex:1;min-width:180px">${esc(when)} Vergleich mit ähnlicher Zimmerkategorie/Verpflegung — nicht immer exakt identisch.</span>
          ${link}
          <button class="btn sec" onclick="refreshCheck24()">Neu abfragen</button>
        </div>${err}`;
    }

    function renderCheck24(job){
      if(!(job.rows && job.rows.length)){
        const msg = job.error || C24_NOTES[job.note] || job.note || 'Kein Check24-Angebot gefunden.';
        $('#c24-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> '+esc(msg)+'</div>' + c24Footer(job);
        return;
      }
      const cheapest = Math.min(...job.rows.map(r=>r.price));
      const tuiPrice = job.tui_price;
      const rows = job.rows.map(r=>{
        const best = r.price<=cheapest;
        let diff = '';
        if(tuiPrice!=null){
          const d = r.price - tuiPrice;
          diff = d===0 ? '±0' : (d<0 ? '<span class="cmp-down">▼ '+eur(Math.abs(d))+' günstiger</span>' : '<span class="cmp-up">▲ +'+eur(d)+' teurer</span>');
        }
        return `<tr${best?' class="cmp-best"':''}>
          <td>${esc(r.operator||'—')}</td>
          <td>${esc(r.room||'—')}${r.board?' · '+esc(r.board):''}</td>
          <td><b>${eur(r.price)}</b>${best?' <span class="best">✓</span>':''}</td>
          <td>${diff}</td></tr>`;
      }).join('');
      const tuiRow = tuiPrice!=null ? `<div class="hint" style="margin-bottom:6px">TUI-Preis zum Vergleich: <b>${eur(tuiPrice)}</b></div>` : '';
      $('#c24-body').innerHTML = tuiRow +
        `<table class="hist"><tr><th>Anbieter</th><th>Zimmer / Verpflegung</th><th>Preis p.&nbsp;P.</th><th>Diff. zu TUI</th></tr>${rows}</table>`
        + c24Footer(job);
    }

    // ── Hotelsuche (Maske / URL / aus Angebot) ────────────────────────────────
    let srchResults = [], srchOfferId = null, srchDest = null, srchTotal = 0, srchFilter = '';
    // Von der Such-API bereits abgeholte Treffer (VOR den Nachfiltern Sterne/
    // Weiterempfehlung/Preis). „Mehr laden" muss hier weiterzählen, nicht bei den
    // angezeigten Treffern — sonst holt die nächste Seite fast dieselben Hotels
    // erneut und die Liste wächst nur um vereinzelte Nachzügler.
    let srchFetched = 0;
    let srchLastBody = null;
    // Reisende/Abflughafen der Liste, die gerade angezeigt wird — kommt vom Server
    // (`criteria` der Suchantwort) und NICHT aus der Suchmaske: die kann inzwischen
    // ganz andere Werte zeigen, etwa wenn die Treffer aus einem Suchabo stammen.
    let srchCriteria = null;
    let srchSort = localStorage.getItem('tw-srch-sort') || 'price';
    let srCmpSelected = new Set();  // Schlüssel (giata/Name) der für den KI-Vergleich ausgewählten Hotels
    let airportsLoaded = false, airlinesLoaded = false, destNode = null, destData = null, destStack = [];
    function urlParam(u, key){ try{ return new URL(u).searchParams.get(key)||''; }catch(e){ return ''; } }
    function isoPlus(days){ const d=new Date(); d.setUTCDate(d.getUTCDate()+days); return d.toISOString().slice(0,10); }
    // Frühester Termin, der sich zu suchen lohnt. Der Knopf setzte früher exakt
    // „heute" — darauf antwortet TUIs Such-API aber mit HTTP 500, das Ergebnis war
    // immer leer. Live gemessen (Gran Canaria, 7 Nächte): heute = Fehler,
    // heute+1 = 53 Treffer, heute+2 = 132, heute+3 = 144. Zwei Tage sind der Punkt,
    // ab dem das Angebot brauchbar ist.
    const SEARCH_MIN_LEAD_DAYS = 2;
    // Setzt das Startdatum auf den frühesten buchbaren Termin — z. B. wenn ein altes
    // Datum stehengeblieben ist (TUIs Such-API antwortet auf Zeiträume in der
    // Vergangenheit mit HTTP 500).
    function srchDateToday(){
      $('#srch-vom').value = isoPlus(SEARCH_MIN_LEAD_DAYS);
      syncBisMin();
    }
    // Nächte = Tage zwischen von und bis (null, wenn ungültig)
    function nightsBetween(vom, bis){
      if(!vom || !bis || bis < vom) return null;
      return Math.round((Date.parse(bis) - Date.parse(vom)) / 86400000);
    }
    // Bei „Exakt": TUI liefert genau die Reisedauer (duration=exact). Das Nächte-Feld
    // wird dann von TUI bestimmt → gesperrt und zur Info auf die Tagesdifferenz gesetzt.
    function applyExact(){
      const on = $('#srch-exact').checked, dur = $('#srch-dur');
      dur.disabled = on;
      if(on){
        const n = nightsBetween($('#srch-vom').value, $('#srch-bis').value);
        if(n!=null) dur.value = Math.max(1, n);
      }
      updateNightsHint();
    }
    // Live-Hinweis, wenn die Nächte nicht in den Zeitraum passen (evtl. keine Treffer).
    // Bei „Exakt" nicht nötig – die Dauer entspricht dann immer dem Zeitraum.
    function updateNightsHint(){
      const el = $('#srch-nights-warn');
      if($('#srch-exact').checked){ el.style.display='none'; return; }
      const win = nightsBetween($('#srch-vom').value, $('#srch-bis').value);
      const dur = parseInt($('#srch-dur').value)||0;
      if(win!=null && dur>win){
        el.textContent = `${dur} Nächte passen nicht in den Zeitraum (${win} Tage) – evtl. keine Treffer.`;
        el.style.display='';
      } else { el.style.display='none'; }
    }
    function jsArg(s){ return esc(String(s==null?'':s).replace(/\\/g,'\\\\').replace(/'/g,"\\'")); }

    async function ensureAirports(){
      if(airportsLoaded) return;
      try {
        const d = await fetch(api('/api/airports')).then(r=>r.json());
        const sel = $('#srch-airport'); const saved = localStorage.getItem('tw-airport');
        const pre = (d.airports||[]).find(a=>a.preselected);
        const def = saved || (pre&&pre.code) || 'STR';
        sel.innerHTML = (d.airports||[]).map(a=>`<option value="${esc(a.code)}"${a.code===def?' selected':''}>${esc(a.name)} (${esc(a.code)})</option>`).join('');
        airportsLoaded = true;
      } catch(e){}
    }
    async function ensureAirlines(){
      if(airlinesLoaded) return;
      try {
        const d = await fetch(api('/api/airlines')).then(r=>r.json());
        $('#srch-airline-list').innerHTML = (d.airlines||[]).map(a=>
          `<label><input type="checkbox" class="srch-airline" value="${esc(a.code)}" onchange="updateAirlineSummary()"> ${esc(a.name)}</label>`).join('');
        airlinesLoaded = true;
      } catch(e){}
    }
    function selectedAirlines(){ return [...document.querySelectorAll('.srch-airline:checked')].map(c=>c.value); }
    function setAirlines(codes){
      const set = new Set(codes||[]);
      document.querySelectorAll('.srch-airline').forEach(c=>{ c.checked = set.has(c.value); });
      updateAirlineSummary();
    }
    function updateAirlineSummary(){
      const sel = selectedAirlines(); const sum = $('#srch-airline-sum');
      sum.textContent = sel.length ? (sel.length+' gewählt') : 'alle';
      sum.classList.toggle('set', sel.length>0);
    }
    // TUI-Marken und „Weitere Ketten" im Feld „Hotelketten" sind für die Suche dieselbe Liste.
    function setBrands(names){
      document.querySelectorAll('.srch-brand').forEach(c=>{ c.checked = names.includes(c.value); });
      updateChainSummary();
    }
    function updateChainSummary(){
      const sel = [...document.querySelectorAll('.srch-brand:checked')].map(c=>c.value), sum = $('#srch-chain-sum');
      sum.textContent = !sel.length ? 'alle' : sel.length===1 ? sel[0] : sel.length+' gewählt';
      sum.classList.toggle('set', sel.length>0);
    }
    function setSearchMode(mode){     // 'mask' | 'offer'
      const off = (mode==='offer');
      $('#srch-favbar').style.display = off?'none':'';
      $('#srch-mask').style.display   = off?'none':'';
      $('#srch-adv').style.display    = off?'none':'';
      $('#srch-from').style.display   = off?'block':'none';
      $('#dest-panel').style.display  = 'none';
    }
    // "bis" muss nach "von" liegen: min setzen und bei Bedarf nachziehen.
    function syncBisMin(){
      const v=$('#srch-vom').value, b=$('#srch-bis');
      if(!v){ b.removeAttribute('min'); applyExact(); return; }
      b.min = v;
      if(b.value && b.value < v) b.value = v;
      applyExact();
    }
    function openSearch(){            // Maske (Toolbar)
      srchOfferId = null;
      setSearchMode('mask'); ensureAirports(); ensureAirlines();
      const favs = renderFavs();
      $('#srch-vom').min = isoPlus(0);
      if(!$('#srch-vom').value) $('#srch-vom').value = isoPlus(21);
      if(!$('#srch-bis').value) $('#srch-bis').value = isoPlus(51);
      syncBisMin();
      updateNightsHint();
      $('#srch-bg').classList.add('show');
      return favs;
    }
    function openSearchFromOffer(id){ // Region-Modus (aus Angebot)
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      srchOfferId = id;
      setSearchMode('offer');
      $('#srch-from').innerHTML = 'Region aus Angebot: <b>'+esc(o.hotel||o.label||('#'+id))+'</b>'
        + (o.location?(' · '+esc(o.location)):'') + ' — Reisedaten &amp; Abflughafen werden übernommen.';
      $('#srch-url').value='';
      const ops = urlParam(o.url,'operators');
      $('#srch-tui').checked = (!ops || /TUID/i.test(ops));
      // Board-Codes des Angebots auf die Basis-Variante normalisieren (Plus → Basis),
      // damit die passende Checkbox vorbelegt wird (AP=AI Plus, FP=VP Plus, HP=HB Plus).
      const baseBoard = {AP:'AI', FP:'FB', HP:'HB'};
      const bt = (urlParam(o.url,'boardTypes')||'').split(/[;,]/)
        .map(s=>{ const c=s.trim().toUpperCase(); return baseBoard[c]||c; });
      document.querySelectorAll('.srch-board').forEach(c=>{ c.checked = bt.includes(c.value.toUpperCase()); });
      const la = (urlParam(o.url,'locationAttributes')||'').split(/[;,]/).map(s=>s.trim()).filter(Boolean);
      document.querySelectorAll('.srch-loc').forEach(c=>{ c.checked = la.includes(c.value); });
      setBrands([]);
      $('#srch-direct').checked = (urlParam(o.url,'maxStopOvers')==='0');
      $('#srch-adults').checked = (urlParam(o.url,'facilityAttributes')||'').split(/[;,]/).includes('13');
      $('#srch-transfer').checked = (urlParam(o.url,'transferIncluded')!=='false');
      $('#srch-stars').value='3'; $('#srch-rec').value='80';
      $('#srch-maxprice').value='';
      $('#srch-qual-off').checked=false; toggleQualFilter();
      const al = (urlParam(o.url,'airlines')||'').split(/[;,]/).map(s=>s.trim()).filter(Boolean);
      ensureAirlines().then(()=>setAirlines(al));
      $('#srch-body').innerHTML='';
      $('#srch-bg').classList.add('show');
      runSearch();
    }
    // "Egal": Sterne/Weiterempfehlung komplett aus der Suche weglassen statt sie
    // auf 0 zu setzen (0 filtert zwar auch nicht, aber die Felder blieben dabei
    // trotzdem bedienbar/verwirrend) — Felder werden zur Klarheit gesperrt.
    function toggleQualFilter(){
      const off = $('#srch-qual-off').checked;
      $('#srch-stars').disabled = off;
      $('#srch-rec').disabled = off;
    }
    function closeSearch(){ $('#srch-bg').classList.remove('show'); }
    $('#srch-bg').addEventListener('click', e=>{ if(e.target.id==='srch-bg') closeSearch(); });
    // Suchmaske auf die Standardwerte zurücksetzen (inkl. Reiseziel).
    function resetSearch(){
      srchDest = null;
      const b=$('#srch-dest'); b.textContent='Reiseziel wählen…'; b.classList.remove('set');
      const air=$('#srch-airport'); if(air.options.length) air.selectedIndex=0;
      $('#srch-vom').value=isoPlus(21); $('#srch-bis').value=isoPlus(51); syncBisMin();
      $('#srch-dur').value=7; $('#srch-trav').value=2; $('#srch-exact').checked=false; applyExact();
      $('#srch-tui').checked=true; $('#srch-direct').checked=false; $('#srch-adults').checked=false;
      $('#srch-transfer').checked=true;
      document.querySelectorAll('.srch-board').forEach(c=>{ c.checked=false; });
      document.querySelectorAll('.srch-loc').forEach(c=>{ c.checked=false; });
      setBrands([]);
      $('#srch-stars').value=3; $('#srch-rec').value=80; $('#srch-url').value='';
      $('#srch-maxprice').value='';
      $('#srch-qual-off').checked=false; toggleQualFilter();
      setAirlines([]);
      $('#srch-favsel').value=''; favBtnState();
    }

    // ── Tracking-Statistik (Mehr → Reise-Wissen → Statistik) ────────────────────
    async function openStats(){
      $('#stats-bg').classList.add('show');
      $('#stats-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      let d;
      try { d = await fetch(api('/api/stats')).then(r=>r.json()); }
      catch(e){ $('#stats-body').innerHTML = '<div class="cmp-load">Statistik konnte nicht geladen werden.</div>'; return; }
      const since = d.since_ts ? new Date(d.since_ts*1000).toLocaleDateString('de-DE') : '–';
      const tiles = [
        ['Angebote (aktiv)', `${d.offers_active} / ${d.offers_total}`],
        ['Messpunkte', (d.points||0).toLocaleString('de-DE')],
        ['Aufzeichnung seit', since],
      ].map(([l,v])=>`<div class="tstat"><div class="v">${v}</div><div class="l">${l}</div></div>`).join('');
      const savedTbl = (d.saved_rows||[]).length ? `<h3><svg class="i"><use href="#i-euro"/></svg> Aktuell unter dem Höchstpreis</h3>
        <table class="hist"><tr><th>Angebot</th><th>Hoch → jetzt</th><th>darunter</th></tr>${
        d.saved_rows.map(r=>`<tr><td>${esc(r.name)}</td><td>${eur(r.peak)} → ${eur(r.price)}</td><td class="hist-diff down">−${eur(r.saved)}</td></tr>`).join('')}</table>` : '';
      const pct = v => (v>0?'+':v<0?'−':'') + Math.abs(v).toLocaleString('de-DE') + ' %';
      const mv = (rows, title, cls) => rows && rows.length ? `<h3>${title}</h3>
        <table class="hist"><tr><th>Angebot</th><th>Bewegung</th><th>Datum</th></tr>${
        rows.map(r=>`<tr><td>${esc(r.name)}</td><td><b class="hist-diff ${cls}">${pct(r.pct)}</b> <span class="hint">(${r.delta>0?'+':'−'}${eur(Math.abs(r.delta))} → ${eur(r.price)})</span></td><td>${new Date(r.ts*1000).toLocaleDateString('de-DE')}</td></tr>`).join('')}</table>` : '';
      const booked = (d.booked||[]).length ? `<h3><svg class="i"><use href="#i-bookmark"/></svg> Gebuchte Angebote vs. heute</h3>
        <table class="hist">${d.booked.map(b=>`<tr><td>${esc(b.name)}</td><td class="hist-diff ${b.diff<0?'down':'up'}">${b.diff>0?'+':''}${eur(b.diff)} seit Buchung</td></tr>`).join('')}</table>` : '';
      // Typischer Tiefpunkt aus der Buchungszeitpunkt-Analyse (market_basket.trough_stats)
      const t = d.troughs || {};
      const low = `<h3><svg class="i"><use href="#i-calendar"/></svg> Wann war es am günstigsten?</h3>` + (t.ready
        ? `<p>Über ${t.n} abgeschlossene Messreihen lag der Tiefpunkt im Median <b>${t.median_dte} Tage vor Abreise</b>, bei der Hälfte zwischen ${t.p25_dte} und ${t.p75_dte} Tagen${t.median_gain!=null?`. Danach stieg der Preis im Median um <b class="hist-diff up">${pct(t.median_gain)}</b>`:''}.</p>`
        : `<p class="hint">Braucht mindestens ${t.need||5} abgeschlossene Messreihen aus dem Markttrend, bisher ${t.n||0}.</p>`);
      $('#stats-body').innerHTML = `<div class="trips-stats">${tiles}</div>
        ${savedTbl}${mv(d.top_drops,'<svg class="i"><use href="#i-trend-down"/></svg> Größte Preisstürze (eine Prüfung → nächste)','down')}
        ${mv(d.top_rises,'<svg class="i"><use href="#i-trend"/></svg> Größte Anstiege','up')}
        ${(d.top_drops||[]).length||(d.top_rises||[]).length?`<div class="hint">Sprünge über ${d.max_move_pct} % sind ausgeblendet, das sind fast immer Datenfehler.</div>`:''}${booked}${low}`;
    }
    function closeStats(){ $('#stats-bg').classList.remove('show'); }
    $('#stats-bg').addEventListener('click', e=>{ if(e.target.id==='stats-bg') closeStats(); });

    // ── Öffentlich teilen (share_routes.py) ────────────────────────────────────
    // Erzeugt/ändert einen Link auf den zweiten, öffentlichen Port. Beim
    // Bearbeiten bleibt der Token gleich — weitergegebene Links funktionieren
    // weiter, auch wenn Angebote dazukommen oder rausfliegen.
    let _shrUrls = {}, _shrEdit = null;
    function closeShare(){ $('#shr-bg').classList.remove('show'); }
    $('#shr-bg').addEventListener('click', e=>{ if(e.target.id==='shr-bg') closeShare(); });

    function openShareCreate(){
      if(!selected.size){ toast('Erst Angebote auswählen'); return; }
      openShareDialog(null, [...selected]);
    }

    async function openShareDialog(token, preIds){
      _shrEdit = token || null;
      $('#shr-bg').classList.add('show');
      $('#shr-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      let cur = null;
      if(token){
        try { cur = await fetch(api('/api/shares/'+encodeURIComponent(token))).then(r=>r.json()); }
        catch(e){ $('#shr-body').innerHTML = '<div class="cmp-load">Link konnte nicht geladen werden.</div>'; return; }
        if(cur.error){ $('#shr-body').innerHTML = '<div class="cmp-load">Link existiert nicht mehr.</div>'; return; }
      }
      const chosen = new Set(cur ? cur.offer_ids : (preIds||[]));
      let adv = [];
      try {
        const h = await fetch(api('/api/ai/history')).then(r=>r.json());
        adv = (h.items||[]).filter(it=>it.kind==='advisor').slice(0,25);
      } catch(e){}
      const inc = (cur && cur.include) || {climate:true, guide:false, history:false};
      const advSel = adv.length ? `<div class="shr-row">
          <label for="shr-adv">Reiseberater-Ergebnis</label>
          <select id="shr-adv"><option value="">— keins —</option>${
            adv.map(a=>`<option value="${a.id}"${cur && String(cur.advisor_id)===String(a.id)?' selected':''}>${esc(a.title)} (${new Date(a.ts*1000).toLocaleDateString('de-DE')})</option>`).join('')}</select>
        </div>` : '<div class="hint">Kein gespeichertes Reiseberater-Ergebnis vorhanden.</div>';
      // Vollständige Angebotsliste zum An-/Abwählen — beim Bearbeiten muss sich
      // auch etwas hinzufügen lassen, das gerade nicht markiert ist.
      // Eigene Spalte für die „Für andere"-Liste: beim Teilen ist meist genau eine
      // davon gemeint, ohne Hinweis sähen alle Angebote gleich aus. Die Spalte
      // steht auch bei eigenen Angeboten (leer), damit die Zeilen fluchten.
      const pick = (curOffers||[]).filter(o=>!o.archived).map(o=>
        `<label class="shr-pick"><input type="checkbox" class="shr-off" value="${o.id}"${chosen.has(o.id)?' checked':''}>
           <span class="shr-pick-name">${esc(o.label || o.hotel || ('Angebot #'+o.id))}</span>
           <span class="shr-pick-list"${o.is_foreign?` title="Aus der Liste: ${esc(foreignListOf(o))}"`:''}>${
             o.is_foreign ? esc(foreignIconOf(o))+' '+esc(foreignListOf(o)) : ''}</span>
           <span class="shr-pick-sub">${esc(o.location||'')}${o.price!=null?' · '+eur(o.price):''}</span></label>`).join('');
      const emptyHint = (token && cur && !cur.offer_ids.length)
        ? '<div class="hint">Dieser Link stammt aus einer älteren Version — bitte die Angebote einmal neu auswählen.</div>' : '';
      $('#shr-body').innerHTML = `
        ${emptyHint}
        <div class="shr-picks">${pick
          ? `<div class="shr-pick shr-pick-head"><span></span><span class="shr-pick-name">Angebot</span>`
            + `<span class="shr-pick-list">Liste</span><span class="shr-pick-sub">Ort · Preis</span></div>${pick}`
          : '<div class="hint">Keine Angebote vorhanden.</div>'}</div>
        <div class="shr-row"><input type="text" id="shr-title" placeholder="Titel (z. B. „Unsere Auswahl für Herbst")" style="flex:1" value="${esc(cur?cur.title:'')}"></div>
        <div class="shr-row"><textarea id="shr-note" rows="2" placeholder="Notiz für die Empfänger (optional)" style="flex:1">${esc(cur?cur.note:'')}</textarea></div>
        <div class="shr-row">
          <label><input type="checkbox" id="shr-clim"${inc.climate?' checked':''}> Klimatabelle</label>
          <label><input type="checkbox" id="shr-guide"${inc.guide?' checked':''}> Reiseführer</label>
          <label><input type="checkbox" id="shr-hist"${inc.history?' checked':''}> Preisverlauf</label>
          <label title="Empfänger können unter den Angeboten kommentieren (max. 500 Zeichen)"><input
            type="checkbox" id="shr-cmt-on"${(cur ? cur.comments_enabled!==false : true)?' checked':''}> Kommentare</label>
        </div>
        ${advSel}
        <div class="shr-row">
          <label for="shr-days">Gültig für</label>
          <input type="number" id="shr-days" value="${cur?cur.days:30}" min="1" max="365" style="width:80px"> Tage
        </div>
        <div class="shr-row"><button class="btn" onclick="saveShare()">${token?'Änderungen speichern':'Link erzeugen'}</button>
          ${token?'<span class="hint">Der bestehende Link bleibt gültig.</span>':''}</div>
        <div class="hint">Fehlen Klimatabelle oder Reiseführer zum Reiseziel, wird vor dem Speichern
          gefragt, ob sie per KI erstellt werden sollen. Ein Reiseberater-Ergebnis entsteht nur
          über den TripPilot-Fragebogen.</div>`;
    }

    // Klima/Reiseführer landen nur im Link, wenn sie zum Reiseziel gespeichert sind.
    // Fehlt etwas, hier nachfragen statt still einen Link ohne diese Abschnitte zu
    // bauen — Erzeugen kostet KI-Aufrufe, deshalb nie ungefragt.
    async function ensureShareExtras(ids, wantClim, wantGuide){
      let d;
      try {
        d = await fetch(api('/api/shares/destinations'),
                        {method:'POST', headers:{'Content-Type':'application/json'},
                         body: JSON.stringify({offer_ids: ids})}).then(r=>r.json());
      } catch(e){ return; }   // Netzfehler soll das Speichern nicht blockieren
      const items = d.items || [];
      const missClim = wantClim ? items.filter(i=>!i.has_climate) : [];
      const missGuide = wantGuide ? items.filter(i=>!i.has_guide) : [];
      if(!missClim.length && !missGuide.length) return;
      const parts = [];
      if(missClim.length) parts.push('Klimatabelle: ' + missClim.map(i=>i.label).join(', '));
      if(missGuide.length) parts.push('Reiseführer: ' + missGuide.map(i=>i.label).join(', '));
      if(!G.ai){
        alert('Für diese Reiseziele fehlt noch:\n\n· ' + parts.join('\n· ') +
              '\n\nOhne hinterlegten KI-API-Key lässt sich das nicht erzeugen — der Link ' +
              'wird ohne diese Abschnitte gespeichert.');
        return;
      }
      if(!confirm('Für diese Reiseziele fehlt noch:\n\n· ' + parts.join('\n· ') +
                  '\n\nJetzt per KI erstellen? Das dauert je Eintrag einige Sekunden und ' +
                  'kostet KI-Aufrufe.\n\nAbbrechen = Link ohne diese Abschnitte speichern.'))
        return;
      const jobs = missClim.map(i=>['/api/ai/climate', i, 'Klimatabelle'])
                    .concat(missGuide.map(i=>['/api/ai/guide', i, 'Reiseführer']));
      const box = $('#shr-body');
      const failed = [];
      for(let n = 0; n < jobs.length; n++){
        const [path, it, what] = jobs[n];
        box.innerHTML = `<div class="cmp-load">${what} für ${esc(it.label)} wird erstellt…
          (${n+1}/${jobs.length}) — das dauert einen Moment.</div>`;
        try {
          // _prompt_confirmed überspringt die Prompt-Vorschau (Option
          // ai_prompt_preview): Ohne das antwortet der Endpunkt nur mit
          // {prompt_preview} und erzeugt nichts — die Rückfrage oben ist hier
          // bereits die Bestätigung.
          const r = await fetch(api(path), {method:'POST', headers:{'Content-Type':'application/json'},
                                            body: JSON.stringify({giata: it.giata, label: it.label,
                                                                  _prompt_confirmed: true})})
                          .then(r=>r.json());
          if(r.error || r.prompt_preview) failed.push(what + ' für ' + it.label + (r.error ? ' ('+r.error+')' : ''));
        } catch(e){ failed.push(what + ' für ' + it.label); }
      }
      if(failed.length){
        box.innerHTML = `<div class="cmp-load">Nicht erstellt: ${esc(failed.join(', '))}.
          Der Link wird ohne diese Abschnitte gespeichert.</div>`;
        toast('KI-Erstellung teilweise fehlgeschlagen');
        await new Promise(r=>setTimeout(r, 2500));
      }
    }

    async function saveShare(){
      const ids = [...document.querySelectorAll('.shr-off:checked')].map(c=>parseInt(c.value,10));
      if(!ids.length){ toast('Mindestens ein Angebot auswählen'); return; }
      // Formular zuerst auslesen: ensureShareExtras ersetzt für den Fortschritt den
      // Dialoginhalt, danach gibt es die Eingabefelder nicht mehr.
      const body = {
        offer_ids: ids,
        title: $('#shr-title').value.trim(),
        note: $('#shr-note').value.trim(),
        include: { climate: $('#shr-clim').checked, guide: $('#shr-guide').checked,
                   history: $('#shr-hist').checked, advisor: !!($('#shr-adv')||{}).value },
        advisor_id: ($('#shr-adv')||{}).value || null,
        days: parseInt($('#shr-days').value, 10) || 30,
        comments_enabled: $('#shr-cmt-on').checked,
      };
      if(body.include.climate || body.include.guide)
        await ensureShareExtras(ids, body.include.climate, body.include.guide);
      const editing = _shrEdit;
      let d;
      try {
        d = await fetch(api('/api/shares' + (editing ? '/'+encodeURIComponent(editing) : '')),
                        {method: editing ? 'PATCH' : 'POST',
                         headers:{'Content-Type':'application/json'},
                         body: JSON.stringify(body)}).then(r=>r.json());
      } catch(e){ toast('Speichern fehlgeschlagen'); return; }
      if(!d || !d.token){ toast('Speichern fehlgeschlagen'); return; }
      const absolute = d.url.startsWith('http');
      $('#shr-body').innerHTML = `<p>${editing?'Geändert — der Link bleibt derselbe:':'Fertig — dieser Link zeigt die Auswahl ohne Login:'}</p>
        <div class="shr-link">
          <input type="text" id="shr-url" readonly value="${esc(d.url)}">
          <button class="btn sec" onclick="copyShareLink()">Kopieren</button>
        </div>
        ${absolute ? '' : `<div class="hint">Für einen vollständigen Link „Öffentliche Basis-URL" in den
          Add-on-Einstellungen eintragen (z. B. https://reise.example.com).</div>`}
        <div class="hint">Gültig bis ${new Date(d.expires_ts*1000).toLocaleDateString('de-DE')}.
          Preis und Verfügbarkeit aktualisieren sich dort von selbst.</div>
        <div class="shr-row"><button class="btn sec" onclick="openShareList()">Alle Links verwalten</button></div>`;
      bulkClear();
    }

    function copyShareLink(){
      const el = $('#shr-url'); if(!el) return;
      el.select();
      navigator.clipboard.writeText(el.value).then(()=>toast('Link kopiert'),
        ()=>{ try{ document.execCommand('copy'); toast('Link kopiert'); }catch(e){ toast('Kopieren fehlgeschlagen'); } });
    }

    async function openShareList(){
      $('#shr-bg').classList.add('show');
      $('#shr-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      let d;
      try { d = await fetch(api('/api/shares')).then(r=>r.json()); }
      catch(e){ $('#shr-body').innerHTML = '<div class="cmp-load">Liste konnte nicht geladen werden.</div>'; return; }
      const items = d.items || [];
      _shrUrls = {};
      items.forEach(it=>{ _shrUrls[it.token] = it.url; });
      if(!items.length){
        $('#shr-body').innerHTML = `<p class="hint">Noch keine öffentlichen Links. Angebote in der Liste
          markieren und dort „<svg class="i"><use href="#i-link"/></svg> Teilen" wählen.</p>`;
        return;
      }
      const rows = items.map(it=>{
        const extras = [it.has_climate?'Klima':'', it.has_guide?'Reiseführer':'',
                        it.has_advisor?'Reiseberater':''].filter(Boolean).join(', ') || '–';
        const exp = new Date(it.expires_ts*1000).toLocaleDateString('de-DE');
        return `<tr>
          <td>${esc(it.title || '(ohne Titel)')}<div class="hint">${it.offers} Angebot(e) · ${esc(extras)}</div></td>
          <td>${it.views}</td>
          <td class="${it.expired?'shr-exp':''}">${exp}</td>
          <td>
            <button class="btn sec shr-cmt${it.new_comments?' has-new':''}" onclick="openShareComments('${jsArg(it.token)}')"
              title="${it.new_comments ? it.new_comments+' neue(r) Kommentar(e) seit dem letzten Öffnen'
                                       : 'Kommentare der Empfänger ansehen, bearbeiten oder löschen'}"><svg class="i"><use href="#i-comment"/></svg> Kommentare${
              it.comments?` (${it.comments})`:''}</button>
            <button class="btn sec" onclick="copyShareUrl('${jsArg(it.token)}')">Kopieren</button>
            <button class="btn sec" onclick="openShareDialog('${jsArg(it.token)}')" title="Angebote hinzufügen oder entfernen — der Link bleibt derselbe">Bearbeiten</button>
            <button class="btn sec" onclick="extendShare('${jsArg(it.token)}')" title="Gültigkeit auf 30 Tage ab heute setzen">+30 T</button>
            <button class="btn danger" onclick="revokeShare('${jsArg(it.token)}')">Widerrufen</button>
          </td></tr>`;
      }).join('');
      $('#shr-body').innerHTML = `<div class="shr-list-wrap"><table class="shr-list">
          <thead><tr><th>Titel</th><th>Aufrufe</th><th>Gültig bis</th><th></th></tr></thead>
          <tbody>${rows}</tbody></table></div>
        ${d.base_url ? '' : `<div class="hint">Ohne „Öffentliche Basis-URL" in den Add-on-Einstellungen
          sind das nur relative Pfade — der volle Link entsteht erst mit deiner Domain.</div>`}`;
    }

    // Die URL kommt aus der zuletzt geladenen Liste, nicht aus dem onclick-Attribut —
    // so landet die (frei konfigurierbare) Basis-URL nie im HTML-Kontext.
    function copyShareUrl(token){
      const url = _shrUrls[token]; if(!url) return;
      navigator.clipboard.writeText(url).then(()=>toast('Link kopiert'), ()=>toast('Kopieren fehlgeschlagen'));
    }

    async function extendShare(token){
      try { await fetch(api('/api/shares/'+encodeURIComponent(token)),
                        {method:'PATCH', headers:{'Content-Type':'application/json'},
                         body: JSON.stringify({days:30})}); }
      catch(e){ toast('Verlängern fehlgeschlagen'); return; }
      toast('Gültigkeit verlängert'); openShareList();
    }

    async function revokeShare(token){
      if(!confirm('Diesen Link widerrufen? Er ist danach sofort ungültig.')) return;
      try { await fetch(api('/api/shares/'+encodeURIComponent(token)), {method:'DELETE'}); }
      catch(e){ toast('Widerrufen fehlgeschlagen'); return; }
      toast('Link widerrufen'); openShareList();
    }

    // ── Kommentare zu einem geteilten Link ────────────────────────────────────
    // Das Abrufen markiert sie serverseitig als gelesen — der Knopf in der
    // Übersicht hört danach auf, grün zu leuchten.
    let shcToken = null;
    async function openShareComments(token){
      shcToken = token;
      $('#shc-bg').classList.add('show');
      $('#shc-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      await renderShareComments();
    }
    function closeShareComments(){
      $('#shc-bg').classList.remove('show');
      if($('#shr-bg').classList.contains('show')) openShareList();  // Zähler auffrischen
    }
    $('#shc-bg').addEventListener('click', e=>{ if(e.target.id==='shc-bg') closeShareComments(); });
    async function renderShareComments(){
      let d, meta;
      const tok = encodeURIComponent(shcToken);
      try {
        [d, meta] = await Promise.all([
          fetch(api('/api/shares/'+tok+'/comments')).then(r=>r.json()),
          fetch(api('/api/shares/'+tok)).then(r=>r.json()),
        ]);
      }
      catch(e){ $('#shc-body').innerHTML = '<div class="cmp-load">Konnte nicht geladen werden.</div>'; return; }
      const items = d.items || [];
      const on = (meta||{}).comments_enabled !== false;
      $('#shc-sub').textContent = items.length
        ? items.length + ' Kommentar(e) — von den Empfängern auf der öffentlichen Seite geschrieben'
        : 'Noch keine Kommentare zu diesem Link.';
      // Schalter je Link: aus = das Formular verschwindet auf der öffentlichen
      // Seite, bereits geschriebene Kommentare bleiben aber stehen.
      $('#shc-body').innerHTML = `<label class="shc-toggle" title="Bestimmt nur, ob neue Kommentare möglich sind — vorhandene bleiben sichtbar">
          <input type="checkbox" id="shc-on"${on?' checked':''} onchange="toggleShareComments(this.checked)">
          Kommentare auf der geteilten Seite erlauben</label>`
        + (items.length ? items.map(c => `
        <div class="shc-item">
          <div class="shc-meta">${esc(c.author || 'Anonym')} · ${new Date(c.ts*1000).toLocaleString('de-DE')}${
            c.ip?` · <span class="shc-ip" title="Absender-IP (hinter Cloudflare die echte Client-IP)">${esc(c.ip)}</span>`:''}</div>
          <div class="shc-text">${esc(c.text).replace(/\n/g,'<br>')}</div>
          <div class="shc-act">
            <button class="btn sec" onclick="editShareComment(${c.id})">Bearbeiten</button>
            <button class="btn danger" onclick="deleteShareComment(${c.id})">Löschen</button>
          </div>
        </div>`).join('') : '<p class="hint">Sobald jemand auf der geteilten Seite schreibt, steht es hier.</p>');
      _shcItems = items;
    }
    let _shcItems = [];
    async function editShareComment(id){
      const c = _shcItems.find(x=>x.id===id) || {};
      const text = prompt('Kommentar bearbeiten (max. 500 Zeichen):', c.text || '');
      if(text===null) return;
      if(!text.trim()){ toast('Leerer Kommentar — zum Entfernen „Löschen" nehmen'); return; }
      const author = prompt('Name des Verfassers (leer = Anonym):', c.author || '');
      if(author===null) return;
      try {
        const r = await fetch(api('/api/shares/'+encodeURIComponent(shcToken)+'/comments/'+id),
          {method:'PATCH', headers:{'Content-Type':'application/json'},
           body: JSON.stringify({text: text.trim().slice(0,500), author: author.trim().slice(0,40)})});
        if(!r.ok) throw new Error('http');
      } catch(e){ toast('Ändern fehlgeschlagen'); return; }
      toast('Kommentar geändert'); renderShareComments();
    }
    async function toggleShareComments(on){
      try {
        const r = await fetch(api('/api/shares/'+encodeURIComponent(shcToken)),
          {method:'PATCH', headers:{'Content-Type':'application/json'},
           body: JSON.stringify({comments_enabled: !!on})});
        if(!r.ok) throw new Error('http');
      } catch(e){ toast('Umschalten fehlgeschlagen'); renderShareComments(); return; }
      toast(on ? 'Kommentare erlaubt' : 'Kommentare geschlossen — Vorhandene bleiben sichtbar');
    }
    async function deleteShareComment(id){
      if(!confirm('Diesen Kommentar löschen? Er verschwindet auch von der geteilten Seite.')) return;
      try {
        const r = await fetch(api('/api/shares/'+encodeURIComponent(shcToken)+'/comments/'+id),
                              {method:'DELETE'});
        if(!r.ok) throw new Error('http');
      } catch(e){ toast('Löschen fehlgeschlagen'); return; }
      toast('Kommentar gelöscht'); renderShareComments();
    }

    // ── Preis-Aufschlüsselung (Rechtsklick auf den Preis; vacancy-check) ────────
    function openPriceSplit(id){
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      $('#split-sub').textContent = o.label || o.hotel || ('TUI-Angebot #'+id);
      let h = '';
      if(o.vac_ok===true) h += '<div class="split-note ok"><svg class="i"><use href="#i-zap"/></svg> Live vom TUI-Buchungssystem bestätigt (letzte Prüfung)</div>';
      else if(o.vac_ok===false) h += '<div class="split-note warn"><svg class="i"><use href="#i-warn"/></svg> Das Buchungssystem bestätigt dieses Angebot aktuell nicht — evtl. vorübergehend oder ausgebucht</div>';
      const hasSplit = o.price_hotel!=null || o.price_flight_out!=null || o.price_flight_ret!=null;
      if(hasSplit){
        const sum = (o.price_hotel||0)+(o.price_flight_out||0)+(o.price_flight_ret||0);
        const n = o.travellers_count>1 ? ` <span class="split-muted">(${o.travellers_count} Reisende)</span>` : '';
        // Linienflüge mit Retour-Tarif: TUI hängt den kompletten Flugpreis an EIN
        // Leg, das andere steht mit 0 € im Buchungssystem — dann eine gemeinsame
        // Flüge-Zeile zeigen statt eines verwirrenden "Rückflug 0 €"
        const fo = o.price_flight_out, fr = o.price_flight_ret;
        let flightRows;
        if(fo!=null && fr!=null && (fo===0) !== (fr===0)){
          flightRows = `<tr><td><svg class="i"><use href="#i-plane"/></svg> Flüge (Hin &amp; Rück) <span class="split-muted" title="Retour-Tarif: das Buchungssystem bepreist beide Flüge zusammen auf einem Leg">ⓘ</span></td><td>${eur(fo+fr)}</td></tr>`;
        } else {
          flightRows = `<tr><td><svg class="i"><use href="#i-takeoff"/></svg> Hinflug</td><td>${eur(fo)}</td></tr>
          <tr><td><svg class="i"><use href="#i-landing"/></svg> Rückflug</td><td>${eur(fr)}</td></tr>`;
        }
        h += `<table class="split-table">
          <tr><td><svg class="i"><use href="#i-hotel"/></svg> Hotel</td><td>${eur(o.price_hotel)}</td></tr>
          ${flightRows}
          <tr class="sum"><td>Summe${n}</td><td>${eur(sum)}</td></tr></table>`;
      } else {
        h += '<p class="split-muted">Noch keine Aufschlüsselung vorhanden — sie wird bei der nächsten Prüfung mit erfasst (Knopf „Prüfen").</p>';
      }
      const extras = [];
      if(o.luggage && o.luggage.out){
        extras.push('<svg class="i"><use href="#i-luggage"/></svg> Gepäck inklusive: ' + (o.luggage.out===o.luggage.ret
          ? o.luggage.out+' p. P.' : 'Hin '+o.luggage.out+' · Rück '+o.luggage.ret));
      }
      if(o.deposit_pct!=null){
        let s = '<svg class="i"><use href="#i-card"/></svg> Anzahlung '+o.deposit_pct+' %';
        const base = o.total_price!=null ? o.total_price : o.price;
        if(base!=null) s += ' ('+eur(Math.round(base*o.deposit_pct/100))+')';
        if(o.final_payment_date) s += ' · Rest bis '+fmtD(o.final_payment_date);
        extras.push(s);
      }
      if(o.last_booked) extras.push('<svg class="i"><use href="#i-clock"/></svg> Hotel zuletzt von anderen gebucht: '+fmtD(o.last_booked));
      if(extras.length) h += '<div class="split-extras">'+extras.map(x=>`<div>${x}</div>`).join('')+'</div>';
      // Badges aus dem Buchungssystem: Charter/Linie, Sitzplatz, Sonderleistungen, Kontingent
      if(o.flight_flags){
        const fl = o.flight_flags;
        const badges = [fl.charter
          ? '<span class="split-badge" title="TUI-interner Flug (z. B. TUIfly) — beide Richtungen einzeln bepreist"><svg class="i"><use href="#i-plane"/></svg> Charterflug</span>'
          : '<span class="split-badge" title="Linienflug über eine Airline-Buchungsklasse — Preis meist als Retour-Tarif auf einem Leg"><svg class="i"><use href="#i-plane"/></svg> Linienflug</span>'];
        badges.push(fl.seat
          ? '<span class="split-badge ok" title="Sitzplatzreservierung über TUI möglich"><svg class="i"><use href="#i-seat"/></svg> Sitzplatz reservierbar</span>'
          : '<span class="split-badge" title="Keine Sitzplatzreservierung über TUI"><svg class="i"><use href="#i-seat"/></svg> keine Sitzplatzwahl</span>');
        if(fl.svc) badges.push('<span class="split-badge ok" title="Sonderleistungen (z. B. Gepäck-Extras, Assistenz) über TUI buchbar"><svg class="i"><use href="#i-bell"/></svg> Sonderleistungen</span>');
        badges.push(o.hotel_supplier
          ? `<span class="split-badge" title="Hotelkontingent kommt über eine Bettenbank (${esc(o.hotel_supplier)}) — Preis-/Stornoverhalten kann von TUI-eigenen Kontingenten abweichen"><svg class="i"><use href="#i-hotel"/></svg> Bettenbank ${esc(o.hotel_supplier)}</span>`
          : '<span class="split-badge" title="Hotelkontingent direkt von TUI"><svg class="i"><use href="#i-hotel"/></svg> TUI-Kontingent</span>');
        h += '<div class="split-badges">'+badges.join(' ')+'</div>';
      }
      // Bestätigte Flugverbindungen (Segmente mit Zeiten + Buchungsklasse)
      const seg = o.flight_segments || {};
      const segLine = list => (list||[]).map(s =>
        `${esc(s.dep)}→${esc(s.arr)} ${(s.start||'').slice(11,16)}–${(s.end||'').slice(11,16)} ${esc(s.airline)}${esc(s.number)}${s.cls?(' · Kl. '+esc(s.cls)):''}`).join('&nbsp; ✚ &nbsp;');
      if((seg.out||[]).length || (seg.ret||[]).length){
        h += '<div class="split-extras">'
          + ((seg.out||[]).length?`<div><svg class="i"><use href="#i-takeoff"/></svg> ${segLine(seg.out)}</div>`:'')
          + ((seg.ret||[]).length?`<div><svg class="i"><use href="#i-landing"/></svg> ${segLine(seg.ret)}</div>`:'')
          + '</div>';
      }
      // Veranstalter-Hinweise (Errata) — sonst erst im Checkout sichtbar
      if((o.errata||[]).length){
        h += `<details class="split-errata"><summary><svg class="i"><use href="#i-warn"/></svg> Veranstalter-Hinweise (${o.errata.length})</summary>`
          + o.errata.map(e=>`<p>${esc(e).replace(/\n/g,'<br>')}</p>`).join('') + '</details>';
      }
      $('#split-body').innerHTML = h;
      $('#split-bg').classList.add('show');
      return false;  // unterdrückt das Browser-Kontextmenü
    }
    function closePriceSplit(){ $('#split-bg').classList.remove('show'); }
    function openHelp(){ $('#help-bg').classList.add('show'); $('#help-q').focus(); }
    function closeHelp(){ $('#help-bg').classList.remove('show'); }
    $('#help-bg').addEventListener('click', e=>{ if(e.target.id==='help-bg') closeHelp(); });
    // Volltextsuche über Titel + Text; Treffer aufklappen, leere Suche klappt alles zu.
    function filterHelp(){
      const words = $('#help-q').value.toLowerCase().split(/\s+/).filter(Boolean);
      let n = 0;
      document.querySelectorAll('#help-list .help-item').forEach(el=>{
        const hit = words.every(w=>el.textContent.toLowerCase().includes(w));
        el.style.display = hit ? '' : 'none';
        el.open = hit && words.length>0;
        if(hit) n++;
      });
      $('#help-none').style.display = n ? 'none' : '';
    }
    $('#split-bg').addEventListener('click', e=>{ if(e.target.id==='split-bg') closePriceSplit(); });

    // ── Flugplan-Einstieg (<svg class="i"><use href="#i-plane"/></svg>) ────────────────────────────────────────────────
    // Zwei getrennte Flugpläne mit unterschiedlichen Datenquellen und -modellen
    // (STR: Saisonstrecken, FRA: Einzelflüge je Datum). Sind beide freigeschaltet,
    // fragt der Knopf zuerst nach dem Flughafen; ist nur einer aktiv, geht es
    // ohne Zwischenschritt direkt dorthin.
    function openFlightPlan(){
      const on = [G.strFlights && openStrFlights, G.fraFlights && openFraFlights,
                  G.mucFlights && openMucFlights, G.fkbFlights && openFkbFlights,
                  G.vieFlights && openVieFlights].filter(Boolean);
      if(on.length > 1){
        // Nur die freigeschalteten Flughäfen zur Wahl stellen
        $('#fpick-str').style.display = G.strFlights ? '' : 'none';
        $('#fpick-fra').style.display = G.fraFlights ? '' : 'none';
        $('#fpick-muc').style.display = G.mucFlights ? '' : 'none';
        $('#fpick-fkb').style.display = G.fkbFlights ? '' : 'none';
        $('#fpick-vie').style.display = G.vieFlights ? '' : 'none';
        $('#fpick-bg').classList.add('show');
        return;
      }
      if(on.length === 1) on[0]();
    }

    // ── Flugziel-Suche über alle freigeschalteten Flughäfen ────────────────────
    let allfTimer = null, allfDestLoaded = false;
    function openAllFlights(){
      $('#allf-bg').classList.add('show'); $('#allf-q').focus();
      if(!allfDestLoaded){ allfDestLoaded = true; loadAllfDestinations(); }
    }
    function closeAllFlights(){ $('#allf-bg').classList.remove('show'); }
    $('#allf-bg').addEventListener('click', e=>{ if(e.target.id==='allf-bg') closeAllFlights(); });
    $('#allf-q').addEventListener('input', ()=>{ clearTimeout(allfTimer); allfTimer = setTimeout(allFlightsSearch, 350); });
    $('#allf-von').addEventListener('change', allFlightsSearch);
    $('#allf-bis').addEventListener('change', allFlightsSearch);
    async function allFlightsSearch(){
      const q = $('#allf-q').value.trim();
      const von = $('#allf-von').value, bis = $('#allf-bis').value;
      if(q.length < 2){
        $('#allf-body').innerHTML = '<div class="hint">Suchbegriff eingeben, z. B. „Palma", „PMI" oder „Spanien".</div>';
        return;
      }
      $('#allf-body').innerHTML = progBar('Suche über alle Flughäfen…');
      let data;
      try {
        data = await fetch(api('/api/flights/search?q='+encodeURIComponent(q)
          +'&from='+encodeURIComponent(von)+'&till='+encodeURIComponent(bis))).then(r=>r.json());
      } catch(e){ data = {error:'fetch_failed'}; }
      if(data.error){
        $('#allf-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Suche nicht möglich. Bitte später erneut versuchen.</div>';
        return;
      }
      renderAllFlights(data);
    }
    const ALLF_LABEL = {str:'Stuttgart (STR)', fra:'Frankfurt (FRA)', muc:'München (MUC)', fkb:'Karlsruhe/Baden-Baden (FKB)', vie:'Wien (VIE)'};
    function renderAllFlights(data){
      const present = ['str','fra','muc','fkb','vie'].filter(k => data[k]);
      if(!present.length){ $('#allf-body').innerHTML = '<div class="hint">Kein Flughafen freigeschaltet.</div>'; return; }
      $('#allf-body').innerHTML = present.map(k =>
        `<div style="margin-top:14px"><h3 style="margin:0 0 4px">${ALLF_LABEL[k]}</h3>
          <div id="allf-${k}-body">${progBar('Lade…')}</div></div>`).join('');
      present.forEach(k => {
        const res = data[k], sel = '#allf-'+k+'-body';
        if(res.error){ $(sel).innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Nicht erreichbar.</div>'; return; }
        if(k==='str') renderStrFlights(res.rows||[], sel);
        else if(k==='fra') renderFraFlights(res, sel, true);
        else if(k==='fkb') renderFkbFlights(res, sel);
        else if(k==='vie') renderVieFlights(res, sel);
        else renderMucFlights(res, sel);
      });
    }

    // Gesamtliste aller tatsächlich angeflogenen Ziele (STR + MUC + FKB — siehe
    // api_flights_destinations()). Einmal geladen, danach aus dem Cache des
    // Servers — kein erneuter Abruf bei jedem Modal-Öffnen.
    async function loadAllfDestinations(){
      $('#allf-dest-body').innerHTML = progBar('Lade Flugzielliste…');
      let data;
      try { data = await fetch(api('/api/flights/destinations')).then(r=>r.json()); }
      catch(e){ data = {error:'fetch_failed'}; }
      if(data.error){
        $('#allf-dest-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Flugzielliste nicht abrufbar.</div>';
        return;
      }
      renderAllfDestinations(data.destinations || []);
    }
    const ALLF_AP_SHORT = {str:'STR', muc:'MUC', fkb:'FKB', vie:'VIE'};
    const ALLF_FRA_TITLE = 'Näherung: Frankfurt hat keine amtliche Gesamtliste (Drehkreuz), dieses Ziel stammt aus einem rollierend gesammelten Tagesbord einer Drittseite — kann bei sehr seltenen Verbindungen fehlen oder veraltet sein.';
    function renderAllfDestinations(dest){
      if(!dest.length){ $('#allf-dest-body').innerHTML = '<div class="hint">Keine Ziele gefunden.</div>'; return; }
      const rowsHtml = dest.map(d => `<tr class="allf-dest-row" style="cursor:pointer" onclick="allfPickDestination('${jsArg(d.code)}')" title="Klicken, um nach ${esc(d.name)} zu suchen">
        <td>${esc(d.name)}</td>
        <td class="hint">${esc(d.code)}</td>
        <td class="hint">${esc(d.country)}</td>
        <td class="hint">${(d.airports||[]).map(a=>a==='fra'?`<span title="${ALLF_FRA_TITLE}">FRA*</span>`:(ALLF_AP_SHORT[a]||a)).join(', ')}</td>
      </tr>`).join('');
      $('#allf-dest-body').innerHTML = `<div class="hint" style="margin-bottom:6px">${dest.length} Ziele — Stuttgart, München und Karlsruhe/Baden-Baden vollständig erfasst. Frankfurt (FRA*) nur genähert aus einem Drittseiten-Tagesbord, Wien (VIE) aus der Tafel der letzten zwei Wochen gesammelt, siehe Spalten-Tooltip. Zeile anklicken für Verbindungen.</div>
        <div style="overflow-x:auto;max-height:340px;overflow-y:auto"><table class="hist"><tr><th>Ziel</th><th>Code</th><th>Land</th><th title="STR/MUC/FKB: vollständiger Saison-Fahrplan. FRA*: Näherung aus einem Drittseiten-Tagesbord, kein amtlicher Fahrplan — kann einzelne selten fliegende Ziele verpassen. VIE: in den letzten zwei Wochen beobachtete Flüge, keine künftigen Saisons.">Ab ⓘ</th></tr>${rowsHtml}</table></div>`;
    }
    function allfPickDestination(code){
      $('#allf-q').value = code;
      allFlightsSearch();
      $('#allf-body').scrollIntoView({block:'nearest'});
    }
    function closeFlightPick(){ $('#fpick-bg').classList.remove('show'); }
    $('#fpick-bg').addEventListener('click', e=>{ if(e.target.id==='fpick-bg') closeFlightPick(); });

    // ── FRA-Flugplan (Einzelflüge ab/nach Frankfurt) ───────────────────────────
    let frafTimer = null, frafLastRows = [];
    function openFraFlights(){ $('#fraf-bg').classList.add('show'); $('#fraf-q').focus(); }
    function closeFraFlights(){ $('#fraf-bg').classList.remove('show'); }
    $('#fraf-bg').addEventListener('click', e=>{ if(e.target.id==='fraf-bg') closeFraFlights(); });
    $('#fraf-q').addEventListener('input', ()=>{ clearTimeout(frafTimer); frafTimer = setTimeout(fraFlightsSearch, 350); });
    $('#fraf-von').addEventListener('change', fraFlightsSearch);
    $('#fraf-bis').addEventListener('change', fraFlightsSearch);
    async function fraFlightsSearch(){
      const q = $('#fraf-q').value.trim();
      const type = $('#fraf-type').value;
      const von = $('#fraf-von').value, bis = $('#fraf-bis').value;   // 'YYYY-MM'
      if(q.length < 2){
        $('#fraf-body').innerHTML = '<div class="hint">Suchbegriff eingeben, z. B. „Palma", „PMI" oder „Mauritius".</div>';
        return;
      }
      $('#fraf-body').innerHTML = progBar('Suche…');
      let data;
      try {
        data = await fetch(api('/api/fraflights?q='+encodeURIComponent(q)+'&type='+encodeURIComponent(type)
          +'&from='+encodeURIComponent(von)+'&till='+encodeURIComponent(bis))).then(r=>r.json());
      } catch(e){ data = {error:'fetch_failed'}; }
      if(data.error){
        $('#fraf-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Flugplan nicht erreichbar. Bitte später erneut versuchen.</div>';
        return;
      }
      renderFraFlights(data);
    }
    function frafDate(iso){ const p=(iso||'').split('-'); return p.length===3?(p[2]+'.'+p[1]+'.'+p[0]):(iso||''); }
    function frafDur(min){ if(!min) return ''; return Math.floor(min/60)+' h '+String(min%60).padStart(2,'0'); }
    function renderFraFlights(data, bodySel, depOverride){
      bodySel = bodySel || '#fraf-body';
      const rows = data.rows || [];
      const dep = depOverride !== undefined ? depOverride : ($('#fraf-type').value !== 'arrivals');
      if(!rows.length){ $(bodySel).innerHTML = '<div class="hint">Kein Flug gefunden — evtl. anderen Zeitraum wählen.</div>'; return; }
      const rowsHtml = rows.map((r,i) => `<tr class="fraf-row" onclick="fraFlightDetail(${i})" title="Klicken für Details (Terminal, Gate, Check-in, Flugzeug)">
        <td>${esc(frafDate(r.date))}</td>
        <td>${esc(r.time)}${r.arrival?'<span class="hint">–'+esc(r.arrival)+'</span>':''}</td>
        <td>${esc(r.airport_name)} <span class="hint">(${esc(r.airport_code)})</span></td>
        <td>${esc(r.airline_name)} ${esc(r.flight_no)}</td>
        <td class="hint">${esc(frafDur(r.duration_min))}</td>
        <td class="hint">${esc([r.terminal?'T'+r.terminal:'', r.hall, r.gate].filter(Boolean).join(' · '))}</td>
      </tr>`).join('');
      // Die Flughafen-Suche liefert mehrere Treffer (z. B. „Palma" → SPC + PMI) —
      // welche Codes tatsächlich abgefragt wurden, gehört sichtbar hin.
      const aps = (data.airports || []).filter(a=>a.name).map(a=>esc(a.name)+' ('+esc(a.code)+')').join(', ');
      const more = data.truncated ? ' · weitere vorhanden, Zeitraum eingrenzen' : '';
      $(bodySel).innerHTML = `<div class="hint" style="margin-bottom:6px">${rows.length} ${rows.length===1?'Flug':'Flüge'}${aps?' — '+aps:''}${more} — Zeile anklicken für Details</div>
        <div style="overflow-x:auto"><table class="hist"><tr><th>Datum</th><th>${dep?'Ab FRA':'An FRA'}</th><th>${dep?'Ziel':'Von'}</th><th>Flug</th><th>Dauer</th><th>Terminal</th></tr>${rowsHtml}</table></div>`;
      frafLastRows = rows;
    }
    function closeFraFlightDetail(){ $('#fraf-detail-bg').classList.remove('show'); $('#fraf-detail-bg').style.zIndex = ''; }
    $('#fraf-detail-bg').addEventListener('click', e=>{ if(e.target.id==='fraf-detail-bg') closeFraFlightDetail(); });
    // Anders als beim STR-Detail ist hier kein zusätzlicher Abruf nötig — das
    // FRA-JSON liefert Terminal, Gate, Check-in, Flugzeugtyp und Codeshares
    // bereits in der Trefferzeile mit.
    function fraFlightDetail(i){
      const r = frafLastRows[i];
      if(!r) return;
      const dep = $('#fraf-type').value !== 'arrivals';
      $('#fraf-detail-title').textContent = '' + (r.airline_name || r.airline_code) + ' ' + r.flight_no;
      const pfCode = (r.flight_no||'').replace(/\s+/g,'');
      $('#fraf-detail-live').innerHTML = pfCode
        ? `<a href="https://planefinder.net/data/flight/${encodeURIComponent(pfCode)}" target="_blank" rel="noopener"><svg class="i"><use href="#i-signal"/></svg> Live-Position auf planefinder.net</a>`
        : '';
      const row = (k,v) => v ? `<tr><td>${k}</td><td>${esc(v)}</td></tr>` : '';
      $('#fraf-detail-body').innerHTML = `<table class="hist">
          ${row('Datum', frafDate(r.date))}
          ${row(dep?'Abflug FRA':'Ankunft FRA', r.time + ' Uhr')}
          ${row(dep?'Ankunft (Ortszeit Ziel)':'Abflug (Ortszeit Start)', r.arrival ? r.arrival+' Uhr' : '')}
          ${row(dep?'Ziel':'Von', r.airport_name + ' (' + r.airport_code + ')')}
          ${row('Flugdauer', frafDur(r.duration_min))}
          ${row('Terminal', [r.terminal?'Terminal '+r.terminal:'', r.hall?'Halle '+r.hall:'', r.gate?'Gate '+r.gate:''].filter(Boolean).join(' · '))}
          ${row('Check-in', r.checkin)}
          ${r.aircraft ? `<tr><td>Flugzeug</td><td>${seatLink(r.airline_code, r.aircraft, r.aircraft)}${r.registration?' · '+esc(r.registration):''}</td></tr>` : ''}
          ${row('Zwischenstopps', r.stops===0?'Direktflug':(r.stops?String(r.stops):''))}
          ${row('Codeshare', (r.codeshares||[]).join(', '))}
        </table>
        <div class="hint" style="margin-top:10px">Quelle: Flughafen Frankfurt — Planung, Gate und Schalter können sich kurzfristig ändern.</div>`;
      $('#fraf-detail-bg').style.zIndex = 60;
      $('#fraf-detail-bg').classList.add('show');
    }

    // ── FKB-Flugplan (Saisonstrecken des Baden-Airpark) ───────────────────────
    let fkbfTimer = null;
    function openFkbFlights(){ $('#fkbf-bg').classList.add('show'); $('#fkbf-q').focus(); }
    function closeFkbFlights(){ $('#fkbf-bg').classList.remove('show'); }
    $('#fkbf-bg').addEventListener('click', e=>{ if(e.target.id==='fkbf-bg') closeFkbFlights(); });
    $('#fkbf-q').addEventListener('input', ()=>{ clearTimeout(fkbfTimer); fkbfTimer = setTimeout(fkbFlightsSearch, 350); });
    $('#fkbf-von').addEventListener('change', fkbFlightsSearch);
    $('#fkbf-bis').addEventListener('change', fkbFlightsSearch);
    async function fkbFlightsSearch(){
      const q = $('#fkbf-q').value.trim();
      const type = $('#fkbf-type').value;
      const von = $('#fkbf-von').value, bis = $('#fkbf-bis').value;
      if(q.length < 2){
        $('#fkbf-body').innerHTML = '<div class="hint">Suchbegriff eingeben, z. B. „Palma", „PMI" oder „Ryanair".</div>';
        return;
      }
      $('#fkbf-body').innerHTML = progBar('Suche…');
      let data;
      try {
        data = await fetch(api('/api/fkbflights?q='+encodeURIComponent(q)+'&type='+encodeURIComponent(type)
          +'&from='+encodeURIComponent(von)+'&till='+encodeURIComponent(bis))).then(r=>r.json());
      } catch(e){ data = {error:'fetch_failed'}; }
      if(data.error){
        $('#fkbf-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Flugplan nicht erreichbar. Bitte später erneut versuchen.</div>';
        return;
      }
      renderFkbFlights(data);
    }
    function renderFkbFlights(data, bodySel){
      bodySel = bodySel || '#fkbf-body';
      const rows = data.rows || [];
      const foot = `<div class="hint" style="margin-top:8px">${(data.count||0).toLocaleString('de-DE')} Verbindungen im Plan (Abflug + Ankunft, alle veröffentlichten Saisons)</div>`;
      if(!rows.length){ $(bodySel).innerHTML = '<div class="hint">Keine Verbindung gefunden.</div>'+foot; return; }
      const rowsHtml = rows.map(r => `<tr class="fkbf-row">
          <td title="${r.direction==='departure'?'Abflug ab FKB':'Ankunft in FKB'}">${r.direction==='departure'?'<svg class="i"><use href="#i-takeoff"/></svg>':'<svg class="i"><use href="#i-landing"/></svg>'}</td>
          <td>${esc(r.airport_name)} <span class="hint">(${esc(r.airport_code)})</span></td>
          <td>${esc(r.airline_name||r.airline_code)} ${esc(r.flight_no)}</td>
          <td>${esc(r.weekdays_short)}</td>
          <td>${esc(r.departure)}–${esc(r.arrival)}</td>
          <td class="hint">${esc(deDate(r.date_from))}–${esc(deDate(r.date_till))}</td>
          <td class="hint" title="${esc(r.season)}${r.seats?' · '+esc(r.seats):''}">${seatLink(r.airline_code, '', r.plane, r.flight_no)}</td>
        </tr>`).join('');
      const more = data.total > rows.length ? ` (von ${data.total}, Zeitraum oder Suchbegriff eingrenzen)` : '';
      $(bodySel).innerHTML = `<div class="hint" style="margin-bottom:6px">${rows.length} Verbindung${rows.length===1?'':'en'}${more}</div>
        <div style="overflow-x:auto"><table class="hist"><tr><th></th><th>Ziel</th><th>Flug</th><th>Tage</th><th>Zeiten</th><th>Zeitraum</th><th title="Flugzeugtyp — Saison und Sitzplätze im Tooltip">Flugzeug ⓘ</th></tr>${rowsHtml}</table></div>${foot}`;
    }
    async function fkbFlightsRefresh(){
      $('#fkbf-body').innerHTML = progBar('Saisonflugplan wird neu geladen…');
      try {
        const r = await fetch(api('/api/fkbflights/refresh'), {method:'POST'}).then(x=>x.json());
        toast(r.error ? 'Flugplan nicht abrufbar' : 'Saisonflugplan neu geladen');
      } catch(e){ toast('Flugplan nicht abrufbar'); }
      fkbFlightsSearch();
    }

    // ── Sitzplan bei aeroLOPA (Server sucht die passende Seite, siehe all_flights_routes.py) ──
    // Ohne Typ (STR/MUC/FKB kennen keinen Typ-Code) führt der Link zur Airline-Seite.
    // Flugnummer wie "DE 1508" oder "2168" → "DE1508"; '' wenn ungültig (geht ins onclick).
    function fnNorm(al, fn){
      fn = String(fn||'').replace(/\s/g, '').toUpperCase();
      if(/^\d/.test(fn)) fn = (al||'') + fn;
      return /^[A-Z0-9]{2}\d{1,4}[A-Z]?$/.test(fn) ? fn : '';
    }
    // Platzhalter für den Flugzeugtyp, den fillAircraft() nachlädt (STR, MUC: Quelle kennt keinen Typ).
    function acCell(al, fn){
      fn = fnNorm(al, fn);
      return fn && /^[A-Z0-9]{2}$/.test(al||'') ? `<span data-acfn="${fn}" data-al="${al}">…</span>` : '';
    }
    // Typ je Flugnummer über /api/aircraft (airportinfo.live). Jede Nummer einmal, höchstens
    // 40 je Tabelle, in Häppchen zu 8, damit sich die Spalte nach und nach füllt; der Rest
    // behält das Sitz-Symbol, das den Typ erst beim Klick sucht.
    async function fillAircraft(sel){
      const els = [...document.querySelectorAll(sel + ' [data-acfn]')];
      const fns = [...new Set(els.map(e => e.dataset.acfn))];
      const put = (fn, a) => els.filter(e => e.dataset.acfn === fn && e.isConnected).forEach(e => {
        e.outerHTML = a && a.aircraft
          ? `<span title="${esc(a.aircraft)} (laut airportinfo.live, aktueller Flug)">${seatLink(e.dataset.al, a.aircraft_icao, a.aircraft_icao, fn)}</span>`
          : seatLink(e.dataset.al, '', '', fn);
      });
      for(let i = 0; i < fns.length; i += 8){
        const part = fns.slice(i, i + 8);
        let res = {};
        if(i < 40){ try { res = await fetch(api('/api/aircraft?fn=' + part.join(','))).then(r => r.json()); } catch(e){} }
        part.forEach(fn => put(fn, res[fn]));
      }
    }
    // `fn` (Flugnummer wie "DE 1508" oder "2168"): ohne Typ ermittelt der Server ihn darüber.
    function seatLink(al, type, label, fn){
      label = esc(label || type || '');
      // nur geprüfte Codes ins onclick (A-Z/0-9), sonst bleibt es Text
      if(!/^[A-Z0-9]{2}$/.test(al||'')) return label;
      type = /^[A-Z0-9]{3,4}$/.test(type||'') ? type : '';
      fn = fnNorm(al, fn);
      return `<a href="#" onclick="event.stopPropagation();openSeatmap('${al}','${type}','${fn}');return false" title="${type?'Sitzplan':'Sitzpläne der Airline'} öffnen (aeroLOPA, sonst seatmaps.com)"><svg class="i"><use href="#i-seat"/></svg>${label?' '+label:''}</a>`;
    }
    async function openSeatmap(al, type, fn){
      // Fenster sofort öffnen, sonst blockt der Pop-up-Blocker nach dem await.
      // Die HA-App kann das nicht und bekommt danach einen Link-Klick wie in openTuiFlight().
      const haApp = /Home Assistant\//.test(navigator.userAgent);
      const w = haApp ? null : window.open('', '_blank');
      if(w) w.opener = null;
      let res = null;
      try { res = await fetch(api('/api/seatmap?al='+encodeURIComponent(al)+'&type='+encodeURIComponent(type)+'&fn='+encodeURIComponent(fn||''))).then(r=>r.json()); }
      catch(e){}
      const url = (res && res.url) || '';
      if(!url){
        if(w) w.close();
        toast(res && 'url' in res ? 'Für diese Airline gibt es keinen Sitzplan bei aeroLOPA oder seatmaps.com' : 'Sitzplan nicht abrufbar');
        return;
      }
      if(w){ w.location = url; return; }
      const a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      document.body.appendChild(a); a.click(); a.remove();
    }

    // ── VIE-Flugplan (gesammelte Abflug-/Ankunftstafel, siehe vie_flights_client.py) ──
    let viefTimer = null;
    function openVieFlights(){ $('#vief-bg').classList.add('show'); $('#vief-q').focus(); }
    function closeVieFlights(){ $('#vief-bg').classList.remove('show'); }
    $('#vief-bg').addEventListener('click', e=>{ if(e.target.id==='vief-bg') closeVieFlights(); });
    $('#vief-q').addEventListener('input', ()=>{ clearTimeout(viefTimer); viefTimer = setTimeout(vieFlightsSearch, 350); });
    async function vieFlightsSearch(){
      const q = $('#vief-q').value.trim();
      if(q.length < 2){
        $('#vief-body').innerHTML = '<div class="hint">Suchbegriff eingeben, z. B. „Palma", „PMI" oder „Spanien".</div>';
        return;
      }
      $('#vief-body').innerHTML = progBar('Suche…');
      let data;
      try {
        data = await fetch(api('/api/vieflights?q='+encodeURIComponent(q)+'&type='+encodeURIComponent($('#vief-type').value))).then(r=>r.json());
      } catch(e){ data = {error:'fetch_failed'}; }
      if(data.error){
        $('#vief-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Flugtafel nicht erreichbar. Bitte später erneut versuchen.</div>';
        return;
      }
      renderVieFlights(data);
    }
    function renderVieFlights(data, bodySel){
      bodySel = bodySel || '#vief-body';
      const rows = data.rows || [];
      const foot = `<div class="hint" style="margin-top:8px">${(data.count||0).toLocaleString('de-DE')} Verbindungen gesammelt${data.since?' seit '+esc(deDate(data.since)):''} (Fenster ${data.window_days||14} Tage). Wochentage sind beobachtet, nicht amtlich — in der ersten Woche noch lückenhaft.</div>`;
      if(!rows.length){ $(bodySel).innerHTML = '<div class="hint">Keine Verbindung gefunden.</div>'+foot; return; }
      const rowsHtml = rows.map(r => `<tr>
          <td title="${r.direction==='departure'?'Abflug ab VIE':'Ankunft in VIE'}">${r.direction==='departure'?'<svg class="i"><use href="#i-takeoff"/></svg>':'<svg class="i"><use href="#i-landing"/></svg>'}</td>
          <td>${esc(r.airport_name)} <span class="hint">(${esc(r.airport_code)})</span></td>
          <td class="hint">${esc(r.country)}</td>
          <td>${esc(r.airline_name||r.airline_code)} ${esc(r.flight_no)}</td>
          <td>${esc(r.weekdays_short)}</td>
          <td>${esc(r.departure||r.arrival)}</td>
          <td class="hint">${esc(deDate(r.date_from))}–${esc(deDate(r.date_till))}</td>
          <td class="hint">${seatLink(r.airline_code, r.plane_code, r.plane)}</td>
        </tr>`).join('');
      const more = data.total > rows.length ? ` (von ${data.total}, Suchbegriff eingrenzen)` : '';
      $(bodySel).innerHTML = `<div class="hint" style="margin-bottom:6px">${rows.length} Verbindung${rows.length===1?'':'en'}${more}</div>
        <div style="overflow-x:auto"><table class="hist"><tr><th></th><th>Ziel</th><th>Land</th><th>Flug</th><th>Tage</th><th title="Ortszeit Wien (Abflug bzw. Ankunft)">Zeit ⓘ</th><th title="Zeitraum, in dem der Flug auf der Tafel stand">Gesehen ⓘ</th><th title="Klick öffnet den Sitzplan (aeroLOPA, sonst seatmaps.com)">Flugzeug ⓘ</th></tr>${rowsHtml}</table></div>${foot}`;
    }
    async function vieFlightsRefresh(){
      $('#vief-body').innerHTML = progBar('Tafel wird neu abgerufen…');
      try {
        const r = await fetch(api('/api/vieflights/refresh'), {method:'POST'}).then(x=>x.json());
        toast(r.error ? 'Flugtafel nicht abrufbar' : 'Flugtafel neu abgerufen');
      } catch(e){ toast('Flugtafel nicht abrufbar'); }
      vieFlightsSearch();
    }

    // ── MUC-Flugplan (Saisonstrecken aus dem Flugplan-PDF des Flughafens) ──────
    let mucfTimer = null;
    function openMucFlights(){ $('#mucf-bg').classList.add('show'); $('#mucf-q').focus(); }
    function closeMucFlights(){ $('#mucf-bg').classList.remove('show'); }
    $('#mucf-bg').addEventListener('click', e=>{ if(e.target.id==='mucf-bg') closeMucFlights(); });
    $('#mucf-q').addEventListener('input', ()=>{ clearTimeout(mucfTimer); mucfTimer = setTimeout(mucFlightsSearch, 350); });
    $('#mucf-von').addEventListener('change', mucFlightsSearch);
    $('#mucf-bis').addEventListener('change', mucFlightsSearch);
    async function mucFlightsSearch(){
      const q = $('#mucf-q').value.trim();
      const type = $('#mucf-type').value;
      const von = $('#mucf-von').value, bis = $('#mucf-bis').value;
      if(q.length < 2){
        $('#mucf-body').innerHTML = '<div class="hint">Suchbegriff eingeben, z. B. „Palma", „PMI" oder „Spanien".</div>';
        return;
      }
      // Beim allerersten Aufruf liest der Server das PDF ein (~15 s) — deshalb
      // hier ein Hinweis statt eines stillen Spinners.
      $('#mucf-body').innerHTML = progBar('Suche… (beim ersten Mal wird der Flugplan eingelesen)');
      let data;
      try {
        data = await fetch(api('/api/mucflights?q='+encodeURIComponent(q)+'&type='+encodeURIComponent(type)
          +'&from='+encodeURIComponent(von)+'&till='+encodeURIComponent(bis))).then(r=>r.json());
      } catch(e){ data = {error:'fetch_failed'}; }
      if(data.error){
        $('#mucf-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Flugplan nicht erreichbar. Bitte später erneut versuchen.</div>';
        return;
      }
      renderMucFlights(data);
    }
    function renderMucFlights(data, bodySel){
      bodySel = bodySel || '#mucf-body';
      const rows = data.rows || [];
      const foot = `<div class="hint" style="margin-top:8px">Datenstand ${esc(data.datenstand||'?')} · Saison ${esc(data.season||'?')} · ${(data.count||0).toLocaleString('de-DE')} Verbindungen im Plan</div>`;
      if(!rows.length){ $(bodySel).innerHTML = '<div class="hint">Keine Verbindung gefunden.</div>'+foot; return; }
      const rowsHtml = rows.map(r => {
        // Zeiten immer aus MUC-Sicht: bei Abflug ist die erste Zeit ab MUC, bei
        // Ankunft die zweite in MUC (±Tag über die Marker des PDF).
        const t = `${esc(r.departure)}${r.prev_day?'<span class="hint" title="Abflug am Vortag">⁻¹</span>':''}–${esc(r.arrival)}${r.next_day?'<span class="hint" title="Ankunft am Folgetag">⁺¹</span>':''}`;
        return `<tr class="mucf-row">
          <td title="${r.direction==='departure'?'Abflug ab MUC':'Ankunft in MUC'}">${r.direction==='departure'?'<svg class="i"><use href="#i-takeoff"/></svg>':'<svg class="i"><use href="#i-landing"/></svg>'}</td>
          <td>${esc(r.airport_name)} <span class="hint">(${esc(r.airport_code)})</span></td>
          <td>${esc(r.country)}</td>
          <td>${esc(r.airline_name||r.airline_code)} ${esc(r.flight_no)}</td>
          <td>${esc(r.weekdays_short)}</td>
          <td>${t}${r.stop?' <span class="hint">via '+esc(r.stop)+'</span>':''}</td>
          <td class="hint">${esc(deDate(r.date_from))}–${esc(deDate(r.date_till))}</td>
          <td class="hint">T${esc(r.terminal)}</td>
          <td class="hint">${acCell(r.airline_code, r.flight_no)}</td>
        </tr>`;
      }).join('');
      const more = data.total > rows.length ? ` (von ${data.total}, Zeitraum oder Suchbegriff eingrenzen)` : '';
      $(bodySel).innerHTML = `<div class="hint" style="margin-bottom:6px">${rows.length} Verbindung${rows.length===1?'':'en'}${more}</div>
        <div style="overflow-x:auto"><table class="hist"><tr><th></th><th>Ziel</th><th>Land</th><th>Flug</th><th>Tage</th><th>Zeiten</th><th>Zeitraum</th><th>Term.</th><th title="Typ des aktuellen Flugs mit dieser Nummer (airportinfo.live), Klick öffnet den Sitzplan">Flugzeug ⓘ</th></tr>${rowsHtml}</table></div>${foot}`;
      fillAircraft(bodySel);
    }
    async function mucFlightsRefresh(){
      $('#mucf-body').innerHTML = progBar('Flugplan-PDF wird neu eingelesen…');
      try {
        const r = await fetch(api('/api/mucflights/refresh'), {method:'POST'}).then(x=>x.json());
        if(r.error){ toast('Flugplan nicht abrufbar'); }
        else toast('Flugplan neu eingelesen (Datenstand '+(r.datenstand||'?')+')');
      } catch(e){ toast('Flugplan nicht abrufbar'); }
      mucFlightsSearch();
    }

    // ── STR-Flugplan (Direktverbindungen Stuttgart Airport, unabhängig von Reisen) ──
    let strfTimer = null;
    function openStrFlights(){ $('#strf-bg').classList.add('show'); $('#strf-q').focus(); }
    function closeStrFlights(){ $('#strf-bg').classList.remove('show'); }
    $('#strf-bg').addEventListener('click', e=>{ if(e.target.id==='strf-bg') closeStrFlights(); });
    $('#strf-q').addEventListener('input', ()=>{ clearTimeout(strfTimer); strfTimer = setTimeout(strFlightsSearch, 350); });
    $('#strf-von').addEventListener('change', strFlightsSearch);
    $('#strf-bis').addEventListener('change', strFlightsSearch);
    async function strFlightsSearch(){
      const q = $('#strf-q').value.trim();
      const type = $('#strf-type').value;
      const von = $('#strf-von').value;   // 'YYYY-MM' oder leer (input type=month)
      const bis = $('#strf-bis').value;
      if(q.length < 2){
        $('#strf-body').innerHTML = '<div class="hint">Suchbegriff eingeben, z. B. „Palma", „PMI" oder „Spanien".</div>';
        return;
      }
      $('#strf-body').innerHTML = progBar('Suche…');
      let data;
      try {
        data = await fetch(api('/api/strflights?q='+encodeURIComponent(q)+'&type='+encodeURIComponent(type)
          +'&from='+encodeURIComponent(von)+'&till='+encodeURIComponent(bis))).then(r=>r.json());
      }
      catch(e){ data = {error:'fetch_failed'}; }
      if(data.error){
        $('#strf-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Flugplan nicht erreichbar. Bitte später erneut versuchen.</div>';
        return;
      }
      renderStrFlights(data.rows || []);
    }
    const STRF_MONTHS = ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
    // Zeitraum reicht auf Monat+Jahr verkürzt (Tagesgenauigkeit ist für die
    // Saisonspanne einer Fahrplanzeile keine nützliche Information) — z. B.
    // "Okt 2026–Mär 2027" statt "31.10.2026–27.03.2027".
    function strfMonYear(iso){
      const p = (iso||'').split('-');
      if(p.length < 2) return iso || '';
      const m = parseInt(p[1], 10);
      return (STRF_MONTHS[m-1] || p[1]) + ' ' + p[0];
    }
    function renderStrFlights(rows, bodySel){
      bodySel = bodySel || '#strf-body';
      if(!rows.length){ $(bodySel).innerHTML = '<div class="hint">Keine Verbindung gefunden.</div>'; return; }
      const rowsHtml = rows.map((r,i) => `<tr class="strf-row" onclick="strFlightDetail(${i})" title="Klicken für Flugdetails (Airline, Strecke)">
        <td title="${r.type==='Departure'?'Abflug ab STR':'Ankunft in STR'}">${r.type==='Departure'?'<svg class="i"><use href="#i-takeoff"/></svg>':'<svg class="i"><use href="#i-landing"/></svg>'}</td>
        <td>${esc(r.airport_name)} <span class="hint">(${esc(r.airport_code)})</span></td>
        <td>${esc(r.country)}</td>
        <td>${esc(r.airline_name)} ${esc(r.flight_no)}</td>
        <td>${esc(r.weekdays_short)}</td>
        <td>${esc(r.departure)}–${esc(r.arrival)}${r.via?' <span class="hint">via '+esc(r.via)+'</span>':''}</td>
        <td class="hint">${strfMonYear(r.date_from)}–${strfMonYear(r.date_till)}</td>
        <td class="hint">${acCell(r.airline_code, r.flight_no)}</td>
      </tr>`).join('');
      $(bodySel).innerHTML = `<div class="hint" style="margin-bottom:6px">${rows.length} Verbindung${rows.length===1?'':'en'} gefunden — Zeile anklicken für Flugdetails</div>
        <div style="overflow-x:auto"><table class="hist"><tr><th></th><th>Ziel</th><th>Land</th><th>Flug</th><th>Tage</th><th>Zeiten</th><th>Zeitraum</th><th title="Typ des aktuellen Flugs mit dieser Nummer (airportinfo.live), Klick öffnet den Sitzplan">Flugzeug ⓘ</th></tr>${rowsHtml}</table></div>`;
      strfLastRows = rows;
      fillAircraft(bodySel);
    }
    let strfLastRows = [];
    function closeStrFlightDetail(){ $('#strf-detail-bg').classList.remove('show'); $('#strf-detail-bg').style.zIndex = ''; }
    $('#strf-detail-bg').addEventListener('click', e=>{ if(e.target.id==='strf-detail-bg') closeStrFlightDetail(); });
    // Details (Airline, Standardstrecke) zu einer angeklickten Zeile — über ein
    // offenes Drittanbieter-API (adsbdb.com), server-seitig geproxied
    // (str_flights_client.lookup_callsign). Reine Zusatzinfo, kein Bezug zu
    // TUI/Check24 — kann für exotischere Callsigns auch "nichts gefunden" sein.
    async function strFlightDetail(i){
      const r = strfLastRows[i];
      if(!r) return;
      $('#strf-detail-title').textContent = '' + (r.airline_name || r.airline_code) + ' ' + r.flight_no;
      // Live-Link steht sofort, unabhängig vom adsbdb-Ladezustand — planefinder
      // erwartet IATA-Airline-Code + Flugnummer ohne Trennzeichen (z. B. "X34715").
      const pfCode = (r.airline_code||'') + (r.flight_no||'');
      $('#strf-detail-live').innerHTML = pfCode
        ? `<a href="https://planefinder.net/data/flight/${encodeURIComponent(pfCode)}" target="_blank" rel="noopener"><svg class="i"><use href="#i-signal"/></svg> Live-Position auf planefinder.net</a>`
        : '';
      if(/^[A-Z0-9]{2}$/.test(r.airline_code||'')) $('#strf-detail-live').innerHTML += ' · ' + seatLink(r.airline_code, '', 'Sitzpläne', r.flight_no);
      $('#strf-detail-body').innerHTML = progBar('Lade Flugdetails…');
      $('#strf-detail-bg').style.zIndex = 60;
      $('#strf-detail-bg').classList.add('show');
      let data;
      try {
        data = await fetch(api('/api/strflights/callsign?airline='+encodeURIComponent(r.airline_code)
          +'&no='+encodeURIComponent(r.flight_no))).then(x=>x.json());
      } catch(e){ data = {error:'fetch_failed'}; }
      if(data.error){
        $('#strf-detail-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Details nicht abrufbar. Bitte später erneut versuchen.</div>';
        return;
      }
      const acHtml = data.aircraft
        ? `<div style="margin-bottom:10px"><svg class="i"><use href="#i-plane"/></svg> Flugzeug: ${seatLink(r.airline_code, data.aircraft_icao, data.aircraft + ' (' + data.aircraft_icao + ')')}<div class="hint">laut airportinfo.live, aktueller bzw. nächster Flug mit dieser Nummer</div></div>`
        : '';
      if(!data.found){
        $('#strf-detail-body').innerHTML = acHtml + '<div class="hint">Keine Streckendaten zu diesem Flug gefunden (externe Quelle kennt diesen Callsign nicht).</div>';
        return;
      }
      $('#strf-detail-body').innerHTML = acHtml + `
        <div class="hint" style="margin-bottom:10px">${esc(data.airline_name)} · Callsign ${esc(data.callsign_icao)} (${esc(data.callsign_iata)})</div>
        <table class="hist">
          <tr><th></th><th>Flughafen</th><th>Ort</th></tr>
          <tr><td>Start</td><td>${esc(data.origin_name)} <span class="hint">(${esc(data.origin_iata)})</span></td><td>${esc(data.origin_city)}, ${esc(data.origin_country)}</td></tr>
          <tr><td>Ziel</td><td>${esc(data.dest_name)} <span class="hint">(${esc(data.dest_iata)})</span></td><td>${esc(data.dest_city)}, ${esc(data.dest_country)}</td></tr>
        </table>
        <div class="hint" style="margin-top:10px">Quelle: adsbdb.com — planmäßige Standardroute, kann bei Ad-hoc-Umleitungen abweichen.</div>`;
    }

    // ── Reisen-Datenbank (PDF-Import gebuchter Reisen) ──────────────────────────
    let tripsData = [];
    function eur(v){ return (v==null||v==='')?'–':Number(v).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'; }
    function deDate(iso){ if(!iso) return ''; const p=iso.split('-'); return p.length===3?(p[2]+'.'+p[1]+'.'+p[0]):iso; }
    function openTrips(){ $('#trip-detail').style.display='none'; const ics=$('#trips-ics-link'); if(ics) ics.href=api('/api/trips/ics'); $('#trips-bg').classList.add('show'); loadTrips(); }
    function closeTrips(){ $('#trips-bg').classList.remove('show'); }
    $('#trips-bg').addEventListener('click', e=>{ if(e.target.id==='trips-bg') closeTrips(); });

    // ── TUI-Aktionscodes (öffentlich) ─────────────────────────────────────────
    let aktionTimer = null;
    function openAktion(){
      clearInterval(aktionTimer); aktionTimer=null;
      $('#aktion-bg').classList.add('show');
      $('#aktion-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      aktionPoll(true);
    }
    function closeAktion(){ clearInterval(aktionTimer); aktionTimer=null; $('#aktion-bg').classList.remove('show'); }
    $('#aktion-bg').addEventListener('click', e=>{ if(e.target.id==='aktion-bg') closeAktion(); });
    async function refreshAktion(){
      $('#aktion-body').innerHTML = progBar('Aktionscodes werden geprüft…');
      try { await fetch(api('/api/aktionscodes'), {method:'POST'}); } catch(e){}
      clearInterval(aktionTimer); aktionTimer = setInterval(whenVisible(()=>aktionPoll(false)), 2000);
    }
    async function aktionPoll(first){
      let d; try { d = await fetch(api('/api/aktionscodes')).then(r=>r.json()); } catch(e){ return; }
      if(d.running){ if(first) $('#aktion-body').innerHTML = progBar('Aktionscodes werden geprüft…'); return; }
      clearInterval(aktionTimer); aktionTimer=null;
      renderAktion(d);
    }
    // Kurzdatum: Jahr nur, wenn es nicht das laufende ist (10.08. vs. 10.08.2025)
    function aktionDay(ts){
      const dt = new Date(ts*1000);
      const yr = dt.getFullYear()===new Date().getFullYear() ? '' : String(dt.getFullYear());
      return dt.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'}) + yr;
    }
    function aktionHistoryHtml(hist){
      if(!hist || !hist.length) return '';
      const rows = hist.map(h=>{
        const from = aktionDay(h.start_ts);
        const to   = h.running ? '' : aktionDay(h.end_ts||h.last_seen);
        const days = Math.max(1, Math.round(((h.end_ts||h.last_seen) - h.start_ts)/86400) + 1);
        const span = h.running ? ('seit '+from+' — läuft') : (from+' bis '+to);
        return `<div class="aktion-hrow${h.running?' is-running':''}">
          <span class="aktion-hval">${esc(String(h.value))} €</span>
          <span class="aktion-hcode">${esc(h.code||'')}</span>
          ${h.kind?`<span class="aktion-kind">${esc(h.kind)}</span>`:''}
          <span class="aktion-hspan">${esc(span)}${h.running?'':' · '+days+' Tg.'}</span>
        </div>`;
      }).join('');
      return '<div class="aktion-hist-h">Verlauf der Aktionen</div><div class="aktion-hist">'+rows+'</div>';
    }
    function renderAktion(d){
      const when = $('#aktion-when');
      when.textContent = d.ts ? ('Abgefragt: '+new Date(d.ts*1000).toLocaleString('de-DE')) : '';
      if(d.error){ $('#aktion-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> '+esc(d.error)+'</div>'; return; }
      const cs = d.codes||[];
      setAktionGlow(cs.length>0);
      const hist = aktionHistoryHtml(d.history||[]);
      if(!cs.length){
        $('#aktion-body').innerHTML = '<div class="cmp-load">Aktuell keine Aktionscodes gefunden.</div>' + hist;
        return;
      }
      const ctx = [];
      if(d.booking_until) ctx.push('buchbar bis <b>'+esc(d.booking_until)+'</b>');
      if(d.travel_period) ctx.push('Reisezeitraum '+esc(d.travel_period));
      $('#aktion-body').innerHTML =
        (ctx.length?('<div class="aktion-ctx">'+ctx.join(' · ')+'</div>'):'') +
        '<div class="aktion-list">' + cs.map(c=>`<div class="aktion-card">
          <div class="aktion-val">${esc(String(c.value))} €</div>
          <div class="aktion-code">${esc(c.code||'')}</div>
          ${c.kind?`<div class="aktion-kind">${esc(c.kind)}</div>`:''}
        </div>`).join('') + '</div>' + hist;
    }
    function setAktionGlow(on){
      const b=document.getElementById('aktion-btn'); if(b) b.classList.toggle('aktion-active', !!on);
      // Der Knopf steckt im zugeklappten „Mehr"-Menü, deshalb bekommt auch der
      // Menü-Aufmacher einen Punkt — sonst bliebe ein neuer Aktionscode unsichtbar.
      const m=document.getElementById('more-sum'); if(m) m.classList.toggle('has-news', !!on);
    }
    // Button leuchten lassen, wenn aktuell Aktionscodes verfügbar sind (ohne Modal zu öffnen)
    async function updateAktionBtn(){
      try { const d = await fetch(api('/api/aktionscodes')).then(r=>r.json()); setAktionGlow((d.codes||[]).length>0); }
      catch(e){}
    }

    // ── Markttrend (destinationsübergreifend, überlebt Angebots-Löschung) ─────
    function openMarketTrend(){
      $('#trend-bg').classList.add('show');
      $('#trend-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      loadMarketTrend();
    }
    function closeMarketTrend(){ $('#trend-bg').classList.remove('show'); stopBasketPoll(); }
    $('#trend-bg').addEventListener('click', e=>{ if(e.target.id==='trend-bg') closeMarketTrend(); });
    async function loadMarketTrend(){
      let d; try { d = await fetch(api('/api/market-trend')).then(r=>r.json()); }
      catch(e){ $('#trend-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Laden fehlgeschlagen</div>'; return; }
      renderMarketTrend(d);
    }
    function marketTrendBadge(t){
      if(!t) return '<span class="trend flat" title="Zu wenig Datenpunkte in den letzten 14 Tagen">→ keine Daten</span>';
      const pct = Math.abs(t.pct)>=0.5 ? (' '+(t.pct>0?'+':'−')+Math.abs(t.pct).toLocaleString('de-DE',{maximumFractionDigits:1})+' %') : '';
      const days = t.days>=2 ? ` seit ${t.days} Tagen` : '';
      // Barometer-Werte tragen zusätzlich `hotels` (Breite der Basis) — beim
      // Angebots-Trend sind die Datenpunkte einzelne Preisänderungen, beim Preisbarometer
      // ganze Tage, deshalb unterschiedliche Beschriftung.
      const few = t.offers && t.offers<3
        ? ` <span class="hint" title="Aus so wenigen Angeboten lässt sich kein Markttrend ablesen">nur ${t.offers} Angebot${t.offers===1?'':'e'}</span>` : '';
      const title = t.hotels
        ? `Marktweiter Trend über die letzten 14 Tage (${t.n} Barometer-Tage, zuletzt ${t.hotels} Hotels verglichen)`
        : `Marktweiter Trend über die letzten 14 Tage (${t.n} Datenpunkte)`;
      if(t.dir==='down') return `<span class="trend down" title="${title}">↘ fällt${pct}${days}</span>${few}`;
      if(t.dir==='up')   return `<span class="trend up" title="${title}">↗ steigt${pct}${days}</span>${few}`;
      return `<span class="trend flat" title="${title}">→ stabil${days}</span>${few}`;
    }
    function marketIndexLine(i){
      if(!i) return '';
      const since = new Date(i.since*1000).toLocaleDateString('de-DE');
      const sign = i.pct>0 ? '+' : '';
      const cls = i.pct>0 ? 'up' : (i.pct<0 ? 'down' : 'flat');
      return ` <span class="trend ${cls}" title="Index seit Aufzeichnungsbeginn (${i.n} Datenpunkte), unabhängig vom 14-Tage-Fenster">`
           + `Index ${i.index.toLocaleString('de-DE',{maximumFractionDigits:1})} (${sign}${i.pct.toLocaleString('de-DE',{maximumFractionDigits:1})} % seit ${since})</span>`;
    }
    let _marketTrendData = null;
    function renderMarketTrend(d){
      _marketTrendData = d;
      const b = d.basket || null;
      setTrendGlow((b && b.global && b.global.trend) || d.global.trend);
      const rows = (d.by_region||[]).map((r,i)=>
        `<tr><td>${esc(r.region)}</td><td>${marketTrendBadge(r.trend)}${marketIndexLine(r.index)}</td>`
        + `<td>${(r.trend||r.index||{}).n||''}</td>`
        + `<td class="ai-feature"><button class="btn sec" onclick="openRegionOutlook(${i})" title="KI-Einschätzung für diese Destination"><svg class="i"><use href="#i-ai"/></svg></button></td>`
        + `<td><button class="btn sec" onclick="resetRegionTrend(${i})" title="Markttrend-Daten dieser Destination löschen und neu beginnen"><svg class="i"><use href="#i-trash"/></svg></button></td></tr>`).join('');
      // Das Preisbarometer hat ein eigenes Fenster (andere Basis, andere Zählweise) — hier
      // nur eine Zeile als Wegweiser, damit die breitere Quelle nicht übersehen wird.
      const bLine = (b && b.enabled && b.global && b.global.trend)
        ? `<div class="hint" style="margin-bottom:12px"><svg class="i"><use href="#i-thermo"/></svg> Preisbarometer (alle Hotels deiner `
          + `gespeicherten Suchen): ${marketTrendBadge(b.global.trend)} — Details über den `
          + `Knopf unten.</div>`
        : '';
      $('#trend-body').innerHTML = bLine +
        `<div class="trend-global"><b>Gesamt:</b> ${marketTrendBadge(d.global.trend)}${marketIndexLine(d.global.index)}</div>` +
        (rows ? `<table class="hist"><tr><th>Destination</th><th>Trend (14 Tage) / Index (gesamt)</th><th>Datenpunkte</th><th class="ai-feature">KI</th><th></th></tr>${rows}</table>`
              : '<div class="cmp-load">Noch keine Destination mit genug Daten für eine eigene Aufschlüsselung.</div>');
    }

    // ── Preisbarometer (eigenes Fenster) ───────────────────────────────────────────
    function openBasket(){
      $('#basket-bg').classList.add('show');
      $('#basket-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      loadBasket();
    }
    function closeBasket(){ $('#basket-bg').classList.remove('show'); stopBasketPoll(); }
    $('#basket-bg').addEventListener('click', e=>{ if(e.target.id==='basket-bg') closeBasket(); });
    async function loadBasket(){
      let b; try { b = await fetch(api('/api/market-basket')).then(r=>r.json()); }
      catch(e){ $('#basket-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Laden fehlgeschlagen</div>'; return; }
      renderBasket(b);
    }
    // ── Buchungszeitpunkt: Ampel + Booking-Kurve ───────────────────────────────────
    // Zwei verschiedene Fragen, deshalb zwei getrennte Anzeigen: der Trend oben sagt
    // „was passiert gerade", die Ampel „ist jetzt ein guter Moment zu buchen".
    const AMPEL_ICON = {green:'<span class="ampel g"></span>', yellow:'<span class="ampel y"></span>', red:'<span class="ampel r"></span>'};
    const AMPEL_TEXT = {green:'guter Zeitpunkt', yellow:'neutral', red:'eher warten'};
    function pctStr(v, digits){
      if(v===null || v===undefined) return '–';
      const s = v>0 ? '+' : (v<0 ? '−' : '');
      return s + Math.abs(v).toLocaleString('de-DE',{maximumFractionDigits:digits===undefined?1:digits}) + ' %';
    }
    function ampelBadge(s){
      if(!s) return '';
      if(s.closed) return '<span class="hint">–</span>';
      if(!s.ampel) return `<span class="hint">${esc(s.note||'sammelt noch Daten')}</span>`;
      const c = s.components || {};
      const bits = [];
      if(c.trend) bits.push(`Trend 14 T: ${pctStr(c.trend.pct)}`);
      if(c.position) bits.push(`Position: Perzentil ${c.position.rank} von ${c.position.n} Tagen`);
      if(c.expected) bits.push(`bis Abreise erwartet: ${pctStr(c.expected.pct)} (Kurve deckt ${Math.round(c.expected.coverage*100)} % der Resttage)`);
      const title = `Score ${s.score>0?'+':''}${s.score} · ` + (bits.join(' · ') || 'keine Komponenten')
        + (s.note ? ` · ${s.note}` : '');
      return `<span class="trend ${s.ampel==='green'?'down':(s.ampel==='red'?'up':'flat')}" title="${esc(title)}">`
        + `${AMPEL_ICON[s.ampel]} ${AMPEL_TEXT[s.ampel]}</span>`
        + (s.days_to_dep!==null && s.days_to_dep!==undefined
            ? ` <span class="hint" style="white-space:nowrap">noch ${s.days_to_dep} T</span>` : '');
    }
    function bookingCurveTable(bk){
      if(!bk || !bk.enabled) return '';
      const curve = bk.curve || [];
      const ready = curve.filter(x=>x.rate!==null && x.rate!==undefined).length;
      if(!ready){
        return `<h3 style="margin:16px 0 4px;font-size:15px">Booking-Kurve</h3>`
          + `<div class="hint">Sammelt noch. Die Kurve entsteht aus den Tagesbewegungen aller `
          + `Messreihen, sortiert nach Vorlaufzeit — je Fenster braucht sie mindestens `
          + `8 Messpunkte aus 2 Messreihen.</div>`;
      }
      const rows = curve.map(x=>{
        if(x.rate===null || x.rate===undefined)
          return `<tr style="opacity:.55"><td>${esc(x.label)}</td>`
            + `<td colspan="2" class="hint">noch keine Daten</td><td>${x.n} <span class="hint">/ ${x.n_series}</span></td></tr>`;
        const cls = x.pct>0 ? 'up' : (x.pct<0 ? 'down' : 'flat');
        return `<tr><td>${esc(x.label)}</td>`
          + `<td><span class="trend ${cls}">${pctStr(x.pct)}</span>${x.thin?' <span class="hint" title="Stammt aus nur einer Messreihe — noch keine belastbare Marktaussage"><svg class="i"><use href="#i-warn"/></svg> dünn</span>':''}</td>`
          + `<td>${pctStr(x.rate, 3)}</td><td>${x.n} <span class="hint">/ ${x.n_series}</span></td></tr>`;
      }).join('');
      return `<h3 style="margin:16px 0 4px;font-size:15px">Booking-Kurve <span class="hint" style="font-weight:400">(${ready} von ${curve.length} Fenstern)</span></h3>`
        + `<div class="hint" style="margin-bottom:6px">Wie sich Preise typischerweise über die Vorlaufzeit `
        + `bewegen — alle Tagesbewegungen aller Messreihen nach „Tage bis Abreise" sortiert statt nach Kalendertag. `
        + `Prozentwerte sind dimensionslos, deshalb dürfen verschiedene Ziele zusammen in einen Topf.</div>`
        + `<table class="hist"><tr><th>Vorlauf</th><th>über das Fenster</th><th>pro Tag</th><th>Punkte / Messreihen</th></tr>${rows}</table>`;
    }
    // ── Tiefpunkte ────────────────────────────────────────────────────────────────
    // Die Booking-Kurve schaut nach vorn („wie bewegt sich der Markt üblicherweise"),
    // die Tiefpunkte schauen zurück („wann war es tatsächlich am günstigsten"). Nur
    // die zweite Zahl stammt aus echten Ausgängen — deshalb steht sie getrennt da und
    // fließt bewusst NICHT in den Ampel-Score ein, sonst zählte dieselbe Information
    // doppelt.
    function troughCell(t){
      if(!t) return '<span class="hint">–</span>';
      if(t.trough_dte===null || t.trough_dte===undefined)
        return '<span class="hint">Vorlauf unbekannt</span>';
      const warn = t.edge_start
        ? 'Tiefpunkt liegt am ersten Beobachtungstag — der echte Tiefpunkt kann davor gelegen haben'
        : (t.censored ? 'Beobachtung endet weit vor der Abreise — der Tiefpunkt kann noch kommen' : '');
      const title = `Günstigster Stand am ${fmtD(t.trough_day)} bei Index ${t.trough_index}`
        + (t.trough_p50 ? `, Median-Preis damals ${Math.round(t.trough_p50).toLocaleString('de-DE')} €` : '')
        + ` · zuletzt ${fmtD(t.last_day)} bei Index ${t.end_index}`
        + ` · ${t.n_days} Beobachtungstage` + (warn ? ` · ${warn}` : '');
      return `<span title="${esc(title)}" style="white-space:nowrap">${t.trough_dte} T`
        + (warn ? ' <span class="hint">≈</span>' : '') + '</span>'
        + (t.gain_pct===null || t.gain_pct===undefined ? ''
            : ` <span class="hint" style="white-space:nowrap">(${pctStr(t.gain_pct)})</span>`);
    }
    let _troughData = null, _troughOpen = false;
    function troughSection(b){
      const s = b.troughs || {};
      const head = `<h3 style="margin:16px 0 4px;font-size:15px">Tiefpunkte</h3>`
        + `<div class="hint" style="margin-bottom:6px">Rückblick statt Prognose: wann war eine `
        + `abgeschlossene Messreihe tatsächlich am günstigsten. Zeilen, deren Tiefpunkt am `
        + `Rand der Beobachtung liegt, bleiben stehen, zählen aber nicht mit — sonst zeigte `
        + `die Statistik den Beginn der Messung statt den Tiefpunkt. Diese Auswertung `
        + `überlebt das Löschen einer Messreihe.</div>`;
      if(!s.ready){
        return head + `<div class="hint">Noch ${Math.max(0,(s.need||5)-(s.n||0))} auswertbare `
          + `Messreihen bis zur ersten Aussage (${s.n||0} von ${s.need||5}). Auswertbar ist eine `
          + `Reihe, die bis nah an die Abreise beobachtet wurde.</div>`
          + troughArchive();
      }
      return head
        + `<div class="trend-global">Am günstigsten war es im Median <b>${s.median_dte} Tage vor Abreise</b>`
        + ` <span class="hint">(mittlere Hälfte: ${s.p25_dte}–${s.p75_dte} Tage, Spanne ${s.min_dte}–${s.max_dte}, `
        + `${s.n} Messreihen)</span></div>`
        + (s.median_gain===null || s.median_gain===undefined ? ''
            : `<div class="hint" style="margin-top:4px">Wer den Tiefpunkt verpasste, zahlte bis zum `
              + `Ende der Beobachtung im Median ${pctStr(s.median_gain)}.</div>`)
        + troughArchive();
    }
    function troughArchive(){
      if(!_troughOpen)
        return `<div style="margin-top:6px"><span class="cal-month-link" onclick="toggleTroughs()">`
          + `Alle aufgezeichneten Tiefpunkte anzeigen ▾</span></div>`;
      const d = _troughData;
      if(!d) return '<div class="hint" style="margin-top:6px">Lade…</div>';
      // Warum eine Zeile nicht zählt, im Klartext statt als Symbol — beim Start sind
      // zwangsläufig ALLE Zeilen angeschnitten (der erste Messtag ist bei fallenden
      // Preisen automatisch das Minimum), und ohne Erklärung sähe die leere Statistik
      // daneben nach einem Fehler aus.
      const MARK = {
        edge: ['Tiefpunkt am ersten Messtag',
               'Der bisher günstigste Stand ist zugleich der Beginn der Aufzeichnung — ob es davor '
               + 'günstiger war, ist unbekannt. Sobald die Preise einmal drehen, zählt die Reihe mit.'],
        open: ['Beobachtung endet zu früh',
               'Zwischen letztem Messtag und Abreise liegen noch mehr als '
               + (d.max_last_dte||21) + ' Tage — der Tiefpunkt kann noch kommen. Laufende Messreihen '
               + 'stehen immer hier.'],
      };
      const rows = (d.rows||[]).map(r=>{
        const mk = r.usable ? null : MARK[r.edge_start ? 'edge' : 'open'];
        return `<tr${r.usable?'':' style="opacity:.6"'}><td>${esc(r.basket)}`
          + `<div class="hint">${fmtD(r.first_day)} – ${fmtD(r.last_day)} · ${r.n_days} Tage</div></td>`
          + `<td>${troughCell(r)}</td>`
          + `<td>${r.trough_p50 ? Math.round(r.trough_p50).toLocaleString('de-DE')+' €' : '<span class="hint">–</span>'}</td>`
          + `<td class="hint">${mk ? `<span title="${esc(mk[1])}">${esc(mk[0])}</span>` : ''}</td></tr>`;
      }).join('');
      const open = (d.rows||[]).filter(r=>!r.usable).length;
      return `<div style="margin-top:6px"><span class="cal-month-link" onclick="toggleTroughs()">Tiefpunkte ausblenden ▴</span></div>`
        + (rows ? `<table class="hist"><tr><th>Messreihe</th><th>Tiefpunkt (danach)</th><th>Preis dort</th><th>zählt nicht, weil…</th></tr>${rows}</table>`
                  + (open ? `<div class="hint" style="margin-top:6px">${open} von ${d.rows.length} `
                      + `Reihen zählen noch nicht in die Statistik — das ist am Anfang normal.</div>` : '')
                : '<div class="hint">Noch keine aufgezeichneten Tiefpunkte.</div>');
    }
    async function toggleTroughs(){
      _troughOpen = !_troughOpen;
      if(_troughOpen && !_troughData){
        try { _troughData = await fetch(api('/api/booking-troughs')).then(r=>r.json()); }
        catch(e){ _troughData = {rows:[]}; }
      }
      loadBasket();
    }
    let _basketClosedOpen = false;     // überlebt das Neuzeichnen während eines Laufs
    function renderBasket(b){
      if(!b || !b.enabled){
        $('#basket-body').innerHTML = '<div class="cmp-load">Das Preisbarometer ist in den Add-on-Einstellungen abgeschaltet.</div>';
        return;
      }
      const bk = b.booking || {enabled:false};
      // Abgeschlossene Messreihen (Reisezeitraum vorbei, Suche gelöscht oder
      // umbenannt) bleiben stehen — ihr Index und ihr Beitrag zur Booking-Kurve sind
      // weiter wertvoll. Ohne Kennzeichnung sähen sie aber wie eine kaputte aktive
      // Reihe aus: leerer Zeitraum, „keine Daten" beim Trend, und niemand wüsste warum.
      const row = r=>{
        const when = r.closed
          ? `<div class="hint"><svg class="i"><use href="#i-archive"/></svg> abgeschlossen${r.last_day?` · zuletzt ${fmtD(r.last_day)}`:''}</div>`
          : `<div class="hint">${esc(r.period||'')}</div>`;
        return `<tr${r.closed?' style="opacity:.7"':''}><td title="${esc(r.region)}">${esc(r.label||r.region)}${when}</td>`
        + `<td>${marketTrendBadge(r.trend)}${marketIndexLine(r.index)}</td>`
        + (bk.enabled && !r.closed ? `<td>${ampelBadge(r.signal)}</td>` : '')
        + `<td>${troughCell(r.trough)}</td>`
        + `<td>${(r.trend||{}).hotels||''}</td>`
        + `<td><button class="btn sec" onclick="resetBasketRegion(${esc(JSON.stringify(r.region))})" title="${r.closed
            ? 'Diese abgeschlossene Messreihe endgültig entfernen'
            : 'Barometer-Daten dieser Suche löschen und neu beginnen'}"><svg class="i"><use href="#i-trash"/></svg></button></td></tr>`;
      };
      const table = (list, ampel) =>
        `<table class="hist"><tr><th>Messreihe / Reisezeitraum</th><th>Trend (14 Tage) / Index (gesamt)</th>`
        + (ampel ? '<th>Buchen?</th>' : '')
        + `<th title="Vorlauf beim bisher günstigsten Stand, in Klammern die Bewegung seither">Tiefpunkt</th>`
        + `<th>Hotels</th><th></th></tr>${list.map(row).join('')}</table>`;
      const active = (b.by_region||[]).filter(r=>!r.closed), closed = (b.by_region||[]).filter(r=>r.closed);
      // Messreihen ohne zwei vergleichbare Tage stehen nicht in der Tabelle — ohne
      // diese Liste sähe es so aus, als würden sie gar nicht erfasst.
      const waiting = (b.baskets||[]).filter(x => !(b.by_region||[]).some(r=>r.region===x.key));
      const waitRows = waiting.map(x=>
        `<li title="${esc(x.key)}">${esc(x.label||x.key)}${x.period ? ` <span class="hint">(${esc(x.period)})</span>` : ''}</li>`).join('');
      $('#basket-body').innerHTML =
        `<div class="trend-global"><b>Gesamt:</b> ${marketTrendBadge(b.global.trend)}${marketIndexLine(b.global.index)}</div>`
        + (active.length ? table(active, bk.enabled)
                : '<div class="cmp-load">Noch keine laufende Messreihe mit zwei vergleichbaren Barometer-Tagen.</div>')
        + (closed.length ? `<details class="cal-moves" style="margin-top:10px" ${_basketClosedOpen?'open':''} ontoggle="_basketClosedOpen=this.open">`
            + `<summary class="hint"><b>Abgeschlossene Messreihen</b> (${closed.length})</summary>${table(closed, false)}</details>` : '')
        + bookingCurveTable(bk)
        + troughSection(b)
        + (waitRows ? `<h3 style="margin:16px 0 4px;font-size:15px">Sammelt noch</h3>`
            + `<ul style="margin:0;padding-left:18px;font-size:14px">${waitRows}</ul>` : '')
        + (b.last_day
            ? `<div class="hint" style="margin-top:10px">Letzter Lauf: ${esc(b.last_day)}`
              + (b.running ? ' · <b>läuft gerade…</b>' : '') + '</div>'
            : '<div class="hint" style="margin-top:10px">Noch kein Lauf — passiert automatisch 1×/Tag, oder unten sofort anstoßen.</div>');
      // Läuft gerade ein (z. B. der automatische) Lauf, gleich den Balken zeigen —
      // sonst wirkt das Fenster stehengeblieben.
      if(b.running){ renderBasketProgress(b.progress); startBasketPoll(); }
    }
    // ── Saison-Dashboard ──────────────────────────────────────────────────────────
    // Günstigster/teuerster Reisemonat aus den ohnehin gesammelten Preiskalendern.
    // Farben: --viz-1 = günstig, --viz-2 = teuer.
    let _season = null, _seasonHotel = null, _seasonSeries = 0, _seasonRegion = '';
    function openSeason(){
      $('#season-bg').classList.add('show');
      $('#season-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      loadSeason();
    }
    function closeSeason(){ $('#season-bg').classList.remove('show'); }
    $('#season-bg').addEventListener('click', e=>{ if(e.target.id==='season-bg') closeSeason(); });
    // Ein Zuhörer für alle Diagramme: die Zone unter dem Zeiger (bzw. Finger) trägt
    // ihren Text selbst, angezeigt wird er in der Zeile über dem Diagramm.
    ['mouseover','click'].forEach(ev=>$('#season-bg').addEventListener(ev, e=>{
      const b = e.target.closest('.cc-band[data-tip]'); if(!b) return;
      b.closest('.sea-fig').querySelector('.clim-tip').textContent = b.dataset.tip;
    }));
    async function loadSeason(){
      try {
        const [r] = await Promise.all([fetch(api('/api/season-dashboard')), renderFavs()]);
        if(!r.ok) throw new Error(r.status);
        _season = await r.json();
      } catch(e){ $('#season-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Laden fehlgeschlagen</div>'; return; }
      renderSeason();
    }
    const seaEur = v => Math.round(v).toLocaleString('de-DE') + ' €';
    const seaMonth = ym => MONTHS_DE[+ym.slice(5)-1] + ' ' + ym.slice(0,4);
    function seaFig(svg, hint){
      return `<div class="sea-fig"><div class="clim-tip">${esc(hint)}</div><div class="sea-scroll">${svg}</div></div>`;
    }
    function renderSeason(){
      const d = _season, box = $('#season-body');
      if(!d.hotels.length){
        box.innerHTML = '<div class="cmp-load">Noch keine Preiskalender vorhanden. Öffne bei einem Angebot den Knopf „Kalender“, danach sammelt TUIWatch von selbst weiter.</div>'
          + seasonSeriesHtml();
        drawSeasonSeries();
        return;
      }
      // Reihenfolge: Region zuerst (setzt sie ggf. zurück), dann Diagramm, Hotel, Tabelle
      const regionSel = seasonRegionSelect(d.hotels), hotelOpts = seasonHotelOpts();
      const o = (_seasonRegion && (d.overall_by_region||{})[_seasonRegion]) || d.overall, c = o.cheapest, p = o.priciest;
      const tile = (v,l) => `<div class="tstat"><div class="v">${v}</div><div class="l">${l}</div></div>`;
      const tiles = c ? `<div class="trips-stats">`
        + tile(MONTHS_DE[c.cal-1], `Günstigster Monat · ${pctStr(c.pct)} zum Jahresmittel`)
        + tile(MONTHS_DE[p.cal-1], `Teuerster Monat · ${pctStr(p.pct)} zum Jahresmittel`)
        + tile(o.hotels, o.hotels===1 ? 'Hotel ausgewertet' : 'Hotels ausgewertet') + `</div>`
        : `<div class="hint">Für den Vergleich über alle Hotels braucht es mindestens ein Hotel mit Preisen aus ${d.min_months} verschiedenen Monaten.</div>`;
      box.innerHTML = tiles
        + (c ? seaFig(seasonProfileChart(o.profile), 'Abstand zum Jahresmittel, gemittelt über '
            + (_seasonRegion ? `die Hotels in ${_seasonRegion}` : 'alle Hotels')) : '')
        + `<div class="sea-sec"><h3>Hotels im Vergleich</h3>`
        + `<div class="hint">Abstand jedes Monats zum Jahresmittel des Hotels in Prozent. Blau ist günstiger, orange teurer. Ein Klick auf den Namen zeigt das Hotel unten im Detail.</div>`
        + regionSel
        + `<div class="sea-scroll" id="season-heat">${seasonHeat(d.hotels)}</div></div>`
        + `<div class="sea-sec"><h3>Ein Hotel im Detail</h3>`
        + `<select id="season-hotel" aria-label="Hotel" onchange="pickSeasonHotel(+this.value)">`
        + hotelOpts
        + `</select><div id="season-detail"></div></div>`
        + seasonSeriesHtml();
      drawSeasonHotel();
      drawSeasonSeries();
    }
    function seasonName(h){
      return h.name + (h.nights ? `, ${h.nights} Nächte` : '') + (h.room ? `, ${h.room}` : '')
        + (h.archived ? ' (archiviert)' : '');
    }
    function pickSeasonHotel(id, scroll){
      _seasonHotel = id;
      $('#season-hotel').value = id;
      document.querySelectorAll('.sea-heat tr[data-id]').forEach(tr=>tr.classList.toggle('sel', +tr.dataset.id===id));
      drawSeasonHotel();
      if(scroll) $('#season-hotel').scrollIntoView({block:'start', behavior:'smooth'});
    }
    // Balken über/unter der Nulllinie: zwölf Kalendermonate, Abstand zum Jahresmittel.
    function seasonProfileChart(prof){
      const W=680, H=190, L=44, R=10, T=18, B=22, by = new Map(prof.map(x=>[x.cal,x]));
      const max = Math.max(5, ...prof.map(x=>Math.abs(x.pct)));
      const mid = T+(H-T-B)/2, sc = (H-T-B)/2/max, step = (W-L-R)/12, bw = Math.min(24, step-6);
      let g = [max,0,-max].map(v=>{ const y = mid-v*sc;
        return `<line class="cc-grid" x1="${L}" y1="${y}" x2="${W-R}" y2="${y}"/><text class="cc-axis" x="${L-6}" y="${y+3}" text-anchor="end">${pctStr(v,0)}</text>`; }).join('');
      for(let m=1; m<=12; m++){
        const x = L+step*(m-.5), p = by.get(m);
        g += `<text class="cc-axis" x="${x}" y="${H-5}" text-anchor="middle">${MONTHS_DE[m-1].slice(0,3)}</text>`;
        if(p){
          const h = Math.max(1, Math.abs(p.pct)*sc);
          g += `<rect x="${x-bw/2}" y="${p.pct>0?mid-h:mid}" width="${bw}" height="${h}" rx="3" fill="var(--viz-${p.pct>0?2:1})"/>`;
        }
        const tip = `${MONTHS_DE[m-1]}: ` + (p ? `${pctStr(p.pct)} zum Jahresmittel (${p.hotels} ${p.hotels===1?'Hotel':'Hotels'})` : 'noch keine Daten');
        g += `<rect class="cc-band" data-tip="${esc(tip)}" x="${x-step/2}" y="${T-8}" width="${step}" height="${H-T-B+16}"/>`;
      }
      return `<svg class="climchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Preisabstand je Kalendermonat zum Jahresmittel">${g}</svg>`;
    }
    // „Malediven: Nord Male Atoll" zählt zu „Malediven", sonst zerfiele die Auswahl
    // in lauter Einzelhotels.
    const seaRegion = h => (h.region||'').split(':')[0].trim() || 'Ohne Region';
    function seasonRegionSelect(hotels){
      const n = new Map();
      hotels.forEach(h=>n.set(seaRegion(h), (n.get(seaRegion(h))||0)+1));
      if(!n.has(_seasonRegion)) _seasonRegion = '';
      if(n.size < 2) return '';
      return `<select aria-label="Region" onchange="pickSeasonRegion(this.value)"><option value="">Alle Regionen (${hotels.length})</option>`
        + [...n].sort((a,b)=>a[0].localeCompare(b[0],'de')).map(([r,c])=>
            `<option value="${esc(r)}"${r===_seasonRegion?' selected':''}>${esc(r)} (${c})</option>`).join('')
        + '</select>';
    }
    const seaInRegion = h => !_seasonRegion || seaRegion(h)===_seasonRegion;
    // Detail-Auswahl folgt der Region aus „Hotels im Vergleich"; liegt das gewählte
    // Hotel nicht darin, rückt das erste der Region nach. Muss nach
    // seasonRegionSelect() laufen, das eine verschwundene Region zurücksetzt.
    function seasonHotelOpts(){
      const hs = _season.hotels.filter(seaInRegion);
      if(!hs.some(h=>h.id===_seasonHotel)) _seasonHotel = hs[0].id;
      return hs.map(h=>`<option value="${h.id}"${h.id===_seasonHotel?' selected':''}>${esc(seasonName(h))}</option>`).join('');
    }
    // Kacheln und Diagramm oben hängen an der Region: deshalb alles neu zeichnen.
    function pickSeasonRegion(region){
      _seasonRegion = region;
      renderSeason();
    }
    function seasonHeat(all){
      const hotels = all.filter(seaInRegion);
      const head = '<tr><th>Hotel</th>' + MONTHS_DE.map(m=>`<th>${m.slice(0,3)}</th>`).join('') + '</tr>';
      return `<table class="sea-heat">${head}` + hotels.map(h=>{
        const by = new Map(h.profile.map(x=>[x.cal,x]));
        let tds = '';
        for(let m=1; m<=12; m++){
          const p = by.get(m);
          if(!p){ tds += '<td class="hint">–</td>'; continue; }
          const a = Math.round(Math.min(Math.abs(p.pct),30)/30*55);
          const tip = `${MONTHS_DE[m-1]}: Ø ${seaEur(p.avg)} aus ${p.years} ${p.years===1?'Reisejahr':'Reisejahren'}`;
          tds += `<td title="${esc(tip)}" style="background:color-mix(in srgb, var(--viz-${p.pct>0?2:1}) ${a}%, transparent)">${p.pct>0?'+':(p.pct<0?'−':'')}${Math.abs(Math.round(p.pct))}</td>`;
        }
        return `<tr data-id="${h.id}"${h.id===_seasonHotel?' class="sel"':''}><td title="${esc(seasonName(h))}"><a href="#" class="cal-jump" onclick="pickSeasonHotel(${h.id}, true); return false">${esc(h.name)}</a>${h.archived?' <span class="hint">Archiv</span>':''}</td>${tds}</tr>`;
      }).join('') + '</table>';
    }
    // Ø-Preis je Reisemonat. Balken beginnen bei 0 €, sonst übertriebe die Fläche den
    // Unterschied. Beschriftet sind nur günstigster und teuerster buchbarer Monat.
    function seasonBars(h){
      const ms = h.months, W=680, H=220, L=52, R=10, T=22, B=34;
      const max = Math.max(...ms.map(m=>m.avg)), step = (W-L-R)/ms.length, bw = Math.max(2, Math.min(24, step-4));
      const y = v => H-B-(v/max)*(H-T-B), every = Math.ceil(ms.length/20);
      let g = [0,.5,1].map(k=>`<line class="cc-grid" x1="${L}" y1="${y(max*k)}" x2="${W-R}" y2="${y(max*k)}"/><text class="cc-axis" x="${L-6}" y="${y(max*k)+3}" text-anchor="end">${seaEur(max*k)}</text>`).join('');
      ms.forEach((m,i)=>{
        const x = L+step*(i+.5), mark = m.month===h.cheapest ? 1 : (m.month===h.priciest ? 2 : 0);
        g += `<rect x="${x-bw/2}" y="${y(m.avg)}" width="${bw}" height="${H-B-y(m.avg)}" rx="3" `
          + (mark ? `fill="var(--viz-${mark})"` : `fill="var(--muted)" opacity="${m.past?.22:.5}"`) + '/>';
        if(mark) g += `<text class="sea-val" x="${Math.min(W-R-22, Math.max(L+22, x))}" y="${y(m.avg)-5}" text-anchor="middle">${seaEur(m.avg)}</text>`;
        if(i%every===0) g += `<text class="cc-axis" x="${x}" y="${H-B+13}" text-anchor="middle">${MONTHS_DE[+m.month.slice(5)-1].slice(0,3)}</text>`;
        if(i===0 || m.month.endsWith('-01')) g += `<text class="cc-axis" x="${x}" y="${H-5}" text-anchor="middle">${m.month.slice(0,4)}</text>`;
        const tip = `${seaMonth(m.month)}: Ø ${seaEur(m.avg)}, von ${seaEur(m.min)} bis ${seaEur(m.max)} (${m.dates} ${m.dates===1?'Termin':'Termine'}${m.past?', abgereist':''})`;
        g += `<rect class="cc-band" data-tip="${esc(tip)}" x="${x-step/2}" y="${T-8}" width="${step}" height="${H-T-B+8}"/>`;
      });
      return `<svg class="climchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Durchschnittspreis je Reisemonat">${g}</svg>`;
    }
    // Linien über eine Zahlenachse. series: [{name, color, pts:[{x,y}]}], xTicks: [{x,label}].
    function seasonLines(series, xTicks, fmtX, fmtY){
      const W=680, H=200, L=52, R=14, T=12, B=24, all = series.flatMap(s=>s.pts);
      let lo = Math.min(...all.map(p=>p.y)), hi = Math.max(...all.map(p=>p.y));
      const pad = Math.max((hi-lo)*.1, Math.abs(hi)*.01, .5); lo -= pad; hi += pad;
      const x0 = Math.min(...all.map(p=>p.x)), x1 = Math.max(...all.map(p=>p.x));
      const px = v => L+(x1>x0 ? (v-x0)/(x1-x0) : .5)*(W-L-R), py = v => H-B-(v-lo)/(hi-lo)*(H-T-B);
      let g = [0,.5,1].map(k=>{ const v = lo+(hi-lo)*k;
        return `<line class="cc-grid" x1="${L}" y1="${py(v)}" x2="${W-R}" y2="${py(v)}"/><text class="cc-axis" x="${L-6}" y="${py(v)+3}" text-anchor="end">${fmtY(v)}</text>`; }).join('');
      g += xTicks.filter(t=>t.x>=x0 && t.x<=x1).map(t=>{ const x = px(t.x);
        return `<text class="cc-axis" x="${x}" y="${H-6}" text-anchor="${x<L+30?'start':(x>W-R-30?'end':'middle')}">${esc(t.label)}</text>`; }).join('');
      series.forEach(s=>{
        g += `<polyline class="cc-line" stroke="${s.color}" points="${s.pts.map(p=>px(p.x).toFixed(1)+','+py(p.y).toFixed(1)).join(' ')}"/>`;
        const e = s.pts[s.pts.length-1];
        g += `<circle class="cc-dot" cx="${px(e.x)}" cy="${py(e.y)}" r="4" fill="${s.color}"/>`;
      });
      const N = 60, bw = (W-L-R)/N, span = (x1-x0)/N;
      for(let i=0; i<N; i++){
        const v = x0+span*(i+.5);
        const hits = series.map(s=>{
          const p = s.pts.reduce((a,b)=>Math.abs(b.x-v)<Math.abs(a.x-v)?b:a);
          return Math.abs(p.x-v) <= Math.max(span, 4) ? {s,p} : null;
        }).filter(Boolean);
        if(!hits.length) continue;
        const tip = `${fmtX(hits[0].p.x)}: ` + hits.map(({s,p})=>(s.name ? s.name+' ' : '')+fmtY(p.y)).join(' · ');
        g += `<rect class="cc-band" data-tip="${esc(tip)}" x="${L+bw*i}" y="${T-6}" width="${bw}" height="${H-T-B+6}"/>`;
      }
      return `<svg class="climchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Preisverlauf">${g}</svg>`;
    }
    async function drawSeasonHotel(){
      const h = _season.hotels.find(x=>x.id===_seasonHotel), box = $('#season-detail');
      if(!h || !box) return;
      const find = ym => h.months.find(m=>m.month===ym), c = find(h.cheapest), p = find(h.priciest);
      const summary = c ? `<div class="trips-stats">`
        + `<div class="tstat"><div class="v">${esc(seaMonth(c.month))}</div><div class="l">Günstigster buchbarer Monat · Ø ${seaEur(c.avg)}</div></div>`
        + `<div class="tstat"><div class="v">${esc(seaMonth(p.month))}</div><div class="l">Teuerster buchbarer Monat · Ø ${seaEur(p.avg)}</div></div>`
        + `<div class="tstat"><div class="v">${seaEur(p.avg-c.avg)}</div><div class="l">Unterschied</div></div></div>`
        : `<div class="hint">Noch nicht genug buchbare Monate mit mindestens ${_season.min_dates} Terminen.</div>`;
      const rows = h.months.map(m=>`<tr><td>${esc(seaMonth(m.month))}${m.past?' <span class="hint">abgereist</span>':''}</td><td>${seaEur(m.avg)}</td><td>${seaEur(m.min)} bis ${seaEur(m.max)}</td><td>${m.dates}</td></tr>`).join('');
      box.innerHTML = summary
        + seaFig(seasonBars(h), 'Durchschnittspreis je Reisemonat, blasse Balken sind bereits abgereist')
        + `<details><summary class="hint">Als Tabelle</summary><table class="hist"><tr><th>Reisemonat</th><th>Ø-Preis</th><th>Spanne</th><th>Termine</th></tr>${rows}</table></details>`
        + `<div id="season-index" style="margin-top:14px"></div>`;
      let pts = [];
      try { pts = (await fetch(api(`/api/season-dashboard/${h.id}/index`)).then(r=>r.json())).points || []; } catch(e){}
      const ix = $('#season-index');
      if(_seasonHotel!==h.id || !ix) return;      // inzwischen anderes Hotel gewählt
      if(pts.length < 2){ ix.innerHTML = '<div class="hint">Die Preisentwicklung erscheint, sobald der Kalender an zwei Tagen Preise verglichen hat.</div>'; return; }
      const t = iso => Date.parse(iso)/864e5, de = v => new Date(v*864e5).toLocaleDateString('de-DE');
      const data = pts.map(q=>({x:t(q.day), y:q.index})), a = data[0].x, b = data[data.length-1].x;
      ix.innerHTML = seaFig(seasonLines([{name:'Index', color:'var(--viz-1)', pts:data}],
        [a,(a+b)/2,b].map(v=>({x:v, label:de(v)})), de, v=>v.toLocaleString('de-DE',{maximumFractionDigits:1})),
        'Preisentwicklung des ganzen Kalenders seit Beobachtungsbeginn (Start = 100)');
    }
    // Messreihen: gleiche Suche, verschiedene Reisejahre, übereinandergelegt nach Vorlauf.
    function seasonSeriesHtml(){
      const s = _season.series || [];
      const add = `<button class="btn sec" onclick="newSeries()" title="Neue Suche anlegen — gespeichert wird sie täglich gemessen"><svg class="i"><use href="#i-search"/></svg> Neue Messreihe</button>`;
      if(!s.length) return `<div class="sea-sec"><h3>Messreihen im Jahresvergleich</h3><div class="hint" style="margin-bottom:6px">Noch keine Messreihe. Eine gespeicherte Suche wird ab dem nächsten Lauf täglich gemessen.</div>${add}</div>`;
      if(_seasonSeries >= s.length) _seasonSeries = 0;
      return `<div class="sea-sec"><h3>Messreihen im Jahresvergleich</h3>`
        + `<div class="hint">Mittlerer Preis aller Hotels einer gespeicherten Suche, je näher die Abreise rückt. Jedes Reisejahr ist eine Linie. Nach Ablauf läuft die Suche automatisch für das nächste Jahr weiter.</div>`
        + `<select id="season-series" aria-label="Messreihe" onchange="_seasonSeries=+this.value; drawSeasonSeries()">`
        + s.map((x,i)=>`<option value="${i}"${i===_seasonSeries?' selected':''}>${esc(x.name)}${x.seasons.length>1?` (${x.seasons.length} Reisejahre)`:''}</option>`).join('')
        + `</select> <button class="btn sec" id="season-edit" onclick="editSeries()"><svg class="i"><use href="#i-pencil"/></svg> Bearbeiten</button> ${add}`
        + `<div id="season-lines"></div></div>`;
    }
    // Bearbeiten lassen sich nur Messreihen aus gespeicherten Suchen; ihr Name ist der
    // der Suche. Reihen aus getrackten Angeboten legt TUIWatch selbst an.
    const seriesFav = () => srchFavs.find(f=>f.name===((_season.series||[])[_seasonSeries]||{}).name);
    // Auch das Markttrend-Fenster schließen: von dort geöffnet, läge es über der Suche.
    function leaveSeason(){ closeSeason(); closeMarketTrend(); }
    function newSeries(){ leaveSeason(); resetSearch(); openSearch(); }
    async function editSeries(){
      const fav = seriesFav(); if(!fav) return;
      leaveSeason();
      await openSearch();
      $('#srch-favsel').value = fav.id;
      loadFav();
    }
    // Misst die Suche nach dem Ändern etwas anderes? Nur Felder, die der tägliche Lauf
    // auswertet (watch._search_from_fav_payload).
    function seriesChanged(a, b){
      const list = v => (v||[]).map(String).sort().join(',');
      const key = p => JSON.stringify([+(p.dest||{}).giata, p.vom||'', p.bis||'', p.exact?'exact':+(p.dur||7),
        +(p.trav||2), p.airport||'', p.tui!==false, !!p.direct, !!p.adults_only, list(p.boards),
        list(p.airlines), list(p.location), list(p.brands), +(p.stars||0), +(p.rec||0)]);
      return key(a) !== key(b);
    }
    async function askSeriesReset(name){
      let b;
      try { b = await fetch(api('/api/market-basket')).then(r=>r.json()); } catch(e){ return; }
      const key = (b.baskets||[]).map(x=>x.key).find(k=>k===name || k.startsWith(name+' · Saison '));
      const measured = (b.by_region||[]).some(r=>r.region===key) || (b.pending||[]).includes(key);
      if(b.enabled && key && measured)
        resetBasketRegion(key, 'Die Suche ist gespeichert und misst jetzt etwas anderes. Alte und neue Preise '
          + 'vermischen sich, wenn die Messreihe nicht neu beginnt.\n\n');
    }
    function drawSeasonSeries(){
      const s = (_season.series||[])[_seasonSeries], box = $('#season-lines');
      if(!s || !box) return;
      const ed = $('#season-edit');
      ed.disabled = !seriesFav();
      ed.title = ed.disabled ? 'Keine gespeicherte Suche dazu: Die Reihe stammt aus einem getrackten Angebot, oder die Suche wurde gelöscht'
        : 'Gespeicherte Suche dieser Messreihe öffnen';
      // Höchstens drei Linien (neueste Jahre); die Farbe hängt am Jahr, nicht an der
      // Position — sonst färbte sich 2027 um, sobald 2028 dazukommt.
      const shown = s.seasons.slice(-3).map(x=>({name:String(x.year), color:`var(--viz-${x.year%3+1})`,
        pts:x.points.map(p=>({x:-p.dte, y:p.price})).sort((a,b)=>a.x-b.x)}));
      const ticks = [360,270,180,120,90,60,30,0].map(d=>({x:-d, label:d?`${d} Tage`:'Abreise'}));
      const rows = s.seasons.map(x=>{
        const lo = x.points.reduce((a,b)=>b.price<a.price?b:a), l = x.points[x.points.length-1];
        return `<tr><td>${x.year}</td><td>${seaEur(lo.price)} <span class="hint">${lo.dte} Tage vor Abreise</span></td><td>${seaEur(l.price)} <span class="hint">${fmtD(l.day)}, ${l.hotels} Hotels</span></td><td>${x.points.length}</td></tr>`;
      }).join('');
      box.innerHTML = (shown.length>1 ? `<div class="clim-legend">${shown.map(x=>`<span><i style="background:${x.color}"></i>${x.name}</span>`).join('')}</div>` : '')
        + seaFig(seasonLines(shown, ticks, v=>v?`${-v} Tage vor Abreise`:'Abreisetag', seaEur), 'Mittlerer Preis nach Tagen bis zur Abreise')
        + `<table class="hist"><tr><th>Reisejahr</th><th>Günstigster Stand</th><th>Zuletzt</th><th>Messtage</th></tr>${rows}</table>`;
    }

    function setTrendGlow(t){
      const b = document.getElementById('trend-btn'); if(!b) return;
      b.classList.remove('trend-active-up', 'trend-active-down');
      if(t && t.dir==='up') b.classList.add('trend-active-up');
      else if(t && t.dir==='down') b.classList.add('trend-active-down');
    }
    async function updateTrendBtn(){
      try {
        const d = await fetch(api('/api/market-trend')).then(r=>r.json());
        setTrendGlow((d.basket && d.basket.global && d.basket.global.trend) || d.global.trend);
      } catch(e){}
    }
    // Der Lauf holt je Suche mehrere Ergebnisseiten und läuft daher serverseitig im
    // Hintergrund weiter — ohne Fortschrittsanzeige sähe der Nutzer nach dem Klick
    // minutenlang nichts. Gepollt wird der schlanke /progress-Endpunkt, nicht die
    // komplette Barometer-Auswertung.
    let _basketPoll = null;
    function renderBasketProgress(p){
      const box = $('#basket-progress'); if(!box) return;
      if(!p){ box.innerHTML = ''; box.style.display = 'none'; return; }
      const total = p.total || 0, done = p.done || 0;
      const pct = total ? Math.round(done / total * 100) : 0;
      box.style.display = '';
      box.innerHTML =
        `<div class="bkt-bar"><div class="bkt-fill" style="width:${pct}%"></div></div>`
        + `<div class="hint">${done} von ${total} Suchen · ${p.hotels||0} Hotels erfasst`
        + (p.current ? ` · gerade: ${esc(p.current)}` : '') + '</div>';
    }
    function stopBasketPoll(){ if(_basketPoll){ clearInterval(_basketPoll); _basketPoll = null; } }
    function startBasketPoll(){
      stopBasketPoll();
      _basketPoll = setInterval(whenVisible(async ()=>{
        // Fenster zu → nicht weiter pollen; der Lauf selbst läuft serverseitig weiter.
        if(!$('#basket-bg').classList.contains('show')){ stopBasketPoll(); return; }
        let d; try { d = await fetch(api('/api/market-basket/progress')).then(r=>r.json()); }
        catch(e){ return; }
        renderBasketProgress(d.progress);
        if(!d.running){
          stopBasketPoll();
          renderBasketProgress(null);
          toast('Preisbarometer fertig');
          loadBasket();
          updateTrendBtn();
        }
      }), 1500);
    }
    async function runMarketBasket(){
      try {
        const d = await fetch(api('/api/market-basket/run'), {method:'POST'}).then(r=>r.json());
        if(!d.started){ toast(`Preisbarometer nicht gestartet: ${d.note||'unbekannt'}`); return; }
        renderBasketProgress({done:0, total:(d.regions||[]).length, hotels:0, current:''});
        startBasketPoll();
      } catch(e){ toast('Barometer-Lauf fehlgeschlagen'); }
    }
    async function resetBasketRegion(region, intro=''){
      if(!confirm(intro+`Barometer-Daten für „${region}" löschen und neu beginnen?\n`
        + `Die Messreihe wird beim nächsten Lauf neu erfasst, Trend und Index beginnen von vorn.\n`
        + `Der aufgezeichnete Tiefpunkt bleibt erhalten.`)) return;
      try {
        const d = await fetch(api('/api/market-basket/region'), {method:'DELETE',
          headers:{'Content-Type':'application/json'}, body:JSON.stringify({region})}).then(x=>x.json());
        toast(`${d.snapshots} Snapshots und ${d.moves} Tagesbewegungen gelöscht`
          + (d.troughs_kept ? `, Tiefpunkt behalten` : ''));
      } catch(e){ toast('Löschen fehlgeschlagen'); }
      _troughData = null;
      loadBasket();
      updateTrendBtn();
    }
    async function resetRegionTrend(i){
      const r = _marketTrendData && _marketTrendData.by_region[i]; if(!r) return;
      if(!confirm(`Markttrend-Daten für „${r.region}" löschen und neu beginnen?\n`
        + `Hinweis: „Neu berechnen" baut alle Regionen aus dem Preisverlauf neu auf `
        + `und stellt die Punkte damit wieder her.`)) return;
      try {
        const d = await fetch(api('/api/market-trend/region'), {method:'DELETE',
          headers:{'Content-Type':'application/json'}, body:JSON.stringify({region:r.region})}).then(x=>x.json());
        toast(`${d.deleted} Datenpunkte für „${r.region}" gelöscht`);
      } catch(e){ toast('Löschen fehlgeschlagen'); }
      loadMarketTrend();
      updateTrendBtn();
    }
    async function recomputeMarketTrend(){
      $('#trend-body').innerHTML = '<div class="cmp-load">Wird neu berechnet…</div>';
      try {
        const d = await fetch(api('/api/market-trend/recompute'), {method:'POST'}).then(r=>r.json());
        toast(`Markttrend neu berechnet (${d.recomputed} Datenpunkte)`);
      } catch(e){ toast('Neu berechnen fehlgeschlagen'); }
      loadMarketTrend();
      updateTrendBtn();
    }
    // Preiskalender: mit Pfeiltasten ← / → durch die Monate blättern (nicht nur per Maus).
    document.addEventListener('keydown', e=>{
      if(!$('#cal-bg').classList.contains('show')) return;
      // Die Foto-Lightbox blättert mit denselben Tasten und liegt darüber: sonst
      // würden beide Handler auf einen Tastendruck reagieren (preventDefault stoppt
      // keine weiteren Listener).
      if($('#giata-lightbox-bg').classList.contains('show')) return;
      if(e.key!=='ArrowLeft' && e.key!=='ArrowRight') return;
      const months = calMonthList(calData);
      if(!months.length) return;
      const idx=months.indexOf(calMonth);
      const t = e.key==='ArrowLeft' ? (idx>0?months[idx-1]:'') : (idx<months.length-1?months[idx+1]:'');
      if(t){ calGo(t); e.preventDefault(); }
    });
    // ESC schließt das oberste offene Popup — Reihenfolge wichtig: verschachtelte
    // Overlays (GIATA-Lightbox über der Galerie, Tages-Chart über dem Kalender)
    // müssen VOR ihrem jeweiligen Eltern-Modal geprüft werden, sonst schließt ein
    // ESC-Druck gleich beide auf einmal statt nur die oberste Ebene.
    const _MODAL_CLOSERS = [
      ['giata-lightbox-bg', closeGiataLightbox],
      ['giata-gallery-bg', closeGiataGallery],
      ['cal-day-chart', closeCalDayChart],
      // Der Empfänger-Dialog bekommt beim Öffnen z-index 60 und liegt damit über
      // jedem anderen Fenster, aus dem er aufgerufen wurde — also zuerst prüfen.
      ['email-bg', closeEmailModal],
      // Das KI-Ergebnis steht im DOM hinter Suchmaske, Kalender, Vergleich & Co. und
      // liegt daher optisch darüber, wenn es aus einem von ihnen heraus geöffnet wird
      // (Reisezeit-Check und KI-Vergleich aus der Suche, Kalenderanalyse …). Es muss
      // deshalb VOR diesen geprüft werden, sonst schlösse ESC das darunterliegende
      // Fenster und ließe das sichtbare offen.
      ['ai-bg', closeAiSummary],
      ['help-bg', closeHelp],
      ['climate-bg', closeClimate],   // wird aus der Suchmaske geöffnet, liegt darüber
      ['guide-bg', closeGuide],       // dito
      ['cal-bg', closeCalendar],
      ['fli-bg', closeIconPicker],   // liegt über der Listenauswahl, daher davor
      ['fl-bg', closeForeignPicker],
      ['modal-bg', closeModal],
      ['cmp-bg', closeCompare],
      ['srch-bg', closeSearch],
      ['nig-bg', closeNights],
      ['c24-bg', closeCheck24],
      ['room-bg', closeRooms],
      ['syslog-bg', closeSyslog],
      ['issues-bg', closeIssues],
      ['aihist-bg', closeAiHistory],
      ['aiask-bg', closeAiAsk],
      ['regcmp-bg', closeRegionCompare],
      ['reiseb-bg', closeAdvisor],
      ['hc-bg', () => $('#hc-bg').classList.remove('show')],
      ['db-bg', () => $('#db-bg').classList.remove('show')],
      ['settings-bg', closeSettings],
      ['promptcfg-bg', closePromptCfg],
      ['aktion-bg', closeAktion],
      ['season-bg', closeSeason],   // liegt über dem Markttrend, daher davor prüfen
      ['basket-bg', closeBasket],   // liegt über dem Markttrend, daher davor prüfen
      ['trend-bg', closeMarketTrend],
      ['trips-summary-bg', closeTripsSummary],
      ['trips-bg', closeTrips],
      // Flugplan-Fenster: die beiden Detail-Fenster (Zeilenklick) liegen über
      // ihrem Plan-Fenster, die Flughafen-Auswahl schließt sich schon beim
      // Öffnen eines Plans — Reihenfolge deshalb Detail → Plan → Auswahl.
      ['strf-detail-bg', closeStrFlightDetail],
      ['fraf-detail-bg', closeFraFlightDetail],
      ['strf-bg', closeStrFlights],
      ['fraf-bg', closeFraFlights],
      ['mucf-bg', closeMucFlights],
      ['fkbf-bg', closeFkbFlights],
      ['vief-bg', closeVieFlights],
      ['allf-bg', closeAllFlights],
      ['fpick-bg', closeFlightPick],
    ];
    document.addEventListener('keydown', e=>{
      if(e.key!=='Escape') return;
      for(const [id, fn] of _MODAL_CLOSERS){
        const el = $('#'+id);
        if(el && el.classList.contains('show')){ fn(); e.preventDefault(); return; }
      }
    });

    async function loadTrips(){
      let d={trips:[],stats:{},by_year:[]};
      try { d = await fetch(api('/api/trips')).then(r=>r.json()); } catch(e){}
      tripsData = d.trips||[];
      const s = d.stats||{};
      $('#trips-stats').innerHTML = [
        ['Reisen', s.count||0, true],
        ['Nächte', s.nights_sum||0, true],
        ['Gesamtausgaben', eur(s.total_sum)],
        ['Eigene Kosten', eur(s.own_sum)],
        ['Ø €/Nacht p.P.', eur(s.avg_per_night)],
      ].map(([l,v,sm])=>`<div class="tstat${sm?' sm':''}"><div class="v">${esc(String(v))}</div><div class="l">${l}</div></div>`).join('');
      const years = d.by_year||[];
      $('#trips-years').innerHTML = years.length?(
        '<table class="tdt tyears"><tr><th>Jahr</th><th>Reisen</th><th>Nächte</th><th>Ausgaben</th><th>Eigene Kosten</th><th>Ø €/Nacht p.P.</th></tr>'+
        years.map(y=>`<tr><td>${esc(y.year)}</td><td>${y.count}</td><td>${y.nights_sum}</td><td>${eur(y.total_sum)}</td><td>${eur(y.own_sum)}</td><td>${eur(y.avg_per_night)}</td></tr>`).join('')+
        '</table>'):'';
      renderTrips();
    }
    function renderTrips(){
      const el = $('#trips-list');
      if(!tripsData.length){ el.innerHTML = '<div class="trips-empty">Noch keine Reisen importiert. Lade oben eine TUI-Reisebestätigung als PDF hoch.</div>'; return; }
      const sel = $('#trips-sort'); if(sel) sel.value = _tripsSortMode();
      el.innerHTML = _sortedTrips().map(t=>{
        const zeit = (t.start_date||t.end_date)?`${deDate(t.start_date)} – ${deDate(t.end_date)}`:'';
        const meta = [t.hotel, t.destination, zeit,
          (t.nights?`${t.nights} Nächte`:''),
          (t.travellers?`${t.travellers} Reisende`:''),
          (t.net_per_night?`${eur(t.net_per_night)}/Nacht p.P.`:'')].filter(Boolean).join(' · ');
        return `<div class="trip-row">
          <div class="ti"><div class="t">${esc(t.title||('Reise #'+t.id))}</div><div class="m">${esc(meta)}</div></div>
          <div class="tp">${eur(t.total_price)}</div>
          <div class="ta">
            <button class="btn sec" onclick="showTripDetail(${t.id})">Details</button>
            <button class="icon-btn" onclick="showTripPacking(${t.id})" title="Packliste" aria-label="Packliste"><svg class="i"><use href="#i-luggage"/></svg></button>
            <button class="btn danger" onclick="delTrip(${t.id})">Löschen</button>
          </div></div>`;
      }).join('');
    }
    // — Sortierung der Reiseliste: rein im Browser, Auswahl bleibt je Gerät gemerkt.
    //   „next" = kommende Reisen nach Abreise aufsteigend, vergangene dahinter
    //   (jüngste zuerst). Reisen ohne Datum landen immer am Ende. —
    const _TRIPS_SORT_MODES = ['next','start_asc','start_desc','added','price_desc','price_asc','title'];
    function _tripsSortMode(){
      let m = 'next';
      try { m = localStorage.getItem('tuiwatch_trips_sort') || 'next'; } catch(e){}
      return _TRIPS_SORT_MODES.includes(m) ? m : 'next';
    }
    function setTripsSort(mode){
      try { localStorage.setItem('tuiwatch_trips_sort', mode); } catch(e){}
      renderTrips();
    }
    function _sortedTrips(){
      const mode = _tripsSortMode();
      const today = new Date().toISOString().slice(0,10);
      const byStart = dir => (a,b)=>{
        if(!a.start_date || !b.start_date) return (a.start_date?0:1) - (b.start_date?0:1);
        return dir * a.start_date.localeCompare(b.start_date);
      };
      const byPrice = dir => (a,b)=> dir * ((a.total_price||0) - (b.total_price||0));
      const cmp = {
        next: (a,b)=>{
          const up = t => (t.end_date||t.start_date||'') >= today;
          if(!a.start_date || !b.start_date) return (a.start_date?0:1) - (b.start_date?0:1);
          if(up(a) !== up(b)) return up(a) ? -1 : 1;
          return byStart(up(a)?1:-1)(a,b);
        },
        start_asc: byStart(1),
        start_desc: byStart(-1),
        added: (a,b)=> b.id - a.id,
        price_desc: byPrice(-1),
        price_asc: byPrice(1),
        title: (a,b)=> (a.title||'').localeCompare(b.title||'', 'de'),
      }[mode];
      return tripsData.slice().sort(cmp);
    }
    // Details öffnen und direkt zur aufgeklappten Packliste springen.
    async function showTripPacking(id){
      _packOpenState[id] = true;
      await showTripDetail(id);
      const el = document.getElementById('pack-toggle-'+id);
      if(el) el.scrollIntoView({behavior:'smooth', block:'start'});
    }

    // — Zusammenfassung zukünftiger Reisen: Datum+Wochentag, Zeitraum, Flugdaten —
    //   zum Teilen (Web Share API) oder per E-Mail versenden. —
    let _lastTripsSummary = null;
    async function openTripsSummary(){
      let d; try { d = await fetch(api('/api/trips/summary')).then(r=>r.json()); } catch(e){ toast('Laden fehlgeschlagen'); return; }
      _lastTripsSummary = d;
      renderTripsSummary(d.trips||[]);
      $('#trips-summary-bg').classList.add('show');
    }
    function closeTripsSummary(){ $('#trips-summary-bg').classList.remove('show'); }
    $('#trips-summary-bg').addEventListener('click', e=>{ if(e.target.id==='trips-summary-bg') closeTripsSummary(); });
    function renderTripsSummary(trips){
      const el = $('#trips-summary-body');
      if(!trips.length){ el.innerHTML = '<div class="trips-empty">Keine bevorstehenden Reisen.</div>'; return; }
      el.innerHTML = trips.map(t=>{
        const von = t.start_weekday ? `${t.start_weekday}, ${t.start_date_de}` : t.start_date_de;
        const bis = t.end_weekday ? `${t.end_weekday}, ${t.end_date_de}` : t.end_date_de;
        const zeit = t.start_date ? `${von} – ${bis}${t.nights?' ('+t.nights+' Nächte)':''}` : '';
        const flights = (t.flights||[]).map(f=>
          `<div style="font-size:.84rem;color:#667"><svg class="i"><use href="#i-plane"/></svg> <b>${esc(f.typ)}</b>: ${esc(f.datum)}${f.wochentag?' ('+esc(f.wochentag)+')':''} · ${esc(f.von)} → ${esc(f.nach)} · ${esc(f.abflug_zeit)}–${esc(f.ankunft_zeit)} Uhr${f.flugnummer?' · '+esc(f.flugnummer):''}</div>`
        ).join('');
        const hotel = (t.hotel && t.hotel !== t.title) ? `<div class="m"><svg class="i"><use href="#i-hotel"/></svg> ${esc(t.hotel)}</div>` : '';
        return `<div class="trip-row" style="display:block;margin-bottom:10px">
          <div class="ti"><div class="t"><svg class="i"><use href="#i-luggage"/></svg> ${esc(t.title)}</div>${hotel}<div class="m">${esc(zeit)}</div></div>
          ${flights}
        </div>`;
      }).join('');
    }
    async function shareTripsSummary(){
      const text = (_lastTripsSummary && _lastTripsSummary.text) || '';
      if(!text){ toast('Nichts zu teilen'); return; }
      if(navigator.share){
        try { await navigator.share({title:'Meine Reisen', text}); return; }
        catch(e){ if(e.name==='AbortError') return; }
      }
      try { await navigator.clipboard.writeText(text); toast('In Zwischenablage kopiert (Teilen wird hier nicht unterstützt)'); }
      catch(e){ toast('Teilen/Kopieren fehlgeschlagen'); }
    }
    async function emailTripsSummary(){
      emailMode = 'trips';
      await _openEmailModalCommon();
    }
    async function submitTripSummaryEmail(to){
      toast('Zusammenfassung wird gesendet…');
      const r = await fetch(api('/api/trips/summary/email'), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({to})});
      if(r.ok){ const d=await r.json(); toast('E-Mail an '+d.to+' gesendet ('+d.count+' Reisen)'); }
      else { const d=await r.json().catch(()=>({})); toast(d.error==='no_trips'?'Keine bevorstehenden Reisen':d.error==='send_failed'?'Versand fehlgeschlagen – Einstellungen prüfen':d.error==='no_recipient'?'Kein Empfänger':'E-Mail-Fehler'); }
    }

    async function importTrip(input){
      const f = input.files && input.files[0];
      if(!f) return;
      $('#trip-imp-status').textContent = 'Importiere…';
      const fd = new FormData(); fd.append('pdf', f);
      let resp, d;
      try { resp = await fetch(api('/api/trips/import'), {method:'POST', body:fd}); d = await resp.json().catch(()=>({})); }
      catch(e){ $('#trip-imp-status').textContent=''; toast('Import fehlgeschlagen'); input.value=''; return; }
      input.value='';
      if(resp.status===413){ $('#trip-imp-status').textContent=''; toast('PDF zu groß (max. 16 MB)'); return; }
      if(resp.status===422){ $('#trip-imp-status').textContent=''; toast('PDF konnte nicht gelesen werden – Debug-Ansicht wird geöffnet'); debugUpload(f); return; }
      if(!resp.ok){ $('#trip-imp-status').textContent=''; toast('Import fehlgeschlagen'); return; }
      const warns = (d && d.warnings) || [];
      const aiFilled = (d && d.ai_filled) || [];
      if(warns.length){
        $('#trip-imp-status').textContent = 'importiert – mit Hinweisen';
        toast('Hinweis: nicht erkannt – '+warns.join(', ')
          + (aiFilled.length ? ' (per KI ergänzt: '+aiFilled.join(', ')+')' : ''));
      } else if(aiFilled.length){
        $('#trip-imp-status').textContent = '✓ importiert (KI-Fallback genutzt)';
        toast('Reise importiert — per KI ergänzt: '+aiFilled.join(', '));
      } else {
        $('#trip-imp-status').textContent = '✓ importiert';
        toast('Reise importiert');
      }
      setTimeout(()=>{ $('#trip-imp-status').textContent=''; }, 4000);
      await loadTrips();
      if(d && d.id) showTripDetail(d.id);
    }

    // Nachname aus „Herr Max Mustermann" bzw. „Frau Eva von der Aue".
    function tripLastName(name){
      const m = /(?:\s[a-zäöüß]+)*\s\S+$/.exec(String(name||'').trim());
      return m ? m[0].trim() : '';
    }
    // Buchung auf der TUI-fly-Seite öffnen. Als Formular (POST), damit Buchungsnummer und
    // Name weder im Browserverlauf noch bei den Trackern der Seite in der URL landen. Die
    // HA-App gibt nur Links nach draußen weiter, kein POST: dort vorausgefüllte Seite.
    function openTuiFlight(){
      const d = (_lastTripDetail||{}).data || {};
      const url = 'https://www.tui.com/flug/webcheckin/';
      const f = {'retrieveBooking.recordLocator': d.buchungsnummer,
                 'retrieveBooking.lastName': tripLastName(((d.reisende||[])[0]||{}).name),
                 'retrieveBooking.searchType': 'RecordLocator'};
      if(/Home Assistant\//.test(navigator.userAgent)){
        const a = document.createElement('a');
        a.href = url+'?'+new URLSearchParams(f); a.target = '_blank'; a.rel = 'noopener noreferrer';
        document.body.appendChild(a); a.click(); a.remove();
        return;
      }
      const form = document.createElement('form');
      form.method = 'post'; form.action = url; form.target = '_blank'; form.rel = 'noopener noreferrer';
      for(const [k,v] of Object.entries(f)){
        const i = document.createElement('input');
        i.type = 'hidden'; i.name = k; i.value = v; form.appendChild(i);
      }
      document.body.appendChild(form); form.submit(); form.remove();
    }
    async function showTripDetail(id){
      let t;
      try { const r = await fetch(api('/api/trips/'+id)); if(!r.ok){ toast('Reise nicht gefunden'); return; } t = await r.json(); }
      catch(e){ toast('Fehler beim Laden'); return; }
      _lastTripDetail = t;
      const d = t.data||{};
      const row = (k,v)=> v?`<div><span class="k">${k}:</span> ${esc(String(v))}</div>`:'';
      const grid = [
        row('Buchungsnr.', d.buchungsnummer),
        row('Gebucht am', d.buchungsdatum),
        row('Reiseziel', d.reiseziel),
        row('Hotel', (d.hotel||{}).name + ((d.hotel||{}).code?` (${d.hotel.code})`:'')),
        row('Zeitraum', (d.reisezeitraum||{}).von?`${d.reisezeitraum.von} – ${d.reisezeitraum.bis} (${d.naechte||'?'} Nächte)`:''),
        row('Zimmer', d.zimmertyp),
        row('Verpflegung', d.verpflegung),
        row('Gesamtpreis', d.gesamtpreis?d.gesamtpreis+' €':''),
        row('Gesamtkosten (inkl. direkt gebuchter Extras)', d.gesamtkosten?d.gesamtkosten+' €':''),
        row('Paketpreis (brutto)', d.paketpreis?d.paketpreis+' €':''),
        row('Reisepreis (o. Extras, n. Rabatt)', d.paketpreis_netto?d.paketpreis_netto+' €':''),
        row('€/Nacht (Reisepreis)', d.preis_pro_nacht_paket?d.preis_pro_nacht_paket+' €':''),
        row('€/Person/Nacht (Reisepreis)', d.preis_pro_person_nacht_paket?d.preis_pro_person_nacht_paket+' €':''),
        row('€/Nacht (gesamt)', d.preis_pro_nacht?d.preis_pro_nacht+' €':''),
        row('Zahlungsart', d.zahlungsart),
        row('Anzahlung', (d.anzahlung||{}).betrag?`${d.anzahlung.betrag} € · fällig ${d.anzahlung.faelligkeit||'?'}`:''),
        row('Restzahlung', (d.restzahlung||{}).betrag?`${d.restzahlung.betrag} € · fällig ${d.restzahlung.faelligkeit||'?'}`:''),
      ].join('');
      const reisende = (d.reisende||[]).length?`<div class="dsec">Reisende</div><table class="tdt"><tr><th>Name</th><th>Geburtsdatum</th><th>Preis</th></tr>${
        d.reisende.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.geburtsdatum||'')}</td><td>${esc(p.preis||'')} €</td></tr>`).join('')}</table>`:'';
      // Flugzeiten-Wächter: Zustand je Flug (Index in d.fluege) aus trip_flight_checks.
      // Spalte nur, wenn es einen Abgleich gibt; Knopf nur bei noch kommenden Flügen.
      const fchk = {}; (t.flight_checks||[]).forEach(c=>{ fchk[c.idx]=c; });
      const hasChk = Object.keys(fchk).length>0;
      const todayIso = new Date().toISOString().slice(0,10);
      const upcomingFl = (d.fluege||[]).some(f=>{ const m=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(f.datum||''); return m && `${m[3]}-${m[2]}-${m[1]}`>=todayIso; });
      const flBtn = upcomingFl?` <button class="btn sec" style="font-size:.75rem;padding:2px 8px" onclick="checkTripFlights(${id})" title="Flüge jetzt mit dem Flugplan des Heimatflughafens abgleichen (STR, FRA, MUC, FKB)"><svg class="i"><use href="#i-repeat"/></svg> Flugplan prüfen</button>`:'';
      const tuiBtn = upcomingFl && d.buchungsnummer && tripLastName(((d.reisende||[])[0]||{}).name)
        ? ` <button class="btn sec" style="font-size:.75rem;padding:2px 8px" onclick="openTuiFlight()" title="Buchung auf tui.com öffnen: einchecken, Sitzplatz, Gepäck (TUI fly und einige Partner-Airlines)"><svg class="i"><use href="#i-plane"/></svg> Bei TUI fly öffnen</button>` : '';
      const fluege = (d.fluege||[]).length?`<div class="dsec">Flüge${flBtn}${tuiBtn}</div><table class="tdt"><tr><th>Typ</th><th>Datum</th><th>Strecke</th><th>Zeit</th><th>Airline</th>${hasChk?'<th>Flugplan</th>':''}</tr>${
        d.fluege.map((f,i)=>`<tr><td>${esc(f.typ||'')}</td><td>${esc(f.datum||'')}</td><td>${esc((f.von||'')+' → '+(f.nach||''))}</td><td>${esc((f.abflug_zeit||'')+(f.ankunft_zeit?('–'+f.ankunft_zeit):''))}</td><td>${esc(f.flugnummer||'')}</td>${hasChk?'<td>'+flightCheckCell(fchk[i])+'</td>':''}</tr>`).join('')}</table>`:'';
      const extras = (d.extras||[]).length?`<div class="dsec">Extras</div><table class="tdt"><tr><th>Typ</th><th>Details</th><th>Preis</th></tr>${
        d.extras.map(e=>{ const det=[e.plaetze,e.gewicht,e.strecke,e.details,(e.anzahl?('x'+e.anzahl):'')].filter(Boolean).join(' '); const pr=(e.preis==='inkl.')?'inkl.':((e.preis!=null)?e.preis+' €':''); return `<tr><td>${esc(e.typ||'')}</td><td>${esc(det)}</td><td>${esc(pr)}</td></tr>`; }).join('')}</table>`:'';
      const rabatte = (d.rabatte||[]).length?`<div class="dsec">Rabatte${d.rabatt_inklusive?' <span class="hint">(bereits im Reisepreis enthalten)</span>':''}</div><table class="tdt"><tr><th>Code</th><th>Betrag</th></tr>${
        d.rabatte.map(r=>`<tr><td>${esc(r.code||'')}</td><td>${esc(r.betrag||'')}</td></tr>`).join('')}</table>`:'';
      const wuensche = (d.sonderwuensche||[]).length?`<div class="dsec">Sonderwünsche</div><div style="font-size:.84rem">${d.sonderwuensche.map(w=>esc(w)).join('<br>')}</div>`:'';
      const pdf = t.has_pdf?`<a class="btn" href="${api('/api/trips/'+id+'/pdf')}" target="_blank" rel="noopener"><svg class="i"><use href="#i-doc"/></svg> PDF öffnen</a>`:'';
      const dbg = t.has_pdf?`<button class="btn sec" onclick="showTripDebug(${id}, '${jsArg(t.title||('Reise #'+id))}')" title="Bereinigten PDF-Text und je Feld erkannt/leer anzeigen — hilfreich, wenn TUI das PDF-Layout ändert"><svg class="i"><use href="#i-search"/></svg> Debug</button>`:'';
      const rescan = t.has_pdf?`<button class="btn sec" onclick="rescanTrip(${id})" title="Gespeichertes PDF neu einlesen (z. B. nach Parser-Update) — ohne Löschen und Neu-Upload"><svg class="i"><use href="#i-repeat"/></svg> Neu einlesen</button>`:'';
      const warns = t.warnings||[];
      const warnBox = warns.length?`<div class="trip-warn"><svg class="i"><use href="#i-warn"/></svg> Diese Felder wurden nicht (vollständig) aus dem PDF erkannt: <b>${warns.map(w=>esc(w)).join(', ')}</b>. Bitte in der PDF prüfen.</div>`:'';
      const atts = (t.attachments||[]).map(a =>
        `<span class="tag-pill"><svg class="i"><use href="#i-paperclip"/></svg> <a href="${api('/api/trips/'+id+'/attachments/'+a.id)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${esc(a.orig_name)}</a> <span onclick="deleteTripAttachment(${id},${a.id})" title="Anhang entfernen" style="cursor:pointer">×</span></span>`
      ).join('');
      const attRow = `<div class="tag-row" style="margin:8px 0 2px">${atts}<span class="tag-pill add" onclick="$('#trip-att-input-${id}').click()" title="Weiteres PDF hinterlegen (nur Ablage, keine Auswertung)">＋ PDF</span>
        <input type="file" id="trip-att-input-${id}" accept="application/pdf" style="display:none" onchange="uploadTripAttachment(${id}, this.files[0])"></div>`;
      const packHtml = renderPackingSection(id, t, t.packing||[]);
      const box = $('#trip-detail');
      box.innerHTML = `<h3>${esc(t.title||('Reise #'+id))}</h3>
        <div style="margin-bottom:6px">${pdf} ${dbg} ${rescan} <button class="btn sec" onclick="shareTripBanner(${id})" title="Reise als Bild teilen"><svg class="i"><use href="#i-share"/></svg> Teilen</button> <a class="btn sec" href="${api('/api/trips/'+id+'/ics')}" title="Diese Reise als Kalender-Termin (.ics) herunterladen"><svg class="i"><use href="#i-calendar"/></svg> Kalender</a> <button class="btn sec" onclick="$('#trip-detail').style.display='none'">schließen</button></div>
        ${attRow}
        ${warnBox}<div class="dgrid">${grid}</div>${reisende}${fluege}${extras}<div id="trip-dx">${tripDirektView(id, d)}</div>${rabatte}${wuensche}
        ${packHtml}`;
      box.style.display='block';
      box.scrollIntoView({behavior:'smooth', block:'nearest'});
    }
    // Direkt gebuchte Extras (z. B. Gepäck/Sitzplatz bei der Airline) — stehen nicht
    // im TUI-PDF, werden manuell erfasst und zum Gesamtpreis addiert.
    function tripDirektView(id, d){
      const list = d.extras_direkt||[];
      const head = `<div class="dsec">Direkt gebuchte Extras <span class="hint">(nicht im PDF, z. B. bei der Airline)</span> <button class="btn sec" style="font-size:.75rem;padding:2px 8px" onclick="editTripDirekt(${id})" title="Positionen erfassen, die du außerhalb von TUI gebucht hast"><svg class="i"><use href="#i-pencil"/></svg> ${list.length?'Bearbeiten':'Erfassen'}</button></div>`;
      if(!list.length) return head;
      return head + `<table class="tdt"><tr><th>Typ</th><th>Details</th><th>Preis</th></tr>${
        list.map(e=>`<tr><td>${esc(e.typ||'')}</td><td>${esc([e.details,(e.anzahl?('x'+e.anzahl):'')].filter(Boolean).join(' '))}</td><td>${esc(e.preis==='inkl.'?'inkl.':(e.preis?e.preis+' €':''))}</td></tr>`).join('')
      }<tr><td colspan="2"><b>Summe</b></td><td><b>${esc(d.extras_direkt_summe||'0,00')} €</b></td></tr></table>`;
    }
    function editTripDirekt(id){
      const list = ((_lastTripDetail||{}).data||{}).extras_direkt||[];
      $('#trip-dx').innerHTML = `<div class="dsec">Direkt gebuchte Extras bearbeiten</div>
        <table class="tdt dbg-ex-tbl"><tr><th>Typ</th><th>Details</th><th>Anz.</th><th>Preis € (gesamt)</th><th></th></tr>
          <tbody id="trip-dx-rows">${(list.length?list:[{}]).map(dbgExtraRow).join('')}</tbody></table>
        <div style="margin-top:4px;display:flex;gap:6px">
          <button class="btn sec" onclick="$('#trip-dx-rows').insertAdjacentHTML('beforeend', dbgExtraRow())">＋ Zeile</button>
          <button class="btn" onclick="saveTripDirekt(${id})"><svg class="i"><use href="#i-save"/></svg> Speichern</button>
          <button class="btn sec" onclick="showTripDetail(${id})">Abbrechen</button>
        </div>`;
    }
    async function saveTripDirekt(id){
      const rows = [...document.querySelectorAll('#trip-dx-rows tr')].map(tr=>({
        typ: tr.querySelector('.dbg-ex-typ').value.trim(),
        details: tr.querySelector('.dbg-ex-det').value.trim(),
        anzahl: tr.querySelector('.dbg-ex-anz').value.trim(),
        preis: tr.querySelector('.dbg-ex-preis').value.trim(),
      })).filter(r=>r.typ);
      try {
        const r = await fetch(api('/api/trips/'+id+'/fields'), {method:'PATCH',
          headers:{'Content-Type':'application/json'}, body:JSON.stringify({fields:{extras_direkt: rows}})});
        const d = await r.json().catch(()=>({})); if(!r.ok) throw d;
      } catch(e){
        toast(e&&e.error==='invalid_value'?'Ungültige Eingabe (Typ max. 60 Zeichen, Preis z. B. 45,00)':'Speichern fehlgeschlagen');
        return;
      }
      toast('Gespeichert ✓');
      await loadTrips();
      showTripDetail(id);
    }
    function flightCheckCell(c){
      if(!c) return '';
      const when = c.checked ? ' · geprüft '+new Date(c.checked).toLocaleString('de-DE',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : '';
      const src = 'Flugplan '+(c.airport||'')+when;
      const cell = (txt, tip, color)=>`<span title="${esc(tip)}"${color?` style="color:${color}"`:''}>${esc(txt)}</span>`;
      switch(c.status){
        case 'ok': return cell('✓ '+(c.plan_time||'')+' '+(c.airport||''), 'Steht wie gebucht im '+src);
        case 'changed': return cell('jetzt '+(c.plan_time||'?'), 'Uhrzeit laut '+src+' geändert — bei TUI prüfen', 'var(--red)');
        case 'missing': return cell('nicht im Plan', 'Flugnummer an diesem Tag nicht (mehr) im '+src+(c.note?'. Am selben Tag auf der Strecke: '+c.note:''), 'var(--red)');
        case 'pending': return cell('– noch nicht veröffentlicht', 'Der '+src+' reicht noch nicht bis zu diesem Datum');
        case 'error': return cell('? Abruf fehlgeschlagen', src);
        default: return cell('–', 'Kein unterstützter Heimatflughafen (STR, FRA, MUC, FKB) oder Flugnummer nicht erkannt');
      }
    }
    async function checkTripFlights(id){
      toast('Flugplan wird abgeglichen…');
      try { const r = await fetch(api('/api/trips/'+id+'/flights/check'), {method:'POST'}); if(!r.ok) throw 0; }
      catch(e){ toast('Flugplan-Abgleich fehlgeschlagen'); return; }
      toast('Flugplan abgeglichen ✓');
      showTripDetail(id);
    }
    async function rescanTrip(id){
      toast('PDF wird neu eingelesen…');
      let d; try { const r = await fetch(api('/api/trips/'+id+'/rescan'), {method:'POST'}); d = await r.json().catch(()=>({})); if(!r.ok) throw d; }
      catch(e){ toast(e&&e.error==='parse_failed'?'PDF konnte nicht gelesen werden':e&&e.error==='no_pdf'?'Kein gespeichertes PDF vorhanden':'Neu einlesen fehlgeschlagen'); return; }
      toast(d.warnings&&d.warnings.length?'Neu eingelesen — nicht erkannt: '+d.warnings.join(', '):'PDF neu eingelesen ✓');
      await loadTrips();
      showTripDetail(id);
    }
    async function uploadTripAttachment(id, file){
      if(!file) return;
      const fd = new FormData(); fd.append('pdf', file);
      let d; try { const r = await fetch(api('/api/trips/'+id+'/attachments'), {method:'POST', body:fd}); d = await r.json().catch(()=>({})); }
      catch(e){ toast('Upload fehlgeschlagen'); return; }
      if(d && d.ok){ toast('PDF hinterlegt'); showTripDetail(id); } else { toast('Upload fehlgeschlagen'); }
    }
    async function deleteTripAttachment(id, aid){
      await fetch(api('/api/trips/'+id+'/attachments/'+aid), {method:'DELETE'});
      toast('Anhang entfernt'); showTripDetail(id);
    }

    // — Teilen: Reise-Banner als Bild (Countdown + Ziel/Hotel über ein Foto-Banner
    //   gelegt), per Web Share API teilen oder als Download-Fallback. —
    let _lastTripDetail = null;

    function _tripDaysInfo(t){
      if(!t.start_date) return null;
      const dep = (t.data && t.data.fluege || []).find(f=>f.typ==='Hinflug');
      const depDt = new Date(`${t.start_date}T${(dep && dep.abflug_zeit) || '00:00'}:00`);
      const diff = depDt.getTime() - Date.now();
      if(diff <= 0){
        if(t.end_date && new Date(`${t.end_date}T23:59:59`).getTime() < Date.now()) return 'Schön war\'s!';
        return 'Gute Reise!';
      }
      const mins = Math.floor(diff/60000);
      const d = Math.floor(mins/1440), h = Math.floor((mins%1440)/60), m = mins%60;
      const parts = [];
      if(d) parts.push(d+' Tag'+(d===1?'':'e'));
      if(d || h) parts.push(h+' Std');
      if(!d) parts.push(m+' Min');
      return parts.join(' ');
    }

    function _fitFont(ctx, text, weight, maxPx, maxWidth){
      const family = 'system-ui, Arial, sans-serif';
      let px = maxPx;
      ctx.font = `${weight} ${px}px ${family}`;
      while(px > 20 && ctx.measureText(text).width > maxWidth){
        px -= 4;
        ctx.font = `${weight} ${px}px ${family}`;
      }
      return px;
    }

    async function shareTripBanner(id){
      const t = _lastTripDetail;
      if(!t) return;
      const img = new Image();
      const loaded = new Promise((res,rej)=>{ img.onload=res; img.onerror=rej; });
      img.src = api('/static/share-banner.jpg');
      try { await loaded; } catch(e){ toast('Banner konnte nicht geladen werden'); return; }

      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0);

      const counter = _tripDaysInfo(t);
      const dest = t.destination || (t.data||{}).reiseziel || '';
      const hotelName = ((t.data||{}).hotel||{}).name || t.hotel || '';
      const cx = cv.width * 0.68;
      const maxTextWidth = cv.width * 0.58;
      let y = cv.height * 0.34;

      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(0,0,0,.45)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 4;

      if(counter){
        _fitFont(ctx, counter, 900, 128, maxTextWidth);
        ctx.fillText(counter, cx, y);
        y += 110;
      }
      if(dest){
        ctx.fillStyle = '#fff';
        _fitFont(ctx, dest, 700, 72, maxTextWidth);
        ctx.fillText(dest, cx, y);
        y += 68;
      }
      if(hotelName){
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        _fitFont(ctx, hotelName, 500, 44, maxTextWidth);
        ctx.fillText(hotelName, cx, y);
      }

      const blob = await new Promise(res=>cv.toBlob(res, 'image/jpeg', 0.92));
      if(!blob){ toast('Bild konnte nicht erstellt werden'); return; }
      const file = new File([blob], 'reise-teilen.jpg', {type:'image/jpeg'});

      if(navigator.canShare && navigator.canShare({files:[file]})){
        try {
          await navigator.share({files:[file], title:'TUIWatch',
            text:[dest, hotelName].filter(Boolean).join(' · ')});
          return;
        } catch(e){ if(e.name==='AbortError') return; }
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'reise-teilen.jpg';
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
      toast('Bild heruntergeladen (Teilen wird hier nicht unterstützt)');
    }

    // — Packliste: pro Reise, Vorlage beim ersten Öffnen automatisch geseedet,
    //   danach in der UI frei editier-/ergänz-/löschbar. Begrenzt auf
    //   MAX_PACKING_ITEMS, damit der Ausdruck auf einer A4-Seite bleibt. —
    const MAX_PACKING_ITEMS = 70;
    let _lastPack = null;
    const _packOpenState = {};

    function _groupPacking(items){
      const order = [], map = new Map();
      (items||[]).forEach(it=>{
        if(!map.has(it.category)){ map.set(it.category, []); order.push(it.category); }
        map.get(it.category).push(it);
      });
      return order.map(cat=>({cat, items:map.get(cat)}));
    }

    function _packMeta(t){
      const d = t.data||{};
      const zeitraum = (d.reisezeitraum||{}).von
        ? `${d.reisezeitraum.von} – ${d.reisezeitraum.bis} (${d.naechte||'?'} Nächte)` : '';
      return [d.reiseziel, (d.hotel||{}).name, zeitraum].filter(Boolean).join(' · ');
    }

    function _packFlights(t){
      const d = t.data||{};
      return (d.fluege||[]).map(f=>{
        const zeit = (f.abflug_zeit||'') + (f.ankunft_zeit?('–'+f.ankunft_zeit):'');
        const strecke = [f.von, f.nach].filter(Boolean).join(' → ');
        return [f.typ, f.datum, strecke, zeit, f.flugnummer].filter(Boolean).join(' · ');
      });
    }

    // Verteilt Kategorien auf 2 Spalten nach tatsächlicher Füllung (Item-Anzahl je
    // Kategorie als Näherung für die Höhe) statt CSS-columns, die per Balance-Heuristik
    // manchmal ungleich befüllen — neue Kategorie landet so immer in der leereren Spalte.
    function _splitColumns(groups){
      const cols = [[], []], weight = [0, 0];
      groups.forEach(g=>{
        const idx = weight[0] <= weight[1] ? 0 : 1;
        cols[idx].push(g);
        weight[idx] += g.items.length + 1;
      });
      return cols;
    }

    function renderPackingSection(id, t, items){
      const groups = _groupPacking(items);
      const full = items.length >= MAX_PACKING_ITEMS;
      const open = _packOpenState[id] === true;
      const doneCount = items.filter(it=>it.checked).length;
      const buildCat = g=>{
        const catId = 'pc'+id+'-'+g.cat.replace(/[^A-Za-z0-9]/g,'');
        return `<div class="pack-cat">
          <div class="dsec">${esc(g.cat)}</div>
          ${g.items.map(it=>`<div class="pack-item">
            <input type="checkbox" ${it.checked?'checked':''} onchange="togglePackItem(${id},${it.id},this.checked)">
            <span class="lbl${it.checked?' done':''}" contenteditable="true" spellcheck="false"
              onblur="renamePackItem(${id},${it.id},this.textContent)"
              onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur();}">${esc(it.label)}</span>
            <span class="del" onclick="deletePackItem(${id},${it.id})" title="Entfernen">×</span>
          </div>`).join('')}
          <div class="pack-add">
            <input type="text" id="${catId}" placeholder="+ eigenes Item" ${full?'disabled':''}
              onkeydown="if(event.key==='Enter'){addPackItem(${id}, '${jsArg(g.cat)}', this);}">
          </div>
        </div>`;
      };
      const catsHtml = _splitColumns(groups)
        .map(col=>`<div class="pack-col">${col.map(buildCat).join('')}</div>`).join('');
      const newCatRow = `<div class="pack-add" style="margin-top:6px">
          <input type="text" id="pack-newcat-${id}" placeholder="Neue Kategorie" style="flex:1" ${full?'disabled':''}>
          <input type="text" id="pack-newlabel-${id}" placeholder="Item" style="flex:2" ${full?'disabled':''}>
          <button class="btn sec" ${full?'disabled':''} onclick="addPackItemNewCat(${id})">＋</button>
        </div>`;
      _lastPack = {title: t.title||('Reise #'+id), meta: _packMeta(t), flights: _packFlights(t), items};
      return `<div class="pack-head">
          <span class="pack-toggle" id="pack-toggle-${id}" onclick="togglePackOpen(${id})" title="Ein-/ausklappen">${open?'▾':'▸'}</span>
          <div class="dsec" style="margin:0"><svg class="i"><use href="#i-luggage"/></svg> Packliste</div>
          <span class="cnt">${items.length}/${MAX_PACKING_ITEMS} · ${doneCount} erledigt · ${items.length-doneCount} offen</span>
          <button class="btn sec" onclick="printPacking()"><svg class="i"><use href="#i-print"/></svg> Drucken</button>
          <button class="btn sec" onclick="openPackTemplate(${id})" title="Die Vorlage bearbeiten, aus der neue Packlisten (und „Zurücksetzen") erzeugt werden"><svg class="i"><use href="#i-pencil"/></svg> Vorlage</button>
          <span class="pack-reset" onclick="resetPacking(${id})">↺ Zurücksetzen</span>
        </div>
        <div class="pack-body" id="pack-body-${id}" style="${open?'':'display:none'}">
          <div class="pack-wrap">${catsHtml}</div>
          ${newCatRow}
        </div>`;
    }

    // — Packlisten-Vorlage bearbeiten: einfaches Textformat, eine Kategorie pro
    //   "# Name"-Zeile, darunter je Zeile ein Item. Gilt für neue Packlisten und
    //   "Zurücksetzen"; bestehende Packlisten nicht vergangener Reisen werden
    //   abgeglichen (neue Items dazu, entfernte raus, Abgehaktes/Eigenes bleibt). —
    async function openPackTemplate(tripId){
      let d;
      try { const r = await fetch(api('/api/packing-template')); if(!r.ok) throw 0; d = await r.json(); }
      catch(e){ toast('Vorlage konnte nicht geladen werden'); return; }
      const text = Object.entries(d.template||{}).map(([cat,items])=>'# '+cat+'\n'+items.join('\n')).join('\n\n');
      const box = $('#trip-detail');
      box.innerHTML = `<h3><svg class="i"><use href="#i-pencil"/></svg> Packlisten-Vorlage${d.custom?' <span class="hint">(angepasst)</span>':''}</h3>
        <div class="hint" style="margin:4px 0 8px">Eine Kategorie beginnt mit <code># Name</code>, darunter je Zeile ein Item (max. 70 gesamt, damit der Ausdruck auf eine A4-Seite passt). Die Vorlage gilt für Packlisten neuer Reisen und beim „↺ Zurücksetzen". Bestehende Listen kommender Reisen werden abgeglichen: neue Items kommen dazu, entfernte fallen weg — abgehakte und selbst ergänzte Items bleiben. Vergangene Reisen bleiben unverändert.</div>
        <textarea id="pack-tpl-text" class="reiseb-text" rows="18" spellcheck="false">${esc(text)}</textarea>
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
          <button class="btn" onclick="savePackTemplate(${tripId})"><svg class="i"><use href="#i-save"/></svg> Vorlage speichern</button>
          <button class="btn sec" onclick="resetPackTemplate(${tripId})">↺ Standard-Vorlage wiederherstellen</button>
          <button class="btn sec" onclick="showTripDetail(${tripId})">Zurück</button>
        </div>`;
      box.style.display='block';
      box.scrollIntoView({behavior:'smooth', block:'nearest'});
    }
    function parsePackTemplate(text){
      const tpl = {}; let cat = null;
      for(const raw of (text||'').split('\n')){
        const line = raw.trim(); if(!line) continue;
        if(line.startsWith('#')){ cat = line.replace(/^#+\s*/,'').trim(); if(cat && !tpl[cat]) tpl[cat] = []; }
        else if(cat) tpl[cat].push(line);
      }
      for(const c of Object.keys(tpl)) if(!tpl[c].length) delete tpl[c];
      return tpl;
    }
    async function savePackTemplate(tripId){
      const tpl = parsePackTemplate($('#pack-tpl-text').value);
      const n = Object.values(tpl).reduce((a,b)=>a+b.length,0);
      if(!n){ toast('Vorlage ist leer — mindestens eine Kategorie („# Name") mit einem Item'); return; }
      if(n>MAX_PACKING_ITEMS){ toast('Zu viele Items ('+n+') — max. '+MAX_PACKING_ITEMS+', damit der Ausdruck auf eine Seite passt'); return; }
      let d=null;
      try { const r = await fetch(api('/api/packing-template'), {method:'POST',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({template: tpl})}); if(r.ok) d = await r.json(); } catch(e){}
      if(!d){ toast('Speichern fehlgeschlagen'); return; }
      toast('Vorlage gespeichert ✓'+packSyncNote(d.synced_trips));
      showTripDetail(tripId);
    }
    function packSyncNote(n){
      return n ? ' — '+n+' bestehende Reise'+(n===1?'':'n')+' aktualisiert' : '';
    }
    async function resetPackTemplate(tripId){
      if(!confirm('Eigene Vorlage verwerfen und die Standard-Vorlage verwenden?')) return;
      let d=null;
      try { const r = await fetch(api('/api/packing-template'), {method:'POST',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({template: null})}); if(r.ok) d = await r.json(); } catch(e){}
      toast('Standard-Vorlage aktiv'+packSyncNote(d && d.synced_trips));
      openPackTemplate(tripId);
    }

    function togglePackOpen(id){
      const open = !(_packOpenState[id] === true);
      _packOpenState[id] = open;
      const el = $('#pack-body-'+id), btn = $('#pack-toggle-'+id);
      if(el) el.style.display = open ? '' : 'none';
      if(btn) btn.textContent = open ? '▾' : '▸';
    }

    function togglePackItem(tid, iid, checked){
      fetch(api('/api/trips/'+tid+'/packing/'+iid), {method:'PATCH',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({checked})})
        .then(()=>showTripDetail(tid));
    }
    function renamePackItem(tid, iid, text){
      const label = (text||'').trim();
      if(!label){ showTripDetail(tid); return; }
      fetch(api('/api/trips/'+tid+'/packing/'+iid), {method:'PATCH',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({label})})
        .then(()=>showTripDetail(tid));
    }
    async function _postPackItem(tid, category, label){
      const r = await fetch(api('/api/trips/'+tid+'/packing'), {method:'POST',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({category, label})});
      if(r.status===409){ toast('Packliste voll (max. '+MAX_PACKING_ITEMS+' Einträge, damit sie auf eine Seite passt)'); return; }
      showTripDetail(tid);
    }
    function addPackItem(tid, category, inputEl){
      const label = (inputEl.value||'').trim();
      if(!label) return;
      _postPackItem(tid, category, label);
    }
    function addPackItemNewCat(tid){
      const category = ($('#pack-newcat-'+tid).value||'').trim();
      const label = ($('#pack-newlabel-'+tid).value||'').trim();
      if(!category || !label) return;
      _postPackItem(tid, category, label);
    }
    function deletePackItem(tid, iid){
      fetch(api('/api/trips/'+tid+'/packing/'+iid), {method:'DELETE'}).then(()=>showTripDetail(tid));
    }
    function resetPacking(tid){
      if(!confirm('Packliste auf Vorlage zurücksetzen? Eigene Einträge und Haken gehen verloren.')) return;
      fetch(api('/api/trips/'+tid+'/packing/reset'), {method:'POST'})
        .then(()=>{ toast('Packliste zurückgesetzt'); showTripDetail(tid); });
    }
    function printPacking(){
      if(!_lastPack) return;
      const groups = _groupPacking(_lastPack.items);
      const buildCat = g=>`<div class="pp-cat"><h4>${esc(g.cat)}</h4>${
        g.items.map(it=>`<div class="pp-item">${it.checked?'☑':'☐'} ${esc(it.label)}</div>`).join('')
      }</div>`;
      const catsHtml = _splitColumns(groups)
        .map(col=>`<div class="pp-col">${col.map(buildCat).join('')}</div>`).join('');
      const flightsHtml = (_lastPack.flights||[]).length
        ? `<div class="pp-flights">${_lastPack.flights.map(f=>`<div><svg class="i"><use href="#i-plane"/></svg> ${esc(f)}</div>`).join('')}</div>` : '';
      $('#pack-print-area').innerHTML = `<div class="pp-head"><h1>TUIWatch — Packliste</h1>
          <div class="pp-meta">${esc(_lastPack.title)}${_lastPack.meta?' · '+esc(_lastPack.meta):''}</div>
          ${flightsHtml}</div>
        <div class="pp-wrap">${catsHtml}</div>`;
      window.print();
    }

    // — PDF-Debug: bereinigter Text + erkannt/leer je Feld (nur für den Angemeldeten,
    //   Inhalte können persönliche Daten enthalten und werden nirgends geloggt) —
    // Manuell zuordenbare Felder (Whitelist = _MANUAL_TRIP_KEYS im Backend);
    // warn = check_fields-Label, über das die Zeile als "fehlend" hervorgehoben wird.
    const DBG_FIELDS = [
      {key:'buchungsnummer', label:'Buchungsnummer', warn:'Buchungsnummer', get:d=>d.buchungsnummer},
      {key:'buchungsdatum', label:'Buchungsdatum', warn:'Buchungsdatum', ph:'TT.MM.JJJJ', get:d=>d.buchungsdatum},
      {key:'reiseziel', label:'Reiseziel', warn:'Reiseziel', get:d=>d.reiseziel},
      {key:'hotel_name', label:'Hotel', warn:'Hotel', get:d=>(d.hotel||{}).name},
      {key:'reisezeitraum_von', label:'Anreise', warn:'Reisezeitraum', ph:'TT.MM.JJJJ', get:d=>(d.reisezeitraum||{}).von},
      {key:'reisezeitraum_bis', label:'Abreise', warn:'Reisezeitraum', ph:'TT.MM.JJJJ', get:d=>(d.reisezeitraum||{}).bis},
      {key:'naechte', label:'Nächte', warn:'Nächte', num:true,
       hint:'Bei vollständiger An-+Abreise wird die Zahl daraus berechnet', get:d=>d.naechte},
      {key:'verpflegung', label:'Verpflegung', warn:'Verpflegung', get:d=>d.verpflegung},
      {key:'gesamtpreis', label:'Gesamtpreis €', warn:'Gesamtpreis', ph:'1.234,56', get:d=>d.gesamtpreis},
      {key:'reisende_anzahl', label:'Reisende (Anzahl)', warn:'Reisende', num:true,
       hint:'Greift nur, wenn der Parser keine Reisenden erkannt hat', get:d=>(d.reisende||[]).length||''},
      {key:'anzahlung_betrag', label:'Anzahlung €', ph:'1.234,56', get:d=>(d.anzahlung||{}).betrag},
      {key:'anzahlung_faelligkeit', label:'Anzahlung fällig', ph:'TT.MM.JJJJ', get:d=>(d.anzahlung||{}).faelligkeit},
      {key:'restzahlung_betrag', label:'Restzahlung €', ph:'1.234,56', get:d=>(d.restzahlung||{}).betrag},
      {key:'restzahlung_faelligkeit', label:'Restzahlung fällig', ph:'TT.MM.JJJJ', get:d=>(d.restzahlung||{}).faelligkeit},
    ];
    let _dbgTid = null, _dbgTitle = '', _dbgManual = {};
    function dbgFieldRow(f, d){
      const cur = f.get(d.data||{});
      const ov = _dbgManual[f.key];
      return `<div class="dbg-row">
        <span class="dbg-lbl">${ov!=null?'<svg class="i"><use href="#i-pencil"/></svg> ':''}${esc(f.label)}${f.hint?` <span class="hint" title="${esc(f.hint)}">ⓘ</span>`:''}</span>
        <span class="dbg-cur" title="Aktueller Wert">${cur!=null&&cur!==''?esc(String(cur)):'–'}</span>
        <input class="dbg-in" id="dbg-in-${f.key}" ${f.num?'type="number" min="1"':'type="text"'}
          placeholder="${esc(f.ph||'')}" value="${ov!=null?esc(String(ov)):''}">
        <button class="btn sec" onmousedown="event.preventDefault()" onclick="dbgTakeSelection('${f.key}')"
          title="Im PDF-Auszug unten markierten Text in dieses Feld übernehmen">⇦ Auswahl</button>
      </div>`;
    }
    function dbgExtraRow(e){
      e = e || {};
      return `<tr>
        <td><input class="dbg-ex-typ" value="${esc(e.typ||'')}" placeholder="z. B. Handgepäck"></td>
        <td><input class="dbg-ex-det" value="${esc(e.details||e.plaetze||e.gewicht||e.strecke||'')}" placeholder="Details"></td>
        <td style="width:60px"><input class="dbg-ex-anz" type="number" min="1" value="${e.anzahl!=null?esc(String(e.anzahl)):''}" placeholder="1"></td>
        <td style="width:90px"><input class="dbg-ex-preis" value="${esc(e.preis||'')}" placeholder="15,00"></td>
        <td style="width:26px"><span style="cursor:pointer" title="Zeile entfernen" onclick="this.closest('tr').remove()">×</span></td>
      </tr>`;
    }
    function dbgExtraAdd(){ $('#dbg-ex-rows').insertAdjacentHTML('beforeend', dbgExtraRow()); }
    function dbgRabattRow(r){
      r = r || {};
      return `<tr>
        <td><input class="dbg-rb-code" value="${esc(r.code||'')}" placeholder="z. B. SAVE150"></td>
        <td style="width:110px"><input class="dbg-rb-betrag" value="${esc(r.betrag||'')}" placeholder="-150,00"></td>
        <td style="width:26px"><span style="cursor:pointer" title="Zeile entfernen" onclick="this.closest('tr').remove()">×</span></td>
      </tr>`;
    }
    function dbgRabattAdd(){ $('#dbg-rb-rows').insertAdjacentHTML('beforeend', dbgRabattRow()); }
    function renderTripDebug(d, title, tid){
      if(!d || !d.ok){ toast(d&&d.error==='text_failed'?'Debug: Text konnte nicht aus der PDF extrahiert werden':'Debug fehlgeschlagen'); return; }
      _dbgTid = tid!=null?tid:null; _dbgTitle = title; _dbgManual = d.manual||{};
      const fields = (d.fields||[]).map(f=>`<span class="dbg-f ${f.manual?'manual':(f.ok?'ok':'miss')}">${f.manual?'<svg class="i"><use href="#i-pencil"/></svg>':(f.ok?'✓':'<svg class="i"><use href="#i-warn"/></svg>')} ${esc(f.label)}</span>`).join('');
      const err = d.parse_error?`<div class="trip-warn"><svg class="i"><use href="#i-warn"/></svg> Parser abgebrochen: ${esc(d.parse_error)}</div>`:'';
      const json = d.data?`<details class="dbg-sec"><summary>Geparstes JSON anzeigen</summary><pre class="dbg-pre">${esc(JSON.stringify(d.data,null,2))}</pre></details>`:'';
      let editor = '';
      if(tid!=null){
        const warns = d.warnings||[];
        const missing = DBG_FIELDS.filter(f=>f.warn&&warns.includes(f.warn));
        const rest = DBG_FIELDS.filter(f=>!missing.includes(f));
        const extras = (_dbgManual.extras) || (d.data&&d.data.extras) || [];
        const rabatte = (_dbgManual.rabatte) || (d.data&&d.data.rabatte) || [];
        editor = `<div class="dbg-edit">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <div class="dsec" style="margin:0"><svg class="i"><use href="#i-pencil"/></svg> Felder manuell zuordnen</div>
            <button class="btn sec ai-feature" onclick="dbgAiSuggest()" title="KI liest das gespeicherte PDF und schlägt Werte für die leeren Felder vor — nichts wird automatisch gespeichert, du prüfst und speicherst selbst"><svg class="i"><use href="#i-ai"/></svg> KI-Vorschläge</button>
          </div>
          <div class="hint" style="margin:2px 0 6px">Text im PDF-Auszug unten markieren und per „⇦ Auswahl" übernehmen — oder direkt eintippen. Leeres Feld speichern = Zuordnung löschen (Parser-Wert gilt wieder). Manuelle Werte überleben „Neu einlesen" und erneuten Import.</div>
          ${missing.map(f=>dbgFieldRow(f,d)).join('')}
          ${missing.length&&rest.length?`<details class="dbg-sec"><summary>Weitere Felder überschreiben (${rest.length})</summary>${rest.map(f=>dbgFieldRow(f,d)).join('')}</details>`:rest.map(f=>dbgFieldRow(f,d)).join('')}
          <details class="dbg-sec" ${_dbgManual.extras?'open':''}><summary>Extras überschreiben${_dbgManual.extras?' <svg class="i"><use href="#i-pencil"/></svg> (manuell gesetzt)':''}</summary>
            <label style="display:flex;gap:6px;align-items:center;font-size:.8rem;margin:6px 0"><input type="checkbox" id="dbg-ex-on" ${_dbgManual.extras?'checked':''}> Extras-Liste manuell festlegen (ersetzt die erkannten Extras komplett)</label>
            <table class="tdt dbg-ex-tbl"><tr><th>Typ</th><th>Details</th><th>Anz.</th><th>Preis €</th><th></th></tr>
              <tbody id="dbg-ex-rows">${extras.map(dbgExtraRow).join('')}</tbody></table>
            <button class="btn sec" onclick="dbgExtraAdd()" style="margin-top:4px">＋ Zeile</button>
          </details>
          <details class="dbg-sec" ${_dbgManual.rabatte||_dbgManual.rabatt_inklusive?'open':''}><summary>Rabatte überschreiben${_dbgManual.rabatte||_dbgManual.rabatt_inklusive?' <svg class="i"><use href="#i-pencil"/></svg> (manuell gesetzt)':''}</summary>
            <label style="display:flex;gap:6px;align-items:center;font-size:.8rem;margin:6px 0"><input type="checkbox" id="dbg-rb-ink" ${_dbgManual.rabatt_inklusive?'checked':''}> Rabatt ist bereits im Reisepreis enthalten <span class="hint" title="Manche TUI-PDFs weisen den Rabatt nur informativ aus — er steckt schon im ausgewiesenen Preis. Dann wird er NICHT zum Brutto-Paketpreis zurückgerechnet.">ⓘ</span></label>
            <label style="display:flex;gap:6px;align-items:center;font-size:.8rem;margin:6px 0"><input type="checkbox" id="dbg-rb-on" ${_dbgManual.rabatte?'checked':''}> Rabatt-Liste manuell festlegen (ersetzt die erkannten Rabatte komplett)</label>
            <table class="tdt dbg-ex-tbl"><tr><th>Code</th><th>Betrag €</th><th></th></tr>
              <tbody id="dbg-rb-rows">${rabatte.map(dbgRabattRow).join('')}</tbody></table>
            <button class="btn sec" onclick="dbgRabattAdd()" style="margin-top:4px">＋ Zeile</button>
          </details>
          <div style="margin-top:8px"><button class="btn" onclick="dbgSaveFields()"><svg class="i"><use href="#i-save"/></svg> Zuordnung speichern</button></div>
        </div>`;
      }
      const box = $('#trip-detail');
      box.innerHTML = `<h3><svg class="i"><use href="#i-search"/></svg> Debug — ${esc(title)}</h3>
        <div style="margin-bottom:6px"><button class="btn sec" onclick="$('#trip-detail').style.display='none'">schließen</button></div>
        ${err}
        <div class="dbg-fields">${fields}</div>
        ${editor}
        <div class="dsec">Bereinigter PDF-Text (Basis der Feld-Erkennung)</div>
        <div class="hint" style="margin:0 0 6px">Wenn TUI das Layout geändert hat: diesen Text kopieren, persönliche Daten anonymisieren und als neuer Testfall unter <code>tests/fixtures/trips/</code> ablegen — der Test zeigt dann exakt das kippende Feld.</div>
        <pre class="dbg-pre" id="dbg-text">${esc(d.cleaned_text||'')}</pre>
        ${json}`;
      box.style.display='block';
      box.scrollIntoView({behavior:'smooth', block:'nearest'});
    }
    async function dbgAiSuggest(){
      if(_dbgTid==null) return;
      await ensureAiProviderLoaded();
      toast(aiProviderName('trips')+' liest das PDF…');
      let d;
      try {
        const r = await fetch(api('/api/trips/'+_dbgTid+'/fields/suggest'), {method:'POST'});
        d = await r.json().catch(()=>({})); if(!r.ok) throw d;
      } catch(e){
        toast(e&&e.error==='no_api_key'?'Kein KI-API-Key hinterlegt':'KI-Vorschlag fehlgeschlagen');
        return;
      }
      let n = 0;
      for(const [k,v] of Object.entries(d.suggestions||{})){
        const inp = $('#dbg-in-'+k);
        if(inp && !inp.value.trim()){ inp.value = String(v); n++; }
      }
      toast(n ? 'KI hat '+n+' Feld(er) vorgeschlagen — bitte prüfen, dann „Zuordnung speichern"'
              : 'Keine neuen Vorschläge (Felder schon gefüllt oder nichts gefunden)');
    }
    function dbgTakeSelection(key){
      const s = String(window.getSelection()||'').trim();
      if(!s){ toast('Erst Text im PDF-Auszug markieren'); return; }
      const inp = $('#dbg-in-'+key); if(inp){ inp.value = s; }
    }
    async function dbgSaveFields(){
      if(_dbgTid==null) return;
      const fields = {};
      for(const f of DBG_FIELDS){
        const inp = $('#dbg-in-'+f.key); if(!inp) continue;
        const v = inp.value.trim();
        const ov = _dbgManual[f.key];
        if(v && String(ov!=null?ov:'') !== v) fields[f.key] = f.num?parseInt(v,10):v;
        else if(!v && ov!=null) fields[f.key] = null;   // Zuordnung löschen
      }
      const exOn = $('#dbg-ex-on') && $('#dbg-ex-on').checked;
      if(exOn){
        const rows = [...document.querySelectorAll('#dbg-ex-rows tr')].map(tr=>({
          typ: tr.querySelector('.dbg-ex-typ').value.trim(),
          details: tr.querySelector('.dbg-ex-det').value.trim(),
          anzahl: tr.querySelector('.dbg-ex-anz').value.trim(),
          preis: tr.querySelector('.dbg-ex-preis').value.trim(),
        })).filter(r=>r.typ);
        fields.extras = rows;
      } else if(_dbgManual.extras){
        fields.extras = null;   // Häkchen entfernt → Parser-Extras gelten wieder
      }
      const rbOn = $('#dbg-rb-on') && $('#dbg-rb-on').checked;
      if(rbOn){
        fields.rabatte = [...document.querySelectorAll('#dbg-rb-rows tr')].map(tr=>({
          code: tr.querySelector('.dbg-rb-code').value.trim(),
          betrag: tr.querySelector('.dbg-rb-betrag').value.trim(),
        })).filter(r=>r.code);
      } else if(_dbgManual.rabatte){
        fields.rabatte = null;   // Häkchen entfernt → Parser-Rabatte gelten wieder
      }
      const rbInk = $('#dbg-rb-ink') && $('#dbg-rb-ink').checked;
      if(rbInk && !_dbgManual.rabatt_inklusive) fields.rabatt_inklusive = true;
      else if(!rbInk && _dbgManual.rabatt_inklusive) fields.rabatt_inklusive = null;
      if(!Object.keys(fields).length){ toast('Keine Änderungen'); return; }
      let d; try {
        const r = await fetch(api('/api/trips/'+_dbgTid+'/fields'), {method:'PATCH',
          headers:{'Content-Type':'application/json'}, body:JSON.stringify({fields})});
        d = await r.json().catch(()=>({})); if(!r.ok) throw d;
      } catch(e){
        toast(e&&e.error==='invalid_value'?('Ungültiger Wert für „'+(e.field||'?')+'"'):'Speichern fehlgeschlagen');
        return;
      }
      toast(d.warnings&&d.warnings.length?'Gespeichert — weiterhin nicht erkannt: '+d.warnings.join(', '):'Zuordnung gespeichert ✓');
      await loadTrips();
      showTripDebug(_dbgTid, _dbgTitle);
    }
    async function showTripDebug(id, title){
      let d=null;
      try { const r = await fetch(api('/api/trips/'+id+'/debug')); if(r.ok) d = await r.json(); } catch(e){}
      renderTripDebug(d, title||('Reise #'+id), id);
    }
    async function debugUpload(f){
      const fd = new FormData(); fd.append('pdf', f);
      let d=null;
      try { const r = await fetch(api('/api/trips/debug'), {method:'POST', body:fd}); if(r.ok) d = await r.json(); } catch(e){}
      renderTripDebug(d, f.name||'Upload');
    }

    async function delTrip(id){
      if(!confirm('Diese Reise inkl. gespeicherter PDF wirklich löschen?')) return;
      let ok=false;
      try { const r = await fetch(api('/api/trips/'+id), {method:'DELETE'}); ok = r.ok; } catch(e){}
      if(ok){ $('#trip-detail').style.display='none'; toast('Reise gelöscht'); loadTrips(); }
      else toast('Löschen fehlgeschlagen');
    }

    // Drag & Drop für PDF-Import
    (function(){
      const dz = $('#trips-drop'); if(!dz) return;
      ['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev, e=>{ e.preventDefault(); dz.classList.add('drag'); }));
      ['dragleave','drop'].forEach(ev=>dz.addEventListener(ev, e=>{ e.preventDefault(); dz.classList.remove('drag'); }));
      dz.addEventListener('drop', e=>{ const f=e.dataTransfer&&e.dataTransfer.files; if(f&&f.length){ const inp=$('#trip-file'); inp.files=f; importTrip(inp); } });
    })();

    // — Reiseziel-Picker (Drilldown) —
    async function loadDest(parent){
      try { return await fetch(api('/api/destinations'+(parent?('?parent='+parent):''))).then(r=>r.json()); }
      catch(e){ return null; }
    }
    async function openDestPicker(){
      const p = $('#dest-panel'); p.style.display='block';
      p.innerHTML = '<div class="cmp-load">Lade Reiseziele…</div>';
      destStack = []; destNode = null;
      destData = await loadDest(null);
      if(!destData){ p.innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Reiseziele nicht abrufbar.</div>'; return; }
      renderDest();
    }
    function renderDestRows(){
      const q = ($('#dest-search')?$('#dest-search').value:'').trim().toLowerCase();
      const items = (destData.items||[]).filter(it => !q || (it.label||'').toLowerCase().includes(q));
      const rows = items.map(it=>
        `<div class="dest-row" onclick="destDrill(${it.giata}, '${jsArg(it.label)}')">
           <span>${esc(it.label)}</span>
           <span><button class="btn sec" onclick="event.stopPropagation();selectDest(${it.giata}, '${jsArg(it.label)}')">wählen</button> <span class="chev">›</span></span>
         </div>`).join('');
      const box = $('#dest-rows'); if(box) box.innerHTML = rows ||
        `<div class="cmp-load">${q?'Kein Treffer für „'+esc(q)+'".':'Keine Unterregionen.'}</div>`;
    }
    // Globale Suche über ALLE Ebenen (z. B. „Kanarische Inseln" ohne erst Spanien
    // zu öffnen). Nutzt den gecachten Reiseziel-Index im Backend.
    let destSearchTimer = null, destSearchToken = 0;
    function destSearch(){
      const q = ($('#dest-search')?$('#dest-search').value:'').trim();
      clearTimeout(destSearchTimer);
      if(q.length < 2){ renderDestRows(); return; }  // kurze Eingabe → aktuelle Ebene
      destSearchTimer = setTimeout(async ()=>{
        const token = ++destSearchToken;
        const box = $('#dest-rows'); if(box) box.innerHTML = '<div class="cmp-load">Suche…</div>';
        let d=null;
        try { d = await fetch(api('/api/destinations/search?q='+encodeURIComponent(q))).then(r=>r.json()); } catch(e){}
        if(token !== destSearchToken || !box) return;  // veraltete Antwort verwerfen
        if(!d){ box.innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Suche fehlgeschlagen.</div>'; return; }
        if(!d.ready && d.building){ box.innerHTML = '<div class="cmp-load">Reiseziel-Index wird aufgebaut – einen Moment…</div>'; return; }
        const items = d.items||[];
        box.innerHTML = items.map(it=>
          `<div class="dest-row" onclick="selectDest(${it.giata}, '${jsArg(it.label)}')">
             <span>${esc(it.label)}${it.path?(' <span class="chev" style="font-weight:400;font-size:.82em">— '+esc(it.path)+'</span>'):''}</span>
             <span><button class="btn sec" onclick="event.stopPropagation();selectDest(${it.giata}, '${jsArg(it.label)}')">wählen</button></span>
           </div>`).join('') || `<div class="cmp-load">Kein Treffer für „${esc(q)}".</div>`;
      }, 250);
    }
    function renderDest(){
      const p = $('#dest-panel');
      const back = destStack.length?'<button class="btn sec" onclick="destBack()">‹ zurück</button>':'';
      const title = destNode?('<b>'+esc(destNode.label)+'</b>'):'<b>Reiseziel wählen</b>';
      const whole = destNode?(`<button class="btn" onclick="selectDest(${destNode.giata}, '${jsArg(destNode.label)}')">✓ Ganze Region wählen</button>`):'';
      p.innerHTML = `<div class="dest-head">${back}${title}${whole}
          <span style="flex:1"></span><button class="btn sec" onclick="$('#dest-panel').style.display='none'">schließen</button></div>
        <input type="text" id="dest-search" class="dest-search" placeholder="Reiseziel suchen (alle Ebenen, z. B. Kanarische Inseln)…" autocomplete="off" oninput="destSearch()">
        <div id="dest-rows"></div>`;
      renderDestRows();
      const si = $('#dest-search'); if(si) si.focus();
    }
    async function destDrill(giata, label){
      const sub = await loadDest(giata);
      if(!sub || !(sub.items&&sub.items.length)){ selectDest(giata, label); return; }
      destStack.push({node:destNode, data:destData});
      destNode = {giata, label}; destData = sub; renderDest();
    }
    function destBack(){ const prev=destStack.pop(); if(!prev) return; destNode=prev.node; destData=prev.data; renderDest(); }
    function selectDest(giata, label){
      srchDest = {giata, label};
      const b = $('#srch-dest'); b.textContent = label; b.classList.add('set');
      $('#dest-panel').style.display='none';
    }

    // — Gespeicherte Suchen (in der DB, geräteübergreifend) —
    let srchFavs = [];
    async function renderFavs(){
      try { const d = await fetch(api('/api/searches')).then(r=>r.json()); srchFavs = d.searches||[]; }
      catch(e){ srchFavs = []; }
      $('#srch-favsel').innerHTML = '<option value="">– gespeicherte Suche wählen –</option>'
        // Abo-Glocke hinter den Namen: davor schob sie die Namen der Abos gegenüber
        // den übrigen Einträgen ein und zerriss die linke Kante der Liste.
        + srchFavs.map(f=>`<option value="${f.id}">${esc(f.name)}${f.watch?' 🔔':''}</option>`).join('');
      favBtnState();
    }
    // „Änderungen speichern" nur aktiv, wenn eine gespeicherte Suche gewählt ist;
    // zusätzlich die Suchabo-Zeile (Beobachten + Schwellenpreis) befüllen/verstecken.
    function favBtnState(){
      const id = $('#srch-favsel').value;
      const b = $('#srch-favupd'); if(b) b.disabled = !id;
      const row = $('#srch-watchrow'); if(!row) return;
      const fav = srchFavs.find(x=>String(x.id)===String(id));
      if(!fav){ row.style.display='none'; return; }
      row.style.display='flex';
      row.classList.toggle('active', !!fav.watch);
      $('#watch-on').checked = !!fav.watch;
      $('#watch-max').value = fav.max_price!=null?Math.round(fav.max_price):'';
      $('#watch-hours').value = fav.check_hours ? String(fav.check_hours) : '';
      const hits = fav.hits||[];
      const avail = !fav.max_price;   // ohne Schwelle: Verfügbarkeits-Alarm
      let info = '';
      if(fav.watch){
        if(avail){
          info = hits.length
            ? `<a href="#" onclick="showWatchHits(${fav.id});return false">${hits.length} Hotel(s) buchbar — anzeigen</a>`
            : 'noch keine Angebote — Meldung, sobald welche da sind';
        } else {
          info = hits.length
            ? `<a href="#" onclick="showWatchHits(${fav.id});return false">${hits.length} Hotel(s) ≤ ${eur(fav.max_price)} — anzeigen</a>`
            : 'aktuell kein Hotel unter der Schwelle';
        }
        if(fav.last_checked) info += ' · geprüft '+ago(fav.last_checked);
      }
      $('#watch-info').innerHTML = info;
    }
    async function watchSave(){
      const id = $('#srch-favsel').value;
      if(!id){ toast('Bitte eine gespeicherte Suche wählen'); return; }
      const on = $('#watch-on').checked;
      const mx = parseFloat($('#watch-max').value)||0;
      const hours = parseInt($('#watch-hours').value)||null;
      let ok=false;
      try {
        const r = await fetch(api('/api/searches/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({watch:on, max_price:mx||null, check_hours:hours})});
        ok = r.ok;
      } catch(e){}
      if(!ok){ toast('Speichern fehlgeschlagen'); return; }
      toast(!on ? 'Suchabo deaktiviert'
        : (mx>0 ? 'Suchabo aktiv — erster Lauf startet'
                : 'Verfügbarkeits-Alarm aktiv — Meldung, sobald es Angebote gibt'));
      await renderFavs(); $('#srch-favsel').value=id; favBtnState();
      if(on) watchCheckNow(true);
    }
    async function watchCheckNow(quiet){
      const id = $('#srch-favsel').value; if(!id) return;
      if(quiet!==true) toast('Suchabo wird geprüft…');
      let r, d;
      try { r = await fetch(api('/api/searches/'+id+'/check'), {method:'POST'}); d = await r.json().catch(()=>({})); }
      catch(e){ toast('Prüfen fehlgeschlagen'); return; }
      if(r.status===400){ toast('Suchabo zuerst aktivieren (Beobachten anhaken, Übernehmen)'); return; }
      if(r.status===429){ toast('Bitte kurz warten ('+(d.retry_after||30)+'s) — gerade erst geprüft'); return; }
      if(!r.ok){ toast('Prüfen fehlgeschlagen — Suche nicht ausführbar'); return; }
      const favNow = srchFavs.find(x=>String(x.id)===String(id));
      const availMode = favNow && !favNow.max_price;
      toast((d.hits||[]).length+(availMode ? ' Hotel(s) buchbar' : ' Hotel(s) unter der Schwelle')
            +(d.new?(' ('+d.new+' neu gemeldet)'):''));
      await renderFavs(); $('#srch-favsel').value=id; favBtnState();
      if((d.hits||[]).length) showWatchHits(parseInt(id));
    }
    // Treffer eines Suchabos in der normalen Ergebnisliste anzeigen
    function showWatchHits(favId){
      const fav = srchFavs.find(x=>x.id===favId); if(!fav) return;
      srchResults = fav.hits||[]; srchTotal = srchResults.length; srchFetched = srchResults.length; srchFilter='';
      // Kriterien aus dem Abo selbst, nicht aus der Suchmaske — die Treffer stammen
      // aus dem gespeicherten Lauf und können ganz andere Parameter gehabt haben.
      const p = fav.payload || {};
      srchCriteria = {travellers: parseInt(p.trav)||null,
                      airports: p.airport ? [p.airport] : []};
      sortSearchResults(); renderSearch();
    }
    function curFav(){
      return { dest: srchDest, airport: $('#srch-airport').value,
        vom: $('#srch-vom').value, bis: $('#srch-bis').value,
        dur: $('#srch-dur').value, exact: $('#srch-exact').checked, trav: $('#srch-trav').value,
        tui: $('#srch-tui').checked, direct: $('#srch-direct').checked,
        adults_only: $('#srch-adults').checked,
        transfer_included: $('#srch-transfer').checked,
        boards: [...document.querySelectorAll('.srch-board:checked')].map(c=>c.value),
        location: [...document.querySelectorAll('.srch-loc:checked')].map(c=>+c.value),
        brands: [...document.querySelectorAll('.srch-brand:checked')].map(c=>c.value),
        airlines: selectedAirlines(),
        stars: $('#srch-stars').value, rec: $('#srch-rec').value,
        max_price: $('#srch-maxprice').value,
        qual_off: $('#srch-qual-off').checked };
    }
    async function saveFav(){
      if(!srchDest){ toast('Bitte zuerst ein Reiseziel wählen'); return; }
      const name = prompt('Name für die gespeicherte Suche:', srchDest.label||'Suche');
      if(name===null) return;
      let ok=false, newId=null;
      try {
        const r = await fetch(api('/api/searches'), {method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({name: name.trim()||srchDest.label, payload: curFav()})});
        ok = r.ok; if(ok){ newId = (await r.json()).id; }
      } catch(e){}
      if(ok){ await renderFavs(); if(newId!=null) $('#srch-favsel').value=newId; favBtnState(); toast('Suche gespeichert'); }
      else { toast('Speichern fehlgeschlagen'); }
    }
    // Gewählte gespeicherte Suche überschreiben — ohne Namensabfrage (Upsert per Name).
    async function updateFav(){
      const id = $('#srch-favsel').value;
      if(id===''){ toast('Keine gespeicherte Suche gewählt'); return; }
      if(!srchDest){ toast('Bitte zuerst ein Reiseziel wählen'); return; }
      const fav = srchFavs.find(x=>String(x.id)===String(id)); if(!fav) return;
      const payload = curFav();
      let ok=false;
      try {
        const r = await fetch(api('/api/searches'), {method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({name: fav.name, payload})});
        ok = r.ok;
      } catch(e){}
      if(ok){ await renderFavs(); $('#srch-favsel').value=id; favBtnState(); toast('Änderungen gespeichert');
        if(seriesChanged(fav.payload||{}, payload)) askSeriesReset(fav.name); }
      else { toast('Speichern fehlgeschlagen'); }
    }
    function loadFav(){
      favBtnState();
      const id = $('#srch-favsel').value; if(id==='') return;
      const fav = srchFavs.find(x=>String(x.id)===String(id)); if(!fav) return;
      const f = fav.payload||{};
      if(f.dest){ srchDest=f.dest; const b=$('#srch-dest'); b.textContent=f.dest.label; b.classList.add('set'); }
      if(f.airport){ ensureAirports().then(()=>{
        const a = $('#srch-airport'); a.value = f.airport;
        // Liste nicht geladen oder ohne diesen Code: sonst ginge er beim Speichern verloren
        if(a.value!==f.airport){ a.add(new Option(f.airport, f.airport)); a.value = f.airport; }
      }); }
      $('#srch-vom').value=f.vom||''; $('#srch-bis').value=f.bis||''; syncBisMin();
      $('#srch-dur').value=f.dur||7; $('#srch-exact').checked=!!f.exact; applyExact();
      $('#srch-trav').value=f.trav||2;
      $('#srch-tui').checked=f.tui!==false;
      $('#srch-direct').checked=!!f.direct;
      $('#srch-adults').checked=!!f.adults_only;
      $('#srch-transfer').checked=f.transfer_included!==false;
      document.querySelectorAll('.srch-board').forEach(c=>{ c.checked=(f.boards||[]).includes(c.value); });
      document.querySelectorAll('.srch-loc').forEach(c=>{ c.checked=(f.location||[]).includes(+c.value); });
      setBrands(f.brands||[]);
      ensureAirlines().then(()=>setAirlines(f.airlines||[]));
      $('#srch-stars').value=f.stars||''; $('#srch-rec').value=f.rec||'';
      $('#srch-maxprice').value=f.max_price||'';
      $('#srch-qual-off').checked=!!f.qual_off; toggleQualFilter();
    }
    async function delFav(){
      const id = $('#srch-favsel').value; if(id===''){ toast('Bitte eine gespeicherte Suche wählen'); return; }
      let ok=false;
      try { const r = await fetch(api('/api/searches/'+id), {method:'DELETE'}); ok = r.ok; } catch(e){}
      if(ok){ await renderFavs(); toast('Gespeicherte Suche gelöscht'); } else { toast('Löschen fehlgeschlagen'); }
    }

    // ── Klimatabelle des Reiseziels ───────────────────────────────────────────
    // Wird je Ziel EINMAL von der KI erzeugt und dauerhaft gespeichert: Klimawerte
    // sind langjährige Mittel, ein erneuter Abruf brächte nur Kosten. Der Abruf
    // startet automatisch nach einer Suche (sofern eine KI konfiguriert ist), damit
    // die Tabelle beim Klick sofort dasteht — dank Speicherung ist das je Ziel ein
    // einziger Aufruf, kein Dauerverbrauch.
    const MONTHS_DE = ['Januar','Februar','März','April','Mai','Juni','Juli','August',
                       'September','Oktober','November','Dezember'];
    let climateData = null;      // zuletzt geladene Tabelle {giata,label,ts,model,data}
    let climateBusy = false;
    // Offene Prompt-Vorschau: wird beim Schließen des Fensters aufgelöst (siehe
    // closeClimate). Ohne das hing der Ladebalken bis zum Neuladen der Seite.
    let _climatePreviewClose = null;

    function aiEnabled(){ return !document.body.classList.contains('ai-disabled'); }

    // Monate, die im gewählten Reisezeitraum liegen — die werden in der Tabelle
    // hervorgehoben, sonst sucht man sie in zwölf Zeilen.
    function searchMonths(){
      const vom = $('#srch-vom').value, bis = $('#srch-bis').value;
      if(!vom) return [];
      const a = new Date(vom+'T00:00:00'), b = new Date((bis||vom)+'T00:00:00');
      if(isNaN(a) || isNaN(b) || b < a) return [];
      const out = new Set();
      const cur = new Date(a.getFullYear(), a.getMonth(), 1);
      while(cur <= b && out.size < 12){ out.add(cur.getMonth()+1); cur.setMonth(cur.getMonth()+1); }
      return [...out];
    }
    async function fetchClimate(giata, label, {refresh=false, silent=false}={}){
      if(climateBusy) return null;
      climateBusy = true;
      // Waehrend des Abrufs sind Drucken/Markdown/E-Mail wirkungslos und „Erstellt am
      // …" zeigt noch den alten Stand. Die Fusszeile kommt in `finally` zurueck, also
      // auch nach einem Fehler — sonst fehlte der Knopf zum erneuten Versuch.
      if(!silent) $('#climate-foot').style.display = 'none';
      try {
        // Ohne refresh zuerst der billige Weg: gespeicherte Tabelle, kein KI-Aufruf.
        if(!refresh){
          try {
            const d = await fetch(api('/api/climate/'+giata)).then(r=>r.json());
            if(d && d.found){ climateData = d; return d; }
          } catch(e){}
          if(!aiEnabled()) return null;
        }
        await ensureAiProviderLoaded();
        const busy = aiProviderName('guide')+' stellt die Klimadaten zusammen…';
        if(!silent) $('#climate-body').innerHTML = progBar(busy);
        const body = {giata, label, refresh};
        // Der Hintergrund-Abruf nach einer Suche ist ein automatischer Lauf — dort
        // darf die Prompt-Vorschau (Option `ai_prompt_preview`) nicht aufpoppen,
        // genau wie bei Wochenüberblick, Aktionscodes und Auto-Tagging. Deshalb
        // gilt der Prompt hier als bestätigt.
        if(silent) body._prompt_confirmed = true;
        let resp, d;
        if(silent){
          resp = await fetch(api('/api/ai/climate'), {method:'POST',
            headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
          d = await resp.json().catch(()=>({}));
        } else {
          // Bei aktiver Prompt-Vorschau antwortet die Route erst mit dem Prompt
          // statt mit Daten. `aiFetchPreviewable` würde ihn in #ai-body rendern —
          // das KI-Fenster ist hier aber gar nicht offen, die Vorschau bliebe
          // unsichtbar und der Ladebalken liefe ewig. Deshalb der Kern mit eigenem
          // Renderer, der die Vorschau ins Klima-Fenster schreibt.
          const rp = await aiFetchPreviewCore(api('/api/ai/climate'), {method:'POST',
              headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)},
            promptText => new Promise(resolve => {
              $('#climate-body').innerHTML =
                '<div class="hint" style="margin:4px 0 6px"><svg class="i"><use href="#i-pencil"/></svg> Prompt vor dem Senden prüfen/bearbeiten:</div>'
                + promptPreviewBoxHtml(promptText);
              // Auch das Schließen des Fensters muss dieses Promise auflösen —
              // sonst bliebe climateBusy für immer true und jedes weitere Öffnen
              // hinge bei „Lade…" bis zum Neuladen der Seite.
              const done = v => { _climatePreviewClose = null; resolve(v); };
              _climatePreviewClose = () => done(null);
              $('#ai-pp-cancel').onclick = () => done(null);
              $('#ai-pp-send').onclick = () => done($('#ai-pp-ta').value);
            }),
            () => { $('#climate-body').innerHTML = progBar(busy); });
          if(rp.cancelled){
            $('#climate-body').innerHTML = '<div class="cmp-load">Abgebrochen.</div>';
            return null;
          }
          resp = rp.resp; d = rp.d;
        }
        if(!resp.ok){
          if(!silent) $('#climate-body').innerHTML = aiErrorBlock(aiErrorMsg(d.error), false);
          return null;
        }
        if(!d || !d.data || !(d.data.months||[]).length){
          if(!silent) $('#climate-body').innerHTML = aiErrorBlock(
            'Die KI hat keine vollständige Klimatabelle geliefert. Versuch es noch einmal.', true);
          return null;
        }
        climateData = d;
        loadClimateLabels();   // neu erzeugt → Knopf am Angebot grün markieren
        return d;
      } catch(e){
        if(!silent) $('#climate-body').innerHTML = aiErrorBlock('Klimadaten konnten nicht geladen werden.', false);
        return null;
      } finally {
        climateBusy = false;
        if(!silent) $('#climate-foot').style.display = '';
      }
    }
    // Zwei Panels übereinander mit gemeinsamer Monatsachse: Temperaturen (°C) als
    // Linien, Regentage als Säulen. Bewusst NICHT zwei y-Achsen in einem Bild —
    // verschiedene Einheiten auf einer Skala laden zu Fehldeutungen ein.
    const CLIM_MON_KURZ = ['J','F','M','A','M','J','J','A','S','O','N','D'];
    function climateChart(months, selMonths){
      const ms = months.slice().sort((a,b)=>(a.monat||0)-(b.monat||0));
      if(ms.length < 2) return '';
      // PADR muss das längste Endlabel tragen („Wasser" ≈ 40px bei 10px Schrift) —
      // ein Label, das nicht passt, wird nicht abgeschnitten, sondern bekommt Platz.
      const W=680, PADL=30, PADR=52, TOP=14, TH=150, GAP=26, RH=64;
      const BOT = TOP+TH+GAP+RH, H = BOT+18;
      const iw = W-PADL-PADR, step = iw/ms.length, cx = i => PADL + step*(i+0.5);
      const series = [
        {key:'temp_tag',   label:'Tag',    color:'var(--viz-2)'},
        {key:'temp_nacht', label:'Nacht',  color:'var(--viz-1)'},
        {key:'wasser',     label:'Wasser', color:'var(--viz-3)'},
      ];
      const vals = series.flatMap(s=>ms.map(m=>Number(m[s.key])||0)).filter(v=>v>0);
      // Kein Nullpunkt-Zwang: das gilt für Balken (Fläche = Menge), nicht für
      // Temperaturlinien. Bei 15–28 °C würde eine Achse ab 0 die Kurven zu einem
      // flachen Band zusammendrücken.
      const lo = Math.floor(Math.min(...vals)/5)*5, hi = Math.ceil(Math.max(...vals)/5)*5;
      const ty = v => TOP+TH - (v-lo)/((hi-lo)||1)*TH;
      const rainMax = Math.max(1, ...ms.map(m=>Number(m.regentage)||0));
      const ry = v => TOP+TH+GAP+RH - (v/rainMax)*RH;

      let g = '';
      for(let k=0;k<=4;k++){
        const v = lo + (hi-lo)*k/4, y = ty(v);
        g += `<line class="cc-grid" x1="${PADL}" y1="${y}" x2="${W-PADR}" y2="${y}"/>`
           + `<text class="cc-axis" x="${PADL-6}" y="${y+3}" text-anchor="end">${Math.round(v)}</text>`;
      }
      g += `<line class="cc-grid" x1="${PADL}" y1="${TOP+TH+GAP+RH}" x2="${W-PADR}" y2="${TOP+TH+GAP+RH}"/>`
         + `<text class="cc-axis" x="${PADL-6}" y="${TOP+TH+GAP+RH+3}" text-anchor="end">0</text>`
         + `<text class="cc-axis" x="${PADL-6}" y="${ry(rainMax)+3}" text-anchor="end">${rainMax}</text>`;

      // Säulen: max. 24px dick, 4px runde Kappe, 2px Luft zum Nachbarn über die Breite
      const bw = Math.min(24, step-6);
      const bars = ms.map((m,i)=>{
        const v = Number(m.regentage)||0, y = ry(v), h = TOP+TH+GAP+RH-y;
        return h < 0.5 ? '' :
          `<rect x="${(cx(i)-bw/2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" `
          + `height="${h.toFixed(1)}" rx="4" fill="var(--viz-1)" opacity=".55"/>`;
      }).join('');

      // Direktlabels am Linienende nur, wenn die Linien dort weit genug auseinander
      // liegen. Übereinandergeschobene Labels lösen sich optisch von ihrer Linie und
      // lesen sich als Rauschen — dann trägt die Legende die Identität allein
      // (zusammen mit Tooltip und Tabelle darunter).
      const endYs = series.map(s=>ty(Number(ms[ms.length-1][s.key])||0))
                          .filter(y=>!isNaN(y)).sort((a,b)=>a-b);
      const endLabels = endYs.every((y,i)=> i===0 || y-endYs[i-1] >= 12);
      const lines = series.map(s=>{
        const pts = ms.map((m,i)=>({x:cx(i), v:Number(m[s.key])||0}))
                      .filter(p=>p.v>0).map(p=>`${p.x.toFixed(1)},${ty(p.v).toFixed(1)}`);
        if(pts.length < 2) return '';
        const lv = Number(ms[ms.length-1][s.key])||0;
        const lbl = (endLabels && lv>0)
          ? `<text class="cc-end" x="${W-PADR+4}" y="${ty(lv)+3}">${esc(s.label)}</text>` : '';
        return `<polyline class="cc-line" points="${pts.join(' ')}" stroke="${s.color}"/>` + lbl;
      }).join('');

      const marks = ms.map((m,i)=>
        series.map(s=>{ const v=Number(m[s.key])||0; return v>0
          ? `<circle class="cc-dot cc-m${i}" cx="${cx(i).toFixed(1)}" cy="${ty(v).toFixed(1)}" r="4" fill="${s.color}" opacity="0"/>` : ''; }).join('')
      ).join('');

      // Hover-Zone je Monat über beide Panels — ein Ziel statt 48 winziger Punkte
      const bands = ms.map((m,i)=>
        `<rect class="cc-band" data-i="${i}" x="${(cx(i)-step/2).toFixed(1)}" y="${TOP-8}" `
        + `width="${step.toFixed(1)}" height="${(BOT-TOP+8).toFixed(1)}" rx="4"/>`).join('');

      const xlab = ms.map((m,i)=>{
        const on = selMonths.has(m.monat);
        return `<text class="cc-axis" x="${cx(i).toFixed(1)}" y="${H-4}" text-anchor="middle"`
          + (on ? ' style="fill:var(--text);font-weight:600"' : '') + `>`
          + `${CLIM_MON_KURZ[(m.monat||1)-1]}</text>`;
      }).join('');

      return '<div class="clim-legend">'
        + series.map(s=>`<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('')
        + '<span><i style="background:var(--viz-1);opacity:.55;height:8px;width:8px;border-radius:2px"></i>Regentage</span>'
        + '</div>'
        + '<div class="clim-tip" id="clim-tip">Fahre über einen Monat für die Werte.</div>'
        + `<svg class="climchart" viewBox="0 0 ${W} ${H}" role="img" `
        + 'aria-label="Klimadiagramm: Temperaturen und Regentage je Monat">'
        + g + bars + lines + marks + bands + xlab + '</svg>';
    }
    // Tooltip-Verhalten: die Werte des überfahrenen Monats als Textzeile über dem
    // Diagramm (statt schwebendem Kasten — im Modal ist der Platz knapp und die
    // Zeile bleibt auch per Tastatur/Touch lesbar).
    function climateChartHover(box, months){
      const ms = months.slice().sort((a,b)=>(a.monat||0)-(b.monat||0));
      const tip = box.querySelector('#clim-tip'); if(!tip) return;
      const base = tip.textContent;
      box.querySelectorAll('.cc-band').forEach(b=>{
        const i = +b.dataset.i, m = ms[i]; if(!m) return;
        const show = on => {
          box.querySelectorAll('.cc-m'+i).forEach(c=>c.setAttribute('opacity', on?'1':'0'));
          if(!on){ tip.textContent = base; return; }
          const p = [`<b>${esc(MONTHS_DE[(m.monat||1)-1])}</b>`,
                     `Tag ${m.temp_tag} °C`, `Nacht ${m.temp_nacht} °C`];
          if(m.wasser) p.push(`Wasser ${m.wasser} °C`);
          p.push(`${m.sonnenstunden} Sonnenstunden`, `${m.regentage} Regentage`);
          if(m.hinweis) p.push(esc(m.hinweis));
          tip.innerHTML = p.join(' · ');
        };
        b.addEventListener('mouseenter', ()=>show(true));
        b.addEventListener('mouseleave', ()=>show(false));
      });
    }
    // ── Markdown-Export (Reiseführer & Klimatabelle) ──────────────────────────
    // Zum Weiterverwenden in einer Wissens-/Notiz-Sammlung (z. B. MyPage): aus
    // dem JSON gebaut, nicht aus dem DOM — kopierter Bildschirmtext bringt sonst
    // Aufzählungszeichen, Tabellenrahmen und Symbole als Fließtext mit.
    // Quellen-Marker der KI ([3], [11]) fliegen raus, in einer Notiz sind sie tot.
    //
    // Nackte Adressen mitten im Satz („… mehr dazu (https://www.marcopolo.de/…)")
    // wandern ans Ende der Zeile und werden zu einem klickbaren Markdown-Link:
    // roher Text in Klammern ist in keinem Notiz-Programm anklickbar, und die
    // Herkunft wegzuwerfen wäre die schlechtere Antwort — ein Verweis auf eine
    // öffentliche Seite ist üblich und nachvollziehbar.
    function mdHost(url){
      try { return new URL(url).hostname.replace(/^www\./, ''); }
      catch(e){ return 'Quelle'; }
    }
    function mdText(s){
      let text = String(s == null ? '' : s).replace(/\s*\[\d+\]/g, '');
      // Fertige Markdown-Links unangetastet lassen. Der Platzhalter benutzt
      // Steuerzeichen, sonst kollidiert er mit Zahlen im Text („ab 3 Jahren").
      const keep = [];
      text = text.replace(/\[[^\]]*\]\(https?:\/\/[^)\s]+\)/g,
                          m => { keep.push(m); return `\0${keep.length - 1}\0`; });
      // Nackte Adresse → klickbarer Link an Ort und Stelle, beschriftet mit der
      // Domain. Ans Zeilenende verschoben blieben Satzreste wie „Details:" ohne
      // Bezug stehen; so bleibt der Satz heil und die Quelle nachvollziehbar.
      text = text.replace(/(https?:\/\/[^\s)]+?)([.,;:!?]?)(?=[\s)]|$)/g,
                          (m, url, punct) => `[${mdHost(url)}](${url})${punct}`);
      text = text.replace(/\0(\d+)\0/g, (m, i) => keep[+i]);
      return text.replace(/\s+/g, ' ').trim();
    }
    function mdNum(v, unit){
      if(v == null || v === '') return '–';
      // Geschütztes Leerzeichen vor der Einheit: in einer schmalen Spalte („Tag")
      // bricht der Markdown-Renderer sonst zwischen Zahl und Einheit um, die
      // Zeile wird doppelt hoch und die Tabelle sieht schief aus.
      const unit_ = (unit || '').replace(/^ /, ' ');
      return Number(v).toLocaleString('de-DE', {maximumFractionDigits:1}) + unit_;
    }
    // Zellinhalt einer Markdown-Tabelle. Reihenfolge zwingend: erst der
    // Backslash, dann das „|" — andersherum verwandelt der zweite Durchlauf das
    // gerade gesetzte Escape-Zeichen („\|" würde zu „\\|", die Zelle bricht
    // wieder auf). Zeilenumbrüche würden die Zeile sprengen, deshalb raus.
    function mdCell(v){
      return String(v == null ? '' : v)
        .replace(/\\/g, '\\\\')
        .replace(/\|/g, '\\|')
        .replace(/[\r\n]+/g, ' ');
    }
    function climateTableMd(months, best){
      const b = new Set(best || []);
      const hasNote = (months||[]).some(m => mdText(m.hinweis));
      const head = ['Monat','Tag','Nacht','Wasser','Sonne','Regentage']
        .concat(hasNote ? ['Hinweis'] : []);
      const rows = (months||[]).slice().sort((a,b2)=>(a.monat||0)-(b2.monat||0)).map(m=>{
        // Geschuetztes Leerzeichen: mit normalem Blank bricht der Stern im
        // gerenderten Markdown in die naechste Zeile, hinter den Monatsnamen.
        const name = (MONTHS_DE[(m.monat||1)-1] || m.monat) + (b.has(m.monat) ? ' ★' : '');
        const cells = [name, mdNum(m.temp_tag,' °C'), mdNum(m.temp_nacht,' °C'),
                       m.wasser ? mdNum(m.wasser,' °C') : '–',
                       mdNum(m.sonnenstunden,' h'), mdNum(m.regentage)];
        if(hasNote) cells.push(mdText(m.hinweis) || '');
        return '| ' + cells.map(mdCell).join(' | ') + ' |';
      });
      return ['| ' + head.join(' | ') + ' |',
              '| ' + head.map(()=>'---').join(' | ') + ' |'].concat(rows).join('\n');
    }
    function climateMarkdown(d){
      const c = (d && d.data) || {};
      const label = (d && d.label) || (climateTarget && climateTarget.label) || 'Reiseziel';
      const out = ['# Klimatabelle ' + label, ''];
      if(mdText(c.zusammenfassung)) out.push(mdText(c.zusammenfassung), '');
      out.push(climateTableMd(c.months || [], c.beste_monate || []), '');
      if((c.beste_monate||[]).length){
        out.push('★ = aus Wetter-Sicht bester Reisemonat ('
          + c.beste_monate.map(m=>MONTHS_DE[(m||1)-1] || m).join(', ') + ')', '');
      }
      out.push(mdStand(d, 'Langjährige Mittelwerte'));
      return out.join('\n').trim() + '\n';
    }
    function guideMarkdown(d){
      const c = (d && d.data) || {};
      const label = (d && d.label) || (guideTarget && guideTarget.label) || 'Reiseziel';
      const out = ['# Reiseführer ' + label, ''];
      const sum = (c.zusammenfassung||[]).map(mdText).filter(Boolean);
      if(sum.length){
        out.push('## Das Wichtigste in Kürze', '');
        sum.forEach(s => out.push('- ' + s));
        out.push('');
      }
      (c.sections||[]).forEach(s=>{
        const pts = (s.punkte||[]).filter(p => p && (p.text || p.label));
        if(!pts.length && !mdText(s.einleitung)) return;
        out.push('## ' + mdText(s.titel) , '');
        if(mdText(s.einleitung)) out.push(mdText(s.einleitung), '');
        pts.forEach(p=>{
          const k = mdText(p.label);
          // ⏱ markiert kurzlebige Angaben (Einreise, Kurs) — als Klartext, damit
          // in der Notiz später erkennbar bleibt, was zu prüfen ist.
          const vol = p.volatil ? ' _(kann sich kurzfristig ändern)_' : '';
          out.push('- ' + (k ? '**' + k + ':** ' : '') + mdText(p.text) + vol);
        });
        out.push('');
      });
      if(d && d.climate && (d.climate.months||[]).length){
        out.push('## Klimatabelle', '',
                 climateTableMd(d.climate.months, d.climate.beste_monate || []), '');
      }
      out.push('KI-generiert, ohne Gewähr — verbindliche Auskünfte beim Auswärtigen Amt '
               + 'und beim Veranstalter.', '', mdStand(d, ''));
      return out.join('\n').trim() + '\n';
    }
    function mdStand(d, prefix){
      const when = d && d.ts ? new Date(d.ts*1000).toLocaleDateString('de-DE') : '';
      const parts = [prefix, when ? 'erstellt am ' + when : '', d && d.model ? 'Modell ' + d.model : ''];
      const line = parts.filter(Boolean).join(' · ');
      return line ? '_' + line + '_' : '';
    }
    // Zwischenablage: navigator.clipboard gibt es nur im sicheren Kontext — über
    // Ingress per http (homeassistant.local:8123) fehlt es, deshalb der
    // textarea-Umweg als Rückfallebene.
    async function copyText(text, okMsg){
      try {
        if(navigator.clipboard && window.isSecureContext){
          await navigator.clipboard.writeText(text);
          toast(okMsg || 'Kopiert'); return true;
        }
      } catch(e){}
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.appendChild(ta); ta.focus(); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        toast(ok ? (okMsg || 'Kopiert') : 'Kopieren fehlgeschlagen');
        return ok;
      } catch(e){ toast('Kopieren fehlgeschlagen'); return false; }
    }
    function copyClimateMd(){
      if(!climateData || !((climateData.data||{}).months||[]).length){
        toast('Keine Klimatabelle geladen'); return;
      }
      copyText(climateMarkdown(climateData), 'Klimatabelle als Markdown kopiert');
    }
    function copyGuideMd(){
      if(!guideData || !((guideData.data||{}).sections||[]).length){
        toast('Kein Reiseführer geladen'); return;
      }
      copyText(guideMarkdown(guideData), 'Reiseführer als Markdown kopiert');
    }

    function renderClimate(d){
      // Reisemonate nur hervorheben, wenn das Fenster aus der Suche kam — von der
      // Hauptseite aus stehen in der Maske irgendwelche Altwerte, die mit dieser
      // Tabelle nichts zu tun haben.
      const sel = new Set(climateFromSearch ? searchMonths() : []);
      const c = (d && d.data) || {};
      // Ohne Monatsdaten würde sonst eine leere Tabelle mit bloßem Kopf erscheinen —
      // die sieht aus wie ein kaputtes Fenster und sagt nicht, was zu tun ist.
      if(!(c.months || []).length){
        $('#climate-body').innerHTML =
          '<div class="cmp-load">Für dieses Ziel liegt keine Klimatabelle vor. '
          + '„Neu abrufen" erstellt sie.</div>';
        $('#climate-stand').textContent = '';
        return;
      }
      const best = new Set(c.beste_monate || []);
      const rows = (c.months || []).slice().sort((a,b)=>(a.monat||0)-(b.monat||0)).map(m=>{
        const name = MONTHS_DE[(m.monat||1)-1] || m.monat;
        const num = v => (v==null || v==='') ? '–' : Number(v).toLocaleString('de-DE',{maximumFractionDigits:1});
        return `<tr class="${sel.has(m.monat)?'clim-sel':''}">`
          + `<td>${esc(name)}${best.has(m.monat)?' <span class="clim-best" title="aus Wetter-Sicht bester Reisemonat">★</span>':''}`
          // aiInline macht Perplexitys Quellen-Marker anklickbar; ohne stünde dort
          // toter Text wie „[7][11]".
          + (m.hinweis ? `<div class="clim-note">${aiInline(esc(m.hinweis))}</div>` : '') + '</td>'
          + `<td>${num(m.temp_tag)} °C</td><td>${num(m.temp_nacht)} °C</td>`
          + `<td>${m.wasser ? num(m.wasser)+' °C' : '–'}</td>`
          + `<td>${num(m.sonnenstunden)} h</td><td>${num(m.regentage)}</td></tr>`;
      }).join('');
      const box = $('#climate-body');
      box.innerHTML =
        (c.zusammenfassung ? `<div style="margin-bottom:10px">${aiInline(esc(c.zusammenfassung))}</div>` : '')
        + climateChart(c.months || [], sel)
        + `<table class="hist clim" style="margin-top:10px"><tr><th>Monat</th><th>Tag</th><th>Nacht</th><th>Wasser</th>`
        + `<th title="Sonnenstunden pro Tag">Sonne</th><th title="Regentage im Monat">Regen</th></tr>${rows}</table>`
        + (sel.size ? '<div class="hint" style="margin-top:8px">Hervorgehoben: die Monate deines Reisezeitraums.</div>' : '')
        // Tokens und Kosten des Aufrufs, der DIESE Tabelle erzeugt hat — auch dann,
        // wenn sie aus der Datenbank kommt. Bewusst ohne Gesamtsumme: die steht in
        // der Fußzeile der Seite und interessiert an dieser Stelle nicht.
        + aiUsageLine(d && d.usage, false, null,
                      (d && d.cached === false) ? '' : 'einmalig beim Erstellen');
      climateChartHover(box, c.months || []);
      const when = d && d.ts ? new Date(d.ts*1000).toLocaleDateString('de-DE') : '';
      $('#climate-stand').textContent = when
        ? `Langjährige Mittelwerte · erstellt am ${when}${d.model ? ' mit '+d.model : ''}`
        : '';
      $('#climate-foot').style.display = '';
    }
    // Das Ziel, dessen Tabelle gerade angezeigt wird — nicht zwingend das der
    // Suchmaske: von der Hauptseite aus wird eines aus der gespeicherten Liste
    // gewählt, ohne dass eine Suche läuft.
    let climateTarget = null;
    let climateFromSearch = false;

    // Grüner Rahmen am „Klima"-Knopf des Angebots, wenn zu diesem Ziel schon eine
    // Tabelle gespeichert ist — gleiche Mechanik und gleicher Vorbehalt wie beim
    // Reiseführer, siehe offerHasGuide().
    let climateLabels = new Set();
    function offerHasClimate(o){
      const k = String((o && (o.region || o.country)) || '').trim().toLowerCase();
      return !!k && climateLabels.has(k);
    }
    async function loadClimateLabels(){
      let items = [];
      try { items = (await fetch(api('/api/climate')).then(r=>r.json())).items || []; }
      catch(e){ return; }
      const next = new Set(items.map(i=>String(i.label||'').trim().toLowerCase()).filter(Boolean));
      const same = next.size === climateLabels.size && [...next].every(x=>climateLabels.has(x));
      climateLabels = next;
      if(!same && curOffers && curOffers.length){ lastSig = null; renderAll(curOffers); }
    }
    loadClimateLabels();

    // ── Uebersichtslisten Klima/Reisefuehrer: gleiche Tabelle, gleiche Suche ──
    // Beide Dialoge zeigen dieselben Spalten und unterscheiden sich nur in den
    // Aktionen, deshalb hier einmal gebaut. Die Suche laeuft rein im Browser
    // ueber die bereits geladene Liste — kein zweiter Server-Aufruf je Tastendruck.
    function destListNorm(v){
      return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    function destListFilter(items, q){
      const t = destListNorm(q).trim();
      if(!t) return items;
      // Jedes Wort muss vorkommen, Reihenfolge egal ("mad port" findet auch
      // "Portugal · Madeira").
      const words = t.split(/\s+/);
      return items.filter(it => { const l = destListNorm(it.label); return words.every(w => l.includes(w)); });
    }
    function destListFilterBox(id, val){
      return `<input type="text" id="${id}-search" class="list-filter" autocomplete="off"`
        + ` placeholder="Reiseziel filtern (z. B. „Mad“ für Madeira)…"`
        + ` value="${esc(val || '')}" oninput="${id === 'guide' ? 'guideListSearch' : 'climateListSearch'}(this.value)">`;
    }
    function destListTable(items, openFn, delFn, delTitle){
      return '<table class="hist">'
        + '<tr><th>Reiseziel</th><th>erstellt</th><th></th></tr>'
        + items.map(it=>`<tr><td><a class="dest-link" href="#" onclick="event.preventDefault();`
            + `${openFn}(${it.giata},${esc(JSON.stringify(it.label))})">${esc(it.label)}</a></td>`
          + `<td class="hint">${new Date(it.ts*1000).toLocaleDateString('de-DE')}</td>`
          + `<td><button class="btn sec" onclick="${delFn}(${it.giata},${esc(JSON.stringify(it.label))})" `
          + `title="${delTitle}"><svg class="i"><use href="#i-trash"/></svg></button></td></tr>`).join('')
        + '</table>';
    }
    // Nach dem Aufbau der Liste in das Suchfeld springen — aber nicht auf dem
    // Handy, dort schoebe die eingeblendete Tastatur die Liste sofort weg.
    function destListFocus(id){
      const el = $('#' + id + '-search');
      if(el && !matchMedia('(pointer:coarse)').matches) el.focus();
    }

    // Von der Hauptseite ohne Reiseziel: Liste der bereits gespeicherten Tabellen.
    // Neue Ziele entstehen über die Suche — dort gibt es einen Ziel-Picker, hier
    // nicht, und ein zweiter Picker nur fürs Klima wäre doppelte Bedienung.
    async function renderClimateList(){
      $('#climate-sub').textContent = 'Gespeicherte Reiseziele';
      $('#climate-stand').textContent = '';
      // „Als E-Mail" und „Neu abrufen" beziehen sich auf EIN Ziel — in der Liste
      // gibt es keins, also weg damit.
      $('#climate-foot').style.display = 'none';
      $('#climate-body').innerHTML = progBar('Lade…');
      let items = [];
      try { items = (await fetch(api('/api/climate')).then(r=>r.json())).items || []; }
      catch(e){ $('#climate-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Laden fehlgeschlagen</div>'; return; }
      if(!items.length){
        $('#climate-body').innerHTML = '<div class="cmp-load">Noch keine Klimatabelle gespeichert. '
          + 'Sie entsteht automatisch, sobald du in der <b>Suche</b> ein Reiseziel wählst und suchst.</div>';
        return;
      }
      _climateListItems = items;
      $('#climate-body').innerHTML = destListFilterBox('climate', _climateListFilter)
        + '<div id="climate-list"></div>';
      renderClimateListRows();
      destListFocus('climate');
    }
    function climateListSearch(v){ _climateListFilter = v; renderClimateListRows(); }
    function renderClimateListRows(){
      const hits = destListFilter(_climateListItems, _climateListFilter);
      $('#climate-list').innerHTML = hits.length
        ? destListTable(hits, 'openClimate', 'deleteClimate', 'Gespeicherte Tabelle löschen')
        : '<div class="cmp-load">Kein gespeichertes Reiseziel passt zur Suche.</div>';
    }
    async function deleteClimate(giata, label){
      if(!confirm(`Klimatabelle für „${label}" löschen?`)) return;
      try { await fetch(api('/api/climate/'+giata), {method:'DELETE'}); }
      catch(e){ toast('Löschen fehlgeschlagen'); return; }
      if(climateData && climateData.giata === giata) climateData = null;
      loadClimateLabels();   // Marke am Angebot wieder entfernen
      renderClimateList();
    }
    // Siehe openGuideList: Menue-Eintrag zeigt immer die Uebersicht.
    function openClimateList(){
      climateTarget = null;
      climateFromSearch = false;
      _climateListFilter = '';   // siehe openGuideList
      $('#climate-bg').classList.add('show');
      renderClimateList();
    }
    // Ohne Argumente: aus der Suche heraus das dortige Ziel, sonst die Liste.
    async function openClimate(giata, label){
      const fromSearch = giata == null && !!srchDest;
      if(giata == null && srchDest){ giata = srchDest.giata; label = srchDest.label; }
      $('#climate-bg').classList.add('show');
      if(giata == null){ climateTarget = null; climateFromSearch = false; renderClimateList(); return; }
      climateTarget = {giata, label};
      climateFromSearch = fromSearch;
      // Erst beim Anzeigen einblenden (renderClimate bzw. fetchClimate-`finally`).
      $('#climate-foot').style.display = 'none';
      $('#climate-sub').textContent = label;
      // Schon geladen (z. B. vom Auto-Abruf nach der Suche) → sofort anzeigen.
      if(climateData && climateData.giata === giata){ renderClimate(climateData); return; }
      $('#climate-body').innerHTML = progBar('Lade…');
      $('#climate-stand').textContent = '';
      const d = await fetchClimate(giata, label);
      if(d) renderClimate(d);
      // Läuft bereits ein Abruf (z. B. das Vorabladen nach einer Suche), kam
      // `null` zurück, ohne dass etwas gerendert wurde — dann muss hier etwas
      // stehen statt eines ewigen Ladebalkens.
      else if(climateBusy) $('#climate-body').innerHTML =
        '<div class="cmp-load">Die Klimatabelle wird gerade schon geladen — Fenster kurz schließen und gleich noch einmal öffnen.</div>';
      else if(!aiEnabled()) $('#climate-body').innerHTML =
        '<div class="cmp-load">Für dieses Ziel ist noch keine Klimatabelle gespeichert — sie wird von der KI erstellt, dafür muss ein KI-Key hinterlegt sein.</div>';
    }
    // Aus der Angebotsliste — wie openGuideFromOffer: das Angebot kennt nur die
    // Hotel-giataId, die Klimatabelle hängt an der Region, die der Server auflöst.
    async function openClimateFromOffer(id){
      let d;
      try { d = await fetch(api('/api/offers/'+id+'/dest')).then(r=>r.json()); }
      catch(e){ toast('Reiseziel konnte nicht ermittelt werden'); return; }
      if(!d || !d.giata){ toast(d && d.note ? d.note : 'Reiseziel konnte nicht ermittelt werden'); return; }
      openClimate(d.giata, d.label);
    }
    function closeClimate(){
      // Eine noch offene Prompt-Vorschau abbrechen — sonst bleibt das Promise
      // dahinter für immer offen, climateBusy steht weiter auf true und jedes
      // spätere Öffnen zeigt nur „Lade…" (bis v0.80.1 nur per Neuladen lösbar).
      if(_climatePreviewClose) _climatePreviewClose();
      $('#climate-bg').classList.remove('show');
    }
    $('#climate-bg').addEventListener('click', e=>{ if(e.target.id==='climate-bg') closeClimate(); });
    async function refreshClimate(){
      if(!climateTarget){ toast('Kein Reiseziel gewählt'); return; }
      if(!confirm('Klimatabelle neu von der KI erstellen lassen? Das kostet einen KI-Aufruf.')) return;
      $('#climate-body').innerHTML = progBar('Wird neu erstellt…');
      const d = await fetchClimate(climateTarget.giata, climateTarget.label, {refresh:true});
      if(d) renderClimate(d);
    }
    // Nach einer Suche im Hintergrund vorladen — beim ersten Mal je Ziel kostet das
    // einen KI-Aufruf, danach kommt die Tabelle aus der Datenbank.
    function prefetchClimate(){
      if(!srchDest || !aiEnabled()) return;
      if(climateData && climateData.giata === srchDest.giata) return;
      fetchClimate(srchDest.giata, srchDest.label, {silent:true}).catch(()=>{});
    }

    // ── Reiseführer (KI) ──────────────────────────────────────────────────────
    // Genau wie die Klimatabelle: einmal je Ziel erzeugt, dauerhaft gespeichert,
    // Neuerstellung nur auf Knopfdruck. Der Reiseführer ist der teuerste Einzelaufruf
    // im Add-on — viele Abschnitte plus zwanzig Vokabeln. Anders als beim Klima
    // wird hier NICHT im Hintergrund vorgeladen: die Tabelle entsteht nebenbei nach
    // jeder Suche, ein Reiseführer je gesuchtem Ziel wäre Geldverbrennung.
    let guideData = null;        // {giata,label,ts,model,data,climate}
    let guideTarget = null;
    let guideBusy = false;
    let _guidePreviewClose = null;   // siehe _climatePreviewClose

    // Grüner Rahmen am „Reiseführer"-Knopf, wenn zu diesem Ziel schon einer
    // gespeichert ist: sonst sieht man einem Angebot nicht an, ob der Klick nur
    // nachschlägt oder einen (teuren) KI-Aufruf auslöst.
    //
    // Abgeglichen wird über den Ziel-NAMEN, nicht über die giataId: die
    // Angebotsliste kennt nur die Hotel-giataId, die Region müsste je Angebot
    // einzeln über die Breadcrumb-API aufgelöst werden. Denselben Namen benutzt
    // `openGuideFromOffer()` als Label, beides bleibt also deckungsgleich; im
    // schlimmsten Fall fehlt der Rahmen und der Klick liefert trotzdem den
    // gespeicherten Reiseführer.
    let guideLabels = new Set();
    let _guideListItems = [], _guideListFilter = '';
    let _climateListItems = [], _climateListFilter = '';
    function offerHasGuide(o){
      const k = String((o && (o.region || o.country)) || '').trim().toLowerCase();
      return !!k && guideLabels.has(k);
    }
    async function loadGuideLabels(){
      let items = [];
      try { items = (await fetch(api('/api/guide')).then(r=>r.json())).items || []; }
      catch(e){ return; }
      const next = new Set(items.map(i=>String(i.label||'').trim().toLowerCase()).filter(Boolean));
      const same = next.size === guideLabels.size && [...next].every(x=>guideLabels.has(x));
      guideLabels = next;
      // loadOffers() zeichnet nur bei geänderten Angebotsdaten neu (Signaturvergleich).
      // Die Marke hängt aber an DIESER Liste, also gezielt anstoßen.
      if(!same && curOffers && curOffers.length){ lastSig = null; renderAll(curOffers); }
    }
    loadGuideLabels();

    async function fetchGuide(giata, label, {refresh=false}={}){
      if(guideBusy) return null;
      guideBusy = true;
      stopSpeak();
      $('#guide-foot').style.display = 'none';   // siehe fetchClimate
      try {
        if(!refresh){
          try {
            const d = await fetch(api('/api/guide/'+giata)).then(r=>r.json());
            if(d && d.found){ guideData = d; return d; }
          } catch(e){}
          if(!aiEnabled()) return null;
        }
        await ensureAiProviderLoaded();
        const busy = aiProviderName('guide')+' stellt den Reiseführer zusammen — das dauert '
          + 'eine Weile…';
        $('#guide-body').innerHTML = progBar(busy);
        const body = {giata, label, refresh};
        // Wie beim Klima-Fenster: bei aktiver Prompt-Vorschau muss die Vorschau HIER
        // erscheinen, nicht im KI-Ergebnis-Fenster (das ist gar nicht offen).
        const rp = await aiFetchPreviewCore(api('/api/ai/guide'), {method:'POST',
            headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)},
          promptText => new Promise(resolve => {
            $('#guide-body').innerHTML =
              '<div class="hint" style="margin:4px 0 6px"><svg class="i"><use href="#i-pencil"/></svg> Prompt vor dem Senden prüfen/bearbeiten:</div>'
              + promptPreviewBoxHtml(promptText);
            // Siehe fetchClimate: Schließen muss auflösen, sonst bleibt guideBusy hängen.
            const done = v => { _guidePreviewClose = null; resolve(v); };
            _guidePreviewClose = () => done(null);
            $('#ai-pp-cancel').onclick = () => done(null);
            $('#ai-pp-send').onclick = () => done($('#ai-pp-ta').value);
          }),
          () => { $('#guide-body').innerHTML = progBar(busy); });
        if(rp.cancelled){
          $('#guide-body').innerHTML = '<div class="cmp-load">Abgebrochen.</div>';
          return null;
        }
        const resp = rp.resp, d = rp.d;
        if(!resp.ok){ $('#guide-body').innerHTML = aiErrorBlock(aiErrorMsg(d.error), false); return null; }
        if(!d || !d.data || !((d.data.sections)||[]).length){
          $('#guide-body').innerHTML = aiErrorBlock(
            'Die KI hat keinen vollständigen Reiseführer geliefert. Versuch es noch einmal.', true);
          return null;
        }
        guideData = d;
        loadGuideLabels();   // neu erzeugt → Knopf am Angebot grün markieren
        return d;
      } catch(e){
        $('#guide-body').innerHTML = aiErrorBlock('Reiseführer konnte nicht geladen werden.', false);
        return null;
      } finally {
        guideBusy = false;
        $('#guide-foot').style.display = '';
      }
    }

    // Baut die Abschnitte als HTML. `plain` = Druckfassung: ohne Sprungmarken und
    // ohne CSS-Variablen, die es im Druck-Dokument nicht gibt.
    function guideSectionsHtml(d, {plain=false}={}){
      const c = (d && d.data) || {};
      const secs = (c.sections||[]).filter(s => s && (s.punkte||[]).length || (s||{}).einleitung);
      const sum = (c.zusammenfassung||[]).filter(s => String(s||'').trim());
      let out = '';
      if(sum.length){
        out += `<div class="gd-sum"><b>Das Wichtigste in Kürze</b><ul>`
          + sum.map(s=>`<li>${aiInline(esc(s))}</li>`).join('') + '</ul></div>';
      }
      if(!plain && secs.length > 1){
        out += '<div class="gd-toc">' + secs.map((s,i)=>
          `<button onclick="guideJump(${i})">${esc(s.titel||('Abschnitt '+(i+1)))}</button>`).join('')
          + '</div>';
      }
      out += secs.map((s,i)=>{
        const pts = (s.punkte||[]).filter(p=>p && (p.text||p.label));
        return `<div class="gd-sec" id="gd-sec-${i}"><h3>${esc(s.titel||'')}</h3>`
          + ((s.einleitung||'').trim() ? `<div class="gd-intro">${aiInline(esc(s.einleitung))}</div>` : '')
          + (pts.length ? '<ul class="gd-list">' + pts.map(p=>{
              // „⏱" markiert kurzlebige Angaben — ein Wechselkurs oder eine
              // Einreiseregel aus einem Monate alten Reiseführer wäre sonst nicht als
              // solche zu erkennen.
              const vol = p.volatil ? ' <span class="gd-vol" title="Kann sich kurzfristig ändern — vor der Reise prüfen">⏱</span>' : '';
              const k = esc(p.label||'').trim();
              return `<li><span class="gd-k">${k||'•'}</span>`
                + `<span class="gd-v">${aiInline(esc(p.text||''))}${vol}</span></li>`;
            }).join('') + '</ul>' : '')
          + '</div>';
      }).join('');
      return out;
    }

    function guideJump(i){
      const el = $('#gd-sec-'+i);
      if(el) el.scrollIntoView({behavior:'smooth', block:'start'});
    }

    function renderGuide(d){
      const c = (d && d.data) || {};
      if(!(c.sections||[]).length){
        $('#guide-body').innerHTML = '<div class="cmp-load">Für dieses Ziel liegt kein '
          + 'Reiseführer vor. „Neu abrufen" erstellt ihn.</div>';
        $('#guide-stand').textContent = '';
        return;
      }
      // Klimatabelle mit im Fenster: die Zahlen gehören zum Reiseführer dazu, und der
      // Klima-Abschnitt der KI ist bewusst der beschreibende Teil dazu.
      let clim = '';
      if(d.climate && (d.climate.months||[]).length){
        clim = '<div class="gd-sec"><h3>Klimatabelle</h3>'
          + climateChart(d.climate.months, new Set())
          + '<table class="hist clim" style="margin-top:10px"><tr><th>Monat</th><th>Tag</th>'
          + '<th>Nacht</th><th>Wasser</th><th title="Sonnenstunden pro Tag">Sonne</th>'
          + '<th title="Regentage im Monat">Regen</th></tr>'
          + d.climate.months.slice().sort((a,b)=>(a.monat||0)-(b.monat||0)).map(m=>{
              const num = v => (v==null||v==='') ? '–' : Number(v).toLocaleString('de-DE',{maximumFractionDigits:1});
              return `<tr><td>${esc(MONTHS_DE[(m.monat||1)-1]||m.monat)}</td>`
                + `<td>${num(m.temp_tag)} °C</td><td>${num(m.temp_nacht)} °C</td>`
                + `<td>${m.wasser ? num(m.wasser)+' °C' : '–'}</td>`
                + `<td>${num(m.sonnenstunden)} h</td><td>${num(m.regentage)}</td></tr>`;
            }).join('')
          + '</table></div>';
      }
      const box = $('#guide-body');
      box.innerHTML = guideSectionsHtml(d) + clim
        + '<div class="hint" style="margin-top:14px">⏱ = kann sich kurzfristig ändern '
        + '(Einreise, Wechselkurs, Preise) · KI-generiert, ohne Gewähr — verbindliche '
        + 'Auskünfte nur beim Auswärtigen Amt und beim Veranstalter.</div>'
        // Kosten des einen Aufrufs, der diesen Reiseführer erzeugt hat — siehe
        // renderClimate. Gesamtsumme bewusst nicht, die steht in der Fußzeile.
        + aiUsageLine(d && d.usage, false, null,
                      (d && d.cached === false) ? '' : 'einmalig beim Erstellen');
      if(d.climate && (d.climate.months||[]).length) climateChartHover(box, d.climate.months);
      const when = d && d.ts ? new Date(d.ts*1000).toLocaleDateString('de-DE') : '';
      $('#guide-stand').textContent = when
        ? `Erstellt am ${when}${d.model ? ' mit '+d.model : ''}` : '';
      $('#guide-foot').style.display = '';
    }

    async function renderGuideList(){
      $('#guide-sub').textContent = 'Gespeicherte Reiseziele';
      $('#guide-stand').textContent = '';
      $('#guide-foot').style.display = 'none';
      $('#guide-body').innerHTML = progBar('Lade…');
      let items = [];
      try { items = (await fetch(api('/api/guide')).then(r=>r.json())).items || []; }
      catch(e){ $('#guide-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Laden fehlgeschlagen</div>'; return; }
      if(!items.length){
        $('#guide-body').innerHTML = '<div class="cmp-load">Noch kein Reiseführer gespeichert. '
          + 'Er entsteht über den Knopf <b>Reiseführer</b> an einem Angebot oder in der <b>Suche</b>.</div>';
        return;
      }
      _guideListItems = items;
      $('#guide-body').innerHTML = destListFilterBox('guide', _guideListFilter)
        + '<div id="guide-list"></div>';
      renderGuideListRows();
      destListFocus('guide');
    }
    function guideListSearch(v){ _guideListFilter = v; renderGuideListRows(); }
    function renderGuideListRows(){
      const hits = destListFilter(_guideListItems, _guideListFilter);
      $('#guide-list').innerHTML = hits.length
        ? destListTable(hits, 'openGuide', 'deleteGuide', 'Gespeicherten Reiseführer löschen')
        : '<div class="cmp-load">Kein gespeichertes Reiseziel passt zur Suche.</div>';
    }
    async function deleteGuide(giata, label){
      if(!confirm(`Reiseführer für „${label}" löschen?`)) return;
      try { await fetch(api('/api/guide/'+giata), {method:'DELETE'}); }
      catch(e){ toast('Löschen fehlgeschlagen'); return; }
      if(guideData && guideData.giata === giata) guideData = null;
      loadGuideLabels();   // Marke am Angebot wieder entfernen
      renderGuideList();
    }

    // Aus dem Menue „Mehr": immer die Uebersicht. Ohne diese eigene Funktion
    // griffe openGuide() auf srchDest zurueck und zeigte das zuletzt in der Suche
    // gewaehlte Ziel — bis zum naechsten Neuladen der Seite.
    function openGuideList(){
      guideTarget = null;
      _guideListFilter = '';   // frisch aus dem Menue: ungefiltert zeigen
      $('#guide-bg').classList.add('show');
      renderGuideList();
    }
    // Ohne Argumente: aus der Suche heraus das dortige Ziel, sonst die Liste.
    async function openGuide(giata, label){
      stopSpeak();
      if(giata == null && srchDest){ giata = srchDest.giata; label = srchDest.label; }
      $('#guide-bg').classList.add('show');
      if(giata == null){ guideTarget = null; renderGuideList(); return; }
      guideTarget = {giata, label};
      $('#guide-foot').style.display = 'none';   // siehe openClimate
      $('#guide-sub').textContent = label;
      if(guideData && guideData.giata === giata){ renderGuide(guideData); return; }
      $('#guide-body').innerHTML = progBar('Lade…');
      $('#guide-stand').textContent = '';
      const d = await fetchGuide(giata, label);
      if(d) renderGuide(d);
      else if(guideBusy) $('#guide-body').innerHTML =
        '<div class="cmp-load">Der Reiseführer wird gerade schon erstellt — Fenster kurz schließen und gleich noch einmal öffnen.</div>';
      else if(!aiEnabled()) $('#guide-body').innerHTML =
        '<div class="cmp-load">Für dieses Ziel ist noch kein Reiseführer gespeichert — er wird von der KI erstellt, dafür muss ein KI-Key hinterlegt sein.</div>';
    }
    // Aus der Angebotsliste: das Angebot kennt nur die Hotel-giataId, Reiseführer und
    // Klimatabelle hängen an der Region — die löst der Server auf.
    async function openGuideFromOffer(id){
      let d;
      try { d = await fetch(api('/api/offers/'+id+'/dest')).then(r=>r.json()); }
      catch(e){ toast('Reiseziel konnte nicht ermittelt werden'); return; }
      if(!d || !d.giata){ toast(d && d.note ? d.note : 'Reiseziel konnte nicht ermittelt werden'); return; }
      openGuide(d.giata, d.label);
    }
    function closeGuide(){
      stopSpeak();
      if(_guidePreviewClose) _guidePreviewClose();   // siehe closeClimate
      $('#guide-bg').classList.remove('show');
    }
    $('#guide-bg').addEventListener('click', e=>{ if(e.target.id==='guide-bg') closeGuide(); });
    async function refreshGuide(){
      if(!guideTarget){ toast('Kein Reiseziel gewählt'); return; }
      if(!confirm('Reiseführer neu von der KI erstellen lassen? Das kostet einen KI-Aufruf.')) return;
      const d = await fetchGuide(guideTarget.giata, guideTarget.label, {refresh:true});
      if(d) renderGuide(d);
    }
    // Druck über ein verstecktes iframe statt window.open: im HA-Ingress läuft die
    // Oberfläche in einem iframe, ein Popup würde dort blockiert. Das Dokument bringt
    // sein eigenes CSS mit — die Farbvariablen der App gibt es darin nicht.
    function printGuide(){
      if(!guideData){ toast('Noch kein Reiseführer geladen'); return; }
      const css = `body{font:13px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#111;margin:24px}
        h1{font-size:19px;margin:0 0 2px} .st{color:#666;font-size:12px;margin-bottom:16px}
        .gd-sec{margin-top:16px;break-inside:avoid} .gd-sec h3{font-size:14px;color:#12689b;margin:0 0 4px}
        .gd-intro{color:#555;margin-bottom:5px}
        ul.gd-list{list-style:none;margin:0;padding:0}
        ul.gd-list li{display:flex;gap:10px;padding:3px 0;border-top:1px solid #e2e6ea}
        .gd-k{flex:0 0 30%;color:#555} .gd-v{flex:1}
        .gd-sum{background:#f3f6fb;border:1px solid #e2e6ea;border-radius:6px;padding:9px 12px}
        .gd-sum ul{margin:5px 0 0;padding-left:18px}
        table{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px}
        th,td{text-align:left;padding:3px 6px;border-bottom:1px solid #e2e6ea}
        a{color:#12689b;text-decoration:none} .foot{margin-top:20px;font-size:11px;color:#888}`;
      let clim = '';
      const cm = (guideData.climate||{}).months || [];
      if(cm.length){
        clim = '<div class="gd-sec"><h3>Klimatabelle</h3><table><tr><th>Monat</th><th>Tag</th>'
          + '<th>Nacht</th><th>Wasser</th><th>Sonne</th><th>Regen</th></tr>'
          + cm.slice().sort((a,b)=>(a.monat||0)-(b.monat||0)).map(m=>{
              const num = v => (v==null||v==='') ? '–' : Number(v).toLocaleString('de-DE',{maximumFractionDigits:1});
              return `<tr><td>${esc(MONTHS_DE[(m.monat||1)-1]||m.monat)}</td>`
                + `<td>${num(m.temp_tag)} °C</td><td>${num(m.temp_nacht)} °C</td>`
                + `<td>${m.wasser ? num(m.wasser)+' °C' : '–'}</td>`
                + `<td>${num(m.sonnenstunden)} h</td><td>${num(m.regentage)}</td></tr>`;
            }).join('') + '</table></div>';
      }
      const when = guideData.ts ? new Date(guideData.ts*1000).toLocaleDateString('de-DE') : '';
      const doc = '<!doctype html><html lang="de"><head><meta charset="utf-8">'
        + `<title>Reiseführer ${esc(guideData.label||'')}</title><style>${css}</style></head><body>`
        + `<h1>Reiseführer · ${esc(guideData.label||'')}</h1>`
        + `<div class="st">TUIWatch${when?' · erstellt am '+when:''}</div>`
        + guideSectionsHtml(guideData, {plain:true}) + clim
        + '<div class="foot">⏱ = kann sich kurzfristig ändern · KI-generiert, ohne Gewähr</div>'
        + '</body></html>';
      const fr = document.createElement('iframe');
      fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
      document.body.appendChild(fr);
      fr.onload = () => {
        try {
          // focus() ist nötig, damit der Druck das iframe erwischt und nicht die
          // Seite; danach zurückholen, sonst liefe die Tastatur (ESC schließt das
          // Fenster) ins unsichtbare iframe und die Seite reagierte nicht mehr.
          fr.contentWindow.focus();
          fr.contentWindow.print();
          window.focus();
        } catch(e){ toast('Drucken fehlgeschlagen'); }
        // Erst nach dem Druckdialog abräumen — wird das iframe sofort entfernt,
        // bricht in Chrome der laufende Druckauftrag ab.
        setTimeout(()=>fr.remove(), 60000);
      };
      fr.srcdoc = doc;
    }
    async function openGuideEmailModal(){
      if(!guideData || !guideData.found){ toast('Noch kein Reiseführer geladen'); return; }
      emailMode = 'guide';
      await _openEmailModalCommon();
    }
    async function submitGuideEmail(to){
      if(!guideData){ toast('Noch kein Reiseführer geladen'); return; }
      toast('E-Mail wird gesendet…');
      let r; try {
        r = await fetch(api('/api/guide/'+guideData.giata+'/email'), {method:'POST',
          headers:{'Content-Type':'application/json'}, body: JSON.stringify({to})});
      } catch(e){ toast('Versand fehlgeschlagen'); return; }
      if(r.ok){ toast('Reiseführer an '+to+' gesendet'); }
      else { const d=await r.json().catch(()=>({}));
        toast(d.error==='send_failed'?'Versand fehlgeschlagen – Einstellungen prüfen'
          :d.error==='no_recipient'?'Kein Empfänger'
          :d.error==='not_found'?'Kein gespeicherter Reiseführer'
          :d.error==='smtp_not_configured'?'SMTP nicht konfiguriert':'Fehler beim Versand'); }
    }

    // ── Reisezeit-Check (KI) direkt aus der Suchmaske ─────────────────────────
    // Die Maske weiß nichts über Klima oder Saison — genau dafür ist das da. Sind
    // schon Treffer geladen, geht eine kurze Preisstatistik mit: ohne sie könnte die
    // KI zum Preisniveau nur allgemein raten, mit ihr ordnet sie den Zeitraum ein.
    function searchPriceStats(){
      const prices = srchResults.map(r=>r.price).filter(p=>typeof p==='number').sort((a,b)=>a-b);
      if(!prices.length) return null;
      return {count: srchResults.length, total: srchTotal,
              min_price: prices[0], max_price: prices[prices.length-1],
              median_price: prices[Math.floor(prices.length/2)]};
    }
    async function askSearchAdvice(){
      if(!srchDest){ toast('Bitte zuerst ein Reiseziel wählen'); return; }
      const air = $('#srch-airport').selectedOptions[0];
      const body = {
        dest: srchDest.label, giata: srchDest.giata,
        start: $('#srch-vom').value, end: $('#srch-bis').value,
        duration: parseInt($('#srch-dur').value)||null, exact: $('#srch-exact').checked,
        travellers: parseInt($('#srch-trav').value)||null,
        airport: $('#srch-airport').value, airport_label: air ? air.textContent : '',
        boards: [...document.querySelectorAll('.srch-board:checked')].map(c=>c.value),
        direct: $('#srch-direct').checked, adults_only: $('#srch-adults').checked,
        min_stars: $('#srch-qual-off').checked ? 0 : (parseFloat($('#srch-stars').value)||0),
        min_recommend: $('#srch-qual-off').checked ? 0 : (parseFloat($('#srch-rec').value)||0),
        results: searchPriceStats() || undefined,
      };
      $('#ai-title').textContent = 'Reisezeit-Check';
      $('#ai-sub').textContent = srchDest.label
        + (body.start && body.end ? ` · ${body.start} – ${body.end}` : '');
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      const attempt = async () => {
        await ensureAiProviderLoaded();
        const busy = aiProviderName('analysis')+' prüft Reisezeit und Alternativen…';
        $('#ai-body').innerHTML = progBar(busy);
        let resp, d;
        try {
          const r = await aiFetchPreviewable(api('/api/ai/search-advice'),
            {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)}, busy);
          if(r.cancelled) return;
          resp = r.resp; d = r.d;
        } catch(e){ if(aiStale(aiGen)) return; _aiRetryFn = attempt; $('#ai-body').innerHTML = aiErrorBlock('Reisezeit-Check fehlgeschlagen.', true); return; }
        if(!resp.ok){
          const retryable = aiRetryable(d.error);
          const msg = d.error==='no_dest' ? 'Kein Reiseziel gewählt.' : aiErrorMsg(d.error);
          if(aiStale(aiGen)) return;
          _aiRetryFn = retryable ? attempt : null;
          $('#ai-body').innerHTML = aiErrorBlock(msg, retryable);
          return;
        }
        if(aiStale(aiGen)) return;
        renderAiResult('#ai-body', d);
      };
      attempt();
    }

    async function runSearch(){
      document.querySelectorAll('.airline-dd[open]').forEach(d=>{ d.open = false; });
      const url = $('#srch-url').value.trim();
      const boards = [...document.querySelectorAll('.srch-board:checked')].map(c=>c.value);
      const location = [...document.querySelectorAll('.srch-loc:checked')].map(c=>+c.value);
      const body = { operator_tui: $('#srch-tui').checked, direct: $('#srch-direct').checked,
        adults_only: $('#srch-adults').checked, transfer_included: $('#srch-transfer').checked, boards,
        location, airlines: selectedAirlines(),
        brands: [...document.querySelectorAll('.srch-brand:checked')].map(c=>c.value),
        min_stars: $('#srch-qual-off').checked ? 0 : (parseFloat($('#srch-stars').value)||0),
        min_recommend: $('#srch-qual-off').checked ? 0 : (parseFloat($('#srch-rec').value)||0),
        max_price: parseFloat($('#srch-maxprice').value)||0 };
      if(srchOfferId!=null){ body.offer_id = srchOfferId; }
      else if(url){ body.url = url; }
      else {
        if(!srchDest){ toast('Bitte ein Reiseziel wählen'); return; }
        const vom=$('#srch-vom').value, bis=$('#srch-bis').value;
        if(!vom||!bis){ toast('Bitte Zeitraum (von/bis) wählen'); return; }
        if(vom<isoPlus(0)){ toast('Startdatum liegt in der Vergangenheit'); return; }
        if(bis<vom){ toast('„bis" muss nach „von" liegen'); return; }
        const exact=$('#srch-exact').checked;
        const win=nightsBetween(vom,bis), dur=parseInt($('#srch-dur').value)||7;
        if(!exact && win!=null && dur>win){ toast(`Hinweis: ${dur} Nächte passen nicht in den Zeitraum (${win} Tage) – evtl. keine Treffer.`); }
        localStorage.setItem('tw-airport', $('#srch-airport').value);
        Object.assign(body, { region: srchDest.giata, start: vom, end: bis,
          duration: exact ? 'exact' : dur, travellers: parseInt($('#srch-trav').value)||2,
          airport: $('#srch-airport').value });
      }
      srchLastBody = body;
      $('#srch-body').innerHTML = progBar('Suche läuft…');
      let r, d;
      try { r = await fetch(api('/api/search'), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)}); d = await r.json(); }
      catch(e){ $('#srch-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Suche fehlgeschlagen.</div>'; return; }
      if(r.status===400 && d.error==='no_region'){ $('#srch-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> '+(srchOfferId!=null?'Region zu diesem Angebot nicht ermittelbar.':'Keine Region erkannt.')+'</div>'; return; }
      if(r.status===429){ $('#srch-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Bitte kurz warten ('+(d.retry_after||3)+'s) und erneut suchen.</div>'; return; }
      if(r.status===404){ $('#srch-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Angebot nicht gefunden.</div>'; return; }
      if(r.status===400 && d.note){ $('#srch-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> '+esc(d.note)+'</div>'; return; }
      if(r.status===400){ $('#srch-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Keine gültige Eingabe.</div>'; return; }
      if(!r.ok){ $('#srch-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Suche fehlgeschlagen.</div>'; return; }
      srchResults = d.results||[]; srchTotal = d.total||srchResults.length; srchFilter = '';
      srchFetched = (d.fetched!=null) ? d.fetched : srchResults.length;
      srchCriteria = d.criteria || null;
      // Klarnamen des Flughafens („Stuttgart (STR)") gibt es nur im Auswahlfeld —
      // der Server kennt bloß den IATA-Code.
      if(srchCriteria && body.airport){
        const opt = $('#srch-airport').selectedOptions[0];
        if(opt && opt.value===body.airport) srchCriteria.airport_label = opt.textContent;
      }
      srchResults.forEach(r=>{ r._key = String(r.giata||r.name); });
      srCmpSelected = new Set();
      sortSearchResults(); renderSearch();
      prefetchClimate();   // Klimatabelle im Hintergrund bereitlegen
    }

    // "Mehr laden": die Such-API liefert pro Aufruf nur resultsPerPage (50) Treffer,
    // nicht alle auf einmal — derselbe Such-Body wird mit offset=bereits geladene
    // Treffer erneut abgeschickt (resultsFrom serverseitig, siehe scraper.py).
    let srchLoadingMore = false;
    async function loadMoreSearch(){
      if(srchLoadingMore || !srchLastBody || srchFetched>=srchTotal) return;
      srchLoadingMore = true;
      renderSearch();
      const body = Object.assign({}, srchLastBody, {offset: srchFetched});
      let r, d;
      try { r = await fetch(api('/api/search'), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)}); d = await r.json(); }
      catch(e){ srchLoadingMore = false; toast('Nachladen fehlgeschlagen.'); renderSearch(); return; }
      // 429 = eigener Abstandshalter zwischen zwei Suchen (3 s) — das ist kein
      // Fehler, sondern nur „zu schnell geklickt".
      if(r.status===429){ srchLoadingMore = false; toast('Bitte kurz warten ('+(d.retry_after||3)+' s) und erneut auf „Mehr laden" tippen.'); renderSearch(); return; }
      if(!r.ok){ srchLoadingMore = false; toast(d.note || 'Nachladen fehlgeschlagen.'); renderSearch(); return; }
      const fresh = d.results || [];
      fresh.forEach(x=>{ x._key = String(x.giata||x.name); });
      // Gegen bereits geladene _key dedupen — TUIs Reihenfolge kann sich zwischen
      // zwei Aufrufen bei Preis-Gleichstand minimal verschieben.
      const known = new Set(srchResults.map(x=>x._key));
      srchResults = srchResults.concat(fresh.filter(x=>!known.has(x._key)));
      srchTotal = d.total || srchTotal;
      srchFetched += (d.fetched!=null) ? d.fetched : fresh.length;
      srchLoadingMore = false;
      sortSearchResults(); renderSearch();
    }

    // Preis-Leistungs-Score: 60% Weiterempfehlung (HolidayCheck) + 40% Preis/Nacht,
    // beide auf min/max der AKTUELLEN Trefferliste normiert (0-1) — nur so
    // vergleichbar, ein absoluter Preis sagt ohne Kontext (Region/Saison/Sterne)
    // nichts über "günstig" aus. Weiterempfehlung ohne ausreichend Bewertungen
    // (<15) wird zur Basislinie (70%) gedämpft, sonst verzerrt 1 Fünf-Sterne-Review
    // den Score. Fixe Gewichtung (kein User-Regler) — bewusst einfach gehalten.
    function _valueScores(list){
      const withPn = list.filter(r=>r.nights && r.price!=null);
      if(!withPn.length) return;
      const pns = withPn.map(r=>r.price/r.nights);
      const pnMin = Math.min(...pns), pnMax = Math.max(...pns);
      list.forEach(r=>{
        if(!r.nights || r.price==null){ r._value = null; return; }
        const pn = r.price/r.nights;
        const priceNorm = pnMax>pnMin ? (pn-pnMin)/(pnMax-pnMin) : 0;
        let rec = r.recommendation!=null ? r.recommendation : 70;
        if(r.recommendation!=null && (r.reviews||0) < 15) rec = rec*0.5 + 70*0.5;
        r._value = 0.6*(rec/100) + 0.4*(1-priceNorm);
      });
    }
    function sortSearchResults(){
      const num=(v,d)=>v==null?d:v;
      const a=srchResults;
      if(srchSort==='price') a.sort((x,y)=>num(x.price,1e9)-num(y.price,1e9));
      else if(srchSort==='rec') a.sort((x,y)=>num(y.recommendation,-1)-num(x.recommendation,-1));
      else if(srchSort==='stars') a.sort((x,y)=>num(y.stars,-1)-num(x.stars,-1));
      else if(srchSort==='pernight') a.sort((x,y)=>(num(x.price,1e9)/(x.nights||1))-(num(y.price,1e9)/(y.nights||1)));
      else if(srchSort==='value'){ _valueScores(a); a.sort((x,y)=>num(y._value,-1)-num(x._value,-1)); }
    }
    function changeSrchSort(v){ srchSort=v; localStorage.setItem('tw-srch-sort',v); sortSearchResults(); renderSearchRows(); }
    function filterSearch(v){ srchFilter=v; renderSearchRows(); }

    function srItem(r,i){
      const stars = r.stars?('<span class="stars">'+'★'.repeat(r.stars)+'</span> '):'';
      const rec = r.recommendation!=null?(' · '+r.recommendation+'% <svg class="i"><use href="#i-thumbup"/></svg>'+(r.reviews?(' ('+r.reviews.toLocaleString('de-DE')+')'):'')):'';
      const old = (r.old_price&&r.old_price>r.price)?('<span class="sr-old">'+eur(r.old_price)+'</span>'+(r.discount?'<span class="sr-disc">-'+r.discount+'%</span>':'')):'';
      const perNight = (r.nights && r.price!=null) ? eur(r.price/r.nights)+'/Nacht' : '';
      const img = r.image?('<img class="sr-img" src="'+esc(r.image)+'" loading="lazy" alt="">'):'<div class="sr-img"></div>';
      return `<div class="sr-item">
        <label class="sr-cmp" title="Für Auswahl markieren (KI-Vergleich, E-Mail-Versand)">
          <input type="checkbox" class="sr-cmp-chk" data-key="${esc(r._key)}" ${srCmpSelected.has(r._key)?'checked':''}>
        </label>
        ${img}
        <div class="sr-main">
          <div class="sr-name">${stars}${esc(r.name)}${r.tracked?'<span class="tracked">✓ getrackt</span>':''}${r.is_new?' <span class="sr-new" title="Seit dem letzten Suchabo-Lauf neu unter der Schwelle">neu</span>':''}${r.prev!=null?` <span class="sr-drop" title="Seit dem letzten Suchabo-Lauf gefallen: vorher ${eur(r.prev)}"><svg class="i"><use href="#i-trend-down"/></svg> −${eur(r.prev-r.price)}</span>`:''}</div>
          <div class="sr-meta"><svg class="i"><use href="#i-pin"/></svg> ${esc(r.location)}${r.country?(' · '+esc(r.country)):''}${rec}</div>
          <div class="sr-meta">${esc(r.board)} · ${r.nights} Nächte · ab ${fmtD(r.date)}</div>
          ${(r.locations&&r.locations.length)?'<div class="sr-locs">'+r.locations.map(l=>'<span class="tag-pill">'+esc(l)+'</span>').join('')+'</div>':''}
          ${r.coupon?'<div class="sr-coupon" title="TUI zeigt für dieses Hotel aktuell einen Aktionscode/Coupon an (Wert je nach Reisepreis, siehe tui.com)">Aktionscode möglich</div>':''}
        </div>
        <div class="sr-pricecol">
          <div class="sr-price">${eur(r.price)}</div>
          <div class="sr-meta">p. P.${old?(' · '+old):''}</div>
          ${perNight?`<div class="sr-meta">${perNight}</div>`:''}
          <div class="sr-acts">
            <a class="btn sec" href="${esc(r.offer_url)}" target="_blank" rel="noopener">Öffnen</a>
            <button class="btn sec ai-feature" onclick="openAiSummary(${i})" title="Ausführliche KI-Einschätzung: Lage, Zimmer, Restaurants, Pool, Ausstattung"><svg class="i"><use href="#i-ai"/></svg> KI-Fazit</button>
            <button class="btn sec" id="srt-${i}" onclick="trackResult(${i})" title="${r.tracked?'Bereits getrackt – mit den aktuellen Suchparametern (z. B. anderer Zeitraum) erneut hinzufügen':'Hotel ins Tracking übernehmen'}">${r.tracked?'+ Tracken':'Tracken'}</button>
          </div>
        </div>
      </div>`;
    }
    function renderSearchRows(){
      const box=$('#srch-rows'); if(!box) return;
      const q=(srchFilter||'').trim().toLowerCase();
      const shown=[];
      srchResults.forEach((r,i)=>{ if(!q || ((r.name||'')+' '+(r.location||'')+' '+(r.country||'')+' '+(r.board||'')).toLowerCase().includes(q)) shown.push([r,i]); });
      const cnt=$('#srch-count'); if(cnt) cnt.textContent = q ? (shown.length+' von '+srchResults.length) : String(srchResults.length);
      box.innerHTML = shown.length ? shown.map(([r,i])=>srItem(r,i)).join('')
        : '<div class="cmp-load">Kein Treffer für „'+esc(srchFilter.trim())+'".</div>';
    }
    function renderSearch(){
      if(!srchResults.length){ $('#srch-body').innerHTML = '<div class="cmp-load">Keine Treffer für die gewählten Filter.</div>'; return; }
      const sortSel = `<select class="srch-listfilter" style="min-width:0" onchange="changeSrchSort(this.value)" title="Sortierung">
          <option value="price"${srchSort==='price'?' selected':''}>Preis aufsteigend</option>
          <option value="pernight"${srchSort==='pernight'?' selected':''}>Preis/Nacht</option>
          <option value="rec"${srchSort==='rec'?' selected':''}>Weiterempfehlung</option>
          <option value="stars"${srchSort==='stars'?' selected':''}>Sterne</option>
          <option value="value"${srchSort==='value'?' selected':''} title="60% Weiterempfehlung + 40% Preis/Nacht">Preis-Leistung</option>
        </select>`;
      const head = `<div class="srch-head"><span><b id="srch-count">${srchResults.length}</b> Treffer${(srchTotal>srchFetched)?(' · '+srchFetched+' von '+srchTotal+' Angeboten durchsucht'):((srchTotal>srchResults.length)?(' (von '+srchTotal+' durchsuchten)'):'')}</span>
         <input type="text" id="srch-filter" class="srch-listfilter" placeholder="In Treffern suchen…" autocomplete="off" oninput="filterSearch(this.value)" value="${esc(srchFilter)}">
         ${sortSel}<span class="srch-acts">
         <button class="btn sec" onclick="track3()" title="Günstigstes, mittleres und teuerstes Hotel aus den Treffern automatisch für den Preisverlauf tracken (keine Benachrichtigungen)"><svg class="i"><use href="#i-chart"/></svg> 3 tracken</button>
         <button class="btn sec" onclick="trackAll()">Alle tracken</button>
         <button class="btn sec" onclick="openSearchEmailModal()" title="Trefferliste per E-Mail versenden — nur markierte Auswahl, sonst die komplette Liste"><svg class="i"><use href="#i-mail"/></svg> E-Mail</button></span></div>
        <div id="cmp-bar" class="cmp-foot ai-feature" style="display:none">
          <span class="hint" style="flex:1;min-width:180px"><b id="cmp-count">0</b> Hotel(s) für KI-Vergleich ausgewählt (max. 5)</span>
          <button class="btn sec" onclick="clearCmp()">Auswahl leeren</button>
          <button class="btn" onclick="openAiCompare()"><svg class="i"><use href="#i-ai"/></svg> Vergleichen</button>
        </div>
        <div id="srch-rows"></div>
        ${(srchFetched<srchTotal)?`<div class="srch-more">
          <button class="btn sec" onclick="loadMoreSearch()" ${srchLoadingMore?'disabled':''}>${srchLoadingMore?'Lädt…':('Mehr laden ('+(srchTotal-srchFetched)+' weitere durchsuchen)')}</button>
        </div>`:''}`;
      $('#srch-body').innerHTML = head;
      renderSearchRows();
      updateCmpBar();
    }
    $('#srch-body').addEventListener('change', e=>{
      const chk = e.target.closest('.sr-cmp-chk'); if(!chk) return;
      const key = chk.dataset.key;
      if(chk.checked){
        if(srCmpSelected.size>=5){ chk.checked=false; toast('Maximal 5 Hotels für den Vergleich'); return; }
        srCmpSelected.add(key);
      } else srCmpSelected.delete(key);
      updateCmpBar();
    });
    function updateCmpBar(){
      const bar = $('#cmp-bar'); if(!bar) return;
      const n = srCmpSelected.size;
      bar.style.display = n ? 'flex' : 'none';
      const c = $('#cmp-count'); if(c) c.textContent = String(n);
    }
    function clearCmp(){ srCmpSelected = new Set(); renderSearchRows(); updateCmpBar(); }

    // Auto-Tag beim Tracken: nur die Region („Mauritius", „Gran Canaria"), nicht
    // „Ort, Region" — der Ort ist als Filter zu speziell, jedes Hotel bekäme
    // seinen eigenen Tag. Ältere Treffer ohne region fallen auf location zurück.
    function searchResultTags(r){
      const t = (r.region || r.location || '').trim();
      return t ? [t] : [];
    }

    async function trackResult(i){
      const r = srchResults[i]; if(!r) return;
      const btn = document.getElementById('srt-'+i);
      // Hotel kann mehrfach getrackt werden (andere Zeiträume/Parameter) → Button bleibt
      // nutzbar. Das Backend lehnt nur exakt identische Angebote ab (409).
      const restore = ()=>{ if(btn){ btn.disabled=false; btn.textContent = r.tracked?'+ Tracken':'Tracken'; } };
      if(btn){ btn.disabled=true; btn.textContent='…'; }
      let resp;
      // start:false — Angebot wird angelegt, aber erst nach der Zimmerauswahl
      // (pickRoom oder Schließen des Dialogs, siehe closeRooms) tatsächlich geprüft.
      try { resp = await fetch(api('/api/offers'), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({url:r.offer_url, label:r.name, image:r.image, start:false, tags:searchResultTags(r)})}); }
      catch(e){ toast('Fehler beim Hinzufügen'); restore(); return; }
      if(resp.status===409){ toast('Dieses Angebot wird mit genau diesen Parametern bereits verfolgt'); restore(); return; }
      if(!resp.ok){ toast('Fehler beim Hinzufügen'); restore(); return; }
      toast('Angebot angelegt – bitte Zimmer wählen');
      // Zimmerauswahl anbieten; erst danach beginnt die eigentliche Prüfung.
      try {
        const d = await resp.json();
        if(d && d.id){ pendingStartId = d.id; openRooms(d.id); }
      } catch(e){}
      r.tracked=true; restore();
      loadOffers();
    }
    async function trackAll(){
      const todo = srchResults.filter(r=>!r.tracked);
      if(!todo.length){ toast('Alle bereits getrackt'); return; }
      if(!confirm(todo.length+' Hotels ins Tracking übernehmen?')) return;
      for(const r of todo){
        try { await fetch(api('/api/offers'), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({url:r.offer_url, label:r.name, image:r.image, tags:searchResultTags(r)})}); r.tracked=true; } catch(e){}
      }
      toast(todo.length+' Hotels getrackt'); renderSearch(); loadOffers();
    }
    // Für den reinen Preisverlauf/Markttrend: günstigstes, mittleres und teuerstes
    // Hotel aus den aktuellen Treffern automatisch tracken — als history_only (kein
    // Zimmerauswahl-Dialog, keine Benachrichtigungen, siehe historyOfferCard()).
    async function track3(){
      const pool = srchResults.filter(r=>r.price!=null);
      if(pool.length<3){ toast('Mindestens 3 Treffer mit Preis nötig'); return; }
      const byPrice = [...pool].sort((a,b)=>a.price-b.price);
      const picks = [byPrice[0], byPrice[Math.floor(byPrice.length/2)], byPrice[byPrice.length-1]];
      if(!confirm('Günstigstes, mittleres und teuerstes Hotel für den Preisverlauf tracken (ohne Benachrichtigungen)?')) return;
      for(const r of picks){
        try { await fetch(api('/api/offers'), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({url:r.offer_url, label:r.name, image:r.image, history_only:true, tags:searchResultTags(r)})}); r.tracked=true; } catch(e){}
      }
      toast('3 Hotels für den Preisverlauf getrackt'); renderSearch(); loadOffers();
    }

    // ── KI-Hotel-Fazit & -Vergleich (Lage, Zimmer, Restaurants, Pool, Ausstattung) ─
    // aiMdLite()/aiInline() stehen als globale Funktionen in static/aimd.js (vor
    // app.js geladen) — dieselbe Datei nutzt die öffentliche Angebots-Seite, die
    // app.js bewusst nicht lädt.
    function aiErrorMsg(err){
      return err==='no_api_key' ? 'Kein Anthropic API-Key in den Add-on-Einstellungen hinterlegt.'
        : err==='ai_refused' ? 'Die KI konnte keine Einschätzung liefern.'
        : err==='invalid' ? 'Bitte mindestens 2 Hotels für den Vergleich auswählen.'
        : 'KI-Zusammenfassung fehlgeschlagen.';
    }
    // 'ai_failed'/'ai_empty'/'ai_refused' und Netzwerkfehler sind meist transient
    // (z. B. 503 UNAVAILABLE bei hoher Last, egal ob Claude oder Gemini) — dafür
    // einen Retry-Button anbieten. Validierungsfehler (no_data/invalid/no_api_key/…)
    // lösen sich durch bloßes Wiederholen nicht, dafür kein Button.
    function aiRetryable(err){ return err==='ai_failed' || err==='ai_refused' || err==='ai_empty' || err==null; }
    let _aiRetryFn = null;
    function aiRetry(){ if(_aiRetryFn) _aiRetryFn(); }
    function aiErrorBlock(msg, retryable, note){
      const btn = retryable ? ' <button class="btn sec" onclick="aiRetry()"><svg class="i"><use href="#i-refresh"/></svg> Erneut versuchen</button>' : '';
      // `note`: Zusatzzeile für den Fall, dass der Abbruch nur die Verbindung
      // betraf und die Antwort serverseitig trotzdem fertig geworden ist.
      const extra = note ? '<div class="hint" style="margin-top:6px">'+esc(note)+'</div>' : '';
      return '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> '+esc(msg)+btn+extra+'</div>';
    }
    // ── KI-Prompt-Vorschau (Option „KI-Prompt vor dem Senden anzeigen") ────────
    // Ist die Add-on-Option aktiv, antwortet der Server statt mit dem Ergebnis
    // mit {prompt_preview} (siehe ai_routes._prompt_preview_response). Zeigt den
    // Prompt editierbar im #ai-body-Bereich; bestätigter/editierter Text geht als
    // _prompt_override zurück, _prompt_confirmed=true überspringt die Vorschau
    // beim zweiten Aufruf. Ist die Option aus, liefert der Server sofort das
    // Ergebnis und diese Funktion greift nie ein.
    // Generischer Kern: `onPreview(promptText)` rendert die Vorschau-UI (Ort ist
    // Aufrufer-spezifisch — großes Modal vs. kleine Folgefrage-Box) und liefert
    // den editierten Text oder null bei Abbruch. `onConfirmed()` rendert den
    // Lade-Zustand für den zweiten (echten) Aufruf.
    // ── KI-Aktivitaetsanzeige neben dem Logo ─────────────────────────────────
    // Ein blosses Kreisen sagt nicht, ob noch etwas passiert oder ob es haengt —
    // gerade bei den gruendlichen Perplexity-Stufen, die Minuten brauchen. Die
    // Anzeige nennt deshalb die verstrichene Zeit.
    //
    // `_aiActive` haelt je laufender Anfrage den Startzeitpunkt. Schluessel ist
    // bei Anfragen aus diesem Fenster eine laufende Nummer, bei nach einem
    // Neuladen wieder aufgenommenen Auftraegen die Auftragsnummer selbst.
    const _aiActive = new Map();
    let _aiKeySeq = 0, _aiDoneTimer = null, _aiTick = null;
    const AI_BADGE_DONE_MS = 20000;

    function aiFmtElapsed(ms){
      const sec = Math.max(0, Math.round(ms / 1000));
      return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    }
    function aiBadgeRender(){
      const el = $('#ai-badge'); if(!el) return;
      const n = $('#ai-badge-n');
      if(_aiActive.size > 0){
        clearTimeout(_aiDoneTimer); _aiDoneTimer = null;
        const oldest = Math.min(...[..._aiActive.values()].map(v => v.ts));
        el.style.display = '';
        el.className = 'ai-badge running';
        el.title = 'KI arbeitet — klicken für den KI-Verlauf';
        if(n) n.textContent = (_aiActive.size > 1 ? _aiActive.size + ' · ' : '')
                            + aiFmtElapsed(Date.now() - oldest);
        if(!_aiTick) _aiTick = setInterval(aiBadgeRender, 1000);
      } else {
        if(_aiTick){ clearInterval(_aiTick); _aiTick = null; }
        if(_aiDoneTimer){
          el.style.display = '';
          el.className = 'ai-badge done';
          el.title = 'KI-Antwort fertig — klicken für den KI-Verlauf';
          if(n) n.textContent = 'fertig';
        } else {
          el.style.display = 'none';
          el.className = 'ai-badge';
          if(n) n.textContent = '';
        }
      }
    }
    function aiBadgeAdd(key, ts){
      _aiActive.set(key, {ts: ts || Date.now()});
      aiBadgeRender();
    }
    function aiBadgeDrop(key){
      if(!_aiActive.delete(key)) return;
      if(_aiActive.size === 0){
        clearTimeout(_aiDoneTimer);
        _aiDoneTimer = setTimeout(()=>{ _aiDoneTimer = null; aiBadgeRender(); },
                                  AI_BADGE_DONE_MS);
      }
      aiBadgeRender();
    }
    function aiBadgeStart(){ const k = 'req' + (++_aiKeySeq); aiBadgeAdd(k); return k; }
    function aiBadgeEnd(key){ aiBadgeDrop(key); }

    // ── Auftraege ueber ein Neuladen retten ──────────────────────────────────
    // Ein laufender Auftrag lebt serverseitig weiter, das Fenster wusste davon
    // nach F5 aber nichts mehr: die Anzeige war weg, das Ergebnis tauchte nur
    // noch im KI-Verlauf auf. Die Auftragsnummern liegen deshalb im
    // localStorage und werden beim Laden wieder aufgenommen.
    const AI_JOBS_KEY = 'tuiwatch_ai_jobs';
    const AI_JOB_KEEP_MS = 60 * 60 * 1000;   // so lange haelt der Server sie vor
    function aiJobsRead(){
      try {
        const v = JSON.parse(localStorage.getItem(AI_JOBS_KEY) || '[]');
        return Array.isArray(v) ? v.filter(j => j && j.id) : [];
      } catch(e){ return []; }
    }
    function aiJobsWrite(list){
      try { localStorage.setItem(AI_JOBS_KEY, JSON.stringify(list)); } catch(e){}
    }
    function aiJobRemember(id, label){
      aiJobsWrite(aiJobsRead().filter(j => j.id !== id).concat([{id, label: label || '', ts: Date.now()}]));
    }
    function aiJobForget(id){
      aiJobsWrite(aiJobsRead().filter(j => j.id !== id));
    }

    // Nach dem Laden alle noch offenen Auftraege weiterverfolgen. Das Ergebnis
    // wird hier NICHT gerendert — das Fenster dazu ist ja weg —, sondern nur
    // gemeldet: die Anzeige blinkt und ein Hinweis verweist auf den KI-Verlauf.
    async function aiResumePendingJobs(){
      const now = Date.now();
      for (const job of aiJobsRead()){
        if(now - (job.ts || 0) > AI_JOB_KEEP_MS){ aiJobForget(job.id); continue; }
        aiBadgeAdd(job.id, job.ts);
        (async () => {
          try {
            const {resp} = await aiAwaitJob({status:202}, {job: job.id}, {resumed:true});
            if(resp && resp.status === 404) return;   // schon abgeholt oder abgelaufen
            toast('KI-Antwort fertig' + (job.label ? ' · ' + job.label : '')
                  + ' — im KI-Verlauf');
          } catch(e){
            // Nichts weiter zu tun: der Auftrag ist entweder abgelaufen oder das
            // Warten wurde zu lang. Der KI-Verlauf hat das Ergebnis trotzdem.
          } finally {
            aiJobForget(job.id);
            aiBadgeDrop(job.id);
          }
        })();
      }
    }

    // Wie lange das Fenster auf einen Hintergrundauftrag wartet, bevor es aufgibt,
    // und in welchem Abstand es nachfragt. Grosszuegig, weil die gruendlichen
    // Perplexity-Stufen minutenlang recherchieren; der Server hat dafuer sein
    // eigenes, einstellbares Limit.
    const AI_JOB_MAX_WAIT_MS = 15 * 60 * 1000;
    const AI_JOB_POLL_MS = 2000;

    // Notbremse: auf false gesetzt laufen alle KI-Aufrufe wieder direkt wie bis
    // 0.109.2 (Server versteht `_async` weiterhin, es wird nur nicht geschickt).
    // Bleibt drin, weil der Auftragsweg die einzige Stelle ist, an der ein Fehler
    // dazu fuehrt, dass gar nichts mehr im Fenster ankommt.
    const AI_ASYNC_JOBS = true;
    function aiAsyncOpts(opts){
      if(!AI_ASYNC_JOBS) return opts;
      let body = {};
      if(opts && opts.body){ try { body = JSON.parse(opts.body); } catch(e){ return opts; } }
      body._async = true;
      return Object.assign({}, opts, {
        method: 'POST', body: JSON.stringify(body),
        headers: Object.assign({'Content-Type':'application/json'}, (opts&&opts.headers)||{}),
      });
    }

    // Antwortete der Server mit {job}, hier warten, bis das Ergebnis vorliegt, und
    // dann so tun, als waere es direkt gekommen — die Aufrufer merken nichts davon.
    async function aiAwaitJob(resp, d, opts){
      if(!(resp.status===202 && d && d.job)) return {resp, d};
      const resumed = !!(opts && opts.resumed);
      // Merken, bevor gewartet wird: schliesst der Nutzer waehrenddessen den Tab
      // oder laedt neu, findet ihn `aiResumePendingJobs` beim naechsten Start
      // wieder. Beim bereits wieder aufgenommenen Auftrag entfaellt das.
      if(!resumed) aiJobRemember(d.job, $('#ai-sub') ? $('#ai-sub').textContent : '');
      const until = Date.now() + AI_JOB_MAX_WAIT_MS;
      try {
        while(Date.now() < until){
          await new Promise(r=>setTimeout(r, AI_JOB_POLL_MS));
          let r2, d2;
          try {
            r2 = await fetch(api('/api/ai/job/'+encodeURIComponent(d.job)));
            d2 = await r2.json();
          } catch(e){
            // Kurzer Netz-Aussetzer: der Auftrag laeuft serverseitig weiter, also
            // weiterfragen statt aufgeben.
            continue;
          }
          if(r2.status===202 && d2 && d2.job_status==='running') continue;
          return {resp:r2, d:d2};
        }
      } finally {
        if(!resumed) aiJobForget(d.job);
      }
      throw new Error('ai job timeout');
    }

    async function aiFetchPreviewCore(url, opts, onPreview, onConfirmed){
      opts = opts || {};
      const key = aiBadgeStart();
      try {
        return await aiFetchPreviewInner(url, opts, onPreview, onConfirmed);
      } finally {
        aiBadgeEnd(key);
      }
    }
    async function aiFetchPreviewInner(url, opts, onPreview, onConfirmed){
      let resp = await fetch(url, aiAsyncOpts(opts));
      let d = await resp.json();
      // Die Prompt-Vorschau kommt sofort und ohne Auftrag zurueck — erst der
      // bestaetigte zweite Aufruf laeuft wirklich lange.
      if(resp.status===202 && d && d.job) ({resp, d} = await aiAwaitJob(resp, d));
      if(resp.ok && d && d.prompt_preview){
        const edited = await onPreview(d.prompt_preview);
        if(edited === null) return {cancelled:true};
        let body = {};
        if(opts.body){ try { body = JSON.parse(opts.body); } catch(e){} }
        body._prompt_confirmed = true;
        body._prompt_override = edited;
        if(AI_ASYNC_JOBS) body._async = true;
        if(onConfirmed) onConfirmed();
        resp = await fetch(url, Object.assign({}, opts, {
          method: 'POST', body: JSON.stringify(body),
          headers: Object.assign({'Content-Type':'application/json'}, opts.headers||{}),
        }));
        d = await resp.json();
        if(resp.status===202 && d && d.job) ({resp, d} = await aiAwaitJob(resp, d));
      }
      return {resp, d};
    }
    function promptPreviewBoxHtml(promptText){
      return `<textarea id="ai-pp-ta" style="width:100%;min-height:200px;font-family:monospace;font-size:.78rem;box-sizing:border-box;resize:vertical">${esc(promptText)}</textarea>
        <div style="display:flex;gap:8px;margin-top:8px;justify-content:flex-end">
          <button class="btn sec" id="ai-pp-cancel">Abbrechen</button>
          <button class="btn" id="ai-pp-send"><svg class="i"><use href="#i-send"/></svg> Senden</button>
        </div>`;
    }
    function showPromptPreview(promptText){
      return new Promise(resolve=>{
        $('#ai-body').innerHTML = '<div class="hint" style="margin-bottom:8px"><svg class="i"><use href="#i-pencil"/></svg> Prompt vor dem Senden prüfen/bearbeiten:</div>'
          + promptPreviewBoxHtml(promptText);
        $('#ai-foot').style.display = 'none';
        $('#ai-pp-cancel').onclick = () => { closeAiSummary(); resolve(null); };
        $('#ai-pp-send').onclick = () => resolve($('#ai-pp-ta').value);
      });
    }
    async function aiFetchPreviewable(url, opts, loadingLabel){
      return aiFetchPreviewCore(url, opts, showPromptPreview,
        () => { $('#ai-body').innerHTML = progBar(loadingLabel || 'KI arbeitet…'); });
    }
    // Folgefrage-Variante: rendert die Vorschau in #ai-followup-status statt den
    // ganzen #ai-body zu ersetzen — die bisherige Konversation (#ai-thread) bleibt
    // dabei sichtbar stehen.
    function showFollowupPromptPreview(promptText){
      return new Promise(resolve=>{
        const status = $('#ai-followup-status');
        status.innerHTML = '<div class="hint" style="margin:8px 0 6px"><svg class="i"><use href="#i-pencil"/></svg> Folgefrage vor dem Senden prüfen/bearbeiten:</div>'
          + promptPreviewBoxHtml(promptText);
        $('#ai-pp-cancel').onclick = () => resolve(null);
        $('#ai-pp-send').onclick = () => resolve($('#ai-pp-ta').value);
      });
    }
    function hotelFacts(r){
      return {name:r.name, giata:r.giata, location:r.location, country:r.country,
        stars:r.stars, recommendation:r.recommendation, reviews:r.reviews, board:r.board,
        price:r.price, nights:r.nights, date:r.date};
    }
    // `note`: Zusatz hinter den Zahlen, z.B. „einmalig beim Erstellen“ bei einer
    // gespeicherten Klimatabelle — die Zahlen stammen dort vom Aufruf von damals,
    // das Wiedersehen kostet nichts.
    function aiUsageLine(usage, cached, totals, note){
      let html = '';
      if(usage && Object.keys(usage).length){
        const parts = [(usage.input_tokens||0)+' Input-', (usage.output_tokens||0)+' Output-Tokens'];
        if(usage.cache_read_input_tokens) parts.push(usage.cache_read_input_tokens+' aus Prompt-Cache');
        if(usage.web_search_requests) parts.push('<svg class="i"><use href="#i-search"/></svg> '+usage.web_search_requests+' Websuchen');
        if(usage.estimated_usd != null) parts.push('≈ '+fmtUsd(usage.estimated_usd));
        if(note) parts.push(note);
        html += '<div class="hint" style="margin-top:14px;padding-top:10px;border-top:1px solid var(--border)"><svg class="i"><use href="#i-hash"/></svg> '
          + parts.join(' · ') + (cached?' · Ergebnis aus Zwischenspeicher (bis zu 24 Std. alt)':'') + '</div>';
        // Eine abgeschnittene Antwort hoert einfach mittendrin auf — ohne Hinweis
        // haelt man sie fuer vollstaendig. Das war bei fuenf Reisezielen der Fall:
        // die Auswertung endete nach dem dritten Ziel.
        if(usage.truncated){
          html += '<div class="hint" style="margin-top:6px;color:var(--amber)">'
            + '<svg class="i"><use href="#i-warn"/></svg> Die Antwort wurde am Token-Limit '
            + 'abgeschnitten und ist unvollständig.</div>';
        }
      }
      if(totals && totals.calls){
        // Steht die Summenzeile allein da (gespeicherte Klimatabelle/Reiseführer:
        // der Abruf selbst hat nichts gekostet, also gibt es kein `usage`), muss sie
        // die Trennlinie selbst mitbringen — sonst klebt sie am Inhalt darüber.
        const sep = html ? 'margin-top:4px'
          : 'margin-top:14px;padding-top:10px;border-top:1px solid var(--border)';
        html += '<div class="hint" style="'+sep+'">Σ gesamt (dauerhaft gespeichert): '+totals.calls+' Aufrufe · '
          + (totals.input_tokens+totals.output_tokens).toLocaleString('de-DE')+' Tokens · geschätzt '
          + fmtUsd(totals.estimated_usd)+'</div>';
        if(totals.today || totals.month){
          html += '<div class="hint" style="margin-top:2px">Davon heute '+fmtUsd(totals.today&&totals.today.estimated_usd)
            +' · diesen Monat '+fmtUsd(totals.month&&totals.month.estimated_usd)+'</div>';
        }
      }
      return html;
    }
    let aiCurrentId = null;   // ID in ai_analyses des gerade angezeigten Ergebnisses (fürs E-Mail-Senden)
    // Folgefrage-Eingabe unter jedem Freitext-KI-Ergebnis: eigener Container (statt
    // alles bei jeder Runde neu zu rendern) — #ai-thread sammelt die Konversation
    // sichtbar an, #ai-usage-line-wrap/#ai-followup-status werden gezielt ersetzt.
    function aiFollowupBoxHtml(){
      return '<div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--border);display:flex;gap:8px">'
        + '<input id="ai-followup-q" type="text" placeholder="Folgefrage stellen…" style="flex:1;min-width:0" '
        + 'onkeydown="if(event.key===\'Enter\'){ event.preventDefault(); submitAiFollowup(); }">'
        + '<button class="btn sec" onclick="submitAiFollowup()" title="Folgefrage senden"><svg class="i"><use href="#i-send"/></svg></button></div>';
    }
    // Baut die sichtbare Konversation aus der gespeicherten `conversation`-Liste
    // ([{role,content}, ...], siehe ai_routes.py::_ai_followup_messages) für ein
    // erneutes Öffnen aus dem KI-Verlauf. conv[0] ist der ursprüngliche, technische
    // Prompt (Hotel-Fakten + Instruktionen) — wird NICHT angezeigt, das war nie eine
    // echte Nutzerfrage. conv[1] ist die ursprüngliche Antwort, ab conv[2] wechseln
    // sich echte Folgefragen ('Du: …') und ihre Antworten ab.
    function aiThreadHtmlFromConversation(conv){
      let html = '';
      for(let i = 1; i < conv.length; i++){
        const turn = conv[i];
        html += turn.role === 'user'
          ? '<div class="hint" style="margin-top:16px"><b>Du:</b> '+esc(turn.content)+'</div>'
          : aiMdLite(turn.content);
      }
      return html;
    }
    function renderAiResult(box, result){
      let conv = null;
      if(result.conversation){
        try { conv = JSON.parse(result.conversation); } catch(e){ conv = null; }
      }
      const threadHtml = Array.isArray(conv) && conv.length > 2
        ? aiThreadHtmlFromConversation(conv) : aiMdLite(result.summary);
      $(box).innerHTML = '<div id="ai-thread">'+threadHtml+'</div>'
        + '<div id="ai-followup-status"></div>'
        + '<div id="ai-usage-line-wrap">'+aiUsageLine(result.usage, result.cached, result.totals)+'</div>'
        + aiFollowupBoxHtml();
      $('#ai-foot').style.display = 'flex';
      aiCurrentId = result.id != null ? result.id : null;
      // Konversationen (mit Folgefragen) als Frage/Antwort-Folge, sonst die
      // Antwort selbst. Beides ist bereits Markdown, wie es die KI geliefert hat.
      _aiMdParts = Array.isArray(conv) && conv.length > 2
        ? conv.slice(1).filter(m => m && m.content).map(m =>   // conv[0] ist der Prompt
            (m.role === 'user' ? '### Frage\n\n' : '') + m.content)
        : [result.summary || ''];
    }
    async function submitAiFollowup(){
      const input = $('#ai-followup-q');
      const q = (input && input.value || '').trim();
      if(!q){ toast('Bitte eine Frage eingeben'); return; }
      if(aiCurrentId == null){ toast('Folgefrage hier nicht möglich'); return; }
      const thread = $('#ai-thread'), status = $('#ai-followup-status');
      if(!thread || !status) return;
      const aiGen = _aiGen;
      input.disabled = true;
      const bubble = document.createElement('div');
      bubble.className = 'hint';
      bubble.style.marginTop = '16px';
      bubble.innerHTML = '<b>Du:</b> '+esc(q);
      thread.appendChild(bubble);
      // Folgefragen laufen mit dem Modell des Eintrags, nicht mit dem aktuell eingestellten
      let who = 'KI';
      try { who = (await fetch(api('/api/ai/history/'+aiCurrentId)).then(r=>r.json())).model_label || who; } catch(e){}
      if(aiStale(aiGen)) return;
      status.innerHTML = progBar(who+' antwortet…');
      let resp, d;
      try {
        const r = await aiFetchPreviewCore(api('/api/ai/history/'+aiCurrentId+'/followup'), {method:'POST',
          headers:{'Content-Type':'application/json'}, body: JSON.stringify({question: q})},
          showFollowupPromptPreview, () => { status.innerHTML = progBar(who+' antwortet…'); });
        if(r.cancelled){ bubble.remove(); status.innerHTML = ''; input.disabled = false; input.value = q; return; }
        resp = r.resp; d = r.d;
      } catch(e){
        if(aiStale(aiGen)) return;
        status.innerHTML = aiErrorBlock('Folgefrage fehlgeschlagen.', false);
        input.disabled = false;
        return;
      }
      if(aiStale(aiGen)) return;
      if(!resp.ok){
        status.innerHTML = aiErrorBlock(d.error==='unsupported_kind' ? 'Für dieses Ergebnis sind keine Folgefragen möglich.'
          : d.error==='no_prompt' ? (d.note||'Keine Konversation gespeichert.') : aiErrorMsg(d.error), false);
        input.disabled = false;
        return;
      }
      thread.innerHTML += aiMdLite(d.summary);
      _aiMdParts.push('### Frage\n\n' + q, d.summary || '');
      status.innerHTML = '';
      const usageWrap = $('#ai-usage-line-wrap');
      if(usageWrap) usageWrap.innerHTML = aiUsageLine(d.usage, false, d.totals);
      input.value = '';
      input.disabled = false;
      input.focus();
    }
    function scoreColor(score){ return score>=70 ? 'var(--green)' : score>=40 ? 'var(--amber)' : 'var(--red)'; }
    // Score-Verlauf (ai_analyses, per offer_id verknüpft): Delta zur Vor-Messung +
    // Mini-Sparkline. Ab 2 Messungen sichtbar; Tooltip listet alle Punkte.
    function scoreHistoryHtml(hist){
      if(!hist || hist.length < 2) return '';
      const prev = hist[hist.length-2], cur = hist[hist.length-1];
      const d = cur.score - prev.score;
      const dCol = d>0 ? 'var(--green)' : d<0 ? 'var(--red)' : 'var(--muted)';
      const pts = hist.map((h,i)=>`${(i/(hist.length-1))*100},${28-(h.score/100)*26}`).join(' ');
      const tip = hist.map(h=>`${new Date(h.ts*1000).toLocaleDateString('de-DE')}: ${h.score}`).join('\n');
      return `<div class="hint" style="margin-top:8px;display:flex;align-items:center;gap:8px" title="${esc(tip)}">
          <span>Verlauf: ${prev.score} → <b style="color:${scoreColor(cur.score)}">${cur.score}</b>
          <b style="color:${dCol}">(${d>0?'+':''}${d})</b> · ${hist.length} Messungen</span>
          <svg width="120" height="30" viewBox="0 0 100 30" preserveAspectRatio="none" style="flex-shrink:0">
            <polyline points="${pts}" fill="none" stroke="${scoreColor(cur.score)}" stroke-width="2"
              vector-effect="non-scaling-stroke"/></svg>
        </div>`;
    }
    function scoreErwartung(v){ return v==='steigend' ? '↗ steigend' : v==='fallend' ? '↘ fallend' : '→ gleich'; }
    // Trefferquote der KI-Erwartungen über alle Angebote. Prozent erst ab 10 geprüften
    // Vorhersagen, darunter nur „x von y“ — sonst wirkt eine Zufallszahl genau.
    function scoreHitRateHtml(hr){
      if(!hr) return '';
      const part = (h) => {
        const s = hr[h], q = v => s.n >= 10 ? `${v} von ${s.n} (${Math.round(v/s.n*100)} %)` : `${v} von ${s.n}`;
        return s.n ? `${h} Tage: ${q(s.hits)}, immer „gleich“ getippt: ${q(s.flat)}` : `${h} Tage: noch nichts prüfbar`;
      };
      const tip = 'Frühere Erwartungen der KI (alle Angebote) verglichen mit dem später gemessenen Preis. Bis 1 % Abweichung gilt als „gleich“. Nur wenn die KI öfter trifft als „immer gleich“, bringt ihre Erwartung etwas.';
      return `<div class="hint" style="margin-top:8px" title="${esc(tip)}"><b>Trefferquote bisher</b><br>${part('7')}<br>${part('30')}</div>`;
    }
    // Buchungsscore/Region-Ausblick: strukturiertes Ergebnis (kein Markdown-Fazit) —
    // eigene Darstellung mit Score-Balken + Daten-/Annahme-Kennzeichnung je Begründung.
    function renderBookingScore(box, payload){
      const r = payload.result;
      const empfLabel = {jetzt_buchen:'<svg class="i"><use href="#i-check-circle"/></svg> Jetzt buchen', beobachten:'<svg class="i"><use href="#i-eye"/></svg> Beobachten', warten:'<svg class="i"><use href="#i-clock"/></svg> Warten'}[r.empfehlung] || r.empfehlung;
      const begr = (r.begruendung||[]).map(b=>
        `<li><span class="hint" style="text-transform:uppercase;font-size:.68rem">[${b.typ==='daten'?'Daten':'Annahme'}]</span> ${esc(b.text)}</li>`).join('');
      $(box).innerHTML = `
        <div class="score-head">
          <div class="score-num" style="color:${scoreColor(r.score)}">${r.score}</div>
          <div>
            <div class="score-empf">${empfLabel}</div>
            <div class="hint">Vertrauen: ${r.vertrauen}%</div>
          </div>
        </div>
        <div class="twprog" style="max-width:none;margin:10px 0"><i style="width:${r.score}%;background:${scoreColor(r.score)}"></i></div>
        <div class="hint">Erwartung 7 Tage: ${scoreErwartung(r.erwartung_7_tage)} · 30 Tage: ${scoreErwartung(r.erwartung_30_tage)}</div>
        ${scoreHistoryHtml(payload.history)}
        ${scoreHitRateHtml(payload.hit_rate)}
        <ul class="ai-list" style="margin-top:10px">${begr}</ul>
        ${aiUsageLine(payload.usage, payload.cached, payload.totals)}`;
      $('#ai-foot').style.display = 'none';
      aiCurrentId = payload.id != null ? payload.id : null;
    }
    async function openBookingScore(id){
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      $('#ai-title').textContent = 'Buchungsscore';
      $('#ai-sub').textContent = o.label || o.hotel || ('Angebot #'+id);
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      const attempt = async () => {
        await ensureAiProviderLoaded();
        $('#ai-body').innerHTML = progBar(aiProviderName('analysis')+' berechnet den Buchungsscore…');
        let resp, d;
        try {
          const r = await aiFetchPreviewable(api('/api/ai/booking-score/'+id), {method:'POST'}, aiProviderName('analysis')+' berechnet den Buchungsscore…');
          if(r.cancelled) return;
          resp = r.resp; d = r.d;
        } catch(e){ if(aiStale(aiGen)) return; _aiRetryFn = attempt; $('#ai-body').innerHTML = aiErrorBlock('Buchungsscore fehlgeschlagen.', true); return; }
        if(!resp.ok){
          const retryable = aiRetryable(d.error);
          const msg = d.error==='no_price' ? 'Noch kein Preis für dieses Angebot vorhanden.' : aiErrorMsg(d.error);
          if(aiStale(aiGen)) return;
          _aiRetryFn = retryable ? attempt : null;
          $('#ai-body').innerHTML = aiErrorBlock(msg, retryable);
          return;
        }
        if(aiStale(aiGen)) return;
        renderBookingScore('#ai-body', d);
      };
      attempt();
    }
    async function openRegionOutlook(idx){
      const r = _marketTrendData && _marketTrendData.by_region[idx]; if(!r) return;
      closeMarketTrend();   // beide Modals teilen sich z-index — sonst liegt Markttrend obendrauf
      $('#ai-title').textContent = 'Region-Ausblick';
      $('#ai-sub').textContent = r.region;
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      const attempt = async () => {
        await ensureAiProviderLoaded();
        $('#ai-body').innerHTML = progBar(aiProviderName('analysis')+' schätzt die Destination ein…');
        let resp, d;
        try {
          const rp = await aiFetchPreviewable(api('/api/ai/region-outlook'), {method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({region: r.region})}, aiProviderName('analysis')+' schätzt die Destination ein…');
          if(rp.cancelled) return;
          resp = rp.resp; d = rp.d;
        } catch(e){ if(aiStale(aiGen)) return; _aiRetryFn = attempt; $('#ai-body').innerHTML = aiErrorBlock('Region-Ausblick fehlgeschlagen.', true); return; }
        if(!resp.ok){
          const retryable = aiRetryable(d.error);
          const msg = d.error==='no_data' ? 'Noch zu wenig Markttrend-Daten für diese Destination.' : aiErrorMsg(d.error);
          if(aiStale(aiGen)) return;
          _aiRetryFn = retryable ? attempt : null;
          $('#ai-body').innerHTML = aiErrorBlock(msg, retryable);
          return;
        }
        if(aiStale(aiGen)) return;
        renderBookingScore('#ai-body', d);
      };
      attempt();
    }
    async function openCalendarOutlook(){
      if(calId==null) return;
      const id = calId;   // vor closeCalendar() sichern, das setzt calId=null
      const offer = (curOffers||[]).find(x=>x.id===id) || {};
      closeCalendar();   // gleicher z-index wie #ai-bg, siehe openRegionOutlook()
      $('#ai-title').textContent = 'Kalender-Analyse';
      $('#ai-sub').textContent = offer.label || offer.hotel || ('Angebot #'+id);
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      const attempt = async () => {
        await ensureAiProviderLoaded();
        $('#ai-body').innerHTML = progBar(aiProviderName('analysis')+' fasst die Kalenderpreise zusammen…');
        let resp, d;
        try {
          const r = await aiFetchPreviewable(api('/api/ai/calendar-outlook/'+id), {method:'POST'}, aiProviderName('analysis')+' fasst die Kalenderpreise zusammen…');
          if(r.cancelled) return;
          resp = r.resp; d = r.d;
        } catch(e){ if(aiStale(aiGen)) return; _aiRetryFn = attempt; $('#ai-body').innerHTML = aiErrorBlock('Kalender-Analyse fehlgeschlagen.', true); return; }
        if(!resp.ok){
          const retryable = aiRetryable(d.error);
          const msg = d.error==='no_data' ? 'Noch keine Kalenderdaten für dieses Angebot vorhanden.' : aiErrorMsg(d.error);
          if(aiStale(aiGen)) return;
          _aiRetryFn = retryable ? attempt : null;
          $('#ai-body').innerHTML = aiErrorBlock(msg, retryable);
          return;
        }
        if(aiStale(aiGen)) return;
        renderAiResult('#ai-body', d);
      };
      attempt();
    }
    // Markdown der aktuell gezeigten Antwort. Wird in renderAiResult gesetzt und
    // bei jeder Folgefrage erweitert.
    let _aiMdParts = [];

    // Markdown der aktuell gezeigten Antwort (Regionen-Vergleich, KI-Fazit,
    // Kalender-Analyse ...) zusammensetzen: Titel und Untertitel als Kopf, darunter
    // der bereits als Markdown vorliegende Antworttext samt Folgefragen.
    function aiMarkdown(){
      const md = (_aiMdParts || []).filter(Boolean).join('\n\n').trim();
      if(!md) return '';
      const title = ($('#ai-title').textContent || '').trim();
      const sub = ($('#ai-sub').textContent || '').trim();
      const head = (title ? '# ' + title + '\n\n' : '')
                 + (sub ? '_' + sub + '_\n\n' : '');
      return head + md + '\n';
    }

    // Bewusst Zwischenablage statt Datei-Download, genau wie copyClimateMd und
    // copyGuideMd: der Text soll direkt irgendwo eingefuegt werden, meist auf einer
    // Webseite. Der Umweg ueber eine .md-Datei im Download-Ordner bringt dafuer
    // nichts -- und unter iOS/Android ist so ein Download kaum weiterzuverwenden.
    function copyAiMd(){
      const md = aiMarkdown();
      if(!md){ toast('Nichts zum Kopieren'); return; }
      copyText(md, 'Als Markdown kopiert');
    }

    function saveAiNote(btn){
      if(aiCurrentId == null){ toast('Diese Analyse kann nicht als Notiz abgelegt werden'); return; }
      saveNote(btn, '/api/ai/history/'+aiCurrentId+'/note');
    }
    function saveClimateNote(btn){
      if(!climateData || !((climateData.data||{}).months||[]).length){ toast('Keine Klimatabelle geladen'); return; }
      saveNote(btn, '/api/climate/'+climateData.giata+'/note', climateMarkdown(climateData));
    }
    function saveGuideNote(btn){
      if(!guideData || !((guideData.data||{}).sections||[]).length){ toast('Kein Reiseführer geladen'); return; }
      saveNote(btn, '/api/guide/'+guideData.giata+'/note', guideMarkdown(guideData));
    }
    async function saveNote(btn, path, markdown){
      btn.disabled = true;   // sonst legt ein Doppelklick zwei Notizen an
      try {
        const r = await fetch(api(path), {method:'POST',
          headers:{'Content-Type':'application/json'}, body: JSON.stringify({markdown})});
        const d = await r.json().catch(()=>({}));
        toast(r.ok ? 'Notiz abgelegt: '+d.name : 'Notiz nicht abgelegt'+(d.note ? ': '+d.note : ''));
      } catch(e){ toast('Notiz nicht abgelegt'); }
      btn.disabled = false;
    }

    // ── Vorlesen (Sprachausgabe des Browsers) ─────────────────────────────────
    // In der Android-WebView gibt es sie nicht — dort bleibt der Knopf ausgeblendet.
    const CAN_SPEAK = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
    document.body.classList.toggle('speech-disabled', !CAN_SPEAK);
    let _speak = null;   // {btn, queue}; hält auch die Utterances fest, sonst räumt Chrome sie vor onend weg
    function stopSpeak(){
      if(!_speak) return;
      const s = _speak; _speak = null;   // zuerst: cancel() löst onend/onerror der alten Stücke aus
      speechSynthesis.cancel();
      s.btn.querySelector('span').textContent = 'Vorlesen';
    }
    function toggleSpeak(btn, md){
      if(_speak){ stopSpeak(); return; }
      const parts = aiSpeechParts(md);
      if(!parts.length){ toast('Nichts zum Vorlesen'); return; }
      const me = {btn, queue: parts.map(t => {
        const u = new SpeechSynthesisUtterance(t); u.lang = 'de-DE'; return u;
      })};
      _speak = me;
      btn.querySelector('span').textContent = 'Stopp';
      me.queue[me.queue.length-1].onend = () => { if(_speak === me) stopSpeak(); };
      me.queue.forEach(u => {
        u.onerror = () => { if(_speak === me){ stopSpeak(); toast('Vorlesen nicht möglich'); } };
        speechSynthesis.speak(u);
      });
    }
    function speakAi(btn){ toggleSpeak(btn, (_aiMdParts || []).join('\n\n')); }
    function speakGuide(btn){
      if(!guideData || !((guideData.data||{}).sections||[]).length){ toast('Kein Reiseführer geladen'); return; }
      toggleSpeak(btn, guideMarkdown({...guideData, climate: null}));
    }
    window.addEventListener('pagehide', stopSpeak);

    function exportAiPdf(){
      const w = window.open('', '_blank');
      if(!w){ toast('Pop-up blockiert – bitte für TUIWatch erlauben'); return; }
      const title = $('#ai-title').textContent, sub = $('#ai-sub').textContent;
      // #ai-thread + Usage-Zeile statt des rohen #ai-body — sonst landet die
      // Folgefrage-Eingabezeile (<input>/Button) mit im PDF. Booking-Score-Ansicht
      // hat kein #ai-thread (renderBookingScore rendert direkt in #ai-body ohne
      // Folgefrage-UI) — dort weiterhin der komplette Inhalt.
      const thread = $('#ai-thread'), usageWrap = $('#ai-usage-line-wrap');
      const bodyHtml = thread ? thread.innerHTML + (usageWrap ? usageWrap.innerHTML : '')
                              : $('#ai-body').innerHTML;
      w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+esc(title+' – '+sub)+'</title><style>'
        + 'body{font-family:system-ui,"Segoe UI",Arial,sans-serif;color:#111;max-width:760px;margin:0 auto;padding:32px;line-height:1.5}'
        + 'h1{font-size:1.3rem;margin:0 0 4px}.sub{color:#555;font-size:.9rem;margin-bottom:20px}'
        + '.ai-h{color:#12689b;font-size:1rem;margin:18px 0 6px}.ai-list{margin:0 0 12px;padding-left:20px}'
        + '.ai-cite{color:#12689b;text-decoration:none;font-size:.78em;vertical-align:super}'
        + 'table{width:100%;border-collapse:collapse;margin:8px 0 16px;font-size:.85rem}'
        + 'th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #ddd}'
        + '.hint{color:#888;font-size:.78rem;margin-top:16px;padding-top:8px;border-top:1px solid #ddd}'
        + '@media print{body{padding:0}}</style></head><body>'
        + '<h1>'+esc(title)+'</h1><div class="sub">'+esc(sub)+'</div>'
        + bodyHtml + '</body></html>');
      w.document.close();
      w.onload = () => { w.focus(); w.print(); };
    }
    async function openAiSummary(i){
      const r = srchResults[i]; if(!r) return;
      $('#ai-title').textContent = 'KI-Fazit';
      $('#ai-sub').textContent = r.name || '';
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      if(r._ai){ renderAiResult('#ai-body', r._ai); return; }
      const attempt = async () => {
        await ensureAiProviderLoaded();
        $('#ai-body').innerHTML = progBar(aiProviderName('summary')+' durchsucht das Web nach Bewertungen…');
        let resp, d;
        try {
          const rp = await aiFetchPreviewable(api('/api/ai/hotel-summary'), {method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify(hotelFacts(r))}, aiProviderName('summary')+' durchsucht das Web nach Bewertungen…');
          if(rp.cancelled) return;
          resp = rp.resp; d = rp.d;
        } catch(e){ if(aiStale(aiGen)) return; _aiRetryFn = attempt; $('#ai-body').innerHTML = aiErrorBlock('KI-Zusammenfassung fehlgeschlagen.', true); return; }
        if(!resp.ok){
          const retryable = aiRetryable(d.error);
          if(aiStale(aiGen)) return;
          _aiRetryFn = retryable ? attempt : null;
          $('#ai-body').innerHTML = aiErrorBlock(aiErrorMsg(d.error), retryable);
          return;
        }
        r._ai = d;
        if(aiStale(aiGen)) return;
        renderAiResult('#ai-body', d);
      };
      attempt();
    }
    async function openAiCompare(){
      const hotels = srchResults.filter(r=>srCmpSelected.has(r._key));
      if(hotels.length < 2){ toast('Bitte mindestens 2 Hotels auswählen'); return; }
      runAiCompare('srch:'+hotels.map(h=>h._key).sort().join('|'), hotels.map(hotelFacts), hotels.map(h=>h.name));
    }
    function offerFacts(o){
      return {name:o.label||o.hotel, giata:o.giata, location:o.location, country:o.country,
        stars:o.stars, recommendation:o.recommendation, reviews:o.rating_count,
        price:o.price, details:o.details};
    }
    async function openAiCompareOffers(){
      let offers = (curOffers||[]).filter(o=>selected.has(o.id));
      if(offers.length < 2){ toast('Bitte mindestens 2 Angebote auswählen'); return; }
      if(offers.length > 5){ toast('Nur die ersten 5 ausgewählten Angebote werden verglichen'); offers = offers.slice(0, 5); }
      const names = offers.map(o=>o.label||o.hotel||('Angebot #'+o.id));
      runAiCompare('off:'+offers.map(o=>o.id).sort((a,b)=>a-b).join('|'), offers.map(offerFacts), names);
    }
    async function autoTagSelected(){
      const ids = [...selected]; if(!ids.length) return;
      await ensureAiProviderLoaded();
      toast(aiProviderName('auto_tags')+' vergibt Tags für '+ids.length+' Angebot(e)…');
      let resp, d;
      try {
        resp = await fetch(api('/api/ai/auto-tags'), {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ids})});
        d = await resp.json();
      } catch(e){ toast('Fehler beim Auto-Tagging'); return; }
      if(!resp.ok){ toast(d.error==='no_api_key'?'Kein Anthropic API-Key hinterlegt':'Fehler beim Auto-Tagging'); return; }
      const n = Object.keys(d.results||{}).length;
      toast(n ? n+' Angebot(e) getaggt' : 'Keine Tags ermittelt');
      bulkClear(); loadOffers();
    }
    async function runAiCompare(cacheKey, facts, names){
      $('#ai-title').textContent = 'KI-Vergleich';
      $('#ai-sub').textContent = names.join(' · ');
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      if(_aiCompareCache[cacheKey]){ renderAiResult('#ai-body', _aiCompareCache[cacheKey]); return; }
      const attempt = async () => {
        await ensureAiProviderLoaded();
        $('#ai-body').innerHTML = progBar(aiProviderName('compare')+' vergleicht '+facts.length+' Hotels und durchsucht das Web…');
        let resp, d;
        try {
          const r = await aiFetchPreviewable(api('/api/ai/hotel-compare'), {method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({hotels: facts})}, aiProviderName('compare')+' vergleicht '+facts.length+' Hotels und durchsucht das Web…');
          if(r.cancelled) return;
          resp = r.resp; d = r.d;
        } catch(e){ if(aiStale(aiGen)) return; _aiRetryFn = attempt; $('#ai-body').innerHTML = aiErrorBlock('KI-Vergleich fehlgeschlagen.', true); return; }
        if(!resp.ok){
          const retryable = aiRetryable(d.error);
          if(aiStale(aiGen)) return;
          _aiRetryFn = retryable ? attempt : null;
          $('#ai-body').innerHTML = aiErrorBlock(aiErrorMsg(d.error), retryable);
          return;
        }
        _aiCompareCache[cacheKey] = d;
        if(aiStale(aiGen)) return;
        renderAiResult('#ai-body', d);
      };
      attempt();
    }
    const _aiCompareCache = {};  // Session-Cache: Präfix+sortierter Schlüssel-String → {summary, usage}
    // Eine KI-Antwort darf nur noch in das Fenster schreiben, für das sie gestartet
    // wurde. Ohne diese Sperre klobberte eine spät eintreffende Antwort das, was
    // inzwischen im Fenster steht: Regionen-Vergleich starten, X drücken, Buchungsscore
    // öffnen — und der Vergleich überschreibt ihn beim Eintreffen. Schlimmer als die
    // Optik ist `aiCurrentId`, das renderAiResult mitsetzt: der „per E-Mail senden"-
    // Knopf verschickte dann eine andere Analyse als die angezeigte.
    // Abgebrochen wird die Anfrage bewusst NICHT — sie ist ohnehin bezahlt, läuft
    // serverseitig zu Ende und landet im KI-Verlauf und im Zwischenspeicher.
    let _aiGen = 0;
    function aiOpenPanel(){ stopSpeak(); $('#ai-bg').classList.add('show'); return ++_aiGen; }
    function aiStale(gen){ return gen !== _aiGen; }
    function closeAiSummary(){ stopSpeak(); $('#ai-bg').classList.remove('show'); _aiRetryFn = null; _aiGen++; }
    $('#ai-bg').addEventListener('click', e=>{ if(e.target.id==='ai-bg') closeAiSummary(); });

    // ── Regionen vergleichen (KI) ──────────────────────────────────────────
    // Eigener Drilldown-Zustand, getrennt von destStack/destData/destNode (Suchmaske)
    let regcmpSelected = [];   // [{giata,label}, …] max. 5, Reihenfolge = Auswahlreihenfolge
    let regcmpStack = [], regcmpNode = null, regcmpData = null;

    function openRegionCompare(){
      regcmpSelected = [];
      $('#regcmp-panel').style.display = 'none';
      if(!$('#regcmp-month').options.length){
        $('#regcmp-month').innerHTML = MONTHS_DE.map((m,i)=>`<option value="${i+1}">${m}</option>`).join('');
        $('#regcmp-month').value = new Date().getMonth()+1;  // aktueller Monat vorausgewählt
      }
      renderRegcmpChosen();
      $('#regcmp-bg').classList.add('show');
    }
    function closeRegionCompare(){ $('#regcmp-bg').classList.remove('show'); }
    $('#regcmp-bg').addEventListener('click', e=>{ if(e.target.id==='regcmp-bg') closeRegionCompare(); });

    async function regcmpOpenPicker(){
      const p = $('#regcmp-panel'); p.style.display = 'block';
      p.innerHTML = '<div class="cmp-load">Lade Reiseziele…</div>';
      regcmpStack = []; regcmpNode = null;
      regcmpData = await loadDest(null);
      if(!regcmpData){ p.innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Reiseziele nicht abrufbar.</div>'; return; }
      renderRegcmpPicker();
    }
    function renderRegcmpPicker(){
      const p = $('#regcmp-panel');
      const back = regcmpStack.length?'<button class="btn sec" onclick="regcmpBack()">‹ zurück</button>':'';
      const title = regcmpNode?('<b>'+esc(regcmpNode.label)+'</b>'):'<b>Ziel wählen</b>';
      const whole = regcmpNode?(`<button class="btn" onclick="regcmpPick(${regcmpNode.giata}, '${jsArg(regcmpNode.label)}')">✓ Ganze Region wählen</button>`):'';
      p.innerHTML = `<div class="dest-head">${back}${title}${whole}
          <span style="flex:1"></span><button class="btn sec" onclick="$('#regcmp-panel').style.display='none'">schließen</button></div>
        <input type="text" id="regcmp-search" class="dest-search" placeholder="Reiseziel suchen…" autocomplete="off" oninput="regcmpSearch()">
        <div id="regcmp-rows"></div>`;
      regcmpRenderRows();
      const si = $('#regcmp-search'); if(si) si.focus();
    }
    function regcmpRenderRows(){
      const q = ($('#regcmp-search')?$('#regcmp-search').value:'').trim().toLowerCase();
      const items = (regcmpData.items||[]).filter(it => !q || (it.label||'').toLowerCase().includes(q));
      const rows = items.map(it=>
        `<div class="dest-row" onclick="regcmpDrill(${it.giata}, '${jsArg(it.label)}')">
           <span>${esc(it.label)}</span>
           <span><button class="btn sec" onclick="event.stopPropagation();regcmpPick(${it.giata}, '${jsArg(it.label)}')">wählen</button> <span class="chev">›</span></span>
         </div>`).join('');
      const box = $('#regcmp-rows'); if(box) box.innerHTML = rows ||
        `<div class="cmp-load">${q?'Kein Treffer für „'+esc(q)+'".':'Keine Unterregionen.'}</div>`;
    }
    let regcmpSearchTimer = null, regcmpSearchToken = 0;
    function regcmpSearch(){
      const q = ($('#regcmp-search')?$('#regcmp-search').value:'').trim();
      clearTimeout(regcmpSearchTimer);
      if(q.length < 2){ regcmpRenderRows(); return; }
      regcmpSearchTimer = setTimeout(async ()=>{
        const token = ++regcmpSearchToken;
        const box = $('#regcmp-rows'); if(box) box.innerHTML = '<div class="cmp-load">Suche…</div>';
        let d=null;
        try { d = await fetch(api('/api/destinations/search?q='+encodeURIComponent(q))).then(r=>r.json()); } catch(e){}
        if(token !== regcmpSearchToken || !box) return;
        if(!d){ box.innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Suche fehlgeschlagen.</div>'; return; }
        if(!d.ready && d.building){ box.innerHTML = '<div class="cmp-load">Reiseziel-Index wird aufgebaut – einen Moment…</div>'; return; }
        const items = d.items||[];
        box.innerHTML = items.map(it=>
          `<div class="dest-row" onclick="regcmpPick(${it.giata}, '${jsArg(it.label)}')">
             <span>${esc(it.label)}${it.path?(' <span class="chev" style="font-weight:400;font-size:.82em">— '+esc(it.path)+'</span>'):''}</span>
             <span><button class="btn sec" onclick="event.stopPropagation();regcmpPick(${it.giata}, '${jsArg(it.label)}')">wählen</button></span>
           </div>`).join('') || `<div class="cmp-load">Kein Treffer für „${esc(q)}".</div>`;
      }, 250);
    }
    async function regcmpDrill(giata, label){
      const sub = await loadDest(giata);
      if(!sub || !(sub.items&&sub.items.length)){ regcmpPick(giata, label); return; }
      regcmpStack.push({node:regcmpNode, data:regcmpData});
      regcmpNode = {giata, label}; regcmpData = sub; renderRegcmpPicker();
    }
    function regcmpBack(){ const prev=regcmpStack.pop(); if(!prev) return; regcmpNode=prev.node; regcmpData=prev.data; renderRegcmpPicker(); }
    function regcmpPick(giata, label){
      if(regcmpSelected.some(r=>r.giata===giata)){ toast('Bereits ausgewählt'); return; }
      if(regcmpSelected.length >= 5){ toast('Maximal 5 Ziele für den Vergleich'); return; }
      regcmpSelected.push({giata, label});
      $('#regcmp-panel').style.display = 'none';
      renderRegcmpChosen();
    }
    function regcmpRemove(giata){
      regcmpSelected = regcmpSelected.filter(r=>r.giata!==giata);
      renderRegcmpChosen();
    }
    function renderRegcmpChosen(){
      $('#regcmp-chosen').innerHTML = regcmpSelected.map(r=>
        `<span class="tag-pill" onclick="regcmpRemove(${r.giata})" title="Entfernen">${esc(r.label)} ×</span>`).join('');
      $('#regcmp-add-btn').disabled = regcmpSelected.length >= 5;
      $('#regcmp-hint').textContent = regcmpSelected.length < 2
        ? 'Mindestens 2 Ziele wählen.' : regcmpSelected.length + ' von 5 Zielen gewählt.';
      $('#regcmp-submit').disabled = regcmpSelected.length < 2;
    }
    async function submitRegionCompare(){
      if(regcmpSelected.length < 2){ toast('Bitte mindestens 2 Ziele auswählen'); return; }
      const regions = regcmpSelected.slice();
      const month = parseInt($('#regcmp-month').value, 10);
      const monthLabel = MONTHS_DE[month-1];
      closeRegionCompare();
      $('#ai-title').textContent = 'Regionen-Vergleich';
      $('#ai-sub').textContent = regions.map(r=>r.label).join(' · ') + ' · ' + monthLabel;
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      const cacheKey = 'regcmp:' + month + ':' + regions.map(r=>r.giata).sort((a,b)=>a-b).join('|');
      if(_aiCompareCache[cacheKey]){ renderAiResult('#ai-body', _aiCompareCache[cacheKey]); return; }
      const attempt = async () => {
        await ensureAiProviderLoaded();
        const busy = aiProviderName('compare')+' vergleicht '+regions.length+' Ziele für '+monthLabel+' und durchsucht das Web…';
        $('#ai-body').innerHTML = progBar(busy);
        let resp, d;
        try {
          const r = await aiFetchPreviewable(api('/api/ai/region-compare'), {method:'POST', headers:{'Content-Type':'application/json'},
            body: JSON.stringify({regions, month})}, busy);
          if(r.cancelled) return;
          resp = r.resp; d = r.d;
        } catch(e){ if(aiStale(aiGen)) return; _aiRetryFn = attempt; $('#ai-body').innerHTML = aiErrorBlock('Regionen-Vergleich fehlgeschlagen.', true); return; }
        if(!resp.ok){
          const retryable = aiRetryable(d.error);
          if(aiStale(aiGen)) return;
          _aiRetryFn = retryable ? attempt : null;
          $('#ai-body').innerHTML = aiErrorBlock(aiErrorMsg(d.error), retryable);
          return;
        }
        _aiCompareCache[cacheKey] = d;
        if(aiStale(aiGen)) return;
        renderAiResult('#ai-body', d);
      };
      attempt();
    }

    // ── KI-Verlauf (dauerhaft gespeicherte Fazits/Vergleiche) ─────────────────
    let _aiHistItems = [];
    // ── Meldungen & Fehler (Footer „🔔 Meldungen") ─────────────────────────────
    // Telegram-Nachrichten enthalten die HTML-Tags des Bots (<b>/<i>/<code>) und
    // rohe URLs — fürs Panel: alles escapen, dann NUR die Whitelist-Tags wieder
    // aktivieren und URLs als gekürzte, klickbare Links rendern.
    function syslogFmt(text){
      let h = esc(text||'');
      h = h.replace(/&lt;(\/?)(b|i|u|s|code)&gt;/g, '<$1$2>');
      h = h.replace(/(https?:\/\/[^\s<]+)/g, u =>
        `<a href="${u}" target="_blank" rel="noopener" style="color:var(--accent)">${u.length>64?u.slice(0,61)+'…':u}</a>`);
      return h;
    }
    const _SYSLOG_LEVEL_COLORS = {ERROR:'var(--red)', CRITICAL:'var(--red)',
                                  WARNING:'var(--amber)', INFO:'var(--muted)', DEBUG:'var(--muted)'};
    async function openSyslog(tab){
      $('#syslog-bg').classList.add('show');
      $('#syslog-tab-notify').classList.toggle('sec', tab!=='notify');
      $('#syslog-tab-errors').classList.toggle('sec', tab!=='errors');
      $('#syslog-tab-console').classList.toggle('sec', tab!=='console');
      $('#syslog-tab-memory').classList.toggle('sec', tab!=='memory');
      $('#syslog-tab-mcp').classList.toggle('sec', tab!=='mcp');
      // Filterzeile gehört nur zur Konsole — die anderen Tabs liefern zu wenig Zeilen,
      // als dass Filtern lohnte.
      $('#syslog-filter').style.display = tab==='console' ? 'flex' : 'none';
      const body = $('#syslog-body');
      body.innerHTML = progBar('Lädt…');
      let url = '/api/notifications';
      if(tab==='errors') url = '/api/errors';
      if(tab==='console'){
        const q = ($('#syslog-q').value||'').trim(), lv = $('#syslog-level').value||'';
        url = '/api/logs?q=' + encodeURIComponent(q) + '&level=' + encodeURIComponent(lv);
      }
      if(tab==='memory') url = '/api/memory';
      if(tab==='mcp') url = '/api/mcp/log';
      let d;
      try {
        const r = await fetch(api(url));
        if(!r.ok) throw 0; d = await r.json();
      } catch(e){ body.innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Konnte nicht geladen werden.</div>'; return; }
      const items = d.items||[];
      if(tab==='memory'){ renderMemory(d); return; }
      if(tab==='console'){
        $('#syslog-sub').textContent =
          `Add-on-Log seit dem Start, neueste zuerst — ${items.length} von ${d.total||0} Zeilen `
          + `(Puffer ${d.capacity||0}).`;
        body.innerHTML = items.length ? items.map(it=>{
          const col = _SYSLOG_LEVEL_COLORS[it.level] || 'var(--muted)';
          return `<div style="padding:2px 0;font-size:.78rem;font-family:ui-monospace,monospace;`
            + `word-break:break-word;color:${col}">${esc(it.msg)}</div>`;
        }).join('') : '<div class="empty">Keine passenden Zeilen.</div>';
      } else if(tab==='mcp'){
        $('#syslog-sub').textContent = 'Aufrufe von KI-Clients über den MCP-Server, neueste zuerst — dauerhaft, letzte 500. „ändert" = Werkzeug mit Schreibrecht.';
        body.innerHTML = items.length ? items.map(it=>{
          const t = new Date(it.ts*1000).toLocaleString('de-DE');
          const args = it.args && it.args!=='{}' ? it.args : '';
          return `<div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:.8rem">
            <b style="font-family:ui-monospace,monospace">${esc(it.tool)}</b>`
            + (it.write?' <span class="paused-badge">ändert</span>':'')
            + (it.ok?'':' <span style="color:var(--red);font-weight:600">✗ Fehler</span>')
            + `<span class="hint"> · ${esc(t)}</span>`
            + (args?`<div class="hint" style="font-family:ui-monospace,monospace;word-break:break-word">${esc(args)}</div>`:'')
            + (it.note?`<div style="color:var(--red);word-break:break-word">${esc(it.note)}</div>`:'')
            + '</div>';
        }).join('') : '<div class="empty">Noch keine MCP-Aufrufe.</div>';
      } else if(tab==='errors'){
        $('#syslog-sub').textContent = 'Letzte Warnungen/Fehler seit Add-on-Start (max. 500) — Diagnose ohne HA-Log.';
        body.innerHTML = items.length ? items.map(it=>{
          const t = new Date(it.ts).toLocaleString('de-DE');
          const col = it.level==='ERROR'?'var(--red)':'var(--amber)';
          return `<div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:.8rem">
            <span style="color:${col};font-weight:600">${esc(it.level)}</span>
            <span class="hint"> · ${esc(t)}</span>
            <div style="word-break:break-word">${esc(it.msg)}</div></div>`;
        }).join('') : '<div class="empty">Keine Warnungen/Fehler seit dem Start.</div>';
      } else {
        $('#syslog-sub').textContent = 'Gesendete Benachrichtigungen (HA & Telegram), neueste zuerst — dauerhaft, letzte 500.';
        body.innerHTML = items.length ? items.map(it=>{
          const t = new Date(it.ts*1000).toLocaleString('de-DE');
          const ch = it.channel==='telegram'?'<svg class="i"><use href="#i-plane"/></svg> Telegram':'<svg class="i"><use href="#i-home"/></svg> HA';
          const text = it.title ? (it.title+' — '+(it.message||'')) : (it.message||'');
          return `<div style="padding:6px 0;border-bottom:1px solid var(--border);font-size:.8rem">
            <b>${ch}</b>${it.ok?'':' <span style="color:var(--red);font-weight:600">✗ fehlgeschlagen</span>'}
            <span class="hint"> · ${esc(t)}</span>
            <div style="white-space:pre-wrap;word-break:break-word">${syslogFmt(text)}</div></div>`;
        }).join('') : '<div class="empty">Noch keine Benachrichtigungen gesendet.</div>';
      }
    }
    function closeSyslog(){ $('#syslog-bg').classList.remove('show'); }

    // Speicher-Tab: beantwortet die Frage „warum zeigt Home Assistant so viel RAM?"
    // Home Assistant liest den Wert aus der cgroup des Containers. Darin steckt neben
    // dem echten Heap auch der Dateicache — der zählt mit, ist aber jederzeit
    // rückholbar. Ohne diese Aufteilung sieht Dateicache aus wie ein Leck.
    function _mb(v){ return v==null ? '–' : (v>=1024 ? (v/1024).toFixed(2)+' GB' : v.toFixed(1)+' MB'); }
    function renderMemory(d){
      const cg = d.cgroup||{}, me = d.self||{}, cr = d.chromium||{};
      $('#syslog-sub').textContent = '';
      const row = (label, value, hint) =>
        `<div style="display:flex;gap:8px;align-items:baseline;padding:5px 0;border-bottom:1px solid var(--border)">
           <span style="flex:1;min-width:150px">${esc(label)}</span>
           <b style="white-space:nowrap">${esc(value)}</b>
         </div>` + (hint ? `<div class="hint" style="margin:-2px 0 6px">${esc(hint)}</div>` : '');
      let html = row('Container gesamt', _mb(cg.current_mb),
                     'Dieser Wert steht in Home Assistant. Die Zeilen darunter ergeben ihn.')
        + row('davon echter Speicher (anon)', _mb(cg.anon_mb),
              'Python, Bibliotheken, ein laufendes Chromium — das ist wirklich belegt.')
        + row('davon Dateicache (file)', _mb(cg.file_mb),
              'Datenbank und Logdateien im Cache. Zählt mit, gibt der Kernel bei Bedarf sofort her.')
        + row('davon Kernel', _mb(cg.kernel_mb),
              'Verwaltung für diesen Container: Seitentabellen ' + _mb(cg.pagetables_mb)
              + ', Thread-Stacks ' + _mb(cg.kernel_stack_mb)
              + ' (davon slab ' + _mb(cg.slab_mb) + ').')
        + row('darin tmpfs (shmem)', _mb(cg.shmem_mb),
              'Teil des Dateicaches, kein eigener Posten: was im Container nach /dev/shm oder /tmp '
              + 'geschrieben wurde. Das liegt im Speicher, nicht auf der Platte.')
        + row('davon Netzwerkpuffer (sock)', _mb(cg.sock_mb),
              'Daten in Verbindungen, die nicht abfließen (Senden) oder nie gelesen werden '
              + '(Empfang). Welche Verbindung, steht unten unter „Netzwerkverbindungen".')
        + (cg.zswap_mb ? row('davon komprimiert ausgelagert (zswap)', _mb(cg.zswap_mb), '') : '')
        + row('nicht zugeordnet', _mb(cg.other_mb),
              'Rest zwischen der Summe und dem Gesamtwert.')
        + row('TUIWatch selbst', _mb(me.rss_mb) + ' · ' + (me.threads||0) + ' Threads', '')
        + row('Höchststand seit Start', _mb(me.peak_mb),
              'Liegt er weit über dem aktuellen Wert, gab es eine einmalige Spitze. '
              + 'Liegt er gleichauf, wächst der Bedarf stetig.')
        + row('Speicher-Arenen (MALLOC_ARENA_MAX)', d.malloc_arena_max || 'unbegrenzt',
              'Ohne Begrenzung legt die C-Bibliothek pro Thread eigene Arenen an und '
              + 'gibt sie nicht wieder her.')
        + row('Python-Allocator (PYTHONMALLOC)', d.pythonmalloc || 'pymalloc',
              d.pythonmalloc === 'malloc'
                ? 'Alles über glibc — der Aufräumer gibt auch Lücken mitten im Speicher zurück.'
                : 'pymalloc gibt einen 1-MB-Block erst zurück, wenn er ganz leer ist.')
        + row('Große Speicherseiten (THP)', d.thp_disabled === true ? 'aus' : d.thp_disabled === false ? 'an' : 'unbekannt',
              d.thp_disabled === true
                ? 'Aus: freier Speicher geht beim Aufräumen wirklich zurück (Einstellung „Große Speicherseiten abschalten").'
                : '2-MB-Seiten gibt der Kernel erst zurück, wenn sie ganz leer sind — die Anzeige wächst dadurch stetig. Abschaltbar in den Einstellungen.')
        + row('Zuletzt aufgeräumt', (function(){
              const t = d.trim||{};
              if(!t.ts) return 'noch nicht';
              const min = Math.max(0, Math.round((Date.now()/1000 - t.ts)/60));
              return (min ? 'vor ' + min + ' min' : 'gerade eben')
                     + ' · ' + _mb(t.freed_mb) + (t.auto ? ' (automatisch)' : ' (von Hand)');
            })(), 'Läuft von selbst alle '
              + Math.round(((d.trim&&d.trim.every_s)||300)/60) + ' Minuten.')
        + row('Browser-Fallback', d.browser_fallback ? 'an' : 'aus', '')
        + row('Chromium-Prozesse', cr.count ? (cr.count + ' · ' + _mb(cr.rss_mb)) : 'keine',
              cr.busy ? 'Gerade läuft ein Abruf über den Browser.' : '');
      if(cr.leftover_count){
        html += `<div class="hc-row bad" style="margin:10px 0;padding:8px;border:1px solid var(--red);border-radius:8px">
          <b>${cr.leftover_count} hängengebliebene(r) Fallback-Browser · ${esc(_mb(cr.leftover_mb))}</b>
          <div class="hint">Gehören zu einem beendeten Abruf und geben den Speicher nicht mehr her.
            Der Poller räumt sie bei der nächsten Runde selbst weg — oder jetzt:</div>
          <button class="btn sec" style="margin-top:6px" onclick="reapChromium()">Jetzt beenden</button>
        </div>`;
      }
      html += `<div style="margin:12px 0">
          <button class="btn sec" onclick="trimMemory()"
            title="Python-Müll einsammeln und freie Speicher-Arenen ans Betriebssystem zurückgeben">Speicher freigeben</button>
          <div class="hint">Läuft ohnehin nach jeder Prüfrunde mit. Gibt nur zurück, was
            wirklich frei ist — belegte Daten bleiben unangetastet.</div>
        </div>
        <div style="margin:12px 0">
          <button class="btn sec" id="mem-analyze-btn" onclick="analyzeMemory()"
            title="Zeigt, ob der Speicher belegt oder nur zerstückelt ist und welche Variable wie viel hält">Analysieren</button>
          <div class="hint">Dauert ein paar Sekunden. Unterscheidet „wirklich belegt“ von
            „frei, aber zerstückelt“ und nennt die größten Speicherhalter.</div>
          <div id="mem-analyze"></div>
        </div>`;
      const so = d.sockets||{}, mono = 'font-size:.8rem;font-family:ui-monospace,monospace';
      html += '<div style="margin-top:12px;font-weight:600">Netzwerkverbindungen</div>'
        + `<div class="hint">${esc(Object.entries(so.states||{}).map(([k,v]) => k+' '+v).join(' · ') || 'keine')}</div>`
        + ((so.queued||[]).length ? (so.queued||[]).map(q =>
            `<div style="display:flex;gap:8px;padding:3px 0;${mono}">
               <span style="flex:1;word-break:break-all">${esc(q.proto+' '+q.state+' '+q.local+' → '+q.remote)}</span>
               <span style="white-space:nowrap">tx ${esc(String(q.tx_kb))} KB · rx ${esc(String(q.rx_kb))} KB</span>
             </div>`).join('')
          : '<div class="hint">Keine Verbindung mit wartenden Daten.</div>')
        + (so.sockstat||[]).map(l => `<div class="hint" style="${mono}">${esc(l)}</div>`).join('');
      html += '<div style="margin-top:12px;font-weight:600">memory.stat (ab 1 MB)</div>'
        + Object.entries(d.cgroup_raw||{}).map(([k,v]) =>
            `<div style="display:flex;gap:8px;padding:2px 0;${mono}">
               <span style="flex:1">${esc(k)}</span><span>${esc(_mb(v))}</span></div>`).join('');
      html += '<div style="margin-top:12px;font-weight:600">Größte Prozesse im Container</div>'
        + (d.processes||[]).map(p =>
            `<div style="display:flex;gap:8px;padding:3px 0;font-size:.8rem;font-family:ui-monospace,monospace">
               <span class="hint" style="width:60px">${p.pid}</span>
               <span style="flex:1;word-break:break-all">${esc(p.name)}</span>
               <span>${esc(_mb(p.rss_mb))}</span>
             </div>`).join('');
      $('#syslog-body').innerHTML = html;
    }
    async function trimMemory(){
      try {
        const r = await fetch(api('/api/memory/trim'), {method:'POST'});
        const d = await r.json();
        toast(d.freed_mb > 0 ? _mb(d.freed_mb) + ' zurückgegeben (' + _mb(d.before_mb)
                               + ' → ' + _mb(d.after_mb) + ')'
                             : 'Nichts zurückzugeben — der Speicher ist wirklich belegt');
      } catch(e){ toast('Fehlgeschlagen'); }
      openSyslog('memory');
    }
    // Wer hält den Speicher? RSS sagt nur wieviel; hier steht, ob er in Benutzung
    // ist (used) oder frei, aber zerstückelt festgehalten (free), und von wem.
    async function analyzeMemory(){
      const btn = $('#mem-analyze-btn'), out = $('#mem-analyze');
      btn.disabled = true; out.innerHTML = '<div class="hint">Analysiere…</div>';
      try {
        const r = await fetch(api('/api/memory/analyze'));
        const d = await r.json();
        const line = (a, b) => `<div style="display:flex;gap:8px;padding:3px 0;font-size:.8rem;font-family:ui-monospace,monospace">
            <span style="flex:1;word-break:break-all">${esc(a)}</span><span style="white-space:nowrap">${esc(b)}</span></div>`;
        const m = d.malloc, p = d.pymalloc;
        let h = '<div style="margin-top:10px;font-weight:600">Belegt oder zerstückelt?</div>';
        h += m ? line('malloc: benutzt / frei gehalten / mmap', _mb(m.used_mb)+' / '+_mb(m.free_mb)+' / '+_mb(m.mmap_mb))
               : line('malloc', 'nicht verfügbar');
        h += p ? line('pymalloc: benutzt / frei gehalten / Arenen (Spitze)',
                      _mb(p.used_mb)+' / '+_mb(p.free_mb)+' / '+_mb(p.arenas_mb)+' ('+_mb(p.peak_mb)+')')
               : line('pymalloc', d.pythonmalloc === 'malloc' ? 'aus (PYTHONMALLOC=malloc)' : 'nicht verfügbar');
        h += '<div style="margin-top:10px;font-weight:600">Größte Speicherhalter</div>';
        h += (d.holders||[]).length ? d.holders.map(x =>
               line(x.name + (x.len!=null ? ' ('+x.len+' Einträge)' : ''), _mb(x.mb))).join('')
             : '<div class="hint">Keine Variable über 1 MB.</div>';
        if(d.holders_truncated) h += '<div class="hint">Abgebrochen nach 3 Mio. Objekten — Liste unvollständig.</div>';
        h += '<div style="margin-top:10px;font-weight:600">Objekttypen (' + (d.gc_objects||0).toLocaleString('de-DE') + ' Objekte)</div>';
        h += (d.types||[]).map(t => line(t.name + ' × ' + t.count.toLocaleString('de-DE'), _mb(t.mb))).join('');
        h += '<div class="hint">RSS jetzt ' + _mb(d.rss_mb) + ' · Analyse ' + d.seconds + ' s</div>';
        out.innerHTML = h;
      } catch(e){ out.innerHTML = '<div class="hint">Fehlgeschlagen</div>'; }
      btn.disabled = false;
    }
    async function reapChromium(){
      try {
        const r = await fetch(api('/api/memory/reap'), {method:'POST'});
        const d = await r.json();
        toast(d.ok ? (d.killed ? d.killed + ' Browser beendet' : 'Nichts zu beenden')
                   : (d.error || 'Fehlgeschlagen'));
      } catch(e){ toast('Fehlgeschlagen'); }
      openSyslog('memory');
    }

    // ── Störungen (Ausrufezeichen neben dem Logo) ─────────────────────────
    // Die Zahl kommt bei jedem /api/offers mit (alle 5 s) — kein eigener Timer. Die
    // Liste selbst wird erst beim Öffnen geholt; sie ändert sich nur im Stundentakt.
    function setIssues(sum){
      const badge = $('#issue-badge');
      if(!badge) return;
      const n = (sum && sum.n) || 0;
      badge.style.display = n ? 'inline-flex' : 'none';
      badge.classList.toggle('error', (sum && sum.severity) === 'error');
      $('#issue-badge-n').textContent = n > 1 ? n : '';
      badge.title = n
        ? n + (n===1 ? ' Störung' : ' Störungen') + ' — klicken für Details'
        : 'Störungen';
    }


    // ── Einstellungen (settings.json) ──────────────────────────────────────────
    // Der Dialog baut sich aus der Feldbeschreibung, die /api/settings liefert —
    // so muss eine neue Einstellung nur in settings.py stehen und taucht hier
    // von allein auf. Geheime Felder kommen nie im Klartext zurueck: der Server
    // meldet lediglich „gesetzt". Ein leeres Feld heisst deshalb „unveraendert",
    // geleert wird ausschliesslich ueber den Loeschen-Knopf.
    const SET_CLEAR = new Set();

    // Delegiert und einmalig: der Inhalt wird bei jedem Laden neu aufgebaut, der
    // Zaehler haengt deshalb am Container statt an den einzelnen Feldern. Das
    // Skript laeuft am Ende des Body, das Element steht hier also schon.
    (() => {
      const body = $('#settings-body');
      if(!body) return;
      const zaehl = e => { if(e.target.dataset && e.target.dataset.set) setDirtyCount(); };
      body.addEventListener('input', zaehl);
      body.addEventListener('change', zaehl);
    })();

    function openSettings(){
      $('#settings-bg').classList.add('show');
      loadSettings();
      loadKeyState();
      loadAiUsageState();
      const hs = $('#set-hatest-state'); if(hs) hs.textContent = '';
      $('#set-2fa-backup').hidden = true;
      $('#set-2fa-off').querySelector('button').hidden = false;
      loadTwofaState();
      loadConnInfo();
      mcpShowUrl();
      mcpHideToken();
      loadMcpState();
      return false;
    }
    function closeSettings(){ $('#settings-bg').classList.remove('show'); mcpHideToken(); }

    // Erklaertext eingeklappt hinter ⓘ: die 67 Hinweise (Ø 234 Zeichen) machten
    // rund 70 % der Dialoghoehe aus. Der Text bleibt vollstaendig erhalten, steht
    // im DOM (die Suche findet ihn) und klappt auf Klick auf.
    function setHintHtml(f){
      if(!f.hint) return '';
      const id = 'set-h-' + f.key;
      return `<div class="hint set-hint" id="${id}" hidden>${esc(f.hint)}`
        + `${f.restart ? ' <b>Neustart nötig.</b>' : ''}</div>`;
    }
    function setInfoBtn(f){
      if(!f.hint) return '';
      return `<button type="button" class="set-info" aria-expanded="false" aria-controls="set-h-${f.key}"`
        + ` title="Erklärung anzeigen" onclick="setToggleHint('${f.key}', this)">ⓘ</button>`;
    }
    function setToggleHint(key, btn){
      const el = $('#set-h-' + key); if(!el) return;
      el.hidden = !el.hidden;
      btn.setAttribute('aria-expanded', String(!el.hidden));
    }
    // Feldbreite nach Inhalt: eine Zahl braucht keine 420 px, ein Schluessel schon.
    function setWidth(f){
      if(f.kind === 'int' || f.kind === 'float') return ' style="max-width:150px"';
      if(f.kind === 'choice') return ' style="max-width:260px"';
      if(f.kind === 'model') return ' style="max-width:420px"';
      return '';
    }

    function setFieldHtml(f){
      const id = 'set-f-' + f.key;
      const hint = setHintHtml(f), info = setInfoBtn(f);
      const such = esc(((f.label||'') + ' ' + (f.hint||'') + ' ' + f.key).toLowerCase());
      const row = (inner, extra='') =>
        `<div class="set-row${extra}" data-field="${f.key}" data-such="${such}">${inner}${hint}</div>`;
      if(f.secret){
        return row(`<div class="set-lbl-row"><label class="set-lbl" for="${id}">${esc(f.label)}
            <span class="set-state" id="set-state-${f.key}">${f.set ? 'gesetzt' : 'nicht gesetzt'}</span></label>${info}</div>
          <div class="set-secret-row">
            <input type="password" id="${id}" data-set="${f.key}" data-secret autocomplete="new-password"
                   placeholder="${f.set ? 'gesetzt — leer lassen heißt unverändert' : 'nicht gesetzt'}">
            <button class="btn sec" type="button" data-clear="${f.key}">Löschen</button>
          </div>`);
      }
      if(f.kind === 'bool'){
        return row(`<div class="set-lbl-row"><label class="set-lbl" for="${id}">
            <input type="checkbox" id="${id}" data-set="${f.key}" ${f.value ? 'checked' : ''}>
            ${esc(f.label)}</label>${info}</div>`, ' set-bool');
      }
      if(f.kind === 'choice'){
        const opts = (f.choices || []).map(c =>
          `<option value="${esc(c)}"${String(f.value) === String(c) ? ' selected' : ''}>${esc(c)}</option>`).join('');
        return row(`<div class="set-lbl-row"><label class="set-lbl" for="${id}">${esc(f.label)}</label>${info}</div>
          <select id="${id}" data-set="${f.key}"${setWidth(f)}>${opts}</select>`);
      }
      if(f.kind === 'model'){
        // Die Modelle kommen erst nach dem Rendern aus /api/ai/models (LiteLLM
        // fragt TUIWatch zur Laufzeit ab). Bis dahin steht nur der gespeicherte
        // Wert drin — so bleibt er erhalten und der Änderungszähler ruhig.
        const cur = String(f.value || '');
        const reload = f.filter === 'litellm'
          ? ` <button class="btn sec" type="button" title="Modellliste neu aus LiteLLM laden" onclick="setModelSelectsFill(true)">↻</button>` : '';
        return row(`<div class="set-lbl-row"><label class="set-lbl" for="${id}">${esc(f.label)}</label>${info}</div>
          <div style="display:flex;gap:8px;align-items:center"><select id="${id}" data-set="${f.key}" data-model-filter="${esc(f.filter || 'all')}"${setWidth(f)}>
            <option value="${esc(cur)}" selected>${cur ? esc(cur) : '—'}</option></select>${reload}</div>
          <div class="hint set-model-note" data-model-note="${f.key}" hidden></div>`);
      }
      if(f.kind === 'int' || f.kind === 'float'){
        const step = f.kind === 'float' ? ' step="0.1"' : '';
        return row(`<div class="set-lbl-row"><label class="set-lbl" for="${id}">${esc(f.label)}</label>${info}</div>
          <input type="number" id="${id}" data-set="${f.key}" min="${f.min}" max="${f.max}"${step}
                 value="${esc(f.value)}"${setWidth(f)}>`);
      }
      return row(`<div class="set-lbl-row"><label class="set-lbl" for="${id}">${esc(f.label)}</label>${info}</div>
        <input type="text" id="${id}" data-set="${f.key}" value="${esc(f.value)}" autocomplete="off">`);
    }

    async function loadSettings(){
      const body = $('#settings-body');
      // Die fest im HTML stehenden Blöcke hängen nach dem ersten Laden in den
      // Kategorien — vor dem Neuaufbau zurück an ihren Ursprungsort, sonst
      // zerstört das innerHTML unten sie (nach „Speichern" fehlten die Knöpfe).
      body.querySelectorAll('.set-group[data-cat][id]').forEach(b => {
        if(b._home){ b.hidden = true; b._home.appendChild(b); }
      });
      body.innerHTML = '<div class="cmp-load">lädt…</div>';
      SET_CLEAR.clear();
      let d;
      try {
        const r = await fetch(api('/api/settings'));
        if(!r.ok) throw 0;
        d = await r.json();
      } catch(e){ body.innerHTML = '<div class="cmp-load">Einstellungen konnten nicht geladen werden.</div>'; return; }
      $('#set-crypto-warn').style.display = d.crypto ? 'none' : '';
      SET_GROUPS = d.groups || [];
      body.innerHTML = SET_GROUPS.map(g =>
        `<section class="set-pane" data-cat="${esc(g.group)}" hidden><h3>${esc(g.title)}</h3>`
        + `<div class="set-group">${(g.items || []).map(setFieldHtml).join('')}</div></section>`).join('')
        + '<div class="set-empty" id="set-noresult" hidden>Keine Einstellung gefunden.</div>';
      // Die beiden fest im HTML stehenden Bloecke (KI-Kosten, Schluessel) wandern
      // per DOM-Umzug in ihre Kategorie — verschoben, nicht kopiert, damit ihre
      // IDs und Ereignisbehandler unveraendert weiterarbeiten.
      document.querySelectorAll('#settings-bg [data-cat][id]').forEach(block => {
        const ziel = body.querySelector(`.set-pane[data-cat="${block.dataset.cat}"]`);
        if(!block._home) block._home = block.parentNode;
        if(ziel){ block.hidden = false; ziel.appendChild(block); }
      });
      body.querySelectorAll('[data-clear]').forEach(b =>
        b.addEventListener('click', () => clearSecret(b.dataset.clear)));
      setBuildNav();
      setModelSelectsFill(false);
      setProviderChoicesMark();
      setSelectCat(SET_CAT && SET_GROUPS.some(g => g.group === SET_CAT)
                   ? SET_CAT : (SET_GROUPS[0] || {}).group);
      setSnapshot();
      const suche = $('#set-search');
      if(suche && suche.value) setSearch(suche.value);
    }

    // Auswahllisten vom Typ „model“ füllen: alle Modelle der eingerichteten
    // Anbieter, bei „LiteLLM-Standardmodell“ nur die aus LiteLLM. Ein
    // gespeichertes Modell, das (gerade) nicht in der Liste steht, bleibt als
    // „nicht verfügbar“ stehen — sonst ginge es beim nächsten Speichern verloren.
    const SET_MODEL_ERR = {
      not_configured: 'LiteLLM-URL und -Key eintragen und speichern, dann erscheinen hier die Modelle.',
      unreachable: 'LiteLLM ist nicht erreichbar — URL prüfen.',
      unauthorized: 'LiteLLM lehnt den Key ab.',
      failed: 'Modellliste aus LiteLLM konnte nicht geladen werden.',
    };
    async function setModelSelectsFill(refresh){
      const sels = [...document.querySelectorAll('#settings-body select[data-model-filter]')];
      if(!sels.length) return;
      let d;
      try {
        const r = await fetch(api('/api/ai/models' + (refresh ? '?refresh=1' : '')));
        if(!r.ok) throw 0;
        d = await r.json();
      } catch(e){ if(refresh) toast('Modellliste konnte nicht geladen werden'); return; }
      const models = d.models || [];
      sels.forEach(sel => {
        const key = sel.dataset.set, litellmOnly = sel.dataset.modelFilter === 'litellm';
        const cur = sel.value;
        const list = models.filter(m => !litellmOnly || m.provider === 'litellm');
        const opt = (v, label) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;
        let html = opt('', litellmOnly ? '— erstes Modell der Liste —' : '— Standard (aktiver Anbieter) —');
        html += list.map(m => opt(m.id, m.label + (m.web_search === false ? ' (ohne Websuche)' : ''))).join('');
        if(cur && !list.some(m => m.id === cur)) html += opt(cur, cur + ' (nicht verfügbar)');
        sel.innerHTML = html;
        const note = document.querySelector(`[data-model-note="${key}"]`);
        if(note){
          const msg = litellmOnly && d.litellm_error ? (SET_MODEL_ERR[d.litellm_error] || '') : '';
          note.textContent = msg;
          note.hidden = !msg;
        }
      });
      if(refresh) toast('Modellliste neu geladen');
    }

    // „KI-Anbieter“: nur eingerichtete Anbieter wählbar. Ohne Zugang würde
    // TUIWatch still auf einen anderen ausweichen — die Auswahl sähe gültig aus,
    // hätte aber keine Wirkung. Ein gespeicherter, nicht (mehr) eingerichteter
    // Anbieter bleibt sichtbar markiert, damit nichts unbemerkt umspringt.
    async function setProviderChoicesMark(){
      const sel = document.querySelector('#settings-body select[data-set="ai_provider"]');
      if(!sel) return;
      let d;
      try {
        const r = await fetch(api('/api/ai/provider'));
        if(!r.ok) return;
        d = await r.json();
      } catch(e){ return; }
      const ok = new Set(d.configured_providers || []);
      [...sel.options].forEach(o => {
        const name = AI_PROVIDER_LABEL[o.value] || o.value;
        o.disabled = !ok.has(o.value) && !o.selected;
        o.textContent = ok.has(o.value) ? name : name + ' (nicht eingerichtet)';
      });
    }

    // ── Kategorien, Suche, Änderungszähler ────────────────────────────────────
    let SET_GROUPS = [], SET_CAT = null, SET_BASE = {};

    // Punkt neben einer Kategorie: gefuellt, sobald alle ihre Zugangsdaten
    // hinterlegt sind. Kategorien ohne Geheimfelder bekommen keinen — dort gibt es
    // kein "eingerichtet", nur an- und ausgeschaltete Optionen.
    function setCatDot(g){
      const secrets = (g.items || []).filter(f => f.secret);
      // Kategorien ohne Zugangsdaten bekommen einen unsichtbaren Platzhalter statt
      // gar nichts: sonst ruecken ihre Beschriftungen gegenueber den anderen ein.
      if(!secrets.length) return '<span class="set-dot" style="visibility:hidden"></span>';
      // KI-Anbieter sind Alternativen: ein hinterlegter Zugang reicht.
      const alle = g.group === 'ai' ? secrets.some(f => f.set) : secrets.every(f => f.set);
      return `<span class="set-dot ${alle ? 'on' : 'off'}" title="${alle
        ? 'Zugangsdaten hinterlegt' : 'Zugangsdaten fehlen'}"></span>`;
    }
    const SET_ICON = {poll:'refresh', market:'trend', notify:'bell', digest:'chart', aktion:'ticket', telegram:'send',
      mail:'mail', nextcloud:'list', ai:'ai', modules:'zap', share:'link', backup:'save', security:'eye', mcp:'terminal', misc:'gear'};
    function setBuildNav(){
      $('#set-nav').innerHTML = SET_GROUPS.map(g =>
        `<button type="button" data-cat="${esc(g.group)}" onclick="setSelectCat('${jsArg(g.group)}')">`
        + `${setCatDot(g)}<svg class="i"><use href="#i-${SET_ICON[g.group] || 'gear'}"/></svg><span class="set-navname">${esc(g.title)}</span>`
        + `<span class="set-count">${(g.items || []).length}</span></button>`).join('');
    }
    function setSelectCat(cat){
      if(!cat) return;
      SET_CAT = cat;
      const suche = $('#set-search');
      if(suche && suche.value){ suche.value = ''; setSearch(''); }
      $('#settings-body').querySelectorAll('.set-pane').forEach(p =>
        p.hidden = p.dataset.cat !== cat);
      let aktiv = null;
      $('#set-nav').querySelectorAll('button').forEach(b => {
        const an = b.dataset.cat === cat;
        b.classList.toggle('on', an);
        if(an) aktiv = b;
      });
      // Auf schmalen Bildschirmen ist die Kategorienliste eine waagerechte Leiste —
      // die aktive Kategorie kann dann ausserhalb des Sichtbereichs liegen.
      if(aktiv && aktiv.scrollIntoView) aktiv.scrollIntoView({block:'nearest', inline:'nearest'});
      $('#settings-body').scrollTop = 0;
    }
    // Suche ueber Beschriftung, Schluessel UND Erklaertext: bei 67 Optionen ist das
    // der kuerzeste Weg, und der Erklaertext enthaelt oft das gesuchte Wort
    // ("Chromium", "Postfach"), das in der Beschriftung gar nicht vorkommt.
    function setSearch(q){
      const suche = (q || '').trim().toLowerCase();
      const body = $('#settings-body');
      const panes = [...body.querySelectorAll('.set-pane')];
      if(!suche){
        body.querySelectorAll('.set-row').forEach(r => r.hidden = false);
        body.querySelectorAll('.set-group[data-cat]').forEach(b => b.hidden = false);
        $('#set-noresult').hidden = true;
        panes.forEach(p => p.hidden = p.dataset.cat !== SET_CAT);
        $('#set-nav').querySelectorAll('button').forEach(b =>
          b.classList.toggle('on', b.dataset.cat === SET_CAT));
        return;
      }
      // Die beiden fest im HTML stehenden Bloecke (KI-Kosten, Schluessel) sind
      // keine Einstellungen, sondern Aktionen — ihre Zeilen tragen kein data-such
      // und wuerden sonst unter jedem Suchwort stehen bleiben.
      body.querySelectorAll('.set-group[data-cat]').forEach(b => b.hidden = true);
      let treffer = 0;
      panes.forEach(p => {
        let sichtbar = 0;
        p.querySelectorAll('.set-row[data-such]').forEach(r => {
          const passt = r.dataset.such.includes(suche);
          r.hidden = !passt;
          if(passt) sichtbar++;
        });
        p.hidden = !sichtbar;             // Treffer quer über alle Kategorien
        treffer += sichtbar;
      });
      $('#set-noresult').hidden = treffer > 0;
      $('#set-nav').querySelectorAll('button').forEach(b => b.classList.remove('on'));
    }

    // Änderungszähler: der Ausgangsstand wird nach dem Rendern festgehalten, damit
    // die Leiste unten sagen kann, ob und wie viel offen ist — vorher stand der
    // Speichern-Knopf am Ende von 7.400 px, ohne Hinweis darauf, dass etwas offen war.
    function setFieldValue(inp){
      if(inp.hasAttribute('data-secret')) return inp.value;
      return inp.type === 'checkbox' ? String(inp.checked) : String(inp.value);
    }
    function setSnapshot(){
      SET_BASE = {};
      $('#settings-body').querySelectorAll('[data-set]').forEach(inp => {
        SET_BASE[inp.dataset.set] = setFieldValue(inp);
      });
      setDirtyCount();
    }
    function setDirtyCount(){
      let n = SET_CLEAR.size;
      $('#settings-body').querySelectorAll('[data-set]').forEach(inp => {
        if(setFieldValue(inp) !== SET_BASE[inp.dataset.set]) n++;
      });
      const el = $('#set-dirty');
      el.textContent = n ? `${n} ${n === 1 ? 'Änderung' : 'Änderungen'} nicht gespeichert`
                         : 'Keine Änderungen';
      el.classList.toggle('dirty', n > 0);
      return n;
    }

    function clearSecret(key){
      if(!confirm('Diesen Zugang beim nächsten Speichern entfernen?')) return;
      SET_CLEAR.add(key);
      const inp = $(`#settings-body [data-set="${key}"]`);
      if(inp) inp.value = '';
      const st = $('#set-state-' + key);
      if(st) st.textContent = 'wird beim Speichern gelöscht';
      setDirtyCount();
    }

    async function saveSettings(btn){
      const values = {};
      $('#settings-body').querySelectorAll('[data-set]').forEach(inp => {
        const k = inp.dataset.set;
        if(inp.hasAttribute('data-secret')){ if(inp.value) values[k] = inp.value; return; }
        values[k] = inp.type === 'checkbox' ? inp.checked : inp.value;
      });
      btn.disabled = true;
      try {
        const r = await fetch(api('/api/settings'), {
          method: 'POST', headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({ values, clear: [...SET_CLEAR] }),
        });
        if(!r.ok){ toast('Speichern fehlgeschlagen'); return; }
        const d = await r.json();
        toast(!d.changed.length ? 'Nichts geändert'
              : (d.cleared || []).length ? 'Gespeichert — Adresse geändert, deshalb Token/Passwort bitte neu eintragen'
              : d.restart ? 'Gespeichert — für die öffentlichen Angebots-Links das Add-on neu starten'
              : 'Gespeichert');
        await loadSettings();
        // Anzeigen, die von gespeicherten Werten abhängen, gleich mit auffrischen —
        // nicht erst beim Neuöffnen des Dialogs bzw. Neuladen der Seite
        loadConnInfo();
        loadTwofaState();
        loadKeyState();          // erstes Geheimfeld legt den Schlüssel an
        if((d.changed || []).some(k => k === 'ha_url' || k === 'ha_token')){
          const hs = $('#set-hatest-state'); if(hs) hs.textContent = '';   // altes Testergebnis gilt nicht mehr
        }
        if(d.ui) applyUiFlags(d.ui);
      } catch(e){ toast('Speichern fehlgeschlagen'); }
      finally { btn.disabled = false; }
    }


    // Seitenwerte nach dem Speichern übernehmen (dieselben wie beim Seitenaufbau,
    // siehe _ui_flags in app.py): Module/KI ein- und ausblenden, Liste neu zeichnen.
    function applyUiFlags(ui){
      const aiWasOff = !G.ai;
      Object.assign(G, ui);
      document.body.classList.toggle('ai-disabled', !G.ai);
      document.body.classList.toggle('check24-disabled', !G.check24);
      document.body.classList.toggle('flights-disabled', !G.strFlights && !G.fraFlights && !G.mucFlights && !G.fkbFlights && !G.vieFlights);
      document.body.classList.toggle('share-disabled', !G.share);
      document.body.classList.toggle('notes-disabled', !G.notes);
      if(G.ai){
        if(aiWasOff) loadAiUsageFooter();
        _aiNames = null; _aiProviderLoadPromise = null;   // Anbieter evtl. neu
        loadAiProviderFooter();
      }
      renderAll(curOffers || []);   // Prüfintervall-Anzeige, Check24-Klick am Preis
    }

    // ── MCP-Server (Einstellungen → MCP-Server) ───────────────────────────────
    function mcpUrl(){
      // Über HA-Ingress geöffnet: die Adresse im Browser ist die von HA, der MCP-
      // Endpunkt liegt aber am direkten Port des Add-ons.
      return G.base ? 'http://<HA-Adresse>:17794/mcp' : location.origin + '/mcp';
    }
    function mcpShowUrl(){ const el = $('#set-mcp-url'); if(el) el.textContent = mcpUrl(); }
    async function loadMcpState(){
      const el = $('#set-mcp-state'); if(!el) return;
      try {
        const d = await fetch(api('/api/mcp/status')).then(r=>r.json());
        el.textContent = (d.enabled ? 'MCP-Server an' : 'MCP-Server aus')
          + (d.token_set ? ' · Token gesetzt' : ' · noch kein Token')
          + (d.actions ? ' · Aktionen erlaubt' : ' · nur lesen');
      } catch(e){ el.textContent = ''; }
    }
    function mcpHideToken(){
      const box = $('#set-mcp-snippet'); if(!box) return;
      box.hidden = true;
      $('#set-mcp-yaml').textContent = '';          // Token nicht im DOM stehen lassen
    }
    async function mcpGenerateToken(btn){
      if(!confirm('Neues Token erzeugen? Ein bisheriges Token wird sofort ungültig — '
                + 'dort, wo es eingetragen ist (z. B. LiteLLM), muss das neue hinein.')) return;
      btn.disabled = true;
      try {
        const r = await fetch(api('/api/mcp/token'), {method:'POST'});
        const d = await r.json().catch(()=>({}));
        if(!r.ok || !d.token){ toast(d.error === 'crypto_unavailable'
          ? 'Verschlüsselung nicht verfügbar — Token kann nicht gespeichert werden'
          : 'Token konnte nicht erzeugt werden'); return; }
        $('#set-mcp-yaml').textContent =
          'mcp_servers:\n'
          + '  tuiwatch:\n'
          + '    url: "' + mcpUrl() + '"\n'
          + '    transport: "http"\n'
          + '    auth_type: "bearer_token"\n'
          + '    auth_value: "' + d.token + '"';
        $('#set-mcp-snippet').hidden = false;
        await loadSettings();           // Schalter „MCP-Server einschalten“ ist jetzt an
        loadMcpState();
      } catch(e){ toast('Token konnte nicht erzeugt werden'); }
      finally { btn.disabled = false; }
    }
    async function mcpCopy(){
      const txt = $('#set-mcp-yaml').textContent;
      try { await navigator.clipboard.writeText(txt); toast('Kopiert'); }
      catch(e){ toast('Kopieren nicht möglich — Text markieren und von Hand kopieren'); return; }
      mcpHideToken();
    }

    // ── Diese Verbindung (Hilfe für „Eigene Reverse-Proxys“) ──────────────────
    let CONN_SUGGESTION = '';
    async function loadConnInfo(){
      const st = $('#set-conn-state'); if(!st) return;
      let d;
      try { d = await fetch(api('/api/connection-info')).then(r=>r.json()); }
      catch(e){ st.textContent = ''; return; }
      CONN_SUGGESTION = d.suggestion || '';
      const lines = [];
      if(d.ingress) lines.push('ℹ️ Gerade über Home Assistant geöffnet — für diese Einstellung TUIWatch über die öffentliche Adresse öffnen.');
      lines.push('Verbindung kommt von: ' + d.peer);
      if((d.forwarded || []).length){
        lines.push('Der Absender meldet als Besucher: ' + d.forwarded.join(', '));
        lines.push(d.trusted
          ? 'Absender ist als eigener Proxy eingetragen — erkannte Besucher-Adresse: ' + d.detected
          : 'Absender ist (noch) nicht als eigener Proxy eingetragen — TUIWatch rechnet mit ' + d.detected
            + (CONN_SUGGESTION ? '.\nVorschlag zum Eintragen: ' + CONN_SUGGESTION : ''));
      } else {
        lines.push('Kein Proxy erkannt (keine Weiterleitungs-Angabe) — für diesen Weg muss nichts eingetragen werden.');
      }
      st.textContent = lines.join('\n');
      $('#set-conn-apply').hidden = !CONN_SUGGESTION;
    }
    function connApplySuggestion(){
      const inp = $('#settings-body [data-set="trusted_proxies"]');
      if(!inp || !CONN_SUGGESTION) return;
      const parts = inp.value.split(/[\s,]+/).filter(Boolean);
      if(!parts.includes(CONN_SUGGESTION)) parts.push(CONN_SUGGESTION);
      inp.value = parts.join(', ');
      setDirtyCount();
      toast('Eingetragen — jetzt unten speichern');
    }

    // ── Zwei-Faktor-Anmeldung (Einstellungen → Anmeldung) ─────────────────────
    async function loadTwofaState(){
      const st = $('#set-2fa-state'); if(!st) return;
      let d;
      try { d = await fetch(api('/api/2fa')).then(r=>r.json()); }
      catch(e){ st.textContent = ''; return; }
      $('#set-2fa-on').hidden = !d.enabled;
      $('#set-2fa-off').hidden = !!d.enabled;
      $('#set-2fa-setup').hidden = true;
      if(d.enabled){
        st.textContent = `Aktiv — ${d.backup_remaining} Backup-Code${d.backup_remaining === 1 ? '' : 's'} übrig`
          + (d.remember_days ? `, ${d.trusted_devices} gemerkte${d.trusted_devices === 1 ? 's Gerät' : ' Geräte'}` : '')
          + (d.backup_remaining < 3 ? ' — bald neu einrichten, um frische Backup-Codes zu bekommen' : '')
          + (d.corrupt ? ' — twofa.json ist unlesbar: Login über den Port geht nur mit dem Notzugang. Abschalten und neu einrichten (kein Code nötig).' : '')
          + (d.bypassed ? ' — Notzugang „Zwei-Faktor-Abfrage überspringen" ist an, der Login fragt gerade KEINEN Code ab' : '');
      } else {
        st.textContent = 'Nicht eingerichtet.';
      }
    }
    async function twofaSetup(btn){
      btn.disabled = true;
      try {
        const r = await fetch(api('/api/2fa/setup'), {method:'POST'});
        if(!r.ok){ toast('Einrichten fehlgeschlagen'); return; }
        const d = await r.json();
        // Das SVG erzeugt der eigene Server (qrcode-Bibliothek), kein Fremdinhalt.
        $('#set-2fa-qr').innerHTML = d.qr || '<span style="color:#000">QR nicht verfügbar — Schlüssel von Hand eingeben</span>';
        $('#set-2fa-secret').textContent = d.secret;
        $('#set-2fa-code').value = '';
        $('#set-2fa-setup').hidden = false;
        $('#set-2fa-backup').hidden = true;
        $('#set-2fa-code').focus();
      } catch(e){ toast('Einrichten fehlgeschlagen'); }
      finally { btn.disabled = false; }
    }
    async function twofaEnable(btn){
      btn.disabled = true;
      try {
        const r = await fetch(api('/api/2fa/enable'), {method:'POST',
          headers:{'Content-Type':'application/json'},
          body: JSON.stringify({code: $('#set-2fa-code').value})});
        const d = await r.json().catch(()=>({}));
        if(!r.ok){ toast(d.error === 'bad_code' ? 'Code falsch — Uhrzeit am Handy prüfen' : 'Aktivieren fehlgeschlagen'); return; }
        await loadTwofaState();
        // Backup-Codes einmalig zeigen: der Block liegt im Aus-Zweig, also sichtbar lassen
        $('#set-2fa-off').hidden = false;
        $('#set-2fa-off').querySelector('button').hidden = true;
        $('#set-2fa-backup-list').textContent = (d.backup_codes || []).join('\n');
        $('#set-2fa-backup').hidden = false;
        toast('Zwei-Faktor-Anmeldung aktiv');
      } catch(e){ toast('Aktivieren fehlgeschlagen'); }
      finally { btn.disabled = false; }
    }
    async function twofaDisable(btn){
      if(!confirm('Zwei-Faktor-Anmeldung wirklich abschalten?')) return;
      btn.disabled = true;
      try {
        const r = await fetch(api('/api/2fa/disable'), {method:'POST',
          headers:{'Content-Type':'application/json'},
          body: JSON.stringify({code: $('#set-2fa-off-code').value})});
        if(!r.ok){ toast('Code falsch'); return; }
        $('#set-2fa-off-code').value = '';
        toast('Zwei-Faktor-Anmeldung abgeschaltet');
        $('#set-2fa-off').querySelector('button').hidden = false;
        $('#set-2fa-backup').hidden = true;
        await loadTwofaState();
      } catch(e){ toast('Abschalten fehlgeschlagen'); }
      finally { btn.disabled = false; }
    }
    async function twofaForget(btn){
      if(!confirm('Alle gemerkten Geräte vergessen? Dort wird beim nächsten Login wieder ein Code verlangt.')) return;
      btn.disabled = true;
      try {
        const r = await fetch(api('/api/2fa/forget-devices'), {method:'POST'});
        toast(r.ok ? 'Gemerkte Geräte vergessen' : 'Fehlgeschlagen');
        await loadTwofaState();
      } catch(e){ toast('Fehlgeschlagen'); }
      finally { btn.disabled = false; }
    }

    // HA-Verbindung testen: prüft den gespeicherten Stand, nicht die Felder im
    // Formular — ungespeicherte Änderungen würden sonst still ignoriert.
    const HA_TEST_ERR = {
      not_configured: 'Keine Verbindung eingerichtet — Adresse und Token eintragen und speichern.',
      no_url: 'Keine Home-Assistant-Adresse eingetragen.',
      bad_url: 'Adresse ungültig — mit http:// oder https:// davor eintragen, z. B. https://ha.example.de oder http://192.168.178.10:8123.',
      no_token: 'Kein Token gespeichert — langlebiges Zugriffstoken eintragen und speichern.',
      unreachable: 'Home Assistant nicht erreichbar — Adresse und Port prüfen.',
      auth: 'Home Assistant lehnt das Token ab — neues langlebiges Zugriffstoken erstellen.',
      bad_response: 'Unerwartete Antwort — ist die Adresse wirklich Home Assistant?',
    };
    async function testHaConnection(btn){
      const el = $('#set-hatest-state');
      if(setDirtyCount() > 0){ el.textContent = 'Erst speichern, dann testen.'; return; }
      btn.disabled = true;
      el.textContent = 'prüfe…';
      try {
        const r = await fetch(api('/api/settings/ha-test'), {method:'POST'});
        const d = await r.json();
        const weg = d.mode === 'supervisor' ? 'über den Supervisor' : 'über Adresse und Token';
        if(d.ok){
          el.textContent = `Verbunden ${weg}` + (d.version ? ` — Home Assistant ${d.version}` : '')
            + (d.location ? ` („${d.location}“)` : '')
            + (d.notified ? ' — Test-Benachrichtigung in HA gesendet.'
                          : ' — Test-Benachrichtigung konnte nicht gesendet werden (Rechte des Tokens prüfen).');
        } else {
          el.textContent = '' + (HA_TEST_ERR[d.error] || 'Test fehlgeschlagen')
            + (d.error === 'bad_response' && d.status ? ` (HTTP ${d.status})` : '');
        }
      } catch(e){ el.textContent = 'Test fehlgeschlagen'; }
      finally { btn.disabled = false; }
    }

    // Schlüssel sichern: verlaesst das Add-on nur mit einer Passphrase verpackt,
    // und erst nach erneuter Eingabe des Login-Passworts.
    const KEY_ERR = {
      auth: 'Passwort falsch', locked: 'Zu viele Fehlversuche — bitte 5 Minuten warten',
      passphrase_short: 'Passphrase zu kurz (mindestens 10 Zeichen)',
      wrong_passphrase: 'Falsche Passphrase — die Datei lässt sich nicht öffnen',
      invalid_file: 'Das ist keine gültige Schlüsseldatei',
      no_key: 'Es gibt noch keinen Schlüssel zum Sichern',
      crypto_unavailable: 'Verschlüsselung nicht verfügbar',
    };
    // KI-Kosten: Stand im Dialog zeigen und auf Wunsch nullen. Die Zaehler sind
    // reine Summen in `meta`, aus dem KI-Verlauf nicht rekonstruierbar — deshalb
    // die Rueckfrage vor dem Zuruecksetzen.
    async function loadAiUsageState(){
      const el = $('#set-aiusage-state'); if(!el) return;
      try {
        const d = await fetch(api('/api/ai/usage')).then(r=>r.json());
        el.textContent = 'Aktuell: heute ' + fmtUsd(d.today && d.today.estimated_usd)
          + ' · Monat ' + fmtUsd(d.month && d.month.estimated_usd)
          + ' · gesamt ' + fmtUsd(d.estimated_usd);
      } catch(e){ el.textContent = ''; }
    }
    async function resetAiUsage(btn){
      if(!confirm('Die KI-Kosten für heute, diesen Monat und gesamt auf null setzen? '
                + 'Der KI-Verlauf bleibt erhalten, die Summen sind danach weg.')) return;
      btn.disabled = true;
      try {
        const r = await fetch(api('/api/ai/usage'), {method:'DELETE'});
        if(!r.ok){ toast('Zurücksetzen fehlgeschlagen'); return; }
        toast('KI-Kosten zurückgesetzt');
        loadAiUsageState();
        loadAiUsageFooter();
      } catch(e){ toast('Zurücksetzen fehlgeschlagen'); }
      finally { btn.disabled = false; }
    }
    async function loadKeyState(){
      try {
        const r = await fetch(api('/api/settings/key'));
        if(!r.ok) return;
        const d = await r.json();
        $('#set-key-state').textContent = d.key
          ? 'Ein Schlüssel ist vorhanden.'
          : 'Noch kein Schlüssel angelegt — er entsteht, sobald du das erste Passwort oder Token speicherst.';
      } catch(e){}
    }
    function keyClearInputs(){ $('#set-key-pass').value=''; $('#set-key-admin').value=''; }
    async function exportKey(btn){
      btn.disabled = true;
      try {
        const r = await fetch(api('/api/settings/key/export'), {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ passphrase: $('#set-key-pass').value, password: $('#set-key-admin').value }),
        });
        if(!r.ok){ const d = await r.json().catch(()=>({})); toast(KEY_ERR[d.error] || 'Export fehlgeschlagen'); return; }
        const blob = await r.blob();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'tuiwatch-settings-key.json';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href), 5000);
        keyClearInputs();
        toast('Schlüssel heruntergeladen — sicher aufbewahren');
      } catch(e){ toast('Export fehlgeschlagen'); }
      finally { btn.disabled = false; }
    }
    // Komplettsicherung: Backup + verpackter Schluessel in einer Datei. Nutzt
    // dieselben zwei Felder wie der Einzel-Export (Passphrase + Login-Passwort),
    // damit es nur einen Ort gibt, an dem eine Passphrase eingegeben wird.
    async function backupWithKey(btn){
      const pass = $('#set-key-pass').value, pw = $('#set-key-admin').value;
      if(!pass || !pw){ toast('Passphrase und Passwort eingeben'); return; }
      btn.disabled = true;
      try {
        const r = await fetch(api('/api/backup'), {
          method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({ passphrase: pass, password: pw }),
        });
        if(!r.ok){ const d = await r.json().catch(()=>({})); toast(KEY_ERR[d.error] || 'Backup fehlgeschlagen'); return; }
        const blob = await r.blob();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'tuiwatch-backup-mit-schluessel.zip';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href), 5000);
        keyClearInputs();
        toast('Backup mit Schlüssel heruntergeladen — sicher aufbewahren');
      } catch(e){ toast('Backup fehlgeschlagen'); }
      finally { btn.disabled = false; }
    }
    async function importKey(file, overwrite){
      const fd = new FormData();
      fd.append('file', file);
      fd.append('passphrase', $('#set-key-pass').value);
      fd.append('password', $('#set-key-admin').value);
      if(overwrite) fd.append('overwrite','1');
      let r, d;
      try { r = await fetch(api('/api/settings/key/import'), { method:'POST', body: fd }); d = await r.json().catch(()=>({})); }
      catch(e){ toast('Einspielen fehlgeschlagen'); return; }
      if(r.ok){
        keyClearInputs();
        toast('Schlüssel eingespielt — ' + d.readable + ' Zugangsdaten wieder lesbar');
        loadKeyState(); loadSettings();
        return;
      }
      if(d.error === 'exists' && !overwrite){
        if(confirm('Es liegt bereits ein anderer Schlüssel, mit dem gespeicherte Zugangsdaten verschlüsselt sind. '
                 + 'Wird er ersetzt, sind diese Daten unwiderruflich unlesbar. Trotzdem fortfahren?')){
          return importKey(file, true);
        }
        return;
      }
      toast(KEY_ERR[d.error] || 'Einspielen fehlgeschlagen');
    }
    document.addEventListener('change', e => {
      if(e.target && e.target.id === 'set-key-file'){
        const f = e.target.files[0];
        e.target.value = '';
        if(f) importKey(f, false);
      }
      if(e.target && e.target.id === 'set-backup-key-file'){
        const f = e.target.files[0];
        e.target.value = '';
        if(!f) return;
        const pass = $('#set-key-pass').value, pw = $('#set-key-admin').value;
        if(!pass || !pw){ toast('Passphrase und Passwort eingeben'); return; }
        keyClearInputs();
        postRestore(f, {passphrase: pass, password: pw});
      }
    });

    function openIssues(){
      $('#issues-bg').classList.add('show');
      loadIssues();
    }
    function closeIssues(){ $('#issues-bg').classList.remove('show'); }

    async function loadIssues(){
      const body = $('#issues-body');
      body.innerHTML = progBar('Lädt…');
      let d;
      try {
        const r = await fetch(api('/api/issues'));
        if(!r.ok) throw 0; d = await r.json();
      } catch(e){
        body.innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Konnte nicht geladen werden.</div>';
        return;
      }
      setIssues(d.summary);
      const items = d.items || [];
      if(!items.length){
        body.innerHTML = '<div class="empty">Keine Störungen — alles läuft.</div>';
        return;
      }
      body.innerHTML = items.map(it=>{
        const col = it.severity==='error' ? 'var(--red)' : 'var(--amber)';
        const seit = new Date((it.first_ts||0)*1000).toLocaleDateString('de-DE');
        const zul  = new Date((it.last_ts||0)*1000).toLocaleString('de-DE');
        // target_paused: das Add-on hat selbst stillgelegt (Ausverkauft-Alarm).
        // Dann darf hier kein „Pausieren" mehr stehen — es ist schon pausiert.
        const off = !!(it.muted || it.target_paused);
        const chip = it.muted ? 'pausiert' : it.target_paused ? 'automatisch pausiert' : '';
        return `<div class="issue-row${off?' muted':''}">
          <div class="issue-head">
            <svg class="i" style="color:${col}"><use href="#i-warn"/></svg>
            <b>${esc(it.title)}</b>
            <span class="issue-kind">${esc(it.kind_label)}</span>
            ${chip?`<span class="issue-kind">${chip}</span>`:''}
          </div>
          <div class="hint" style="margin-top:3px">${esc(it.detail)}</div>
          <div class="hint">${it.streak}× in Folge · ${it.total}× insgesamt · seit ${seit} · zuletzt ${zul}</div>
          <div class="issue-acts">
            ${off
              ? `<button class="btn sec" onclick="issueMute(${it.id},false)"><svg class="i"><use href="#i-play"/></svg> Wieder aktivieren</button>`
              : `<button class="btn sec" onclick="issueMute(${it.id},true)"><svg class="i"><use href="#i-pause"/></svg> Pausieren</button>`}
            <button class="btn sec" onclick="issueDismiss(${it.id})" title="Nur den Eintrag entfernen — tritt die Störung wieder auf, kommt sie zurück"><svg class="i"><use href="#i-close"/></svg> Ausblenden</button>
          </div>
        </div>`;
      }).join('');
    }

    async function issueMute(id, on){
      try {
        await fetch(api('/api/issues/'+id+'/mute'), {method:'POST',
          headers:{'Content-Type':'application/json'}, body:JSON.stringify({on:!!on})});
      } catch(e){}
      loadIssues();
      // Pausieren kann ein Angebot stilllegen — die Kartenliste muss das sofort zeigen.
      loadOffers();
    }

    async function issueDismiss(id){
      try { await fetch(api('/api/issues/'+id), {method:'DELETE'}); } catch(e){}
      loadIssues();
    }
    // Enter im Filterfeld bzw. Wechsel der Stufe lädt die Konsole neu
    $('#syslog-q').addEventListener('keydown', e=>{ if(e.key==='Enter') openSyslog('console'); });
    $('#syslog-level').addEventListener('change', ()=> openSyslog('console'));

    async function openGiataGallery(giata){
      $('#giata-gallery-bg').classList.add('show');
      const body = $('#giata-gallery-body');
      body.innerHTML = progBar('Lädt…');
      let d;
      try {
        const r = await fetch(api('/api/giata_images/'+encodeURIComponent(giata)));
        if(!r.ok) throw 0; d = await r.json();
      } catch(e){ body.innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Konnte nicht geladen werden.</div>'; return; }
      giataImages = d.images||[];
      body.innerHTML = giataImages.length ? (
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:10px">'
        // Index statt URL: die Lightbox blättert durch giataImages, dafür muss sie
        // wissen, an welcher Stelle der Liste sie startet.
        + giataImages.map((im,i)=>(
            '<a href="#" onclick="event.preventDefault();openGiataLightbox('+i+')">'
            +'<img src="'+esc(im.thumb)+'" loading="lazy" style="width:100%;height:110px;object-fit:cover;border-radius:var(--r-ui);border:1px solid var(--border)">'
            +'</a>'
          )).join('')
        + '</div>'
      ) : '<div class="empty">Keine Fotos gefunden.</div>';
    }
    function closeGiataGallery(){ $('#giata-gallery-bg').classList.remove('show'); }

    let giataImages = [], giataIdx = 0;   // Fotoliste der offenen Galerie + Position der Lightbox
    function openGiataLightbox(idx){
      giataIdx = idx|0;
      giataShow();
      $('#giata-lightbox-bg').classList.add('show');
    }
    function giataShow(){
      const im = giataImages[giataIdx];
      if(!im) return;
      $('#giata-lightbox-img').src = im.full;
      $('#giata-lightbox-count').textContent = (giataIdx+1)+' / '+giataImages.length;
      // Nachbarbilder vorladen: die Vollbilder kommen von GIATA und brauchen sonst
      // beim Blättern sichtbar lange, das Bild bliebe kurz leer.
      [giataIdx-1, giataIdx+1].forEach(i=>{
        const n = giataImages[i];
        if(n) new Image().src = n.full;
      });
      const single = giataImages.length < 2;
      $('#giata-lightbox-prev').style.display = single ? 'none' : '';
      $('#giata-lightbox-next').style.display = single ? 'none' : '';
      $('#giata-lightbox-count').style.display = single ? 'none' : '';
    }
    // Umlaufend: am letzten Foto führt → zurück zum ersten. Bei einer Galerie ohne
    // Ordnung ist eine Sackgasse am Rand nur lästig.
    function giataStep(d){
      if(giataImages.length < 2) return;
      giataIdx = (giataIdx + d + giataImages.length) % giataImages.length;
      giataShow();
    }
    document.addEventListener('keydown', e=>{
      if(!$('#giata-lightbox-bg').classList.contains('show')) return;
      if(e.key!=='ArrowLeft' && e.key!=='ArrowRight') return;
      giataStep(e.key==='ArrowLeft' ? -1 : 1);
      e.preventDefault();
    });
    function closeGiataLightbox(){
      $('#giata-lightbox-bg').classList.remove('show');
      $('#giata-lightbox-img').src = '';
    }
    $('#syslog-bg').addEventListener('click', e=>{ if(e.target.id==='syslog-bg') closeSyslog(); });
    $('#issues-bg').addEventListener('click', e=>{ if(e.target.id==='issues-bg') closeIssues(); });

    async function openAiHistory(){
      $('#aihist-bg').classList.add('show');
      $('#aihist-search').value = '';
      $('#aihist-body').innerHTML = progBar('Lädt…');
      let d;
      try { d = await fetch(api('/api/ai/history')).then(r=>r.json()); }
      catch(e){ $('#aihist-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Verlauf konnte nicht geladen werden.</div>'; return; }
      _aiHistItems = d.items||[];
      renderAiHistory(_aiHistItems);
    }
    function filterAiHistory(){
      const q = $('#aihist-search').value.trim().toLowerCase();
      if(!q){ renderAiHistory(_aiHistItems); return; }
      renderAiHistory(_aiHistItems.filter(it =>
        (it.title||'').toLowerCase().includes(q) ||
        aiKindLabel(it.kind).toLowerCase().includes(q) ||
        (it.model||'').toLowerCase().includes(q)));
    }
    function closeAiHistory(){ $('#aihist-bg').classList.remove('show'); }
    $('#aihist-bg').addEventListener('click', e=>{ if(e.target.id==='aihist-bg') closeAiHistory(); });

    // ── KI-Prompt-Einstellungen (eigene Prompt-Vorlagen) ──────────────────────
    // Schlüssel, Symbol und Überschrift je anpassbarer Vorlage. Der Schlüssel muss
    // zu _PROMPT_FEATURES in ai_routes.py passen; die Blöcke im Dialog entstehen
    // daraus, statt im HTML zu stehen.
    const PROMPTCFG_FEATURES = [
      ['advisor',        'i-map',    'TripPilot'],
      ['compare',        'i-hotel',  'Hotelvergleich'],
      ['summary',        'i-ai',     'KI-Fazit'],
      ['daytrip',        'i-car',    'Tagesausflug'],
      ['region_compare', 'i-chart',  'Regionen-Vergleich'],
      ['climate',        'i-climate', 'Klimatabelle'],
      ['guide',          'i-compass', 'Reiseführer'],
    ];
    const PROMPTCFG_MAX = 16000;
    let promptCfgData = null;
    function promptcfgRender(){
      $('#promptcfg-list').innerHTML = PROMPTCFG_FEATURES.map(([f, icon, title], i) => `
        <h3 style="margin:${i ? 20 : 14}px 0 6px"><svg class="i"><use href="#${icon}"/></svg> ${esc(title)}</h3>
        <label style="display:flex;align-items:center;gap:6px;font-size:var(--fs-sm)"><input type="checkbox" id="promptcfg-${f}-enabled"> Eigenen Prompt verwenden</label>
        <textarea id="promptcfg-${f}-text" class="promptcfg-text" rows="10" maxlength="${PROMPTCFG_MAX}" oninput="promptcfgCount('${f}')" style="margin-top:6px"></textarea>
        <div class="hint" id="promptcfg-${f}-count" style="text-align:right"></div>
        <button class="btn sec" onclick="promptcfgReset('${f}')" style="margin-top:4px">Zurücksetzen auf Standard</button>`).join('');
    }
    async function openPromptCfg(){
      $('#promptcfg-bg').classList.add('show');
      promptcfgRender();
      try {
        const resp = await fetch(api('/api/ai/prompt-settings'));
        promptCfgData = await resp.json();
      } catch(e){ toast('Laden fehlgeschlagen'); closePromptCfg(); return; }
      for (const [f] of PROMPTCFG_FEATURES){
        const d = promptCfgData[f];
        if(!d) continue;                       // Vorlage kennt der Server (noch) nicht
        $(`#promptcfg-${f}-enabled`).checked = d.enabled;
        $(`#promptcfg-${f}-text`).value = (d.enabled && d.text) ? d.text : d.default;
        promptcfgCount(f);
      }
    }
    function closePromptCfg(){ $('#promptcfg-bg').classList.remove('show'); }
    $('#promptcfg-bg').addEventListener('click', e=>{ if(e.target.id==='promptcfg-bg') closePromptCfg(); });
    function promptcfgReset(f){
      $(`#promptcfg-${f}-text`).value = promptCfgData[f].default;
      promptcfgCount(f);
    }
    function promptcfgCount(f){
      $(`#promptcfg-${f}-count`).textContent = $(`#promptcfg-${f}-text`).value.length + ' / ' + PROMPTCFG_MAX + ' Zeichen';
    }
    async function savePromptCfg(){
      const body = {};
      for (const [f] of PROMPTCFG_FEATURES){
        if(!promptCfgData || !promptCfgData[f]) continue;
        body[f] = { enabled: $(`#promptcfg-${f}-enabled`).checked, text: $(`#promptcfg-${f}-text`).value };
      }
      try {
        const resp = await fetch(api('/api/ai/prompt-settings'), {method:'POST',
          headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
        if(!resp.ok) throw new Error();
        toast('Gespeichert');
        closePromptCfg();
      } catch(e){ toast('Speichern fehlgeschlagen'); }
    }
    // Reiner Text — landet auch in textContent-Zielen und im Verlauf-Filter.
    // Vorher steckte bei zwei Arten ein <svg> mit in der Beschriftung; wo sie per
    // textContent gesetzt wurde (Wiederholen-Fenster, Verlauf-Detail), stand das
    // Markup wörtlich auf dem Bildschirm, und der Filter suchte darin mit.
    function aiKindLabel(kind){
      return kind==='compare' ? 'Vergleich' : kind==='ask' ? 'Portfolio-Frage'
        : kind==='ask_general' ? 'Reisefrage'
        : kind==='search_advice' ? 'Reisezeit-Check'
        : kind==='advisor' ? 'TripPilot' : kind==='booking_score' ? 'Buchungsscore'
        : kind==='region_outlook' ? 'Region-Ausblick'
        : kind==='region_compare' ? 'Regionen-Vergleich'
        : kind==='calendar_outlook' ? 'Kalender-Analyse' : 'Fazit';
    }
    // Symbol getrennt davon — nur dort einsetzen, wo wirklich HTML gerendert wird.
    function aiKindIcon(kind){
      const id = kind==='ask' ? 'i-bookmark' : kind==='region_compare' ? 'i-chart' : '';
      return id ? '<svg class="i"><use href="#'+id+'"/></svg> ' : '';
    }
    function renderAiHistory(items){
      if(!items.length){
        $('#aihist-body').innerHTML = '<div class="cmp-load">'
          + (_aiHistItems.length ? 'Keine Treffer.' : 'Noch keine KI-Analysen gespeichert.') + '</div>';
        return;
      }
      $('#aihist-body').innerHTML = items.map(it => `<div class="aihist-item">
          <div class="aihist-main" onclick="openAiHistoryItem(${it.id})">
            <div class="aihist-title">${aiKindIcon(it.kind)}${esc(aiKindLabel(it.kind))} · ${esc(it.title)}</div>
            <div class="hint">${esc(new Date(it.ts*1000).toLocaleString('de-DE'))} · ${esc(it.model)}</div>
          </div>
          ${it.has_prompt ? `<button class="icon-btn" onclick="repeatAiHistoryItem(${it.id}, event)" title="Mit anderer KI wiederholen"><svg class="i"><use href="#i-repeat"/></svg></button>` : ''}
          <button class="icon-btn" onclick="deleteAiHistoryItem(${it.id}, event)" title="Eintrag löschen"><svg class="i"><use href="#i-trash"/></svg></button>
        </div>`).join('');
    }
    async function openAiHistoryItem(id){
      closeAiHistory();
      $('#ai-title').textContent = 'KI-Verlauf';
      $('#ai-sub').textContent = 'Lädt…';
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      $('#ai-body').innerHTML = progBar('Lädt…');
      let d;
      try { d = await fetch(api('/api/ai/history/'+id)).then(r=>r.json()); }
      catch(e){ if(aiStale(aiGen)) return; $('#ai-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Eintrag konnte nicht geladen werden.</div>'; return; }
      if(aiStale(aiGen)) return;
      if(d.error){ $('#ai-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Eintrag nicht gefunden (evtl. gelöscht).</div>'; return; }
      $('#ai-title').textContent = aiKindLabel(d.kind) + ' (Verlauf)';
      $('#ai-sub').textContent = d.title + ' · ' + new Date(d.ts*1000).toLocaleString('de-DE');
      if(d.kind==='booking_score' || d.kind==='region_outlook'){
        let parsed; try { parsed = JSON.parse(d.summary); } catch(e){ parsed = null; }
        if(parsed){ renderBookingScore('#ai-body', {result: parsed, usage: d.usage, id: d.id}); return; }
      }
      renderAiResult('#ai-body', {summary: d.summary, usage: d.usage, id: d.id, conversation: d.conversation});
    }
    async function deleteAiHistoryItem(id, ev){
      ev.stopPropagation();
      if(!confirm('Diesen KI-Verlaufseintrag löschen?')) return;
      try { await fetch(api('/api/ai/history/'+id), {method:'DELETE'}); } catch(e){}
      openAiHistory();
    }
    async function repeatAiHistoryItem(id, ev){
      ev.stopPropagation();
      const it = _aiHistItems.find(x=>x.id===id); if(!it) return;
      closeAiHistory();
      $('#ai-title').textContent = 'Wiederholen';
      $('#ai-sub').textContent = aiKindLabel(it.kind) + ' · ' + it.title;   // beides reiner Text
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      let avail = {};
      try { avail = await fetch(api('/api/ai/provider')).then(r=>r.json()); } catch(e){}
      const mkBtn = p => {
        const ok = avail[p+'_configured'];
        return `<button class="btn${ok?'':' sec'}" ${ok?'':'disabled'} onclick="runAiHistoryRepeat(${id},'${p}')">${AI_PROVIDER_LABEL[p]}${ok?'':' (kein Key)'}</button>`;
      };
      $('#ai-body').innerHTML = `<div class="hint" style="margin-bottom:10px">Mit welcher KI wiederholen?</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">${Object.keys(AI_PROVIDER_LABEL).map(mkBtn).join('')}</div>`;
    }
    async function runAiHistoryRepeat(id, provider){
      // Das Fenster steht schon offen (`repeatAiHistoryItem` hat es geöffnet und die
      // Provider-Auswahl hineingerendert) — daher die laufende Generation übernehmen
      // statt eine neue zu vergeben.
      const aiGen = _aiGen;
      const attempt = async () => {
        $('#ai-body').innerHTML = progBar('Wird mit '+aiProviderName(provider)+' wiederholt…');
        let resp, d;
        try {
          const r = await aiFetchPreviewable(api('/api/ai/history/'+id+'/repeat'), {method:'POST',
            headers:{'Content-Type':'application/json'}, body: JSON.stringify({provider})}, 'Wird mit '+aiProviderName(provider)+' wiederholt…');
          if(r.cancelled) return;
          resp = r.resp; d = r.d;
        } catch(e){ if(aiStale(aiGen)) return; _aiRetryFn = attempt; $('#ai-body').innerHTML = aiErrorBlock('Wiederholen fehlgeschlagen.', true); return; }
        if(!resp.ok){
          const retryable = aiRetryable(d.error);
          const msg = d.error==='no_prompt' ? (d.note||'Kein Prompt gespeichert.') : aiErrorMsg(d.error);
          if(aiStale(aiGen)) return;
          _aiRetryFn = retryable ? attempt : null;
          $('#ai-body').innerHTML = aiErrorBlock(msg, retryable);
          return;
        }
        if(aiStale(aiGen)) return;
        if(d.result){ renderBookingScore('#ai-body', d); } else { renderAiResult('#ai-body', d); }
      };
      attempt();
    }

    // ── Frage: ans eigene Portfolio oder allgemein zum Reisen ─────────────────
    // Zwei Knöpfe statt eines Umschalters: die Frage selbst sieht in beiden Fällen
    // gleich aus, erst die Wahl des Knopfes entscheidet, welcher Prompt rausgeht.
    const AIASK_SCOPES = {
      portfolio: {title:'<svg class="i"><use href="#i-bookmark"/></svg> Frag dein Portfolio',
                  busy:' durchsucht dein Portfolio…',
                  sub:'Frage zu deinen aktuell getrackten Angeboten — beantwortet anhand von Preis, '
                    + 'Bewertung, Trend, Wunschpreis & Tags, für alles darüber hinaus (z. B. Klima zur '
                    + 'Reisezeit) zusätzlich mit Websuche.',
                  ph:'z. B. Welches Hotel ist gerade das beste Schnäppchen?'},
      general:   {title:'Allgemeine Reisefrage',
                  busy:' recherchiert…',
                  sub:'Frage zu Regionen, Ländern, Reisezeiten, Einreise, Anreise — ohne Bezug zu deinen '
                    + 'Angeboten, dafür mit Websuche. Für alles, was (noch) nicht im Portfolio steckt.',
                  ph:'z. B. Wann ist die beste Reisezeit für Sri Lanka und was muss ich zur Einreise wissen?'},
    };
    function aiaskShow(scope){
      const c = AIASK_SCOPES[scope] || AIASK_SCOPES.portfolio;
      $('#aiask-sub').textContent = c.sub;
      $('#aiask-q').placeholder = c.ph;
    }
    function openAiAsk(){
      $('#aiask-q').value='';
      aiaskShow('portfolio');
      $('#aiask-hint').textContent = 'Beide Knöpfe schicken dieselbe Frage — mit unterschiedlichem Kontext.';
      $('#aiask-bg').classList.add('show');
      $('#aiask-q').focus();
    }
    function closeAiAsk(){ $('#aiask-bg').classList.remove('show'); }
    $('#aiask-bg').addEventListener('click', e=>{ if(e.target.id==='aiask-bg') closeAiAsk(); });
    // Beim Tippen die Beschreibung nicht ändern — nur beim Überfahren der Knöpfe
    // zeigen, worauf der jeweilige zielt.
    $('#aiask-btn-general').addEventListener('mouseenter', ()=> aiaskShow('general'));
    $('#aiask-btn-portfolio').addEventListener('mouseenter', ()=> aiaskShow('portfolio'));
    async function submitAiAsk(scope){
      scope = AIASK_SCOPES[scope] ? scope : 'portfolio';
      const c = AIASK_SCOPES[scope];
      const q = $('#aiask-q').value.trim();
      if(!q){ toast('Bitte eine Frage eingeben'); return; }
      closeAiAsk();
      $('#ai-title').textContent = c.title;
      $('#ai-sub').textContent = q;
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      const attempt = async () => {
        await ensureAiProviderLoaded();
        const busy = aiProviderName('ask')+c.busy;
        $('#ai-body').innerHTML = progBar(busy);
        let resp, d;
        try {
          const r = await aiFetchPreviewable(api('/api/ai/ask'), {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({question:q, scope})}, busy);
          if(r.cancelled) return;
          resp = r.resp; d = r.d;
        } catch(e){ if(aiStale(aiGen)) return; _aiRetryFn = attempt; $('#ai-body').innerHTML = aiErrorBlock('Frage fehlgeschlagen.', true); return; }
        if(!resp.ok){
          const retryable = aiRetryable(d.error);
          const msg = d.error==='no_offers'
            ? 'Keine aktiven Angebote vorhanden — für eine allgemeine Reisefrage nimm „Reisefrage".'
            : aiErrorMsg(d.error);
          if(aiStale(aiGen)) return;
          _aiRetryFn = retryable ? attempt : null;
          $('#ai-body').innerHTML = aiErrorBlock(msg, retryable);
          return;
        }
        if(aiStale(aiGen)) return;
        renderAiResult('#ai-body', d);
      };
      attempt();
    }

    // ── KI-Reiseberater (geführter Fragebogen → 3 Zielvorschläge) ─────────────
    // Fragen, Reihenfolge und Sichtbarkeit stehen seit 0.89.12 nicht mehr hier,
    // sondern in /config/trippilot/questions.json (editierbar, überlebt Updates).
    // Dieselbe Datei liefert dem Backend die Feldnamen/Labels für den Prompt —
    // eine dort ergänzte Frage kommt also auch wirklich bei der KI an.
    let DAYTRIP = 'Tagesausflug in der Nähe';   // aus der JSON, bis dahin Fallback
    let ADV_STEPS = [];
    let advQuestionsSource = null, advQuestionsErrors = [], advQuestionsPath = '';
    const isDaytrip = state => (state.region||[]).includes(DAYTRIP);

    // `show_if` ist deklarativ (kein Code in der JSON) — hier die Auswertung.
    // Unbekannte Operatoren gelten als nicht erfüllt, damit eine vertippte
    // Bedingung die Frage versteckt statt den Wizard abstürzen zu lassen.
    function advCondMet(cond, state){
      if(!cond || typeof cond !== 'object') return true;
      if(Array.isArray(cond.all)) return cond.all.every(c => advCondMet(c, state));
      if(Array.isArray(cond.any)) return cond.any.some(c => advCondMet(c, state));
      if(cond.not) return !advCondMet(cond.not, state);
      const v = state[cond.key];
      const arr = Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]);
      if('contains' in cond) return arr.includes(cond.contains);
      if('contains_any' in cond) return (cond.contains_any||[]).some(x => arr.includes(x));
      if('equals' in cond) return v === cond.equals;
      if('in' in cond) return (cond.in||[]).includes(v);
      if('answered' in cond) return (arr.length > 0) === !!cond.answered;
      return false;
    }

    async function loadAdvQuestions(){
      if(ADV_STEPS.length) return true;
      let d;
      try { d = await fetch(api('/api/trippilot/questions')).then(r=>r.json()); }
      catch(e){ return false; }
      if(!d || !Array.isArray(d.steps) || !d.steps.length) return false;
      ADV_STEPS = d.steps;
      if(d.daytrip_value) DAYTRIP = d.daytrip_value;
      advQuestionsSource = d.source || null;
      advQuestionsErrors = d.errors || [];
      advQuestionsPath = d.path || '';
      return true;
    }
    let advIdx = 0, advState = {};
    async function openAdvisor(){
      advIdx = 0; advState = {};
      if(G.homeLoc) advState.home_location = G.homeLoc;
      $('#reiseb-bg').classList.add('show');
      $('#reiseb-sub').textContent = '';
      $('#reiseb-body').innerHTML = '<div class="cmp-load">Fragebogen wird geladen…</div>';
      $('#reiseb-back').style.visibility = 'hidden';
      $('#reiseb-next').disabled = true;
      if(!await loadAdvQuestions()){
        $('#reiseb-body').innerHTML = '<div class="hint" style="color:var(--amber)">'
          + '<svg class="i"><use href="#i-warn"/></svg> Der Fragebogen konnte nicht geladen werden. Bitte Seite neu laden.</div>';
        return;
      }
      $('#reiseb-next').disabled = false;
      advRender();
    }
    function closeAdvisor(){ $('#reiseb-bg').classList.remove('show'); }
    $('#reiseb-bg').addEventListener('click', e=>{ if(e.target.id==='reiseb-bg') closeAdvisor(); });
    function advVisibleSteps(){ return ADV_STEPS.filter(s => advCondMet(s.show_if, advState)); }
    // Eine fehlerhafte eigene questions.json versteckt das Add-on nicht im Log:
    // der Wizard läuft mit den mitgelieferten Fragen und sagt das auf Schritt 1.
    function advQuestionsWarning(){
      if(advIdx !== 0 || advQuestionsSource !== 'bundled' || !advQuestionsErrors.length) return '';
      return '<div class="hint" style="color:var(--amber);margin-bottom:10px"><svg class="i"><use href="#i-warn"/></svg> '
        + esc(advQuestionsPath || 'questions.json') + ' ist fehlerhaft — es gelten die '
        + 'mitgelieferten Fragen. ' + esc(advQuestionsErrors[0])
        + (advQuestionsErrors.length > 1
            ? ' (und ' + (advQuestionsErrors.length - 1) + ' weitere)' : '') + '</div>';
    }
    function advRender(){
      const steps = advVisibleSteps();
      const s = steps[advIdx];
      const multi = s.type === 'multi';
      $('#reiseb-sub').textContent = 'Schritt '+(advIdx+1)+' von '+steps.length
        + (multi ? ' · Mehrfachauswahl möglich' : '');
      if(s.type === 'text'){
        const val = advState[s.key] || '';
        $('#reiseb-body').innerHTML = advQuestionsWarning()
          + '<h3 style="margin:4px 0 12px">'+esc(s.title)+'</h3>'
          + `<textarea id="reiseb-text" class="reiseb-text" rows="4" oninput="advUpdateNextState()" `
          + `placeholder="${esc(s.placeholder||'Optional')}">${esc(val)}</textarea>`;
      } else {
        const sel = advState[s.key] != null ? advState[s.key] : (multi ? [] : null);
        $('#reiseb-body').innerHTML = advQuestionsWarning()
          + '<h3 style="margin:4px 0 12px">'+esc(s.title)+'</h3>'
          + '<div class="tag-row">' + (s.options||[]).map((o, oi) => {
              const active = multi ? sel.includes(o) : sel === o;
              return `<span class="tag-pill${active?' active':''}" onclick="advPick(${oi})">${esc(o)}</span>`;
            }).join('') + '</div>';
      }
      $('#reiseb-back').style.visibility = advIdx === 0 ? 'hidden' : 'visible';
      $('#reiseb-next').textContent = advIdx === steps.length - 1 ? 'Empfehlung holen' : 'Weiter';
      advUpdateNextState();
    }
    function advUpdateNextState(){
      const s = advVisibleSteps()[advIdx];
      const filled = s.type === 'text'
        ? !!($('#reiseb-text').value || '').trim()
        : !!advState[s.key];
      $('#reiseb-next').disabled = !!s.required && !filled;
    }
    function advPick(oi){
      const s = advVisibleSteps()[advIdx], o = (s.options||[])[oi];
      if(s.type === 'multi'){
        const arr = advState[s.key] || (advState[s.key] = []);
        const excl = s.exclusive || [];
        if(excl.includes(o)){
          // Exklusive Option (z. B. Tagesausflug/Kein Gewässer nötig): schließt
          // alle anderen Optionen der gleichen Frage aus, toggelt sich selbst
          const active = arr.includes(o);
          arr.length = 0;
          if(!active) arr.push(o);
        } else {
          // Normale Option gewählt: vorher gesetzte exklusive Optionen entfernen
          for(const e of excl){ const ei = arr.indexOf(e); if(ei >= 0) arr.splice(ei, 1); }
          const i = arr.indexOf(o);
          if(i >= 0) arr.splice(i, 1); else arr.push(o);
        }
        advRender();
      } else {
        advState[s.key] = o;
        advRender();
        setTimeout(advNext, 150);
      }
    }
    function advCaptureText(){
      const s = advVisibleSteps()[advIdx];
      if(s.type === 'text'){
        const v = ($('#reiseb-text').value || '').trim();
        if(v) advState[s.key] = v; else delete advState[s.key];
      }
    }
    function advBack(){ advCaptureText(); if(advIdx > 0){ advIdx--; advRender(); } }
    function advNext(){
      advCaptureText();
      const steps = advVisibleSteps();
      if(advIdx < steps.length - 1){ advIdx++; advRender(); }
      else submitAdvisor();
    }
    async function submitAdvisor(){
      closeAdvisor();
      $('#ai-title').textContent = 'TripPilot';
      $('#ai-sub').textContent = [(advState.region||[]).join(', '), advState.arrival_mode,
        (advState.interests||[]).join(', ')].filter(Boolean).join(' · ');
      $('#ai-foot').style.display = 'none';
      const aiGen = aiOpenPanel();
      const attempt = async () => {
        await ensureAiProviderLoaded();
        $('#ai-body').innerHTML = progBar(aiProviderName('advisor')+' sucht passende Ziele…');
        let resp, d;
        try {
          const r = await aiFetchPreviewable(api('/api/ai/travel-advisor'), {method:'POST',
            headers:{'Content-Type':'application/json'}, body: JSON.stringify(advState)}, aiProviderName('advisor')+' sucht passende Ziele…');
          if(r.cancelled) return;
          resp = r.resp; d = r.d;
        } catch(e){ if(aiStale(aiGen)) return; _aiRetryFn = attempt; $('#ai-body').innerHTML = aiErrorBlock('Anfrage fehlgeschlagen.', true); return; }
        if(!resp.ok){
          const retryable = aiRetryable(d.error);
          const msg = d.error==='invalid' ? 'Bitte mindestens eine Angabe auswählen.' : aiErrorMsg(d.error);
          if(aiStale(aiGen)) return;
          _aiRetryFn = retryable ? attempt : null;
          $('#ai-body').innerHTML = aiErrorBlock(msg, retryable);
          return;
        }
        if(aiStale(aiGen)) return;
        renderAiResult('#ai-body', d);
      };
      attempt();
    }


    // ── Fragebogen-Editor (Rechtsklick auf den TripPilot-Knopf) ───────────────
    // Bearbeitet dieselbe /config/trippilot/questions.json, die auch im
    // Dateimanager offensteht. Der Mehrwert gegenüber dem Texteditor: ein
    // Antwortwert steht nicht nur in `options`, sondern ggf. auch in `show_if`,
    // `exclusive`, `semantics` und `daytrip_value` — der Editor zieht beim
    // Umbenennen alle Nennungen mit. Genau das von Hand zu vergessen war der
    // Grund, warum der überarbeitete Fragebogen in 0.90.0 vier Kopplungen
    // stillgelegt hat.
    let tpDoc = null, tpBundled = null, tpSel = 0, tpPath = '';

    function openTpEdit(){ tpLoad(); return false; }   // false = kein Browser-Kontextmenü

    async function tpLoad(){
      $('#tpedit-bg').classList.add('show');
      $('#tpedit-msg').innerHTML = '';
      $('#tpedit-daytrip').innerHTML = '';
      $('#tpedit-sub').textContent = 'Wird geladen…';
      $('#tpedit-list').innerHTML = '';
      $('#tpedit-detail').innerHTML = '';
      let d;
      try { d = await fetch(api('/api/trippilot/editor')).then(r=>r.json()); }
      catch(e){ toast('Laden fehlgeschlagen'); closeTpEdit(); return; }
      tpDoc = d.data || {};
      tpBundled = d.bundled || {};
      tpPath = d.path || 'questions.json';
      tpSel = 0;
      if(!Array.isArray(tpDoc.steps)) tpDoc.steps = [];
      tpSemPush();
      tpRender(d.errors || []);
    }
    function closeTpEdit(){ $('#tpedit-bg').classList.remove('show'); }
    $('#tpedit-bg').addEventListener('click', e=>{ if(e.target.id==='tpedit-bg') closeTpEdit(); });

    // ── Umbenennen: alle Nennungen eines Wertes mitziehen ─────────────────────
    function tpCondWalk(cond, fn){
      if(!cond || typeof cond !== 'object') return;
      for(const combi of ['all','any']){
        if(Array.isArray(cond[combi])){ cond[combi].forEach(c => tpCondWalk(c, fn)); return; }
      }
      if(cond.not){ tpCondWalk(cond.not, fn); return; }
      fn(cond);
    }
    function tpValueExists(v){ return tpDoc.steps.some(s => (s.options||[]).includes(v)); }
    function tpDna(){ const d = (tpDoc.semantics||{}).dna; return (d && typeof d === 'object') ? d : {}; }

    function tpRenameValue(stepKey, oldVal, newVal){
      if(!oldVal || oldVal === newVal) return;
      const swap = a => (a||[]).map(v => v === oldVal ? newVal : v);
      const st = tpDoc.steps.find(s => s.key === stepKey);
      if(st){
        if(Array.isArray(st.options)) st.options = swap(st.options);
        if(Array.isArray(st.exclusive)) st.exclusive = swap(st.exclusive);
      }
      // show_if und semantics.dna nennen den Fragen-Key, hier ist die Zuordnung
      // eindeutig.
      for(const s of tpDoc.steps) tpCondWalk(s.show_if, c => {
        if(c.key !== stepKey) return;
        for(const op of ['contains','equals']) if(c[op] === oldVal) c[op] = newVal;
        for(const op of ['contains_any','in']) if(Array.isArray(c[op])) c[op] = swap(c[op]);
      });
      const dna = tpDna();
      for(const label of Object.keys(dna)){
        if(Array.isArray(dna[label][stepKey])) dna[label][stepKey] = swap(dna[label][stepKey]);
      }
      // package_tour/self_arrival und daytrip_value nennen keinen Fragen-Key.
      // Nur mitziehen, wenn der alte Wert danach nirgends mehr als Option
      // existiert — sonst könnte die Nennung die gleichnamige Option einer
      // anderen Frage meinen („Keine Präferenz" gibt es mehrfach).
      if(tpValueExists(oldVal)) return;
      for(const n of ['package_tour','self_arrival']){
        if(Array.isArray((tpDoc.semantics||{})[n])) tpDoc.semantics[n] = swap(tpDoc.semantics[n]);
      }
      if(tpDoc.daytrip_value === oldVal) tpDoc.daytrip_value = newVal;
    }

    function tpDropValue(stepKey, val){
      if(!val) return;
      const drop = a => (a||[]).filter(v => v !== val);
      const st = tpDoc.steps.find(s => s.key === stepKey);
      if(st){
        if(Array.isArray(st.options)) st.options = drop(st.options);
        if(Array.isArray(st.exclusive)){
          st.exclusive = drop(st.exclusive);
          if(!st.exclusive.length) delete st.exclusive;
        }
      }
      for(const s of tpDoc.steps) tpCondWalk(s.show_if, c => {
        if(c.key !== stepKey) return;
        for(const op of ['contains_any','in']) if(Array.isArray(c[op])) c[op] = drop(c[op]);
      });
      const dna = tpDna();
      for(const label of Object.keys(dna)){
        if(Array.isArray(dna[label][stepKey])){
          dna[label][stepKey] = drop(dna[label][stepKey]);
          if(!dna[label][stepKey].length) delete dna[label][stepKey];
        }
      }
      if(tpValueExists(val)) return;
      for(const n of ['package_tour','self_arrival']){
        if(Array.isArray((tpDoc.semantics||{})[n])) tpDoc.semantics[n] = drop(tpDoc.semantics[n]);
      }
      if(tpDoc.daytrip_value === val) delete tpDoc.daytrip_value;
    }

    function tpRenameKey(oldKey, newKey){
      if(!oldKey || oldKey === newKey) return;
      for(const s of tpDoc.steps) tpCondWalk(s.show_if, c => { if(c.key === oldKey) c.key = newKey; });
      const dna = tpDna();
      for(const label of Object.keys(dna)){
        if(!(oldKey in dna[label])) continue;
        // Neu aufbauen statt löschen+anhängen: sonst rutscht der Eintrag beim
        // Speichern ans Ende und die Datei zeigt einen Diff, den niemand wollte.
        const rebuilt = {};
        for(const k of Object.keys(dna[label])) rebuilt[k === oldKey ? newKey : k] = dna[label][k];
        dna[label] = rebuilt;
      }
    }
    function tpKeyRefs(key){
      const hits = [];
      for(const s of tpDoc.steps){
        if(s.key === key) continue;
        let used = false;
        tpCondWalk(s.show_if, c => { if(c.key === key) used = true; });
        if(used) hits.push('„' + (s.title || s.key) + '"');
      }
      const dna = tpDna();
      for(const label of Object.keys(dna)) if(key in dna[label]) hits.push('semantics.dna.' + label);
      return hits;
    }

    // Der semantics-Block wird als Text bearbeitet, Umbenennungen ändern ihn
    // aber im Dokument. Vor jeder Umbenennung den Textstand übernehmen und
    // danach zurückschreiben — sonst gewänne mal die eine, mal die andere Seite.
    function tpSemPull(){
      const raw = ($('#tpedit-sem').value || '').trim();
      if(!raw){ delete tpDoc.semantics; return true; }
      try {
        const sem = JSON.parse(raw);
        if(sem && typeof sem === 'object' && !Array.isArray(sem)){ tpDoc.semantics = sem; return true; }
      } catch(e){ /* unten als Fehler gemeldet */ }
      return false;   // kaputtes JSON unangetastet lassen, statt es zu verwerfen
    }
    function tpSemPush(){
      $('#tpedit-sem').value = tpDoc.semantics ? JSON.stringify(tpDoc.semantics, null, 2) : '';
    }

    // ── Anzeige ───────────────────────────────────────────────────────────────
    function tpErrBox(errors){
      if(!errors || !errors.length) return '';
      return '<div class="tpe-err"><b>' + errors.length + (errors.length === 1 ? ' Problem' : ' Probleme')
        + ':</b><ul>' + errors.slice(0, 12).map(e => '<li>' + esc(e) + '</li>').join('')
        + (errors.length > 12 ? '<li>… und ' + (errors.length - 12) + ' weitere</li>' : '')
        + '</ul></div>';
    }
    function tpRender(errors){
      const steps = tpDoc.steps;
      if(tpSel >= steps.length) tpSel = Math.max(0, steps.length - 1);
      $('#tpedit-sub').textContent = steps.length + (steps.length === 1 ? ' Frage · ' : ' Fragen · ') + tpPath;
      if(errors !== undefined) $('#tpedit-msg').innerHTML = tpErrBox(errors);
      $('#tpedit-list').innerHTML = steps.map((s, i) =>
        `<div class="tpe-item${i === tpSel ? ' active' : ''}" onclick="tpSelect(${i})" title="${esc(s.key||'')}">`
        + `<span class="tpe-num">${i + 1}</span>`
        + `<span class="tpe-txt">${esc(s.title || s.key || '(ohne Titel)')}</span></div>`).join('')
        || '<div class="tpe-item">Noch keine Frage</div>';
      tpRenderDaytrip();
      tpRenderDetail();
    }
    function tpRenderDaytrip(){
      const all = [];
      for(const s of tpDoc.steps) for(const o of (s.options||[])) if(!all.includes(o)) all.push(o);
      $('#tpedit-daytrip').innerHTML =
        '<span class="hint">Tagesausflug-Modus (eigener KI-Prompt, keine Reise-DNA) auslösen mit:</span>'
        + '<select onchange="tpDocField(\'daytrip_value\', this.value)" '
        + 'style="background:var(--surf);border:1px solid var(--border);color:var(--text);'
        + 'border-radius:var(--r-ui);padding:4px 6px;font:inherit;font-size:.78rem;max-width:60%">'
        + '<option value="">— keiner —</option>'
        + all.map(o => `<option value="${esc(o)}"${tpDoc.daytrip_value === o ? ' selected' : ''}>${esc(o)}</option>`).join('')
        + '</select>';
    }
    function tpSelect(i){ tpSel = i; tpRender(); }
    function tpRenderDetail(){
      const s = tpDoc.steps[tpSel], box = $('#tpedit-detail');
      if(!s){ box.innerHTML = '<div class="hint">Keine Frage ausgewählt.</div>'; return; }
      let h = '<div class="tpe-row" style="justify-content:space-between">'
        + '<span class="tpe-row"><button class="tpe-mini" onclick="tpMoveStep(-1)" title="Frage nach oben">▲</button>'
        + '<button class="tpe-mini" onclick="tpMoveStep(1)" title="Frage nach unten">▼</button></span>'
        + '<button class="tpe-mini danger" onclick="tpDelStep()">Frage löschen</button></div>'
        + '<label>Frage, wie sie im Fragebogen steht</label>'
        + `<input type="text" value="${esc(s.title||'')}" oninput="tpField('title', this.value)" onchange="tpRender()">`
        + '<label>Bezeichnung dieser Angabe im KI-Prompt</label>'
        + `<input type="text" value="${esc(s.label||'')}" oninput="tpField('label', this.value)">`
        + '<div class="tpe-row" style="align-items:flex-end;gap:8px">'
        + '<span style="flex:1"><label>Feldname (<code>key</code>)</label>'
        + `<input type="text" value="${esc(s.key||'')}" onchange="tpKeyChange(this.value)"></span>`
        + '<span style="flex:1"><label>Typ</label><select onchange="tpTypeChange(this.value)">'
        + [['multi','Mehrfachauswahl'],['single','Eine Antwort'],['text','Freitext']]
            .map(([v, t]) => `<option value="${v}"${s.type === v ? ' selected' : ''}>${t}</option>`).join('')
        + '</select></span></div>'
        + '<label style="display:flex;align-items:center;gap:6px;margin-top:10px;color:var(--text);font-size:.78rem">'
        + `<input type="checkbox"${s.required ? ' checked' : ''} style="width:auto" `
        + 'onchange="tpField(\'required\', this.checked)"> Pflichtfrage (ohne Antwort geht es nicht weiter)</label>';
      if(s.type === 'text'){
        h += '<label>Hinweistext im Eingabefeld</label>'
          + `<input type="text" value="${esc(s.placeholder||'')}" oninput="tpField('placeholder', this.value)">`;
      } else {
        h += '<label>Antwortmöglichkeiten</label>'
          + (s.options||[]).map((o, oi) => '<div class="tpe-opt">'
              + `<input type="text" value="${esc(o)}" onchange="tpOptRename(${oi}, this.value)">`
              + (s.type === 'multi'
                  ? '<label style="margin:0;white-space:nowrap" title="Wählt beim Anklicken alle anderen Optionen dieser Frage ab">'
                    + `<input type="checkbox"${(s.exclusive||[]).includes(o) ? ' checked' : ''} `
                    + `style="width:auto" onchange="tpOptExcl(${oi}, this.checked)"> exkl.</label>`
                  : '')
              + `<button class="tpe-mini" onclick="tpOptMove(${oi}, -1)" title="Nach oben">▲</button>`
              + `<button class="tpe-mini" onclick="tpOptMove(${oi}, 1)" title="Nach unten">▼</button>`
              + `<button class="tpe-mini danger" onclick="tpOptDel(${oi})" title="Option löschen">✕</button>`
              + '</div>').join('')
          + '<button class="tpe-mini" onclick="tpOptAdd()">+ Option</button>'
          + '<div class="hint" style="margin-top:6px">Ein geänderter Text wird überall mitgezogen, wo dieser Wert sonst noch genannt wird.</div>';
      }
      h += '<label>Wann wird die Frage gestellt? (<code>show_if</code>, leer = immer)</label>'
        + '<textarea rows="5" spellcheck="false" onchange="tpShowIf(this.value)">'
        + esc(s.show_if ? JSON.stringify(s.show_if, null, 2) : '') + '</textarea>'
        + '<div class="hint" id="tpe-cond-msg"></div>';
      box.innerHTML = h;
    }

    // ── Änderungen ────────────────────────────────────────────────────────────
    function tpField(f, v){
      const s = tpDoc.steps[tpSel];
      if(!s) return;
      if(v === '' || v === false || v == null) delete s[f]; else s[f] = v;
    }
    function tpDocField(f, v){ if(v === '') delete tpDoc[f]; else tpDoc[f] = v; }
    function tpKeyChange(val){
      const s = tpDoc.steps[tpSel], nk = (val||'').trim();
      if(!s || !nk || nk === s.key){ tpRenderDetail(); return; }
      if(!tpSemPull()){ tpSemErr(); return; }
      tpRenameKey(s.key, nk);
      s.key = nk;
      tpSemPush();
      tpRender();
    }
    function tpTypeChange(t){
      const s = tpDoc.steps[tpSel];
      if(!s) return;
      s.type = t;
      // Die Validierung verbietet options/exclusive bei Freitext und verlangt
      // options bei Auswahl — beim Umschalten also gleich mit aufräumen.
      if(t === 'text'){ delete s.options; delete s.exclusive; }
      else {
        delete s.placeholder;
        if(!Array.isArray(s.options) || !s.options.length) s.options = ['Option 1'];
        if(t === 'single') delete s.exclusive;
      }
      tpRender();
    }
    function tpMoveStep(dir){
      const i = tpSel, j = i + dir;
      if(j < 0 || j >= tpDoc.steps.length) return;
      [tpDoc.steps[i], tpDoc.steps[j]] = [tpDoc.steps[j], tpDoc.steps[i]];
      tpSel = j;
      tpRender();
    }
    function tpAddStep(){
      let n = 1, key;
      do { key = 'frage_' + n++; } while(tpDoc.steps.some(s => s.key === key));
      tpDoc.steps.push({key, title:'Neue Frage', label:'Neue Angabe', type:'single', options:['Option 1']});
      tpSel = tpDoc.steps.length - 1;
      tpRender();
    }
    function tpDelStep(){
      const s = tpDoc.steps[tpSel];
      if(!s) return;
      const refs = tpKeyRefs(s.key);
      const warn = refs.length
        ? '\n\nAchtung: Auf den Feldnamen „' + s.key + '" verweisen noch ' + refs.join(', ')
          + '. Das muss vor dem Speichern weg.' : '';
      if(!confirm('Frage „' + (s.title || s.key) + '" löschen?' + warn)) return;
      tpDoc.steps.splice(tpSel, 1);
      tpRender();
    }
    function tpOptRename(oi, val){
      const s = tpDoc.steps[tpSel];
      if(!s) return;
      const old = (s.options||[])[oi], nv = (val||'').trim();
      if(old === undefined || !nv || nv === old){ tpRenderDetail(); return; }
      if(!tpSemPull()){ tpSemErr(); return; }
      tpRenameValue(s.key, old, nv);
      tpSemPush();
      tpRender();
    }
    function tpOptAdd(){
      const s = tpDoc.steps[tpSel];
      if(!s) return;
      (s.options = s.options || []).push('Neue Option');
      tpRenderDetail();
    }
    function tpOptDel(oi){
      const s = tpDoc.steps[tpSel];
      if(!s || !Array.isArray(s.options)) return;
      const val = s.options[oi];
      if(!tpSemPull()){ tpSemErr(); return; }
      tpDropValue(s.key, val);
      tpSemPush();
      tpRender();
    }
    function tpOptMove(oi, dir){
      const s = tpDoc.steps[tpSel], opts = s && s.options;
      if(!opts) return;
      const j = oi + dir;
      if(j < 0 || j >= opts.length) return;
      [opts[oi], opts[j]] = [opts[j], opts[oi]];
      tpRenderDetail();
    }
    function tpOptExcl(oi, on){
      const s = tpDoc.steps[tpSel];
      if(!s) return;
      const o = (s.options||[])[oi], arr = s.exclusive = s.exclusive || [];
      const i = arr.indexOf(o);
      if(on && i < 0) arr.push(o);
      if(!on && i >= 0) arr.splice(i, 1);
      if(!arr.length) delete s.exclusive;
    }
    function tpShowIf(txt){
      const s = tpDoc.steps[tpSel];
      if(!s) return;
      const t = (txt||'').trim(), msg = $('#tpe-cond-msg');
      if(!t){ delete s.show_if; msg.textContent = 'Die Frage wird jetzt immer gestellt.'; return; }
      let obj;
      try { obj = JSON.parse(t); }
      catch(e){
        msg.innerHTML = '<span style="color:var(--red)">Kein gültiges JSON — die bisherige Bedingung bleibt stehen.</span>';
        return;
      }
      if(!obj || typeof obj !== 'object' || Array.isArray(obj)){
        msg.innerHTML = '<span style="color:var(--red)">Die Bedingung muss ein JSON-Objekt sein.</span>';
        return;
      }
      s.show_if = obj;
      msg.textContent = 'Übernommen.';
    }
    function tpSemErr(){
      $('#tpedit-msg').innerHTML = tpErrBox(['Bedeutungen (semantics): kein gültiges JSON — '
        + 'erst dort reparieren, sonst ginge der Block beim Umbenennen verloren.']);
    }

    function tpLoadBundled(){
      if(!confirm('Die Fragen im Editor durch den Auslieferungsstand des Add-ons ersetzen?\n\n'
        + 'Gespeichert wird erst mit „Speichern" — bis dahin bleibt die Datei unverändert.')) return;
      tpDoc = JSON.parse(JSON.stringify(tpBundled || {}));
      if(!Array.isArray(tpDoc.steps)) tpDoc.steps = [];
      tpSel = 0;
      tpSemPush();
      tpRender([]);
    }
    async function tpSave(){
      if(!tpSemPull()){ tpSemErr(); return; }
      $('#tpedit-save').disabled = true;
      let resp, d;
      try {
        resp = await fetch(api('/api/trippilot/editor'), {method:'POST',
          headers:{'Content-Type':'application/json'}, body: JSON.stringify({data: tpDoc})});
        d = await resp.json();
      } catch(e){ $('#tpedit-save').disabled = false; toast('Speichern fehlgeschlagen'); return; }
      $('#tpedit-save').disabled = false;
      if(!resp.ok || (d.errors||[]).length){
        // Serverseitig validiert: eine über den Editor erzeugte Datei kann den
        // Wizard nie auf die Auslieferungsversion zurückwerfen.
        $('#tpedit-msg').innerHTML = tpErrBox((d.errors||[]).length ? d.errors : ['Speichern fehlgeschlagen']);
        return;
      }
      ADV_STEPS = [];   // Wizard lädt den Fragebogen beim nächsten Öffnen neu
      toast('Fragebogen gespeichert');
      closeTpEdit();
    }

    // ── Preiskalender (Monats-Grid, gespeichert) ──────────────────────────────
    let calTimer = null, calId = null, calData = null, calMonth = null;
    // Ansicht des Kalenderrasters: Preis (Heatmap), Trend (Bewegung seit dem letzten
    // Abruf) oder Vorjahr (Vergleich mit dem Termin 52 Wochen frueher).
    let calView = 'preis';
    let calMovesOpen = false;   // "Größte Bewegungen"-Liste: default eingeklappt, Zustand überlebt Monatswechsel
    let calMonths = null, calMonthsOpen = false;   // Monatsübersicht (Preisniveau + Trend je Reisemonat)
    // Reihum: Preis → Trend → Vorjahr → Preis. Der Vorjahr-Schritt faellt aus, wenn
    // es fuer dieses Angebot noch keine Vorjahresdaten gibt — ein Modus, der nur
    // graue Zellen zeigt, ist kein Modus.
    function calViewCycle(){
      const hatVorjahr = calData && calData.last_year && Object.keys(calData.last_year).length;
      const modi = hatVorjahr ? ['preis','trend','vorjahr'] : ['preis','trend'];
      calView = modi[(modi.indexOf(calView) + 1) % modi.length];
      drawCalMonth();
    }
    function calViewLabel(){
      const naechst = {preis:'trend', trend:'vorjahr', vorjahr:'preis'};
      const hatVorjahr = calData && calData.last_year && Object.keys(calData.last_year).length;
      let z = naechst[calView] || 'preis';
      if(z === 'vorjahr' && !hatVorjahr) z = 'preis';
      if(z === 'trend')   return '<svg class="i"><use href="#i-trend"/></svg> Trend';
      if(z === 'vorjahr') return '<svg class="i"><use href="#i-calendar"/></svg> Vorjahr';
      return '<svg class="i"><use href="#i-euro"/></svg> Preis';
    }
    async function openCalDayChart(iso){
      const box = $('#cal-day-chart');
      box.classList.add('show');
      box.innerHTML = `<div class="cmp-load">Lade Preisverlauf für ${fmtD(iso)}…</div>`;
      let d;
      try { d = await fetch(api('/api/calendar/'+calId+'/day/'+iso)).then(r=>r.json()); }
      catch(e){ box.innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Preisverlauf konnte nicht geladen werden.</div>'; return; }
      const pts = (d.points||[]).map(p=>({ts:p.ts, price:p.price}));
      // Vorjahreszeile: der Chart zeigt den Verlauf DIESES Termins — was der
      // gleiche Termin 52 Wochen frueher zuletzt kostete, ist der Bezugspunkt dazu.
      const ly = (calData && calData.last_year || {})[iso];
      const nowP = (calData && (calData.days||[]).find(x=>x.date===iso) || {}).price;
      let lyLine = '';
      if(ly){
        const diff = (nowP!=null) ? nowP - ly.price : null;
        const pct = (diff!=null && ly.price) ? diff / ly.price * 100 : null;
        lyLine = `<div class="hint" style="margin-bottom:6px">Vorjahr (${fmtD(ly.date)}): <b>${eur(ly.price)}</b>`
          + (diff!=null ? ` · heute ${diff>0?'+':'−'}${eur(Math.abs(diff))}`
             + (pct!=null ? ` (${pct>0?'+':'−'}${Math.abs(pct).toLocaleString('de-DE',{maximumFractionDigits:1})} %)` : '') : '')
          + '</div>';
      }
      box.innerHTML = `<div class="cal-day-hd"><b>Preisverlauf: ${fmtD(iso)}</b>
          <button class="btn sec" onclick="closeCalDayChart()">✕</button></div>
        ${lyLine}
        <canvas id="cal-day-canvas" style="width:100%;height:120px;display:block"></canvas>`;
      if(pts.length<2){
        $('#cal-day-canvas').outerHTML = '<div class="hint">Noch keine Preisänderung für dieses Datum aufgezeichnet.</div>';
      } else {
        drawChart($('#cal-day-canvas'), pts, true, {});
      }
    }
    function closeCalDayChart(){ $('#cal-day-chart').classList.remove('show'); $('#cal-day-chart').innerHTML=''; }
    function calSpinner(){ $('#cal-body').innerHTML = progBar('Preiskalender wird geladen…'); }
    function startCalPolling(){ clearInterval(calTimer); calPoll(); calTimer = setInterval(whenVisible(calPoll), 2000); }

    async function openCalendar(id){
      calId = id; calMonth = null; calData = null; calMovesOpen = false; calMonths = null;
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      $('#cal-sub').textContent = o.label || o.hotel || ('TUI-Angebot #'+id);
      updateCalNotifyBell();
      $('#cal-body').innerHTML = '<div class="cmp-load">Lade…</div>';
      $('#cal-bg').classList.add('show');
      clearInterval(calTimer); calTimer=null;
      let job;
      try { job = await fetch(api('/api/calendar/'+id)).then(r=>r.json()); } catch(e){ job={status:'idle'}; }
      if(job.status==='running'){ calSpinner(); startCalPolling(); }
      else if(job.status==='done' && job.days && job.days.length){ renderCalendar(job); }  // gespeichert → anzeigen
      else { refreshCalendar(); }                                                          // noch nie abgefragt → einmal starten
      loadCalMonths(id);
    }
    // Monatsuebersicht (Preisniveau + Bewegung je Reisemonat). Bewusst ein eigener,
    // nachgelagerter Request: der Kalender selbst soll nicht darauf warten, und beim
    // Monatswechsel wird nur neu gezeichnet, nicht neu geladen.
    async function loadCalMonths(id){
      try { const d = await fetch(api('/api/calendar/'+id+'/months')).then(r=>r.json());
            if(calId===id){ calMonths = d; if(calData) drawCalMonth(); } }
      catch(e){}
    }
    async function refreshCalendar(){
      if(calId==null) return;
      calSpinner();
      try { await fetch(api('/api/calendar/'+calId), {method:'POST'}); } catch(e){}
      startCalPolling();
    }
    function closeCalendar(){ clearInterval(calTimer); calTimer=null; calId=null; $('#cal-bg').classList.remove('show'); }
    $('#cal-bg').addEventListener('click', e=>{ if(e.target.id==='cal-bg') closeCalendar(); });
    function calGo(m){ if(!m) return; calMonth=m; drawCalMonth(); }
    // Zu einem Datum springen: Monat wechseln, die Zelle kurz hervorheben und den
    // Tagesverlauf öffnen. Die Hervorhebung ist nötig, weil ein Monatsraster ohne
    // sie nicht verrät, welcher der 30 Tage gemeint war.
    function calJump(iso){
      if(!iso) return;
      calGo(iso.slice(0,7));
      openCalDayChart(iso);
      const cell = document.querySelector(`#cal-body [data-iso="${iso}"]`);
      if(cell){
        cell.classList.add('cal-flash');
        cell.scrollIntoView({block:'nearest'});
        setTimeout(()=>cell.classList.remove('cal-flash'), 2200);
      }
    }

    // — Zimmerauswahl —
    let roomId = null;
    // Gesetzt von trackResult() für neu angelegte (start:false) Angebote — nur dann
    // startet closeRooms() beim Schließen ohne Auswahl die erste Prüfung nachträglich.
    let pendingStartId = null;
    async function openRooms(id){
      roomId = id;
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      $('#room-sub').textContent = o.label || o.hotel || ('TUI-Angebot #'+id);
      $('#room-body').innerHTML = progBar('Zimmer werden geladen…');
      $('#room-bg').classList.add('show');
      let d;
      try { d = await fetch(api('/api/rooms/'+id)).then(r=>r.json()); }
      catch(e){ $('#room-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> Zimmer konnten nicht geladen werden.</div>'; return; }
      $('#room-transfer').checked = d.transfer_included!==false;
      renderRooms(d);
    }
    async function toggleTransferIncluded(){
      if(roomId==null) return;
      const included = $('#room-transfer').checked;
      $('#room-body').innerHTML = progBar('Wird übernommen…');
      let ok=false;
      try {
        const r = await fetch(api('/api/offers/'+roomId), {method:'PATCH', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({transfer_included: included})});
        ok = r.ok;
        if(!ok){ const d=await r.json().catch(()=>({})); toast(d.note || 'Speichern fehlgeschlagen'); }
      } catch(e){ toast('Speichern fehlgeschlagen'); }
      if(!ok){ $('#room-transfer').checked = !included; openRooms(roomId); return; }
      toast('Übernommen — Preis wird geprüft…');
      lastSig=null;
      openRooms(roomId);
    }
    function renderRooms(d){
      if(!d || !d.ok || !(d.rooms&&d.rooms.length)){
        $('#room-body').innerHTML = '<div class="cmp-load">'+esc((d&&d.note)||'Keine Zimmer gefunden.')+'</div>'; return;
      }
      const cheapest = d.rooms[0].price, cur = d.current||'', auto = !cur;
      let html = `<div class="room-row auto ${auto?'active':''}">
          <div class="room-info"><div class="room-name">Günstigstes automatisch${auto?' <span class="room-badge">getrackt</span>':''}</div>
            <div class="hint">immer das jeweils günstigste Zimmer verfolgen</div></div>
          <div class="room-actions"><button class="btn ${auto?'sec':''}" ${auto?'disabled':''} onclick="pickRoom('', '')">${auto?'aktiv':'wählen'}</button></div>
        </div>`;
      html += d.rooms.map(r=>{
        const diff = r.price-cheapest, active = (r.code===cur);
        return `<div class="room-row ${active?'active':''}">
          <div class="room-info">
            <div class="room-name">${esc(r.name)} <span class="room-code">${esc(r.code)}</span>${active?' <span class="room-badge">getrackt</span>':''}</div>
            <div class="hint">${esc(r.board||'')}${diff>0?(' · +'+eur(diff)+' ggü. günstigstem'):' · günstigstes'}</div>
          </div>
          <div class="room-actions">
            <div class="room-price">${eur(r.price)} <span class="pp">p.P.</span></div>
            <a class="btn sec" href="${esc(r.url)}" target="_blank" rel="noopener" title="Details & Fotos auf tui.com">Details ↗</a>
            <button class="btn ${active?'sec':''}" ${active?'disabled':''} onclick="pickRoom('${jsArg(r.code)}', '${jsArg(r.name)}')">${active?'aktiv':'tracken'}</button>
          </div>
        </div>`;
      }).join('');
      html += '<div class="hint" style="margin-top:10px">Wechselst du das Zimmer, verfolgt TUIWatch ab sofort dessen Preis; der bisherige Verlauf bleibt erhalten.</div>';
      $('#room-body').innerHTML = html;
    }
    async function pickRoom(code, label){
      if(roomId==null) return;
      $('#room-body').innerHTML = progBar('Wird übernommen…');
      try {
        const r = await fetch(api('/api/rooms/'+roomId), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({code, label:label||''})});
        if(r.status===409){ toast('Dieses Zimmer wird bereits als eigenes Angebot verfolgt'); openRooms(roomId); return; }
        if(!r.ok){ toast('Fehler bei der Zimmerauswahl'); openRooms(roomId); return; }
      } catch(e){ toast('Fehler bei der Zimmerauswahl'); return; }
      toast(code?'Zimmer gewählt – wird geprüft…':'Günstigstes Zimmer – wird geprüft…');
      pendingStartId = null;   // Prüfung läuft bereits über POST /api/rooms/<id> — closeRooms soll nicht nochmal starten
      closeRooms(); lastSig=null; loadOffers();
    }
    // Flugvariante fixieren (leerer key = wieder günstigster Flug). Ändert die
    // getrackte URL nicht — der Scraper wählt beim nächsten Abruf per Schlüssel.
    async function pinFlight(id, key){
      try {
        const r = await fetch(api('/api/flights/'+id), {method:'POST',
          headers:{'Content-Type':'application/json'}, body: JSON.stringify({key: key||''})});
        if(!r.ok){ toast('Flugauswahl fehlgeschlagen'); return; }
      } catch(e){ toast('Flugauswahl fehlgeschlagen'); return; }
      toast(key?'Flug fixiert – wird geprüft…':'Günstigster Flug – wird geprüft…');
      lastSig=null; loadOffers();
    }
    function closeRooms(){
      // Zimmerauswahl für ein neu angelegtes (start:false) Angebot wurde OHNE
      // explizite Wahl geschlossen (X/Klick daneben) — Prüfung jetzt mit dem
      // ursprünglichen Zimmer aus der Suche nachträglich starten.
      if(pendingStartId!=null && pendingStartId===roomId){
        const id = pendingStartId;
        fetch(api('/api/offers/'+id+'/start'), {method:'POST'}).catch(()=>{});
        toast('Wird geprüft…');
        loadOffers();
      }
      pendingStartId = null; roomId=null; $('#room-bg').classList.remove('show');
    }
    $('#room-bg').addEventListener('click', e=>{ if(e.target.id==='room-bg') closeRooms(); });

    async function calPoll(){
      if(calId==null) return;
      let job;
      try { job = await fetch(api('/api/calendar/'+calId)).then(r=>r.json()); } catch(e){ return; }
      if(job.status==='running') return;
      clearInterval(calTimer); calTimer=null;
      renderCalendar(job);
    }

    function fmtD(iso){ const m=/(\d{4})-(\d{2})-(\d{2})/.exec(iso||''); return m?`${m[3]}.${m[2]}.${m[1]}`:iso; }
    function addDays(iso, n){ const m=/(\d{4})-(\d{2})-(\d{2})/.exec(iso||''); if(!m) return iso; const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3])); d.setUTCDate(d.getUTCDate()+(n||0)); return d.toISOString().slice(0,10); }
    // Fliegt das Angebot über Nacht hin? Dann liegt der Abflug vor dem Anreisetag.
    function overnightOut(offer){
      const v = (offer.flight_options||[]).find(x=>x.selected) || {};
      const m = /(\d{2})\.(\d{2})\.(\d{4})/.exec(v.out||'');
      return !!m && `${m[3]}-${m[2]}-${m[1]}` < (v.arrival_date||'').slice(0,10);
    }
    // Der Kalender nennt den Anreisetag im Hotel, TUI sucht ab dem Abflugtag: bei
    // Nachtflügen muss startDate einen Tag früher liegen. endDate = Anreise + Nächte.
    // shortcut: richtet sich nach dem verfolgten Flug; mischt ein Ziel Tag- und Nachtflüge,
    // kann der Vortag mit ins Fenster rutschen — dann nach arrivalDate filtern.
    function dayUrl(offer, iso, nights){ const base=offer.url||''; try{ const u=new URL(base); u.searchParams.set('startDate',overnightOut(offer)?addDays(iso,-1):iso); u.searchParams.set('endDate', nights>0?addDays(iso,nights):iso); return u.toString(); }catch(e){ return base; } }
    async function saveCalDay(ev, iso){
      ev.preventDefault();
      const offer = (curOffers||[]).find(x=>x.id===calId) || {};
      const base = offer.url || '';
      if(!base) return false;
      const nights = (calData && calData.duration) || 0;
      const name = (offer.hotel || offer.label || 'TUI-Angebot') + ' · ' + fmtD(iso);
      if(!confirm('Diesen Termin als neues Angebot tracken?\n\n'+name)) return false;
      const r = await fetch(api('/api/offers'), {method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({url: dayUrl(offer, iso, nights), label: name, tags: offer.tags||[]})});
      if(r.status===409){ toast('Dieser Termin wird bereits verfolgt'); return false; }
      if(r.status===400){ toast('Keine gültige tui.com-URL'); return false; }
      if(!r.ok){ toast('Fehler beim Hinzufügen'); return false; }
      toast('Termin als neues Angebot gespeichert – wird geprüft…');
      loadOffers();
      return false;
    }
    function calFooter(job){
      const when = job.ts ? ('Abgefragt: '+new Date(job.ts*1000).toLocaleString('de-DE')) : '';
      const err = job.error ? '<div class="hint" style="color:var(--amber);margin-top:6px"><svg class="i"><use href="#i-warn"/></svg> Letzte Aktualisierung fehlgeschlagen.</div>' : '';
      // Archivierte Angebote werden preislich nicht mehr geprüft, der Kalender läuft
      // aber weiter — das muss dastehen, sonst wirkt ein aktueller Zeitstempel bei
      // einer abgelaufenen Reise wie ein Fehler.
      const arch = (job.archived && !job.paused)
        ? `<div class="hint" style="margin-top:6px"><svg class="i"><use href="#i-archive"/></svg> Archiviert — der Preis wird nicht mehr abgefragt, `
          + `der Kalender aber alle ${job.archived_days||3} Tage weiter. So wächst der `
          + `Langzeitverlauf dieses Hotels, auch wenn die Reise vorbei ist.</div>` : '';
      const paused = job.paused
        ? `<div class="hint" style="color:var(--amber);margin-top:6px"><svg class="i"><use href="#i-pause"/></svg> Kalender pausiert — `
          + `${job.fails||0} Abrufe in Folge fehlgeschlagen (Grenze ${job.max_fails||5}). `
          + `Vermutlich ist das Hotel nicht mehr im TUI-Inventar. `
          + `<button class="btn sec" style="margin-left:6px" onclick="resumeCalendar()">Wieder aktivieren</button></div>` : '';
      const aiBtn = (job.days && job.days.length)
        ? '<button class="btn sec ai-feature" onclick="openCalendarOutlook()" title="KI fasst die Kalenderpreise zusammen und empfiehlt günstige/teure Monate"><svg class="i"><use href="#i-ai"/></svg> KI-Analyse</button>' : '';
      return `<div class="cmp-foot"><span class="hint" style="flex:1;min-width:180px">${esc(when)}</span>
        ${aiBtn}<button class="btn sec" onclick="refreshCalendar()">Neu abfragen</button></div>${err}${paused}${arch}`;
    }
    async function resumeCalendar(){
      if(calId==null) return;
      try { await fetch(api('/api/calendar/'+calId+'/resume'), {method:'POST'}); }
      catch(e){ toast('Reaktivieren fehlgeschlagen'); return; }
      toast('Kalender wieder aktiv — wird jetzt abgefragt');
      refreshCalendar();
      loadOffers();
    }

    // Abgereiste Reisetage (expired_days) kommen aus der Historie, nicht aus dem
    // Snapshot: TUI liefert ab heute, ein vergangener Termin fällt beim nächsten
    // Abruf aus job.days heraus. Sie werden nur ins Raster gemischt — nie in
    // Heatmap-Spanne, günstigster/teuerster Termin oder die tui.com-Links, denn
    // buchbar sind sie nicht mehr (siehe _expired_days() in price_calendar.py).
    function calPastMap(job){
      const m = {};
      (job && job.expired_days || []).forEach(d=>{ if(d && d.price!=null) m[d.date]=d.price; });
      return m;
    }

    // Alle Monate mit Daten — buchbar UND abgereist. Heisst bewusst nicht
    // calMonths: so heisst schon die Monatsuebersicht-Antwort (let calMonths), und
    // ein zweiter gleicher Name im globalen Scope ueberschreibt den ersten still.
    // Eine Funktion fuer beide
    // Blaetterwege: das Tastatur-Handling baute die Liste frueher selbst aus
    // calData.days und kam deshalb nur bis zum aktuellen Monat zurueck, waehrend
    // die Pfeil-Schaltflaechen schon weiter blaetterten.
    function calMonthList(job){
      if(!job) return [];
      return [...new Set([...(job.days||[]).map(d=>d.date.slice(0,7)),
                          ...Object.keys(calPastMap(job)).map(d=>d.slice(0,7))])].sort();
    }

    function renderCalendar(job){
      calData = job;
      if(!(job.days && job.days.length) && !Object.keys(calPastMap(job)).length){
        const msg = job.error || job.note || 'Preiskalender nicht verfügbar';
        $('#cal-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)"><svg class="i"><use href="#i-warn"/></svg> '+esc(msg)+'</div>' + calFooter(job);
        return;
      }
      if(!calMonth){
        // Standard: der Monat des Reisebeginns (window_start) — sofern dafür Daten da sind;
        // sonst günstigster-im-Zeitraum / günstigster / erster Tag. Ist die Reise
        // vorbei und es gibt nur noch Historie, der letzte abgereiste Termin.
        const days = job.days || [];
        const past = Object.keys(calPastMap(job)).sort();
        const wm = (job.window_start||'').slice(0,7);
        const has = days.some(d=>d.date.slice(0,7)===wm) || past.some(d=>d.slice(0,7)===wm);
        const fallback = job.tracked_date || job.cheapest_date
          || (days.length ? days[0].date : past[past.length-1]);
        calMonth = (wm && has) ? wm : (fallback||'').slice(0,7);
      }
      drawCalMonth();
    }

    // Monatsübersicht: Preisniveau je Reisemonat (Momentaufnahme aus dem Snapshot)
    // neben dessen Bewegung über die Zeit (verkettet aus calendar_month_moves).
    // Zwei verschiedene Quellen, deshalb bewusst zwei getrennte Spaltengruppen.
    //
    // Eigene Badges statt marketTrendBadge/marketIndexLine: hier stehen ~19 Monate
    // untereinander, von denen die meisten sich kaum bewegen. Die Markttrend-Badges
    // färben schon +0,1 % rot ein — bei einer Zeile im Barometer harmlos, hier eine
    // Wand aus Farbe ohne Aussage. Deshalb dieselbe Totband-Schwelle wie beim Trend.
    const CAL_MONTH_DEADBAND = 0.5;
    function calPct(v){
      return (v>0?'+':(v<0?'−':'')) + Math.abs(v).toLocaleString('de-DE',{maximumFractionDigits:1}) + ' %';
    }
    function calTrendBadge(t, obs){
      if(!t) return `<span class="hint">${obs>=2?'noch keine Bewegung':'sammelt noch'}</span>`;
      // Bei "stabil" die Tageszahl weglassen: der Streak zählt ruhige Tage mit und
      // entspricht dann fast immer der Fensterlänge — "stabil seit 15 Tagen" in
      // jeder zweiten Zeile ist reines Rauschen.
      const days = (t.dir!=='flat' && t.days>=2) ? ` seit ${t.days} Tagen` : '';
      if(t.dir==='down') return `<span class="trend down">↘ fällt ${calPct(t.pct)}${days}</span>`;
      if(t.dir==='up')   return `<span class="trend up">↗ steigt ${calPct(t.pct)}${days}</span>`;
      return '<span class="trend flat">→ stabil</span>';
    }
    // Vorjahresmittel eines Reisemonats. Bewusst mit Tageszahl: ein Mittel aus drei
    // beobachteten Terminen ist etwas anderes als eines aus dreissig, und ohne diese
    // Angabe sähe beides gleich belastbar aus.
    function calLastYearCell(m){
      const ly = m.last_year;
      if(!ly) return '<span class="hint">–</span>';
      const pct = ly.pct;
      const richtung = (pct==null || Math.abs(pct) < CAL_MONTH_DEADBAND) ? 'flat'
        : (pct > 0 ? 'up' : 'down');
      const pfeil = richtung==='up' ? '↗ ' : (richtung==='down' ? '↘ ' : '→ ');
      return `${Math.round(ly.avg).toLocaleString('de-DE')} €`
        + (pct==null ? '' : ` <span class="trend ${richtung}">${pfeil}${calPct(pct)}</span>`)
        + `<div class="hint">${ly.days} ${ly.days===1?'Termin':'Termine'} beobachtet</div>`;
    }

    function calIndexLine(i){
      if(!i) return '';
      const cls = i.pct>=CAL_MONTH_DEADBAND ? 'up' : (i.pct<=-CAL_MONTH_DEADBAND ? 'down' : 'flat');
      const since = new Date(i.since*1000).toLocaleDateString('de-DE');
      return ` <span class="trend ${cls}" title="Index seit Aufzeichnungsbeginn (${i.n} Beobachtungstage), unabhängig vom 14-Tage-Fenster">`
        + `Index ${i.index.toLocaleString('de-DE',{maximumFractionDigits:1})} (${calPct(i.pct)} seit ${since})</span>`;
    }
    function calMonthsHtml(){
      const d = calMonths;
      if(!d || !(d.months||[]).length) return '';
      const eurShort = v => Math.round(v).toLocaleString('de-DE') + ' €';
      const moving = d.months.filter(m=>m.trend && m.trend.dir!=='flat').length;
      const rows = d.months.map(m=>{
        const cur = m.month===calMonth ? ' style="font-weight:600"' : '';
        return `<tr${cur}><td><span class="cal-month-link" onclick="calGo('${m.month}')">${esc(m.label)}</span>`
          + `<div class="hint">${m.dates} Termine · ${eurShort(m.min)}–${eurShort(m.max)}</div></td>`
          + `<td style="white-space:nowrap">${eurShort(m.avg)}</td>`
          + `<td style="white-space:nowrap">${calLastYearCell(m)}</td>`
          + `<td>${calTrendBadge(m.trend, d.observations)}${calIndexLine(m.index)}</td></tr>`;
      }).join('');
      return `<details class="cal-moves" ${calMonthsOpen?'open':''} ontoggle="calMonthsOpen=this.open">
        <summary class="hint"><b>Monatsübersicht</b> (${d.months.length} Reisemonate`
        + (d.observations>=2 ? `, ${d.observations} Beobachtungstage, ${moving} in Bewegung` : ', sammelt noch') + `)</summary>
        <div class="hint" style="margin:4px 0 6px">Ø-Preis ist der aktuelle Stand, der Trend die
        Bewegung dieses Reisemonats über die Zeit — nur dieses Hotel/Zimmer, nicht der Markt.
        Ruhige Tage zählen als 0 %, nicht als fehlender Wert.</div>
        <table class="hist"><tr><th>Reisemonat</th><th>Ø-Preis</th><th>Ø Vorjahr</th>
        <th>Trend (${d.window_days} Tage) / Index (gesamt)</th></tr>${rows}</table>
      </details>`;
    }

    // Kopfzeile über dem Raster: Monatsmittel des angezeigten Monats und, wenn
    // vorhanden, dasselbe Mittel ein Jahr zuvor.
    //
    // Der Tagesvergleich in den Zellen läuft ins Leere, sobald der Vorjahrestermin
    // gar nicht angeboten wurde — das Monatsmittel trägt trotzdem, weil es über
    // alle beobachteten Reisetage des Monats geht. Es stammt aus der
    // Monatsübersicht (/months) und deckt deshalb nur Monate ab heute ab.
    function calMonthAvgLine(){
      const m = ((calMonths||{}).months || []).find(x=>x.month===calMonth);
      if(!m) return '';
      const ly = m.last_year;
      let txt = `Ø ${eur(m.avg)} aus ${m.dates} ${m.dates===1?'Termin':'Terminen'}`;
      if(ly){
        const pct = ly.pct;
        const richtung = (pct==null || Math.abs(pct) < CAL_MONTH_DEADBAND) ? 'flat'
          : (pct > 0 ? 'up' : 'down');
        txt += ` · Vorjahr Ø ${eur(ly.avg)} (${ly.days} ${ly.days===1?'Termin':'Termine'})`
          + (pct==null ? '' : ` <span class="trend ${richtung}">${calPct(pct)}</span>`);
      } else {
        txt += ' · kein Vorjahresmittel';
      }
      return `<div class="hint cal-monthavg">${txt}</div>`;
    }

    function drawCalMonth(){
      const job = calData; if(!job) return;
      const pm = {}; (job.days||[]).forEach(d=>pm[d.date]=d.price);
      const lastYear = job.last_year || {};        // Vorjahrestermin je Reisetag
      const past = calPastMap(job);                 // abgereist, nur Anzeige
      const pastSeen = {};                          // Datum → letzter Beobachtungstag
      (job.expired_days||[]).forEach(d=>{
        if(d && d.ts) pastSeen[d.date]=new Date(d.ts*1000).toLocaleDateString('de-DE');
      });
      const moves = job.moves || {};
      const months = calMonthList(job);
      if(!months.includes(calMonth)) calMonth = months[0];
      const [Y,M] = calMonth.split('-').map(Number);
      const first = new Date(Y, M-1, 1);
      const startWd = (first.getDay()+6)%7;          // Montag = 0
      const dim = new Date(Y, M, 0).getDate();
      const ws = job.window_start, we = job.window_end;
      const allP = (job.days||[]).map(x=>x.price);
      const pmin = Math.min(...allP), pmax = Math.max(...allP);
      const offer = (curOffers||[]).find(x=>x.id===calId) || {};
      const base = offer.url || '';
      const nights = (job.duration) || 0;
      // Sparschwein-Icon (MDI piggy-bank) für den günstigsten Termin
      const PIG = '<svg class="cal-pig" aria-hidden="true" viewBox="0 0 960 960" fill="none" xmlns="http://www.w3.org/2000/svg"> <g clip-path="url(#pigclip)"> <path d="M426.591 879.981C422.074 879.981 417.557 879.981 413.04 879.981C411.752 879.787 410.463 879.558 409.168 879.404C401.148 878.444 393.027 877.995 385.114 876.444C366.282 872.766 356.436 859.914 357.926 841.283C358.53 833.706 359.718 826.162 360.886 818.646C362.644 807.35 364.617 796.082 366.51 784.74C349.597 780.874 332.597 776.981 316.262 773.243C315.195 781.491 314.295 789.78 313.02 798.008C311.503 807.847 310.175 817.76 307.852 827.418C304.349 841.968 295.973 852.726 280.617 855.813C274.289 857.089 267.396 857.337 261.04 856.31C247.899 854.183 234.805 851.404 221.94 847.961C197.295 841.364 185.362 824.679 186.812 799.23C187.705 783.532 190.282 768.048 194.913 752.961C197.564 744.324 201.094 736.075 206.027 728.377C205.483 727.968 205.128 727.666 204.745 727.418C178.57 710.511 158.282 687.894 141.55 661.921C110.805 614.196 94.6107 561.652 90.0872 505.297C89.7383 500.914 89.3624 496.532 89 492.156C89 483.498 89 474.84 89 466.189C89.1544 465.183 89.4027 464.176 89.443 463.162C90.0604 448.015 91.8389 433.001 94.7114 418.122C102.06 380.062 116.087 344.84 139.268 313.505C139.96 312.572 140.255 310.881 139.953 309.753C136.416 296.552 133.953 283.122 133.208 269.512C132.275 252.532 131.839 235.512 131.772 218.505C131.604 177.787 135.745 137.438 143.107 97.4041C144.477 89.9478 148.805 85.1222 155.658 82.3571C157.47 81.6256 159.396 81.1826 161.268 80.6055C163.523 80.6055 165.785 80.6055 168.04 80.6055C175.228 81.8873 180.322 86.337 184.799 91.7129C185.04 92.0014 185.309 92.2699 185.564 92.5384C213.711 122.102 241.852 151.679 270.02 181.23C279.054 190.713 287.859 200.371 294.047 212.055C294.987 213.827 296.027 213.189 297.295 212.793C308.047 209.418 318.718 205.78 329.57 202.78C351.906 196.599 374.604 192.357 397.792 191.136C403.893 190.814 410.02 190.894 416.087 190.31C430.772 188.901 445.423 187.149 460.107 185.699C462.289 185.485 463.987 184.934 465.624 183.451C489.832 161.592 516.416 143.156 545.55 128.458C548.275 127.082 551.295 126.035 554.295 125.505C566.43 123.371 576.705 130.27 578.295 141.518C580.671 158.27 582.94 175.028 585.175 191.8C585.389 193.418 586.034 194.008 587.584 194.277C590.913 194.854 594.208 195.632 597.51 196.364C638.477 205.424 677.624 219.418 714.349 239.847C758.322 264.303 795.826 296.095 824.248 337.948C850.248 376.236 866.081 418.256 869.846 464.592C870.134 468.136 870.53 471.673 870.879 475.216C870.879 482.934 870.879 490.646 870.879 498.364C870.329 504.142 869.832 509.928 869.228 515.706C865.732 549.337 856.248 581.236 841.262 611.505C823.315 647.74 798.43 678.599 768.094 705.162C766.369 706.673 765.785 708.189 765.752 710.458C765.617 720.612 765.55 730.787 764.886 740.914C763.94 755.364 762.812 769.807 761.168 784.189C760.04 794.048 758.423 803.928 756.067 813.558C753.557 823.8 747.255 831.518 737.342 835.867C730.772 838.746 723.832 839.766 716.725 839.881C702.409 840.122 688.524 837.109 674.597 834.357C668.886 833.23 664.993 829.907 663.315 824.498C662.309 821.25 661.839 817.659 662.007 814.263C662.389 806.572 663.43 798.914 664 791.223C664.544 783.934 664.826 776.619 665.248 768.954C659.074 771.33 653.208 773.538 647.403 775.887C646.859 776.109 646.436 777.183 646.362 777.901C645.322 788.659 644.497 799.444 643.315 810.189C642.289 819.545 640.651 828.807 636.678 837.458C629.53 853.035 617.584 861.975 600.282 862.525C590.436 862.834 580.53 862.323 570.691 861.672C563.745 861.216 556.94 859.619 550.685 856.277C543.685 852.532 539.201 846.807 539.154 838.807C539.101 829.243 539.819 819.666 540.477 810.115C540.758 806.055 541.745 802.042 542.329 798.505C517.919 798.505 493.738 798.505 470.423 798.505C468.738 810.035 467.436 821.142 465.423 832.109C463.537 842.364 460.933 852.485 455.94 861.793C451.275 870.485 444.168 876.048 434.557 878.337C431.913 878.961 429.242 879.438 426.591 879.981ZM388.007 246.163C385.705 244.069 383.369 241.807 380.873 239.746C380.067 239.082 378.752 238.465 377.812 238.632C369.497 240.142 361.154 241.592 352.933 243.518C308.993 253.82 268.175 271.572 229.698 295.035C208.389 308.028 190.517 324.498 176.691 345.277C154.275 378.981 143.993 416.558 141.503 456.565C139.718 485.283 142.154 513.693 148.295 541.78C155.215 573.444 166.503 603.377 184.463 630.532C200.396 654.612 220.235 674.558 246.242 687.813C261.53 695.605 277.765 700.948 293.953 706.471C355.524 727.478 418.524 740.787 483.758 742.545C521.235 743.558 558.389 741.156 594.987 732.626C657.765 717.995 711.383 687.35 754.685 639.505C788.644 601.981 809.376 558.196 814.047 507.371C817.248 472.518 811.953 438.928 798.396 406.706C781.852 367.371 755.128 336.062 721.403 310.465C687.188 284.498 648.752 267.156 607.557 255.605C602.45 254.176 597.295 252.914 592.175 251.579C591.416 253.988 592.242 254.961 594.208 255.646C599.443 257.458 604.638 259.397 609.785 261.444C636.644 272.142 662.282 285.31 687.134 300.048C691.477 302.626 694.557 306.169 695.295 311.283C696.409 318.988 693.584 325.223 687.356 329.673C681.289 334.015 675.034 333.183 668.852 329.485C649.886 318.142 630.416 307.74 610.208 298.767C605.248 296.565 600.222 294.512 594.926 292.256C595.06 295.243 595.309 297.767 595.268 300.283C595.161 307.726 590.832 313.471 583.846 315.23C576.456 317.089 569.919 315.27 564.215 310.236C561.993 308.277 561.181 306.062 561.564 303.015C564.242 281.626 563.282 260.196 561.852 238.78C560.718 221.699 559.275 204.646 558.242 187.558C557.436 174.209 545.329 167.438 533.685 174.062C514.456 184.995 496.953 198.23 480.946 213.471C458.06 235.263 439.081 260.216 421.517 286.364C414.658 296.579 418.329 307.169 425.315 313.163C425.926 313.686 426.523 314.223 427.154 314.78C420.523 319.887 410.148 320.156 401.134 314.988C388.168 307.552 382.443 296.733 387.081 281.491C386.235 281.673 385.698 281.78 385.175 281.907C373.772 284.706 362.423 287.74 350.96 290.25C338.98 292.874 326.846 294.297 314.544 292.84C310.188 292.324 306.765 290.371 305.356 286.055C303.913 281.626 305.524 277.921 308.893 274.941C310.087 273.887 311.416 272.981 312.738 272.075C326.181 262.847 341.262 257.404 356.893 253.384C367.235 250.74 377.691 248.545 388.007 246.163ZM181.772 270.384C204.376 252.256 230.181 240.538 255.671 229.169C230.678 203.069 205.779 177.069 180.591 150.76C175.973 168.552 176.839 249.807 181.772 270.384ZM276.275 761.699C261.658 755.746 247.356 749.921 232.94 744.055C231.926 749.33 230.826 754.834 229.819 760.35C228.094 769.86 226.221 779.35 224.785 788.901C222.913 801.35 227.859 807.431 240.349 808.995C247.691 809.914 254.993 811.136 262.322 812.183C263.228 812.31 264.168 812.203 265.409 812.203C266.282 806.035 267.208 800.015 267.98 793.975C269.389 782.82 269.966 771.471 276.275 761.699ZM721.725 740.324C720.591 740.525 720.289 740.505 720.067 740.626C711.993 745.223 703.899 749.793 695.893 754.498C695.114 754.954 694.423 756.23 694.383 757.156C693.933 767.666 693.55 778.176 693.302 788.693C693.228 791.934 693.631 795.183 693.826 798.579C701.846 798.579 709.503 798.579 717.685 798.579C719.02 779.277 720.356 760.008 721.725 740.324ZM568.846 822.149C574.128 822.149 579.094 822.022 584.047 822.183C589.087 822.35 594.121 822.814 599.315 823.156C602.074 819.089 605.04 796.746 603.772 788.773C593.718 790.565 583.664 792.337 573.617 794.189C573.054 794.29 572.302 794.981 572.161 795.525C569.987 804.001 568.389 812.552 568.846 822.149ZM398.537 832.995C404.248 833.666 409.295 834.116 414.295 834.907C417.101 835.35 418.181 834.203 418.711 831.706C420.154 824.827 421.946 818.015 423.121 811.089C424.054 805.599 424.289 799.981 424.839 794.357C417.101 793.263 409.879 792.236 402.745 791.23C401.336 805.203 399.953 818.975 398.537 832.995Z" fill="currentColor"/> <path d="M388.009 246.162C377.686 248.545 367.237 250.733 356.901 253.397C341.277 257.417 326.196 262.86 312.747 272.088C311.431 272.994 310.096 273.894 308.901 274.954C305.532 277.941 303.921 281.645 305.364 286.068C306.774 290.384 310.19 292.337 314.552 292.853C326.854 294.31 338.988 292.887 350.968 290.263C362.431 287.753 373.78 284.719 385.183 281.92C385.713 281.793 386.243 281.686 387.089 281.504C382.451 296.739 388.183 307.558 401.143 315.001C410.156 320.169 420.532 319.9 427.163 314.793C426.532 314.236 425.935 313.699 425.324 313.175C418.337 307.182 414.666 296.585 421.525 286.377C439.089 260.222 458.069 235.276 480.955 213.484C496.962 198.243 514.465 185.008 533.693 174.075C545.337 167.457 557.445 174.229 558.25 187.571C559.284 204.659 560.727 221.712 561.861 238.793C563.284 260.209 564.25 281.639 561.572 303.028C561.19 306.075 562.009 308.29 564.223 310.249C569.928 315.283 576.465 317.102 583.854 315.243C590.841 313.484 595.17 307.739 595.277 300.296C595.317 297.779 595.069 295.256 594.935 292.269C600.237 294.518 605.264 296.571 610.217 298.78C630.425 307.759 649.894 318.155 668.861 329.498C675.042 333.196 681.29 334.028 687.364 329.686C693.592 325.229 696.418 319.001 695.304 311.296C694.566 306.182 691.485 302.639 687.143 300.061C662.297 285.316 636.66 272.155 609.794 261.457C604.646 259.41 599.451 257.471 594.217 255.659C592.243 254.974 591.425 254.001 592.183 251.592C597.304 252.927 602.458 254.189 607.566 255.618C648.753 267.169 687.19 284.511 721.411 310.477C755.129 336.068 781.861 367.384 798.405 406.719C811.955 438.941 817.257 472.531 814.055 507.384C809.384 558.209 788.653 602.001 754.693 639.518C711.391 687.363 657.774 718.001 594.995 732.639C558.398 741.169 521.25 743.571 483.767 742.558C418.532 740.8 355.532 727.491 293.962 706.484C277.774 700.961 261.539 695.618 246.25 687.826C220.243 674.571 200.405 654.625 184.472 630.545C166.505 603.39 155.223 573.457 148.304 541.793C142.17 513.712 139.727 485.296 141.512 456.578C143.995 416.571 154.277 378.994 176.7 345.29C190.525 324.511 208.398 308.041 229.707 295.048C268.183 271.578 309.002 253.833 352.941 243.531C361.163 241.605 369.505 240.155 377.821 238.645C378.753 238.477 380.076 239.095 380.881 239.759C383.371 241.806 385.706 244.068 388.009 246.162ZM610.056 393.243C610.056 386.759 610.176 380.37 610.022 373.994C609.861 367.256 605.613 362.169 599.163 360.605C589.123 358.175 580.941 364.263 580.438 374.833C580.042 383.196 580.009 391.571 579.908 399.947C579.888 401.652 579.384 402.598 577.747 403.377C552.982 415.169 535.982 434.155 526.894 459.894C518.995 482.283 520.183 504.155 533.539 524.444C544.163 540.571 559.438 550.303 577.894 555.303C579.505 555.739 580.72 555.974 580.76 558.243C581.082 576.115 581.572 593.981 581.995 611.853C582.015 612.585 581.915 613.316 581.861 614.336C580.76 614.075 579.834 613.961 578.988 613.632C570.948 610.498 562.854 607.484 554.915 604.115C550.257 602.135 545.619 600.538 540.498 600.927C528.861 601.82 519.337 610.383 516.633 622.357C514.29 632.712 518.894 642.209 529.29 648.249C545.378 657.592 562.613 663.84 580.955 666.914C583.284 667.303 583.794 668.216 583.841 670.33C584.042 679.545 584.391 688.759 584.68 697.974C584.841 703.122 587.23 706.726 591.532 708.296C598.874 710.981 605.908 706.504 606.472 698.645C606.754 694.706 606.653 690.746 606.78 686.8C606.962 681.001 607.19 675.209 607.398 669.316C613.787 668.847 619.948 668.39 626.324 667.92C626.371 668.847 626.418 669.766 626.472 670.685C627.089 681.014 627.633 691.343 628.358 701.665C628.666 706.035 631.337 708.659 634.975 708.706C638.035 708.746 639.673 706.981 640.458 702.397C642.498 690.451 644.579 678.511 646.358 666.524C646.76 663.833 647.861 662.82 650.277 662.021C696.693 646.639 731.25 604.33 736.089 556.31C738.069 536.699 732.311 519.249 718.284 505.014C704.753 491.29 687.901 487.028 669.203 488.504C665.881 488.766 662.586 489.316 659.27 489.733C658.539 481.873 662.545 428.988 664.257 425.625C668.814 427.773 673.626 429.545 677.915 432.169C686.8 437.605 695.465 443.424 704.123 449.236C709.069 452.558 713.76 452.115 717.606 447.592C721.029 443.565 721.425 438.847 718.639 434.31C709.297 419.108 696.384 407.954 680.096 400.773C675.384 398.699 670.458 397.102 665.297 395.162C665.297 391.075 665.512 386.746 665.243 382.437C664.928 377.384 664.619 372.263 663.532 367.343C662.364 362.075 656.639 358.303 651.445 358.484C646.572 358.659 643.525 361.632 642.056 367.746C641.485 370.122 640.935 372.504 640.552 374.914C639.666 380.444 638.881 385.988 638.102 391.216C628.881 391.9 619.901 392.538 610.056 393.243ZM318.639 608.954C323.337 608.504 332.753 608.068 342.022 606.632C367.418 602.685 390.391 593.028 410.196 576.363C446.552 545.779 450.767 496.182 419.982 460.082C407.539 445.491 391.7 435.8 373.982 428.947C366.17 425.927 357.874 424.585 349.894 422.29C316.753 412.739 283.693 412.612 250.968 422.927C207.391 436.665 181.19 466.249 174.76 511.847C171.948 531.793 177.552 550.075 190.579 565.746C201.082 578.383 214.854 586.363 229.74 592.592C256.66 603.847 284.941 608.243 318.639 608.954ZM376.539 349.095C367.277 349.135 359.378 352.538 353.183 359.551C343.767 370.216 342.847 384.934 350.666 397.498C357.606 408.659 371.713 413.967 385.217 410.491C401.988 406.175 412.599 388.981 408.492 372.853C407.035 367.122 403.351 362.981 399.304 358.954C393.002 352.672 385.519 349.343 376.539 349.095ZM200.458 358.907C197.19 359.659 193.794 360.068 190.68 361.229C178.941 365.598 170.673 378.035 171.579 389.726C172.693 404.075 181.243 415.263 195.096 419.196C200.109 420.618 205.19 420.41 210.21 418.088C216.935 414.981 220.76 409.135 224.693 403.477C226.545 400.82 227.599 397.39 228.223 394.155C228.753 391.37 228.196 388.37 228.049 385.464C227.25 370.531 215.559 359.437 200.458 358.907ZM512.472 229.162C505.841 229.296 500.371 233.645 496.149 240.222C489.592 250.417 482.74 260.424 476.29 270.686C473.915 274.457 471.76 278.551 470.505 282.8C468.559 289.37 471.378 296.162 476.606 299.746C482.156 303.551 489.056 303.592 494.847 299.484C497.351 297.712 499.72 295.571 501.66 293.196C509.029 284.162 516.284 275.028 523.398 265.793C525.854 262.605 528.082 259.162 529.888 255.565C536.042 243.269 527.512 229.243 512.472 229.162Z" fill="white"/> <path d="M181.77 270.382C176.837 249.805 175.965 168.55 180.589 150.758C205.777 177.067 230.676 203.067 255.67 229.167C230.186 240.536 204.374 252.254 181.77 270.382Z" fill="white"/> <path d="M276.276 761.698C269.967 771.47 269.39 782.819 267.981 793.966C267.216 800.007 266.289 806.027 265.41 812.195C264.169 812.195 263.229 812.309 262.323 812.174C254.994 811.127 247.692 809.906 240.35 808.986C227.86 807.423 222.914 801.342 224.786 788.893C226.222 779.335 228.095 769.846 229.82 760.342C230.82 754.825 231.927 749.322 232.94 744.047C247.357 749.919 261.659 755.745 276.276 761.698Z" fill="white"/> <path d="M721.725 740.32C720.356 760.005 719.02 779.273 717.685 798.575C709.497 798.575 701.846 798.575 693.825 798.575C693.631 795.179 693.228 791.931 693.302 788.689C693.544 778.173 693.933 767.663 694.382 757.152C694.423 756.226 695.121 754.951 695.893 754.495C703.906 749.79 711.993 745.22 720.067 740.622C720.289 740.502 720.591 740.522 721.725 740.32Z" fill="white"/> <path d="M568.846 822.146C568.383 812.549 569.987 803.999 572.161 795.529C572.302 794.979 573.054 794.294 573.618 794.193C583.658 792.341 593.718 790.569 603.772 788.777C605.04 796.744 602.074 819.093 599.315 823.16C594.128 822.818 589.094 822.361 584.047 822.187C579.094 822.019 574.128 822.146 568.846 822.146Z" fill="white"/> <path d="M398.535 832.992C399.945 818.972 401.334 805.2 402.737 791.227C409.871 792.24 417.092 793.26 424.83 794.354C424.28 799.985 424.045 805.596 423.112 811.086C421.938 818.005 420.146 824.824 418.703 831.703C418.179 834.2 417.092 835.348 414.287 834.905C409.3 834.113 404.247 833.663 398.535 832.992Z" fill="white"/> <path d="M610.054 393.242C619.9 392.537 628.88 391.899 638.115 391.242C638.893 386.007 639.678 380.463 640.564 374.94C640.954 372.53 641.497 370.148 642.068 367.772C643.537 361.658 646.584 358.678 651.457 358.51C656.652 358.329 662.376 362.094 663.544 367.369C664.631 372.289 664.94 377.41 665.256 382.463C665.524 386.765 665.309 391.101 665.309 395.188C670.47 397.128 675.397 398.725 680.108 400.799C696.403 407.98 709.309 419.134 718.652 434.336C721.437 438.873 721.048 443.591 717.618 447.618C713.772 452.141 709.081 452.584 704.135 449.262C695.477 443.45 686.819 437.638 677.927 432.195C673.638 429.571 668.826 427.799 664.269 425.651C662.558 429.014 658.551 481.899 659.282 489.758C662.591 489.342 665.893 488.792 669.215 488.53C687.907 487.054 704.766 491.316 718.296 505.04C732.323 519.269 738.074 536.718 736.101 556.336C731.262 604.356 696.712 646.665 650.289 662.047C647.873 662.846 646.772 663.859 646.37 666.55C644.591 678.537 642.511 690.477 640.47 702.423C639.685 707.007 638.048 708.772 634.987 708.732C631.35 708.685 628.678 706.061 628.37 701.691C627.638 691.369 627.101 681.04 626.484 670.712C626.43 669.792 626.39 668.873 626.336 667.946C619.96 668.416 613.806 668.873 607.41 669.342C607.202 675.235 606.974 681.027 606.793 686.826C606.672 690.772 606.766 694.738 606.484 698.671C605.92 706.53 598.886 711.007 591.544 708.322C587.242 706.752 584.853 703.148 584.692 698C584.403 688.785 584.054 679.571 583.853 670.356C583.806 668.242 583.296 667.329 580.967 666.94C562.625 663.866 545.39 657.618 529.303 648.275C518.907 642.235 514.303 632.738 516.645 622.383C519.35 610.403 528.873 601.839 540.511 600.953C545.631 600.564 550.269 602.161 554.927 604.141C562.866 607.517 570.96 610.53 579.001 613.658C579.846 613.987 580.772 614.101 581.873 614.363C581.933 613.336 582.027 612.604 582.007 611.879C581.584 594.007 581.095 576.141 580.772 558.269C580.732 556 579.517 555.758 577.907 555.329C559.45 550.329 544.168 540.597 533.551 524.47C520.189 504.181 519.001 482.309 526.907 459.92C535.987 434.181 552.994 415.195 577.759 403.403C579.397 402.624 579.893 401.678 579.92 399.973C580.021 391.604 580.054 383.222 580.45 374.859C580.954 364.289 589.135 358.201 599.175 360.631C605.625 362.188 609.88 367.275 610.034 374.02C610.168 380.369 610.054 386.758 610.054 393.242ZM636.712 420.926C628.793 420.96 621.289 422.275 613.927 424.705C611.84 425.396 611.061 426.302 611.074 428.644C611.175 453.282 611.128 477.926 611.121 502.564C611.121 503.47 611.121 504.376 611.121 505.967C618.457 503.49 625.303 501.222 632.088 498.805C632.678 498.597 633.222 497.389 633.262 496.624C634.45 473.43 635.584 450.235 636.699 427.04C636.793 425.094 636.712 423.141 636.712 420.926ZM652.35 604.456C664.155 597.611 676.538 582.584 681.303 569.738C683.598 563.557 684.531 557.215 684.068 550.638C683.484 542.443 679.276 538.738 671.269 540.101C666.772 540.866 662.45 542.618 658.007 543.799C656.249 544.269 655.725 545.181 655.631 546.96C654.826 561.893 653.907 576.812 653.034 591.745C652.786 595.852 652.584 599.96 652.35 604.456ZM610.262 558.423C609.793 578.181 609.316 597.946 608.826 618.369C614.692 617.564 620.061 616.906 625.39 616C626.041 615.893 626.873 614.47 626.92 613.611C627.933 596.081 628.853 578.537 629.752 561C629.866 558.805 629.766 556.604 629.766 554.503C623.289 555.805 616.967 557.074 610.262 558.423ZM579.464 448.624C572.873 454.725 568.088 461.785 565.853 470.363C563.276 480.289 565.39 489.356 571.088 497.685C573.168 500.718 575.933 503.034 579.457 504.738C579.464 485.772 579.464 467.201 579.464 448.624Z" fill="currentColor"/> <path d="M318.639 608.952C284.935 608.24 256.66 603.844 229.74 592.583C214.854 586.354 201.082 578.374 190.579 565.737C177.552 550.066 171.948 531.791 174.76 511.838C181.19 466.24 207.391 436.656 250.968 422.918C283.7 412.603 316.753 412.73 349.894 422.281C357.874 424.583 366.17 425.918 373.982 428.938C391.7 435.791 407.539 445.482 419.982 460.072C450.767 496.173 446.552 545.77 410.196 576.354C390.391 593.019 367.418 602.676 342.022 606.623C332.76 608.066 323.337 608.502 318.639 608.952ZM313.566 562.093C325.116 561.999 336.324 560.891 347.21 557.596C360.713 553.509 373.129 547.435 382.821 536.838C389.478 529.556 393.076 521.005 391.525 511.025C390.888 506.918 388.982 503.019 387.834 498.972C383.525 483.811 372.841 474.247 359.404 467.556C351.532 463.636 343.062 460.905 334.868 457.616C332.72 456.757 330.686 455.408 328.465 454.978C305.438 450.529 282.807 452.106 260.686 459.979C241.619 466.757 227.827 479.334 219.787 497.965C216.559 505.442 215.156 513.267 216.847 521.381C219.29 533.106 226.928 540.636 237.492 545.052C261.874 555.254 287.203 561.569 313.566 562.093Z" fill="currentColor"/> <path d="M376.536 349.094C385.509 349.342 392.992 352.671 399.294 358.946C403.335 362.973 407.026 367.121 408.482 372.845C412.59 388.973 401.979 406.168 385.207 410.483C371.704 413.959 357.596 408.651 350.657 397.49C342.845 384.926 343.757 370.201 353.174 359.543C359.375 352.537 367.274 349.134 376.536 349.094Z" fill="currentColor"/> <path d="M200.455 358.906C215.555 359.43 227.253 370.53 228.039 385.47C228.193 388.369 228.75 391.376 228.213 394.161C227.596 397.396 226.535 400.819 224.683 403.483C220.75 409.141 216.924 414.98 210.2 418.094C205.179 420.416 200.099 420.618 195.086 419.202C181.24 415.275 172.69 404.081 171.569 389.732C170.656 378.04 178.931 365.598 190.669 361.235C193.79 360.067 197.186 359.665 200.455 358.906Z" fill="currentColor"/> <path d="M512.47 229.16C527.517 229.241 536.04 243.268 529.879 255.563C528.081 259.16 525.846 262.603 523.389 265.791C516.275 275.026 509.02 284.16 501.651 293.194C499.712 295.57 497.343 297.704 494.839 299.482C489.047 303.583 482.148 303.543 476.598 299.744C471.369 296.16 468.551 289.368 470.497 282.798C471.752 278.556 473.913 274.462 476.282 270.684C482.732 260.422 489.584 250.422 496.141 240.221C500.369 233.643 505.832 229.301 512.47 229.16Z" fill="currentColor"/> <path d="M636.712 420.926C636.712 423.141 636.792 425.094 636.699 427.04C635.584 450.235 634.45 473.429 633.262 496.624C633.222 497.396 632.678 498.597 632.088 498.805C625.296 501.221 618.457 503.49 611.121 505.966C611.121 504.375 611.121 503.469 611.121 502.563C611.128 477.926 611.175 453.281 611.074 428.644C611.068 426.302 611.839 425.389 613.927 424.704C621.289 422.275 628.792 420.959 636.712 420.926Z" fill="white"/> <path d="M652.348 604.456C652.589 599.953 652.791 595.852 653.026 591.745C653.898 576.818 654.817 561.892 655.623 546.959C655.717 545.181 656.24 544.261 657.999 543.798C662.435 542.624 666.757 540.865 671.26 540.1C679.274 538.738 683.482 542.443 684.059 550.637C684.522 557.208 683.589 563.557 681.294 569.738C676.536 582.584 664.153 597.61 652.348 604.456Z" fill="white"/> <path d="M610.262 558.424C616.966 557.082 623.295 555.807 629.772 554.512C629.772 556.606 629.872 558.814 629.758 561.008C628.859 578.545 627.933 596.089 626.926 613.619C626.879 614.471 626.04 615.894 625.396 616.008C620.067 616.914 614.698 617.572 608.832 618.377C609.315 597.948 609.785 578.183 610.262 558.424Z" fill="white"/> <path d="M579.463 448.625C579.463 467.202 579.463 485.779 579.463 504.739C575.94 503.034 573.168 500.719 571.094 497.685C565.396 489.363 563.282 480.289 565.859 470.363C568.088 461.779 572.873 454.719 579.463 448.625Z" fill="white"/> <path d="M313.565 562.095C287.202 561.572 261.874 555.256 237.491 545.062C226.934 540.646 219.29 533.115 216.847 521.391C215.155 513.276 216.558 505.444 219.786 497.974C227.833 479.337 241.619 466.766 260.686 459.988C282.813 452.122 305.437 450.538 328.464 454.988C330.686 455.417 332.719 456.766 334.867 457.625C343.061 460.914 351.525 463.639 359.404 467.565C372.84 474.256 383.518 483.82 387.833 498.981C388.981 503.028 390.887 506.927 391.525 511.035C393.075 521.015 389.478 529.558 382.82 536.847C373.129 547.451 360.713 553.518 347.209 557.605C336.33 560.894 325.115 561.995 313.565 562.095ZM355.223 503.162C355.008 501.659 354.988 498.86 354.189 496.303C351.518 487.78 346.102 481.565 337.283 479.337C328.934 477.223 321.585 479.8 315.921 486.27C309.981 493.062 309.605 501.102 311.78 509.391C313.276 515.102 315.343 520.666 316.793 526.391C318.397 532.74 322.229 536.592 328.545 537.833C335.357 539.176 341.572 537.599 345.518 531.699C351.008 523.498 354.565 514.417 355.223 503.162ZM288.746 506.511C288.572 504.954 288.464 503.545 288.249 502.156C286.451 490.532 273.88 482.464 263.062 485.968C251.088 489.847 246.491 503.149 252.853 515.115C253.813 516.927 254.437 519.075 254.598 521.115C255.176 528.142 259.008 533.263 265.384 535.035C271.666 536.78 278.317 534.431 281.806 528.733C285.981 521.914 288.115 514.357 288.746 506.511Z" fill="white"/> <path d="M355.221 503.16C354.563 514.415 351.006 523.495 345.523 531.703C341.577 537.603 335.369 539.18 328.55 537.838C322.235 536.596 318.402 532.737 316.798 526.395C315.355 520.67 313.288 515.106 311.785 509.395C309.61 501.106 309.98 493.066 315.926 486.274C321.59 479.804 328.939 477.227 337.288 479.341C346.107 481.569 351.523 487.784 354.194 496.308C354.986 498.858 355.006 501.657 355.221 503.16Z" fill="currentColor"/> <path d="M288.744 506.511C288.12 514.35 285.979 521.914 281.805 528.739C278.315 534.437 271.657 536.786 265.382 535.041C259.006 533.27 255.167 528.149 254.597 521.122C254.429 519.082 253.811 516.927 252.852 515.122C246.489 503.155 251.093 489.847 263.06 485.974C273.885 482.471 286.456 490.538 288.248 502.162C288.456 503.551 288.563 504.954 288.744 506.511Z" fill="currentColor"/> </g> <defs> <clipPath id="pigclip"> <rect width="781.879" height="800" fill="white" transform="translate(89 80)"/> </clipPath> </defs> </svg>';
      let cells = '';
      for(let i=0;i<startWd;i++) cells += '<div class="cal-cell empty"></div>';
      // Auf dem Handy ist eine Zelle nur ~46 px breit — „2.132,00 €" passt dort
      // nicht und würde das 7-Spalten-Raster über den Bildschirmrand drücken.
      const calNarrow = window.innerWidth <= 640;
      const calPrice = p => calNarrow ? Math.round(p).toLocaleString('de-DE') + ' €' : eur(p);
      for(let d=1; d<=dim; d++){
        const iso = `${Y}-${String(M).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        const price = pm[iso];
        const pastPrice = price==null ? past[iso] : undefined;   // nur wenn nicht mehr buchbar
        const shown = price!=null ? price : pastPrice;
        const inWin = (!ws||iso>=ws) && (!we||iso<=we);
        const cls = ['cal-cell'];
        if(!inWin) cls.push('out');
        if(pastPrice!=null) cls.push('past');
        if(iso===job.cheapest_date) cls.push('cheapest');
        if(iso===job.priciest_date) cls.push('priciest');
        if(iso===job.tracked_date) cls.push('tracked');
        const mv = moves[iso];
        // Vorjahr: der zuletzt beobachtete Preis des Termins 52 Wochen frueher.
        const ly = lastYear[iso];
        const lyDiff = (ly && price!=null) ? price - ly.price : null;
        const lyPct = (lyDiff!=null && ly.price) ? lyDiff / ly.price * 100 : null;
        let style = '';
        if(calView==='trend'){
          if(mv){  // Trend: rot=gestiegen, grün=gefallen
            const hue = mv.delta>0 ? 4 : 132;
            style = ` style="background:hsla(${hue},65%,45%,.22)"`;
          }
        } else if(calView==='vorjahr'){
          if(lyPct!=null){
            // Farbtiefe nach Groesse der Abweichung, gedeckelt bei 20 % — sonst
            // faerbt ein einzelner Ausreisser den ganzen Monat gleich kraeftig.
            const hue = lyDiff>0 ? 4 : 132;
            const a = (0.10 + Math.min(Math.abs(lyPct), 20) / 20 * 0.22).toFixed(2);
            style = ` style="background:hsla(${hue},65%,45%,${a})"`;
          }
        } else if(price!=null){  // Heatmap: günstig=grün → teuer=rot
          const ratio = pmax>pmin ? (price-pmin)/(pmax-pmin) : 0;
          style = ` style="background:hsla(${Math.round(120*(1-ratio))},65%,45%,.22)"`;
        }
        // Betrag immer OHNE Vorzeichen: die Richtung steht schon im Pfeil, und auf
        // dem Handy kuerzt calPrice() die Nachkommastellen — beides zusammen haelt
        // die Plakette schmal genug, dass sie in einer Zeile bleibt (kein Umbruch
        // zwischen Betrag und „€", siehe .cal-cell .hist-diff im Stylesheet).
        // Auf dem Handy faellt der Richtungspfeil weg und die Plakette wird enger:
        // bei ~50 px Zellenbreite passt "▲ 123 €" sonst nicht in eine Zeile, und
        // umbrechen soll sie nie. Die Richtung steht weiterhin in der Farbe.
        const badge = (wert, cls) => `<span class="hist-diff ${cls}" style="margin:0;`
          + (calNarrow ? 'font-size:.60rem;padding:1px 3px">' : 'font-size:.68rem;padding:1px 5px">')
          + `${calNarrow ? '' : (wert>0?'▲ ':'▼ ')}${calPrice(Math.abs(wert))}</span>`;
        const deltaBadge = mv ? badge(mv.delta, mv.delta>0?'up':'down') : '';
        const lyBadge = lyDiff!=null ? badge(lyDiff, lyDiff>0?'up':'down') : '';
        const infoIcon = shown!=null ? `<span class="cal-info" title="Preisverlauf für diesen Tag anzeigen" onclick="event.preventDefault();event.stopPropagation();openCalDayChart('${iso}')"><svg class="i"><use href="#i-trend"/></svg></span>` : '';
        const inner = `<span class="cal-d">${d}</span>${infoIcon}`
          + (iso===job.cheapest_date?PIG:'')   // Sparschwein als direktes Zellenkind → mittig
          + (calView==='trend' && mv ? deltaBadge
             : calView==='vorjahr' && lyDiff!=null ? lyBadge
             : shown!=null ? `<span class="cal-p">${calPrice(shown)}</span>` : '<span class="cal-p na">–</span>');
        // Im Vorjahr-Modus gehoert der Vergleichswert in den Tooltip — die Zelle
        // zeigt nur die Differenz, ohne Bezugsgroesse waere die wertlos.
        const lyTitle = ly ? `Vorjahr (${fmtD(ly.date)}): ${eur(ly.price)}`
          + (lyPct!=null ? ` · ${lyPct>0?'+':'−'}${Math.abs(lyPct).toLocaleString('de-DE',{maximumFractionDigits:1})} %` : '') : '';
        // data-iso: Ankerpunkt für calJump(), das die Zelle nach dem Monatswechsel
        // kurz hervorhebt — im 30-Tage-Raster wäre sonst nicht erkennbar, welcher
        // Tag gemeint war.
        if(price!=null && base){
          cls.push('clk');
          const tip = (lyTitle ? lyTitle + ' · ' : '')
            + 'Linksklick: Termin auf tui.com öffnen · Rechtsklick: als neues Angebot tracken';
          cells += `<a class="${cls.join(' ')}" data-iso="${iso}" href="${esc(dayUrl(offer,iso,nights))}" target="_blank" rel="noopener" oncontextmenu="return saveCalDay(event,'${iso}')" title="${esc(tip)}"${style}>${inner}</a>`;
        } else if(pastPrice!=null){
          // Kein tui.com-Link: der Termin ist abgereist. Der Tagesverlauf bleibt
          // über das Trend-Symbol erreichbar, dafür ist die Historie ja da.
          const ago = pastSeen[iso] ? ' (zuletzt gesehen am ' + pastSeen[iso] + ')' : '';
          cells += `<div class="${cls.join(' ')}" data-iso="${iso}" title="Abgereist – nicht mehr buchbar. Letzter beobachteter Preis${ago}."${style}>${inner}</div>`;
        } else {
          cells += `<div class="${cls.join(' ')}" data-iso="${iso}"${style}>${inner}</div>`;
        }
      }
      const idx = months.indexOf(calMonth);
      const prev = idx>0?months[idx-1]:'', next = idx<months.length-1?months[idx+1]:'';
      const monthName = first.toLocaleDateString('de-DE',{month:'long',year:'numeric'});
      // Eckdaten der Zusammenfassung: jeweils anklickbar, springt zum Monat und
      // öffnet den Tagesverlauf — sonst müsste man das Datum in bis zu einem Jahr
      // Kalenderblättern selbst suchen.
      const sumPart = (label, date, price, cls) => !date ? '' :
        `<a class="cal-jump ${cls||''}" href="#" title="Im Kalender zu diesem Termin springen"`
        + ` onclick="event.preventDefault();calJump('${date}')">${label}: `
        + `<b>${fmtD(date)}</b> ${eur(price)}</a>`;
      const sumParts = [
        sumPart('Günstigster Termin', job.cheapest_date, job.cheapest_price, 'down'),
        sumPart('Teuerster Termin', job.priciest_date, job.priciest_price, 'up'),
      ];
      if(job.tracked_date && job.tracked_date!==job.cheapest_date)
        sumParts.push(sumPart('In deinem Zeitraum', job.tracked_date, job.tracked_price));
      // Spanne zwischen billigstem und teuerstem Termin — die eigentliche Aussage:
      // so viel macht allein die Wahl des Reisedatums aus.
      if(job.cheapest_price!=null && job.priciest_price!=null && job.priciest_price>job.cheapest_price)
        sumParts.push(`<span class="hint">Spanne ${eur(job.priciest_price-job.cheapest_price)} p.&nbsp;P.</span>`);
      const sum = sumParts.filter(Boolean).join(' · ');
      const topMoves = job.top_moves || [];
      const topMovesHtml = topMoves.length ? `<details class="cal-moves" ${calMovesOpen?'open':''}
          ontoggle="calMovesOpen=this.open">
          <summary class="hint"><b>Größte Bewegungen seit letztem Abruf</b> (${topMoves.length})</summary>
          ${topMoves.map(m=>`<div class="cal-move-row" onclick="calGo('${m.date.slice(0,7)}');openCalDayChart('${m.date}')">
            <span>${fmtD(m.date)}</span>
            <span class="hist-diff ${m.delta>0?'up':'down'}">${m.delta>0?'▲ +':'▼ '}${eur(m.delta)}</span>
            <span class="hint">${eur(m.prev_price)} → ${eur(m.price)}</span>
          </div>`).join('')}
        </details>` : '';
      $('#cal-body').innerHTML = `
        <div class="cal-sum">${sum}</div>
        ${calMonthsHtml()}
        ${topMovesHtml}
        <div class="cal-nav">
          <button class="btn sec" onclick="calGo('${prev}')" ${prev?'':'disabled'}>‹</button>
          <span class="cal-title">${monthName}</span>
          <div style="display:flex;gap:6px;align-items:center">
            <button class="btn sec" onclick="calViewCycle()" title="Ansicht umschalten: Preis, Bewegung seit dem letzten Abruf, Vergleich mit dem Vorjahr">${calViewLabel()}</button>
            <button class="btn sec" onclick="calGo('${next}')" ${next?'':'disabled'}>›</button>
          </div>
        </div>
        ${calMonthAvgLine()}
        <div class="cal-grid head">${['Mo','Di','Mi','Do','Fr','Sa','So'].map(w=>`<div class="cal-wd">${w}</div>`).join('')}</div>
        <div class="cal-grid">${cells}</div>
        <div id="cal-day-chart" class="cal-day-chart"></div>
        <div class="cal-legend">
          <span><i class="lg-cheap"></i>${PIG}günstigster Termin</span>
          <span><i class="lg-pricey"></i>teuerster Termin</span>
          <span><i class="lg-track"></i>günstigster in deinem Zeitraum</span>
          <span><i class="lg-out"></i>außerhalb deines Zeitraums</span>
          <span><i class="lg-past"></i>abgereist – letzter bekannter Preis</span>
          ${Object.keys(lastYear).length ? '<span><i class="lg-lastyear"></i>Vorjahr-Ansicht: rot = teurer als vor 52 Wochen, grün = günstiger</span>' : ''}
          <span><span class="ampel g"></span>→<span class="ampel r"></span> günstig→teuer · Klick: auf tui.com öffnen · Rechtsklick: als neues Angebot tracken · <svg class="i"><use href="#i-trend"/></svg>: Preisverlauf dieses Tages</span>
        </div>${calFooter(job)}`;
    }

    async function addOffer(){
      const url = $('#new-url').value.trim();
      const label = $('#new-label').value.trim();
      if(!url){ toast('Bitte eine URL eingeben'); return; }
      const r = await fetch(api('/api/offers'), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({url,label})});
      if(r.status===409){ toast('Dieses Angebot wird bereits verfolgt'); return; }
      if(r.status===400){ toast('Keine gültige tui.com-URL'); return; }
      if(!r.ok){ toast('Fehler beim Hinzufügen'); return; }
      $('#new-url').value=''; $('#new-label').value='';
      toast('Hinzugefügt – wird geprüft…');
      loadOffers();
    }
    // Archivieren behält die Daten, Löschen nicht — das steht genau da, wo man es braucht.
    const DEL_HINT = '\n\nDamit gehen auch der gesammelte Preiskalender und die Auswertung im Saison-Dashboard verloren.';
    async function delOffer(id){
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      if(!confirm('Dieses Angebot inklusive Verlauf unwiderruflich löschen?' + DEL_HINT
        + (o.archived ? ' Solange es im Archiv bleibt, sammelt es weiter Preise.'
                      : ' Wenn du die Daten behalten willst, archiviere es stattdessen.'))) return;
      await fetch(api('/api/offers/'+id), {method:'DELETE'});
      loadOffers();
    }
    async function setTarget(id){
      const el = document.getElementById('tgt-'+id);
      const val = el && el.value.trim() ? parseFloat(el.value) : null;
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({target_price: val})});
      toast(val ? ('Wunschpreis gesetzt: '+eur(val)) : 'Wunschpreis entfernt');
      loadOffers();
    }
    async function setBooked(id){
      const el = document.getElementById('book-'+id);
      const val = el && el.value.trim() ? parseFloat(el.value) : null;
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({booked_price: val})});
      toast(val ? ('Gebuchter Preis gesetzt: '+eur(val)) : 'Gebuchter Preis entfernt');
      lastSig=null; loadOffers();
    }
    async function renameOffer(id){
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      const v = prompt('Eigener Name für dieses Angebot (leer = Hotelname verwenden):', o.label || '');
      if(v===null) return;
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({label: v.trim()})});
      toast('Name gespeichert'); loadOffers();
    }
    // Tag-Auswahl statt prompt(): vorhandene Tags aller Angebote anklicken, neue unten
    // eintippen. Tag-Texte nur per data-i + Delegation, nie ins onclick (freier Text).
    function closeTagPick(){ const b=$('#tag-pick'); if(b) b.remove(); }
    document.addEventListener('mousedown', e=>{ const b=$('#tag-pick'); if(b && !b.contains(e.target)) closeTagPick(); });
    document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeTagPick(); });
    function addTag(id, ev){
      closeTagPick();
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      const have = new Set(o.tags||[]);
      const all = [...new Set((curOffers||[]).flatMap(x=>x.tags||[]))]
        .filter(t=>!have.has(t)).sort((a,b)=>a.localeCompare(b,'de'));
      const box = document.createElement('div');
      box.id = 'tag-pick'; box.className = 'tag-pick';
      box.innerHTML = `<div class="tag-row">${all.map((t,i)=>`<span class="tag-pill" data-i="${i}">${esc(t)}</span>`).join('')
          || '<span class="hint">Noch keine weiteren Tags vorhanden</span>'}</div>
        <input type="text" placeholder="Neuer Tag (z. B. Strand), Enter" maxlength="40">`;
      box.addEventListener('click', e=>{ const p=e.target.closest('[data-i]'); if(p) saveTag(id, all[+p.dataset.i]); });
      const inp = box.querySelector('input');
      inp.addEventListener('keydown', e=>{ if(e.key==='Enter' && inp.value.trim()) saveTag(id, inp.value.trim()); });
      document.body.appendChild(box);
      const r = ev.target.getBoundingClientRect();
      box.style.left = Math.max(8, Math.min(r.left, innerWidth - box.offsetWidth - 8)) + 'px';
      box.style.top = (r.bottom + 6 + box.offsetHeight > innerHeight ? Math.max(8, r.top - 6 - box.offsetHeight) : r.bottom + 6) + 'px';
      // Auf dem Handy nicht fokussieren: die Tastatur würde die Auswahl verdecken
      if(matchMedia('(pointer:fine)').matches) inp.focus();
    }
    async function saveTag(id, v){
      closeTagPick();
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      const tags = Array.from(new Set([...(o.tags||[]), v]));
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({tags})});
      toast('Tag hinzugefügt'); loadOffers();
    }
    async function removeTag(id, tag){
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      const tags = (o.tags||[]).filter(t=>t!==tag);
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({tags})});
      toast('Tag entfernt'); loadOffers();
    }
    async function togglePause(id, paused){
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({paused: !paused})});
      toast(paused ? 'Tracking fortgesetzt' : 'Tracking pausiert'); loadOffers();
    }
    async function toggleNotifyMuted(id, muted){
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({notify_muted: !muted})});
      toast(muted ? 'Benachrichtigungen aktiviert' : 'Benachrichtigungen stummgeschaltet'); loadOffers();
    }
    // Preisverlauf-Karte: dort kommen nur noch Kalender-Meldungen, also schaltet ihre Glocke diese
    async function toggleCardCalMuted(id, muted){
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({notify_calendar_muted: !muted})});
      toast(muted ? 'Kalender-Benachrichtigungen aktiviert' : 'Kalender-Benachrichtigungen stummgeschaltet'); loadOffers();
    }
    async function toggleCalendarMuted(){
      if(calId==null) return;
      const o = (curOffers||[]).find(x=>x.id===calId) || {};
      const muted = !o.notify_calendar_muted;
      await fetch(api('/api/offers/'+calId), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({notify_calendar_muted: muted})});
      toast(muted ? 'Kalender-Benachrichtigungen stummgeschaltet' : 'Kalender-Benachrichtigungen aktiviert');
      await loadOffers();
      updateCalNotifyBell();
    }
    function updateCalNotifyBell(){
      const o = (curOffers||[]).find(x=>x.id===calId) || {};
      const bell = $('#cal-notify-bell');
      if(!bell) return;
      bell.innerHTML = o.notify_calendar_muted ? '<svg class="i"><use href="#i-bell-off"/></svg>' : '<svg class="i"><use href="#i-bell"/></svg>';
      bell.title = o.notify_calendar_muted
        ? 'Kalender-Benachrichtigungen (HA/Telegram) stummgeschaltet – klicken zum Aktivieren'
        : 'Kalender-Benachrichtigungen (HA/Telegram) aktiv – klicken zum Stummschalten';
    }
    async function archiveOffer(id){
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({archived: true})});
      toast('Ins Archiv gelegt'); loadOffers();
    }
    async function setHistoryOnly(id, on, fromArchive){
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'},
        body:JSON.stringify(fromArchive ? {history_only: on, archived: false} : {history_only: on})});
      const o = (curOffers||[]).find(x=>x.id===id) || {};
      toast(on ? (fromArchive ? 'In den Preisverlauf verschoben' : 'In den Preisverlauf verschoben – Messreihe läuft weiter')
               : (o.archived ? 'Ins Archiv verschoben' : 'Zurück in den Angeboten')); loadOffers();
    }
    async function unarchiveOffer(id){
      await fetch(api('/api/offers/'+id), {method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify({archived: false})});
      toast('Reaktiviert – wird wieder verfolgt'); loadOffers();
    }
    async function exportCsv(){
      if(histId==null) return;
      try {
        const r = await fetch(api('/api/history/'+histId+'/csv'));
        const blob = await r.blob();
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = 'tuiwatch_'+histId+'.csv';
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
      } catch(e){ toast('Export fehlgeschlagen'); }
    }
    async function resetOffer(id){
      if(!confirm('Alle bisher getrackten Preise dieses Angebots löschen und neu bei null beginnen?' + DEL_HINT)) return;
      await fetch(api('/api/reset/'+id), {method:'POST'});
      toast('Zurückgesetzt – wird neu geprüft…');
      loadOffers();
    }
    async function checkOne(id){ await fetch(api('/api/check/'+id), {method:'POST'}); toast('Prüfung gestartet…'); loadOffers(); }
    async function checkAll(){
      const r = await fetch(api('/api/check-now'), {method:'POST'});
      if(r.status===429){ const d = await r.json().catch(()=>({})); toast('Bitte kurz warten ('+(d.retry_after||60)+'s) — läuft schon eine Prüfung'); return; }
      toast('Alle Angebote werden geprüft…'); loadOffers();
    }

    async function sendEmail(){
      await openEmailModal(null);
    }
    let emailIds = null;    // null = alle aktiven Angebote, Array = Sammelaktion
    let emailMode = 'offers';  // 'offers' | 'ai' — steuert, wohin submitEmail() sendet
    async function _openEmailModalCommon(){
      let cfg; try { cfg = await fetch(api('/api/email')).then(r=>r.json()); } catch(e){ cfg = {configured:false}; }
      if(!cfg.configured){ toast('SMTP ist nicht konfiguriert (Add-on-Optionen)'); return false; }
      $('#email-to').value = localStorage.getItem('tw-mailto') || cfg.default_to || '';
      await ncLoad(false);
      // über anderen Modals (z.B. Reisen-Zusammenfassung) geöffnet -> gleicher
      // z-index wie alle .modal-bg, DOM-Reihenfolge würde sonst dahinter landen
      $('#email-bg').style.zIndex = 60;
      $('#email-bg').classList.add('show');
      return true;
    }
    async function openEmailModal(ids){
      emailMode = 'offers';
      emailIds = ids;
      await _openEmailModalCommon();
    }
    async function openAiEmailModal(){
      if(aiCurrentId == null){ toast('Diese Analyse kann noch nicht per E-Mail versendet werden'); return; }
      emailMode = 'ai';
      await _openEmailModalCommon();
    }
    async function openSearchEmailModal(){
      if(!srchResults.length){ toast('Keine Treffer zum Versenden'); return; }
      emailMode = 'search';
      await _openEmailModalCommon();
    }
    async function openClimateEmailModal(){
      if(!climateData || !climateData.found){ toast('Noch keine Klimatabelle geladen'); return; }
      emailMode = 'climate';
      await _openEmailModalCommon();
    }
    function closeEmailModal(){ $('#email-bg').classList.remove('show'); $('#email-bg').style.zIndex = ''; }

    // ── Nextcloud-Kontakte im E-Mail-Dialog ─────────────────────────────────
    // Bewusst eine eigene Liste statt <datalist>: Firefox zeigt dort nur den
    // `value` (die Adresse), nie den Namen, und unterdrueckt die Vorschlaege
    // ganz, wenn im Feld schon ein Standard-Empfaenger steht. Dazu legen sich
    // Passwortmanager (Bitwarden) mit ihrem Overlay ueber das Feld. Eine sicht-
    // bare Liste unter dem Feld ist von all dem unabhaengig.
    let ncContacts = [];      // [{name, email}] aus /api/contacts
    let ncConfigured = false; // Adressbuch in den Einstellungen hinterlegt?
    let ncShown = [];         // aktuell angezeigte (gefilterte) Teilmenge
    let ncSel = -1;           // Tastatur-Auswahl innerhalb von ncShown
    let ncOpen = false;       // Liste aufgeklappt?

    async function ncLoad(force){
      const box = $('#nc-box');
      try {
        const c = await fetch(api('/api/contacts' + (force ? '?refresh=1' : ''))).then(r=>r.json());
        ncConfigured = !!c.configured;
        ncContacts = (ncConfigured && Array.isArray(c.contacts)) ? c.contacts : [];
      } catch(e){ ncConfigured = false; ncContacts = []; }
      // Kein Adressbuch hinterlegt: gar keinen Block zeigen, der Dialog bleibt fuer
      // Freitext-Empfaenger so schlicht wie bisher. Hinterlegt, aber leer: Block
      // bleibt sichtbar und sagt, dass nichts ankam — sonst sieht es aus wie "kein
      // Adressbuch eingerichtet", obwohl nur der Abruf scheiterte.
      box.hidden = !ncConfigured;
      ncOpen = false;
      ncFilter();
    }

    async function ncReload(){
      $('#nc-toggle').textContent = 'Adressbuch wird geladen…';
      await ncLoad(true);
      if(!ncContacts.length) toast('Adressbuch nicht erreichbar — siehe API-Status');
    }

    function ncToggle(){
      ncOpen = !ncOpen;
      ncRender();
    }

    function ncFilter(){
      const q = ($('#email-to').value || '').trim().toLowerCase();
      ncShown = q ? ncContacts.filter(k =>
        (k.name || '').toLowerCase().includes(q) || (k.email || '').toLowerCase().includes(q)) : ncContacts;
      // Beim Tippen automatisch aufklappen, solange etwas passt — aber nicht,
      // wenn die Eingabe bereits genau eine Adresse aus der Liste ist (dann ist
      // die Auswahl erledigt und die Liste nur noch im Weg).
      if(q && ncShown.length && !ncContacts.some(k => (k.email||'').toLowerCase() === q)) ncOpen = true;
      ncSel = -1;
      ncRender();
    }

    function ncRender(){
      const list = $('#nc-list'), tog = $('#nc-toggle');
      if(!list || !tog) return;
      const total = ncContacts.length, shown = ncShown.length;
      tog.textContent = !total
        ? 'Adressbuch — keine Kontakte geladen (↻ erneut versuchen)'
        : (ncOpen ? '▾ ' : '▸ ') + 'Adressbuch — '
          + (shown === total ? total + ' Kontakte' : shown + ' von ' + total + ' passen');
      if(!total){ list.hidden = true; return; }
      list.hidden = !ncOpen;
      if(!ncOpen) return;
      list.innerHTML = shown
        ? ncShown.map((k, i) => `<div class="nc-row${i===ncSel?' sel':''}" data-nc="${i}">`
            + `<span class="nc-name">${esc(k.name || '(ohne Namen)')}</span>`
            + `<span class="nc-mail">${esc(k.email)}</span></div>`).join('')
        : '<div class="nc-none">Kein Kontakt passt zur Eingabe.</div>';
    }

    function ncPick(i){
      const k = ncShown[i];
      if(!k) return;
      $('#email-to').value = k.email;
      ncOpen = false;
      ncSel = -1;
      ncRender();
      $('#email-to').focus();
    }

    function ncKey(e){
      if(e.key === 'ArrowDown' || e.key === 'ArrowUp'){
        if(!ncShown.length) return;
        e.preventDefault();
        if(!ncOpen){ ncOpen = true; }
        ncSel += (e.key === 'ArrowDown' ? 1 : -1);
        if(ncSel < 0) ncSel = ncShown.length - 1;
        if(ncSel >= ncShown.length) ncSel = 0;
        ncRender();
        const row = $('#nc-list').querySelector('.nc-row.sel');
        if(row) row.scrollIntoView({block:'nearest'});
        return;
      }
      if(e.key === 'Escape' && ncOpen){ e.preventDefault(); ncOpen = false; ncRender(); return; }
      if(e.key === 'Enter'){
        // Enter waehlt den markierten Kontakt, sonst sendet es wie bisher
        if(ncOpen && ncSel >= 0){ e.preventDefault(); ncPick(ncSel); return; }
        submitEmail();
      }
    }

    // Delegation: die Zeilen entstehen bei jedem Filtern neu, einzeln gebundene
    // Zuhoerer waeren danach verwaist. Adresse steht in data-nc als Index, nie
    // als Text im onclick.
    document.addEventListener('click', e => {
      const row = e.target.closest && e.target.closest('#nc-list .nc-row');
      if(row) ncPick(parseInt(row.dataset.nc, 10));
    });
    $('#email-bg').addEventListener('click', e=>{ if(e.target.id==='email-bg') closeEmailModal(); });
    async function submitEmail(){
      const to = $('#email-to').value;
      if(!to.trim()){ toast('Kein Empfänger angegeben'); return; }
      localStorage.setItem('tw-mailto', to.trim());
      closeEmailModal();
      if(emailMode === 'ai') return submitAiEmail(to.trim());
      if(emailMode === 'trips') return submitTripSummaryEmail(to.trim());
      if(emailMode === 'search') return submitSearchEmail(to.trim());
      if(emailMode === 'climate') return submitClimateEmail(to.trim());
      if(emailMode === 'guide') return submitGuideEmail(to.trim());
      toast('E-Mail wird gesendet…');
      const body = {to: to.trim()};
      if(emailIds) body.ids = emailIds;
      const r = await fetch(api('/api/email'), {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
      if(r.ok){ const d=await r.json(); toast('E-Mail an '+d.to+' gesendet ('+d.count+' Angebote)'); }
      else { const d=await r.json().catch(()=>({})); toast(d.error==='no_offers'?'Keine (aktiven) Angebote vorhanden':d.error==='send_failed'?'Versand fehlgeschlagen – Einstellungen prüfen':d.error==='no_recipient'?'Kein Empfänger':'E-Mail-Fehler'); }
    }
    async function submitAiEmail(to){
      toast('KI-Analyse wird gesendet…');
      let r; try {
        r = await fetch(api('/api/ai/email'), {method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({id: aiCurrentId, to})});
      } catch(e){ toast('Versand fehlgeschlagen'); return; }
      if(r.ok){ toast('KI-Analyse an '+to+' gesendet'); }
      else { const d=await r.json().catch(()=>({})); toast(d.error==='send_failed'?'Versand fehlgeschlagen – Einstellungen prüfen':d.error==='no_recipient'?'Kein Empfänger':d.error==='not_found'?'Analyse nicht gefunden':'Fehler beim Versand'); }
    }
    // Markierte Auswahl (sr-cmp-chk, geteilt mit KI-Vergleich) versenden, sonst die
    // komplette aktuelle Trefferliste.
    async function submitSearchEmail(to){
      const rows = srCmpSelected.size ? srchResults.filter(r=>srCmpSelected.has(r._key)) : srchResults;
      if(!rows.length){ toast('Keine Treffer zum Versenden'); return; }
      toast('E-Mail wird gesendet…');
      let r; try {
        r = await fetch(api('/api/search/email'), {method:'POST', headers:{'Content-Type':'application/json'},
          body: JSON.stringify({to, results: rows, dest: srchDest ? srchDest.label : '',
                                criteria: srchCriteria || undefined})});
      } catch(e){ toast('Versand fehlgeschlagen'); return; }
      if(r.ok){ const d=await r.json(); toast('E-Mail an '+d.to+' gesendet ('+d.count+' Treffer)'); }
      else { const d=await r.json().catch(()=>({})); toast(d.error==='send_failed'?'Versand fehlgeschlagen – Einstellungen prüfen':d.error==='no_recipient'?'Kein Empfänger':d.error==='no_results'?'Keine Treffer':'Fehler beim Versand'); }
    }
    // Verschickt die GESPEICHERTE Tabelle — der Server liest sie aus der Datenbank,
    // kein KI-Aufruf. Die Monate des Reisezeitraums gehen mit, damit sie in der Mail
    // genauso hervorgehoben sind wie im Fenster.
    async function submitClimateEmail(to){
      if(!climateData){ toast('Noch keine Klimatabelle geladen'); return; }
      toast('E-Mail wird gesendet…');
      let r; try {
        r = await fetch(api('/api/climate/'+climateData.giata+'/email'), {method:'POST',
          headers:{'Content-Type':'application/json'},
          body: JSON.stringify({to, months: climateFromSearch ? searchMonths() : []})});
      } catch(e){ toast('Versand fehlgeschlagen'); return; }
      if(r.ok){ toast('Klimatabelle an '+to+' gesendet'); }
      else { const d=await r.json().catch(()=>({}));
        toast(d.error==='send_failed'?'Versand fehlgeschlagen – Einstellungen prüfen'
          :d.error==='no_recipient'?'Kein Empfänger'
          :d.error==='not_found'?'Keine gespeicherte Klimatabelle'
          :d.error==='smtp_not_configured'?'SMTP nicht konfiguriert':'Fehler beim Versand'); }
    }
    async function sendDigest(){
      toast('Wochenüberblick wird gesendet…');
      try{
        const r = await fetch(api('/api/digest'), {method:'POST'});
        const d = await r.json().catch(()=>({}));
        if(d.sent) toast('Wochenüberblick gesendet');
        else toast(d.note || 'Nichts zu senden');
      }catch(e){ toast('Versand fehlgeschlagen'); }
    }
    async function backupOffers(){
      try {
        const r = await fetch(api('/api/backup')); const blob = await r.blob();
        // Bewusst NICHT an document.body anhängen: das DOM-Insert+Remove um den
        // synthetischen Klick herum ist ein bekannter Ausloeser dafuer, dass Chrome
        // danach den :hover-Tracking-Zustand fuer andere Elemente auf der Seite
        // "verliert" (behebbar nur durch Reload oder echte Mausbewegung) — ein
        // losgeloestes <a> reicht für .click() mit download-Attribut völlig aus.
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = 'tuiwatch-backup.zip'; a.click(); URL.revokeObjectURL(a.href);
        toast('Backup heruntergeladen');
      } catch(e){ toast('Backup fehlgeschlagen'); }
    }
    async function restoreOffers(input){
      const f = input.files && input.files[0]; input.value=''; if(!f) return;
      return postRestore(f, {});
    }
    // Ein Restore kann Rueckfragen ausloesen: Datenbank, Einstellungen, Schluessel
    // ersetzen. Beantwortet der Benutzer eine davon, laeuft derselbe Upload noch
    // einmal mit dem Zusatzfeld. Ist die Datenbank schon ersetzt, steht dabei
    // `db=keep`, sonst liefe der Tausch ein zweites Mal. Alte JSON-Backups ergaenzen
    // nur Fehlendes, dort ist der zweite Lauf ohnehin folgenlos.
    async function postRestore(f, extra){
      extra = extra || {};
      const fd = new FormData(); fd.append('file', f);
      Object.keys(extra).forEach(k => fd.append(k, extra[k]));
      let r; try { r = await fetch(api('/api/restore'), {method:'POST', body:fd}); }
      catch(e){ toast('Wiederherstellung fehlgeschlagen'); return; }
      if(r.status===413){ toast('Backup-Datei zu groß bzw. verdächtig stark komprimiert'); return; }
      if(r.status===409){
        const d = await r.json().catch(()=>({}));
        if(d.error !== 'confirm_replace'){
          toast('Es läuft gerade eine Preisprüfung — bitte in einer Minute noch einmal versuchen'); return;
        }
        if(!confirm('Dieses Backup ersetzt ALLE Daten in TUIWatch: Angebote, Preisverläufe, Reisen, Suchen und KI-Verlauf. '
                  + 'Was nach dem Backup dazukam, ist danach nicht mehr da.\n\n'
                  + 'Der jetzige Stand wird vorher automatisch im Backup-Ordner gesichert. Fortfahren?')) return;
        toast('Wiederherstellung läuft…');
        return postRestore(f, Object.assign({}, extra, {db:'replace'}));
      }
      if(r.status===403){
        const d = await r.json().catch(()=>({}));
        toast(KEY_ERR[d.error] || 'Passwort falsch'); return;
      }
      if(!r.ok){
        const d = await r.json().catch(()=>({}));
        toast(d.error === 'safety_backup' ? 'Abgebrochen: Der jetzige Stand ließ sich nicht sichern. Es wurde nichts geändert'
            : d.error === 'invalid' ? 'Das ist kein brauchbares TUIWatch-Backup. Es wurde nichts geändert'
            : 'Wiederherstellung fehlgeschlagen');
        return;
      }
      const d = await r.json();
      if(d.replaced) extra = Object.assign({}, extra, {db:'keep'});
      const parts = extra.db === 'keep' && !d.replaced ? [] : [d.added+' Angebote'];
      if(d.trips) parts.push(d.trips+' Reisen');
      if(d.searches) parts.push(d.searches+' Suchen');
      if(d.ai_history) parts.push(d.ai_history+' KI-Verlauf');
      if(d.settings) parts.push(d.settings+' KI-Einstellungen');
      if(d.options_restored) parts.push('Einstellungen');
      if(d.key_restored) parts.push('Schlüssel');
      if(parts.length) toast('Wiederhergestellt: '+parts.join(', ')+(d.skipped?(' ('+d.skipped+' übersprungen)'):''));
      loadOffers();
      if(d.key_error === 'exists' && extra.replace_key !== '1'){
        if(confirm('Im Backup steckt ein anderer Schlüssel als der hier hinterlegte. Wird er ersetzt, '
                 + 'sind die bisher gespeicherten Zugangsdaten unwiderruflich unlesbar. Ersetzen?'))
          return postRestore(f, Object.assign({}, extra, {replace_key:'1'}));
      } else if(d.key_error === 'passphrase_missing'){
        toast('Im Backup steckt ein Schlüssel — zum Einspielen „Backup mit Schlüssel einspielen“ im Einstellungen-Dialog nutzen');
      } else if(d.key_error){
        toast(KEY_ERR[d.key_error] || 'Schlüssel aus dem Backup nicht übernommen');
      }
      if(d.options_skipped && extra.replace_settings !== '1'){
        if(confirm('Das Backup enthält Einstellungen, auf diesem System liegen aber schon welche. '
                 + 'Sollen die gespeicherten Einstellungen durch die aus dem Backup ersetzt werden?')){
          // Ersetzt auch die gespeicherten Zugangsdaten — deshalb Passwort bestätigen
          const pw = extra.password || prompt('Zur Bestätigung das Login-Passwort von TUIWatch eingeben:');
          if(!pw) return;
          return postRestore(f, Object.assign({}, extra, {replace_settings:'1', password: pw}));
        }
      }
    }

    function renderOverview(offers){
      const el = $('#overview'); if(!el) return;
      offers = offers || [];
      const archived = offers.filter(o=>o.archived && !o.history_only);
      const histOnly = offers.filter(o=>o.history_only);
      const active = offers.filter(o=>!o.archived && !o.history_only);
      // Archiv-/Preisverlauf-Zähler an den Umschaltern
      const ac = $('#arch-count'); if(ac) ac.textContent = archived.length ? '('+archived.length+')' : '';
      const hc = $('#hist-count'); if(hc) hc.textContent = histOnly.length ? '('+histOnly.length+')' : '';
      if(!offers.length){ el.style.display='none'; el.innerHTML=''; return; }
      const ok = active.filter(o=>o.price!=null && o.ok);
      let html = '<b>'+active.length+'</b> Angebote';
      if(ok.length){
        const cheap = ok.reduce((a,b)=>b.price<a.price?b:a);
        html += ' · günstigstes: <b>'+esc(cheap.label||cheap.hotel||'')+'</b> '+eur(cheap.price);
        const below = ok.filter(o=>o.target_price && o.price<=o.target_price).length;
        if(below) html += ' · <span style="color:var(--green);font-weight:600">'+below+' unter Wunschpreis</span>';
      }
      const paused = active.filter(o=>o.paused).length;
      if(paused) html += ' · '+paused+' pausiert';
      if(histOnly.length) html += ' · '+histOnly.length+' im Preisverlauf-Tracking';
      if(archived.length) html += ' · '+archived.length+' archiviert';
      el.innerHTML = html; el.style.display='block';
    }

    // ── API-Selbsttest ──────────────────────────────────────────────────────
    let healthData = null;
    function setHealthDot(d){
      const dot = $('#hc-dot'); if(!dot) return;
      if(!d || !d.checks || !d.checks.length){
        if(d && d.running){ dot.className='wait'; dot.textContent='prüft…'; }
        else { dot.className='wait'; dot.textContent='–'; }
        return;
      }
      const bad = d.checks.filter(c=>!c.ok);
      if(!bad.length){ dot.className='ok'; dot.textContent='OK'; }
      else if(d.ok){ dot.className='warn'; dot.textContent=bad.length+' Hinweis'+(bad.length>1?'e':''); }
      else { dot.className='bad'; dot.textContent=bad.length+' Fehler'; }
    }
    function renderHealthBody(d){
      const sub=$('#hc-sub'), body=$('#hc-body');
      if(d && d.running && (!d.checks||!d.checks.length)){
        sub.textContent='Prüfung läuft…'; body.innerHTML=progBar('Endpunkte werden geprüft…',0,0); return;
      }
      if(!d || !d.checks || !d.checks.length){
        sub.textContent=''; body.innerHTML='<div class="empty">Noch kein Testergebnis. Auf „Erneut prüfen" klicken.</div>'; return;
      }
      sub.innerHTML = (d.ok?'Alle kritischen Endpunkte funktionieren.':'Es gibt Probleme bei kritischen Endpunkten.')
        + (d.ts?(' · zuletzt: '+new Date(d.ts*1000).toLocaleString('de-DE')):'');
      body.innerHTML = d.checks.map(c=>
        '<div class="hc-row '+(c.ok?'ok':'bad')+'"><span class="hc-name">'+esc(c.name)
        +(c.critical?' <span class="hc-detail">(kritisch)</span>':'')
        +'</span><span class="hc-detail">'+esc(c.ok?c.detail:('Fehler: '+c.detail))+'</span></div>').join('');
    }
    async function loadHealth(){
      try{ const r=await fetch(api('/api/healthcheck'));
        if(r.status===401){ location.reload(); return; }
        if(!r.ok) return;
        healthData=await r.json(); setHealthDot(healthData);
        if($('#hc-bg').classList.contains('show')) renderHealthBody(healthData);
      }catch(e){}
    }
    function openHealth(){
      $('#hc-bg').classList.add('show');
      renderHealthBody(healthData);
      if(!healthData || !healthData.checks || !healthData.checks.length) runHealth();
    }
    async function runHealth(){
      $('#hc-dot').className='wait'; $('#hc-dot').textContent='prüft…';
      renderHealthBody({running:true});
      try{ const r=await fetch(api('/api/healthcheck'),{method:'POST'});
        healthData=await r.json();
      }catch(e){ healthData={ok:false,checks:[],note:'Anfrage fehlgeschlagen'}; }
      setHealthDot(healthData); renderHealthBody(healthData);
    }

    $('#add-btn').addEventListener('click', addOffer);
    $('#new-url').addEventListener('keydown', e=>{ if(e.key==='Enter') addOffer(); });
    $('#new-label').addEventListener('keydown', e=>{ if(e.key==='Enter') addOffer(); });
    $('#check-all').addEventListener('click', checkAll);

    // Aufklappmenüs: <details> klappt selbst auf und zu, schließt sich aber nicht
    // von allein. Über Delegation, weil die Zeilenmenüs der Angebotskarten bei
    // jedem Neuzeichnen der Liste neu entstehen — einzeln gebundene Zuhörer
    // wären danach verwaist.
    (function(){
      const alle = () => document.querySelectorAll('details.more[open], details.row-more[open]');
      const zu = außer => alle().forEach(d => { if(d !== außer) d.open = false; });
      document.addEventListener('click', e => {
        const auf = e.target.closest('details.more > summary, details.row-more > summary');
        if(auf){ zu(auf.parentElement); return; }          // nur eines offen halten
        if(e.target.closest('.mm-item')){ zu(null); return; }  // nach der Auswahl schließen
        alle().forEach(d => { if(!d.contains(e.target)) d.open = false; });
      });
      document.addEventListener('keydown', e => {
        if(e.key !== 'Escape') return;
        const offen = alle();
        if(!offen.length) return;
        offen.forEach(d => { d.open = false; });
        const s = offen[0].querySelector('summary'); if(s) s.focus();
      });
    })();
    // Entprellt: renderAll baut die ganze Liste neu — nicht bei jedem Tastendruck.
    let searchDebounce = null;
    $('#search').addEventListener('input', e=>{
      searchTerm = e.target.value;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(()=>renderAll(curOffers||[]), 200);
    });

    // ── ✕ zum Leeren in Suchfeldern ────────────────────────────────────────────
    // Generisch statt pro Feld: jedes Text-/Suchfeld mit „Such…"/🔍 im Placeholder
    // bekommt beim ersten Fokus ein ✕ (deckt auch dynamisch gerenderte Felder ab,
    // z. B. Reiseziel-Picker). Klick leert + feuert 'input', damit Filter/Listen
    // sofort mitziehen.
    function attachClearX(inp){
      if(!inp || inp.dataset.clearx) return;
      inp.dataset.clearx = '1';
      const wrap = document.createElement('span');
      wrap.className = 'clearx-wrap';
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(inp);
      const x = document.createElement('span');
      x.className = 'clearx'; x.textContent = '✕'; x.title = 'Feld leeren';
      x.addEventListener('mousedown', e=>e.preventDefault());   // Fokus im Feld halten
      x.addEventListener('click', ()=>{ inp.value=''; inp.dispatchEvent(new Event('input', {bubbles:true})); inp.focus(); });
      wrap.appendChild(x);
      const upd = ()=>{ x.style.display = inp.value ? '' : 'none'; };
      inp.addEventListener('input', upd);
      upd();
    }
    document.addEventListener('focusin', e=>{
      const el = e.target;
      if(el.tagName==='INPUT' && (el.type==='text'||el.type==='search')
         && /such|🔍/i.test(el.placeholder||'')) attachClearX(el);
    });
    attachClearX($('#search'));   // Hauptsuche sofort sichtbar, nicht erst beim Fokus

    $('#sort').value = sortMode;
    $('#sort').addEventListener('change', e=>{ sortMode = e.target.value; localStorage.setItem('tw-sort', sortMode); renderAll(curOffers||[]); });
    // Archiv und Preisverlauf sind exklusive Ansichten (nur diese Angebote) und
    // schließen sich gegenseitig aus — beide an wäre eine leere Schnittmenge.
    function setViewFilter(which, on){
      showArchived = which==='archived' ? on : (on ? false : showArchived);
      showHistOnly = which==='hist'     ? on : (on ? false : showHistOnly);
      localStorage.setItem('tw-show-archived', showArchived?'1':'0');
      localStorage.setItem('tw-show-histonly', showHistOnly?'1':'0');
      $('#show-archived').checked = showArchived;
      $('#show-histonly').checked = showHistOnly;
      renderAll(curOffers||[]);
    }
    if(showArchived && showHistOnly) showArchived = false;   // Altstand aus localStorage
    $('#show-archived').checked = showArchived;
    $('#show-archived').addEventListener('change', e=>setViewFilter('archived', e.target.checked));
    $('#show-histonly').checked = showHistOnly;
    $('#show-histonly').addEventListener('change', e=>setViewFilter('hist', e.target.checked));

    if('serviceWorker' in navigator){ try{ navigator.serviceWorker.register((G.base||'')+'/sw.js', {scope:(G.base||'')+'/'}); }catch(e){} }

    loadOffers();
    startBootWatch();
    startStartupWatch();
    // Nicht pollen, solange der Tab im Hintergrund liegt: niemand sieht die Liste,
    // und beim Zurueckwechseln laedt der visibilitychange-Handler sie ohnehin sofort
    // neu. Der Timer laeuft weiter, er schickt nur keine Anfragen.
    setInterval(()=>{ if(!document.hidden) loadOffers(); }, 5000);
    loadHealth();
    updateAktionBtn();
    setInterval(whenVisible(updateAktionBtn), 600000);   // Button-Leuchten alle 10 min aktualisieren
    updateTrendBtn();
    setInterval(whenVisible(updateTrendBtn), 600000);
    setInterval(whenVisible(loadHealth), 60000);

    // ── Countdown zur nächsten Reise (Header) ─────────────────────────────────
    let nextTrip = null;
    async function loadNextTrip(){
      try { const d = await fetch(api('/api/trips/next')).then(r=>r.json()); nextTrip = d.trip||null; }
      catch(e){ nextTrip = null; }
      renderTripCountdown();
    }
    function renderTripCountdown(){
      const box = $('#trip-countdown');
      if(!nextTrip){ box.style.display='none'; return; }
      box.style.display='inline-flex';
      $('#tc-dest').textContent = nextTrip.destination || 'Nächste Reise';
      const diff = new Date(nextTrip.departure).getTime() - Date.now();
      if(diff <= 0){ $('#tc-time').textContent = 'Gute Reise!'; return; }
      const mins = Math.floor(diff/60000);
      const d = Math.floor(mins/1440), h = Math.floor((mins%1440)/60), m = mins%60;
      const parts = [];
      if(d) parts.push(d+' Tag'+(d===1?'':'e'));
      if(d || h) parts.push(h+' Std');
      if(!d) parts.push(m+' Min');
      $('#tc-time').textContent = 'noch '+parts.join(' ');
    }
    loadNextTrip();
    setInterval(renderTripCountdown, 30000);
    setInterval(whenVisible(loadNextTrip), 300000);

    function fmtBytes(n){
      if(n < 1024) return n+' B';
      if(n < 1024*1024) return (n/1024).toFixed(1)+' KB';
      return (n/1024/1024).toFixed(1)+' MB';
    }
    // ── Datenbank-Dialog: Umfang, Verdichten, Speicher freigeben ───────────────
    let dbStats = null;
    async function openDbDialog(){
      $('#db-bg').classList.add('show');
      $('#db-body').innerHTML = '<div class="cmp-load">Datenbank wird gelesen…</div>';
      await loadDbStats();
    }
    async function loadDbStats(){
      try { dbStats = await fetch(api('/api/db/stats')).then(r=>r.json()); }
      catch(e){ $('#db-body').innerHTML = '<div class="cmp-load" style="color:var(--amber)">Datenbank-Angaben nicht abrufbar.</div>'; return; }
      renderDbBody();
    }
    function renderDbBody(){
      const d = dbStats || {};
      const r = d.rows || {};
      const zeile = (k,v) => `<tr><td>${k}</td><td>${v}</td></tr>`;
      const n = x => (x||0).toLocaleString('de-DE');
      // "Verdichten" ist der Vorschlagswert des Dialogs, nicht die Einstellung:
      // wer nichts eingestellt hat, soll trotzdem einmalig aufräumen können.
      const monate = d.compact_months || 12;
      $('#db-body').innerHTML = `
        <table class="split-table" style="margin-bottom:12px">
          ${zeile('Belegter Platz', fmtBytes(d.bytes||0))}
          ${zeile('Davon ungenutzt (per „Speicher freigeben" rückholbar)', fmtBytes(d.reclaimable||0))}
          ${zeile('Preismessungen', n(r.price_history))}
          ${zeile('Kalender-Beobachtungen', n(r.calendar_history))}
          ${zeile('Kalender-Monatswerte', n(r.calendar_month_moves))}
          ${zeile('Ereignisse', n(r.offer_events))}
        </table>
        <div class="hint" style="margin-bottom:8px">
          <b>Verdichten</b> dünnt Verlaufszeilen aus, die älter sind als
          <input id="db-months" type="number" min="3" max="120" value="${monate}" style="width:64px"> Monate.
          Behalten werden je Tag die erste, letzte, günstigste und teuerste Preismessung
          und je Reisetag und Woche der letzte Kalenderpreis — Preisverlauf, Höchst-/Tiefstpreis,
          Kalender-Trend und Vorjahresvergleich bleiben erhalten.
          ${d.compact_months ? 'Läuft bei dir automatisch (Einstellung: ' + d.compact_months + ' Monate).'
                             : 'Automatisch passiert nichts — das steht in den Einstellungen unter „Backup".'}
        </div>
        <div id="db-preview" class="hint" style="margin-bottom:10px"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end">
          <button class="btn sec" onclick="dbCompact(false)">Vorschau</button>
          <button class="btn sec" onclick="dbCompact(true)">Jetzt verdichten</button>
          <button class="btn" onclick="dbVacuum()">Speicher freigeben</button>
        </div>`;
    }
    async function dbCompact(apply){
      const months = parseInt($('#db-months').value, 10) || 12;
      if(months < 3){ toast('Mindestens 3 Monate'); return; }
      // Vor dem Löschen wird immer erst gezeigt, was wegfällt — und nur die
      // Bestätigung dieser konkreten Zahl löst es aus.
      const vor = await fetch(api('/api/db/compact'), {method:'POST',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({months})})
        .then(r=>r.json()).catch(()=>null);
      if(!vor || vor.error){ toast('Vorschau fehlgeschlagen'); return; }
      $('#db-preview').innerHTML = vor.total
        ? `Vorschau: <b>${vor.total.toLocaleString('de-DE')}</b> Zeilen würden entfallen `
          + `(${vor.price_history.toLocaleString('de-DE')} Preismessungen, `
          + `${vor.calendar_history.toLocaleString('de-DE')} Kalender-Beobachtungen).`
        : 'Vorschau: nichts zu verdichten — es gibt keine Daten, die älter sind.';
      if(!apply || !vor.total) return;
      if(!confirm(`${vor.total.toLocaleString('de-DE')} Verlaufszeilen entfernen, die älter als `
                  + `${months} Monate sind?\n\nDas lässt sich nur aus einem Backup rückgängig machen.`)) return;
      const res = await fetch(api('/api/db/compact'), {method:'POST',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({months, apply:true})})
        .then(r=>r.json()).catch(()=>null);
      if(!res || res.error){ toast('Verdichten fehlgeschlagen'); return; }
      toast(`${res.total.toLocaleString('de-DE')} Zeilen entfernt`);
      await loadDbStats(); loadDbSize();
    }
    async function dbVacuum(){
      if(!confirm('Die Datenbank wird dabei neu geschrieben. Das dauert bei großen Dateien '
                  + 'einen Moment, und währenddessen braucht sie kurz doppelt so viel Platz.\n\nFortfahren?')) return;
      $('#db-body').innerHTML = progBar('Speicher wird freigegeben…');
      const res = await fetch(api('/api/db/vacuum'), {method:'POST'}).then(r=>r.json()).catch(()=>null);
      if(!res || res.error){ toast('Freigeben fehlgeschlagen'); await loadDbStats(); return; }
      toast(res.freed > 0 ? fmtBytes(res.freed) + ' freigegeben' : 'Nichts freizugeben');
      await loadDbStats(); loadDbSize();
    }

    async function loadDbSize(){
      try { const d = await fetch(api('/api/dbsize')).then(r=>r.json()); $('#db-size').textContent = fmtBytes(d.bytes||0); }
      catch(e){}
    }
    loadDbSize();
    setInterval(whenVisible(loadDbSize), 300000);

    async function loadTuiCalls(){
      try { const d = await fetch(api('/api/tui-calls')).then(r=>r.json()); $('#tui-calls').textContent = d.count; }
      catch(e){}
    }
    loadTuiCalls();
    setInterval(whenVisible(loadTuiCalls), 60000);

    async function loadAiUsageFooter(){
      if(!G.ai) return;
      try {
        const d = await fetch(api('/api/ai/usage')).then(r=>r.json());
        // Kein Symbol davor: textContent gibt Markup als sichtbaren Text aus, und
        // die übrigen Einträge der Fußzeile kommen seit 0.100.9 ohnehin ohne aus.
        $('#ai-usage-foot').textContent =
          'KI heute ' + fmtUsd(d.today && d.today.estimated_usd) +
          ' · Monat ' + fmtUsd(d.month && d.month.estimated_usd) +
          ' · gesamt ' + fmtUsd(d.estimated_usd);
      } catch(e){}
    }
    loadAiUsageFooter();
    setInterval(whenVisible(loadAiUsageFooter), 300000);

    const AI_PROVIDER_LABEL = { anthropic: 'Claude', gemini: 'Gemini', perplexity: 'Perplexity', litellm: 'LiteLLM' };
    let _aiNames = null;  // "Anbieter (Modell)" je Funktion und je Anbieter, für "<Name> durchsucht…" in Ladetexten
    let _aiProviderLoadPromise = null;
    function aiProviderName(key){ return (_aiNames||{})[key] || AI_PROVIDER_LABEL[key] || 'KI'; }
    // Stellt sicher, dass _aiNames gesetzt ist, bevor ein Ladetext gebaut wird
    // (verhindert Race Condition beim Seitenaufruf, bei der aiProviderName() noch 'KI' liefert)
    function ensureAiProviderLoaded(){
      if(_aiNames) return Promise.resolve();
      if(!_aiProviderLoadPromise) _aiProviderLoadPromise = loadAiProviderFooter();
      return _aiProviderLoadPromise;
    }
    async function loadAiProviderFooter(){
      if(!G.ai) return;
      try {
        const d = await fetch(api('/api/ai/provider')).then(r=>r.json());
        _aiNames = d.names;
        const el = $('#ai-provider-foot');
        if(!d.both_configured){ el.style.display = 'none'; return; }
        el.style.display = '';
        // Ohne führendes „·": die KI-Angaben stehen in einer eigenen Fußzeile, der
        // Abstand trennt sie. Als Trennzeichen wäre es beim Umbruch allein am
        // Zeilenanfang gelandet.
        el.textContent = (AI_PROVIDER_LABEL[d.active] || d.active) + ' aktiv';
      } catch(e){}
    }
    async function toggleAiProvider(){
      try {
        const cur = await fetch(api('/api/ai/provider')).then(r=>r.json());
        const list = cur.configured_providers || [];
        if(!cur.both_configured || list.length < 2) return;
        // Zyklisch zum nächsten konfigurierten Provider (feste Reihenfolge aus der API)
        const next = list[(list.indexOf(cur.active) + 1) % list.length];
        await fetch(api('/api/ai/provider'), {method:'POST',
          headers:{'Content-Type':'application/json'}, body: JSON.stringify({provider: next})});
        toast((AI_PROVIDER_LABEL[next] || next) + ' aktiv');
        await loadAiProviderFooter();
      } catch(e){ toast('Umschalten fehlgeschlagen'); }
    }
    loadAiProviderFooter();
    aiResumePendingJobs();
