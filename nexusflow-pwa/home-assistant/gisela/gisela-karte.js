// Gisela am Wandtablet. Seiten, Startseite und Vorschläge stehen in der Karten-Konfiguration.
(() => {
const SEITEN = {heute: ['Heute', 'sun'], einkauf: ['Einkauf', 'cart'], projekte: ['Projekte', 'folder']};
const VORSCHLAEGE = ['Was steht heute an?', 'Was fehlt im Einkauf?', 'Was steht morgen an?'];
const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2l2.7 12.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L22 7H5.1"/>',
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  mic: '<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
  send: '<path d="M5 12h14M12 5l7 7-7 7"/>', plus: '<path d="M5 12h14M12 5v14"/>', check: '<path d="M20 6 9 17l-5-5"/>', back: '<path d="M19 12H5M12 19l-7-7 7-7"/>'
};
const CSS = `*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
:host{--bg:#14171D;--s:#1C2028;--e:#272C36;--n:#013C4A;--nh:#0F4C5C;--h:#3B8B9E;--t:#EEF2F6;--m:#A0ACBD;--g:#2DD4BF;display:block;container-type:inline-size;background:var(--bg);color:var(--t);font:500 17px/1.35 Inter,Roboto,system-ui,sans-serif}
button,input{font:inherit;color:inherit;background:none;border:0;padding:0}button{cursor:pointer;text-align:left;user-select:none;-webkit-user-select:none}button:focus-visible,input:focus-visible{outline:2px solid #fff;outline-offset:2px}
svg.i{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none;display:block}
.seite{height:var(--hoehe,100vh);min-height:420px;padding:12px;display:grid;grid-template-columns:minmax(0,5fr) minmax(0,8fr);gap:12px}
.links,.rechts{min-height:0;min-width:0;display:flex;flex-direction:column;gap:10px}
.links{background:var(--s);border-radius:6px;padding:20px}
.kopf{display:flex;align-items:center;gap:16px;flex:none}.kopf b{font-size:24px;font-weight:650;display:block;line-height:1.2}.kopf small{font-size:15px;color:var(--m)}
.hex{width:76px;height:84px;flex:none;filter:drop-shadow(0 0 14px #2dd4bf40)}.hex path{transition:opacity .4s}.denkt .hex,.hoert .hex{animation:atmen 1.6s ease-in-out infinite}@keyframes atmen{50%{filter:drop-shadow(0 0 26px #2dd4bf99);transform:scale(1.05)}}
.verlauf{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;justify-content:safe center;padding:8px 0}.du{color:var(--m);margin:0 0 8px}.sie{font-size:23px;line-height:1.35;font-weight:550;margin:0;overflow-wrap:anywhere}
.vor{display:flex;flex-direction:column;gap:8px;flex:none}.vor button{min-height:50px;padding:8px 16px;background:var(--e);border-radius:6px}.vor button:active{background:var(--nh)}
.feld{display:flex;gap:8px;flex:none}.feld input{flex:1;min-width:0;height:56px;padding:0 16px;background:var(--e);border-radius:6px}.feld input::placeholder{color:var(--m)}
.rund{width:56px;height:56px;display:grid;place-items:center;border-radius:6px;background:var(--e);flex:none}.rund.an,.rund.los{background:var(--nh)}
nav{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);background:var(--s);border-radius:6px;overflow:hidden;flex:none}nav button{min-height:60px;display:flex;gap:10px;align-items:center;justify-content:center;color:var(--m)}nav [aria-current]{background:var(--n);color:#fff}nav em{font-style:normal;font-size:15px;opacity:.8}
.inhalt{flex:1;min-height:0;background:var(--s);border-radius:6px;padding:16px;display:flex;flex-direction:column;gap:12px;overflow:hidden}
.zwei{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:18px}.sp{min-height:0;min-width:0;display:flex;flex-direction:column;gap:10px}
h2{font-size:16px;font-weight:600;color:var(--m);margin:0;flex:none}
.roll{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:grid;align-content:start;gap:8px}.breit{grid-template-columns:repeat(2,minmax(0,1fr))}
.z{min-height:58px;width:100%;padding:8px 14px 8px 10px;display:flex;align-items:center;gap:14px;background:var(--e);border-radius:6px}.z span{min-width:0;overflow-wrap:anywhere}.z small{display:block;color:var(--m);font-size:15px}
.z i{width:32px;height:32px;border:2px solid #5d697a;border-radius:6px;flex:none;display:grid;place-items:center;color:transparent}.z i .i{width:20px;height:20px}.z.ab{color:var(--m)}.z.ab i{background:var(--h);border-color:var(--h);color:#fff}
.p{padding:12px 14px;background:var(--e);border-radius:6px;border-left:4px solid transparent}.p.jetzt{background:var(--n);border-color:var(--h)}.p.vorbei{opacity:.55}.p b{display:block;font-weight:600;overflow-wrap:anywhere}.p small{color:var(--m);font-size:15px;font-variant-numeric:tabular-nums}.p.jetzt small{color:#D3E3E8}
.wahl{display:flex;gap:8px;overflow-x:auto;flex:none;scrollbar-width:none}.wahl button{min-height:48px;padding:0 16px;background:var(--e);border-radius:6px;white-space:nowrap;color:var(--m)}.wahl [aria-pressed=true]{background:var(--n);color:#fff}
.t{min-height:92px;padding:14px;background:var(--e);border-radius:6px;display:flex;flex-direction:column;justify-content:space-between;gap:8px}.t b{font-weight:600;overflow-wrap:anywhere}.t small{color:var(--m);font-size:15px}.t:active,.z:active{background:var(--nh)}
.zur{display:flex;align-items:center;gap:12px;min-height:48px;font-weight:600;flex:none}.leer{color:var(--m);margin:0;padding:8px 2px}.fuss{color:var(--m);font-size:15px;margin:0;flex:none}
[hidden]{display:none!important}
@container (max-width:900px){.seite{height:auto;grid-template-columns:minmax(0,1fr)}.inhalt{min-height:340px}.roll{max-height:60vh}.verlauf{min-height:90px}.vor{flex-direction:row;overflow-x:auto}.vor button{white-space:nowrap}}
@container (max-width:560px){.zwei,.breit{grid-template-columns:minmax(0,1fr)}nav button{flex-direction:column;gap:3px;font-size:15px;padding:8px 0}nav em{display:none}.sie{font-size:20px}.roll{max-height:none}}
@media (max-height:680px) and (min-width:901px){.vor button:nth-child(n+3){display:none}.hex{width:58px;height:64px}.links{padding:14px}.z{min-height:52px}}
@media (prefers-reduced-motion:reduce){.hex{animation:none!important}}`;
const HEX = '<svg class="hex" viewBox="0 0 76 84" aria-hidden="true"><defs><linearGradient id="v" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#013C4A"/><stop offset=".55" stop-color="#14B8A6"/><stop offset="1" stop-color="#0F4C5C"/></linearGradient></defs><path d="M38 3 72 22.500v39L38 81 4 61.500v-39Z" fill="url(#v)" stroke="#2DD4BF" stroke-width="2.500" stroke-linejoin="round"/></svg>';
const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const I = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const tag = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const uhr = d => d.toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'});

class GiselaKarte extends HTMLElement {
  static getStubConfig() { return {seiten: ['heute', 'einkauf', 'projekte']}; }
  setConfig(c) {
    const seiten = (c.seiten ?? Object.keys(SEITEN)).filter(s => SEITEN[s]);
    if (!seiten.length) throw new Error('seiten: möglich sind heute, einkauf und projekte.');
    this.c = {...c, seiten, vorschlaege: c.vorschlaege ?? VORSCHLAEGE};
    this.auf = seiten.includes(c.start) ? c.start : seiten[0];
    this.liste = this.liste ?? 'week'; this.projekt = ''; this.d = this.d ?? null; this.stoerung = this.stoerung ?? '';
    if (!this.shadowRoot) { this.attachShadow({mode: 'open'}); this.bauen(); }
    this.vorschlaege(); this.malen(); this.groesse?.();
  }
  set hass(h) { const neu = !this._h; this._h = h; if (neu && this.isConnected) this.abo(); }
  getCardSize() { return 12; }
  getGridOptions() { return {columns: 'full', rows: 10, min_rows: 7}; }
  connectedCallback() {
    this.groesse = () => { const h = Number(this.c?.hoehe), oben = this.getBoundingClientRect().top + (window.scrollY || 0); this.style.setProperty('--hoehe', (h || Math.max(420, innerHeight - oben)) + 'px'); };
    addEventListener('resize', this.groesse); requestAnimationFrame(this.groesse); setTimeout(() => this.groesse?.(), 800);
    this.takt = setInterval(() => this.malen(), 30000);
    if (this._h) this.abo();
  }
  disconnectedCallback() { removeEventListener('resize', this.groesse); clearInterval(this.takt); clearTimeout(this.neuer); this.hoeren?.abort(); this.los?.(); this.los = null; this.dran = false; }

  // Verbindung
  async abo() {
    if (this.dran) return; this.dran = true;
    try {
      const los = await this._h.connection.subscribeMessage(d => { this.d = d; this.stoerung = ''; this.malen(); }, {type: 'gisela/abo'});
      if (this.isConnected) this.los = los; else los();
    } catch (_) {
      this.dran = false; this.stoerung = 'Gisela ist noch nicht eingerichtet. Füg sie unter Einstellungen, Geräte und Dienste hinzu.'; this.malen();
      if (this.isConnected) this.neuer = setTimeout(() => this.abo(), 10000);
    }
  }
  aendern(x) { return this._h.callWS({type: 'gisela/aendern', ...x}).catch(e => this.sagen('', e?.message || 'Das hat nicht geklappt.')); }
  async fragen(text) {
    text = text.trim(); if (!text || this.denkt) return;
    this.denkt = true; this.sagen(text, 'Einen Moment …');
    try { const r = await this._h.callWS({type: 'gisela/frage', text, gespraech: this.gespraech ?? null}); this.gespraech = r.gespraech; this.sagen(text, r.antwort); }
    catch (_) { this.sagen(text, 'Ich komme gerade nicht durch. Versuch es gleich noch einmal.'); }
    this.denkt = false; this.zustand();
  }

  // Aufbau: Eingabefelder bleiben stehen, nur Inhalte werden neu gemalt
  bauen() {
    const sprache = window.isSecureContext && (window.SpeechRecognition || window.webkitSpeechRecognition);
    this.shadowRoot.innerHTML = `<style>${CSS}</style><div class="seite"><section class="links" aria-label="Gisela"><div class="kopf">${HEX}<div><b id="gruss"></b><small id="datum"></small></div></div><div class="verlauf" aria-live="polite"><p class="du" id="du"></p><p class="sie" id="sie"></p></div><div class="vor" id="vor"></div><form class="feld" id="frage"><input aria-label="Gisela fragen" placeholder="Frag mich etwas" autocomplete="off" enterkeyhint="send">${sprache ? `<button type="button" class="rund" id="mic" aria-label="Sprechen">${I('mic')}</button>` : ''}<button class="rund los" aria-label="Senden">${I('send')}</button></form></section><section class="rechts"><nav id="nav" aria-label="Seiten"></nav><div class="inhalt"><div id="mitte" style="display:contents"></div><form class="feld" id="neu"><input autocomplete="off" enterkeyhint="done"><button class="rund los" aria-label="Hinzufügen">${I('plus')}</button></form><p class="fuss" id="fuss"></p></div></section></div>`;
    const $ = s => this.shadowRoot.querySelector(s); this.$ = $;
    this.shadowRoot.addEventListener('click', e => this.klick(e));
    this.shadowRoot.addEventListener('keydown', e => e.stopPropagation());
    $('#frage').addEventListener('submit', e => { e.preventDefault(); const f = $('#frage input'); this.fragen(f.value); f.value = ''; });
    $('#neu').addEventListener('submit', e => { e.preventDefault(); const f = $('#neu input'), titel = f.value.trim(); if (!titel) return; f.value = '';
      this.aendern(this.auf === 'einkauf' ? {art: 'einkauf_neu', titel, projekt: this.liste} : {art: 'aufgabe_neu', titel, ...(this.auf === 'projekte' ? {projekt: this.projekt} : {})}); });
  }
  vorschlaege() { this.$('#vor').innerHTML = this.c.vorschlaege.map(v => `<button data-v="${E(v)}">${E(v)}</button>`).join(''); }
  sagen(du, sie) { this.$('#du').textContent = du; this.$('#sie').textContent = sie; this.gesagt = Date.now(); this.zustand(); }
  zustand() { const l = this.$('.links'); l.classList.toggle('denkt', !!this.denkt); l.classList.toggle('hoert', !!this.hoeren); this.$('#mic')?.classList.toggle('an', !!this.hoeren); }

  // Inhalte
  zeile(x, art, klein) { return `<button class="z ${x.erledigt ? 'ab' : ''}" ${x.neu ? 'disabled' : ''} data-art="${art}" data-id="${E(x.id)}" aria-pressed="${!!x.erledigt}"><i>${I('check')}</i><span>${E(x.titel)}${klein ? `<small>${E(klein)}</small>` : ''}</span></button>`; }
  heute() {
    const jetzt = new Date(), min = jetzt.getHours() * 60 + jetzt.getMinutes(), m = s => { const [a, b] = String(s).split(':'); return a * 60 + +b; };
    const t = this.d.tage.find(x => x.datum === tag(jetzt)), namen = Object.fromEntries(this.d.projekte.map(p => [p.id, p.name]));
    const plan = (t?.plan ?? []).map(p => { const a = m(p.von), z = m(p.bis) > a ? m(p.bis) : 1440; return `<div class="p ${min >= a && min < z ? 'jetzt' : min >= z ? 'vorbei' : ''}"><small>${E(p.von)} bis ${E(p.bis)}</small><b>${E(p.titel)}</b></div>`; }).join('');
    const tun = this.d.aufgaben.filter(a => a.heute).map(a => this.zeile(a, 'aufgabe', a.neu && !a.projekt ? 'Kommt in den Eingang' : namen[a.projekt])).join('');
    return `<div class="zwei"><div class="sp"><h2>Plan</h2><div class="roll">${plan || `<p class="leer">${t ? 'Heute nichts Festes. Private Termine stehen nur auf dem Handy.' : 'Öffne einmal die App, dann steht hier dein Tag.'}</p>`}</div></div><div class="sp"><h2>Zu tun</h2><div class="roll">${tun || '<p class="leer">Für heute ist nichts offen.</p>'}</div></div></div>`;
  }
  einkauf() {
    const offen = id => this.d.einkauf.filter(e => e.liste === id && !e.erledigt).length;
    if (!this.d.listen.some(l => l.id === this.liste)) this.liste = this.d.listen[0]?.id ?? 'week';
    const wahl = this.d.listen.map(l => `<button data-l="${E(l.id)}" aria-pressed="${l.id === this.liste}">${E(l.name)}${offen(l.id) ? ` ${offen(l.id)}` : ''}</button>`).join('');
    const z = this.d.einkauf.filter(e => e.liste === this.liste).map(e => this.zeile(e, 'einkauf', [e.menge && e.menge !== '1x' ? e.menge : '', e.laden].filter(Boolean).join(' · '))).join('');
    return `<div class="wahl">${wahl}</div><div class="roll breit">${z || '<p class="leer">Hier fehlt nichts.</p>'}</div>`;
  }
  projekte() {
    const p = this.d.projekte.find(x => x.id === this.projekt), von = id => this.d.aufgaben.filter(a => a.projekt === id);
    if (!p) { this.projekt = ''; return `<div class="roll breit">${this.d.projekte.map(x => { const n = von(x.id).filter(a => !a.erledigt).length; return `<button class="t" data-p="${E(x.id)}"><b>${E(x.name)}</b><small>${n ? `${n} offen` : 'Nichts offen'}</small></button>`; }).join('') || '<p class="leer">Noch keine Projekte.</p>'}</div>`; }
    return `<button class="zur" data-p="">${I('back')}<span>${E(p.name)}</span></button><div class="roll breit">${von(p.id).map(a => this.zeile(a, 'aufgabe', a.heute ? 'Heute' : '')).join('') || '<p class="leer">Hier ist nichts offen.</p>'}</div>`;
  }
  malen() {
    if (!this.$ || !this.c) return;
    const jetzt = new Date(), h = jetzt.getHours(), d = this.d, setz = (s, x) => { const e = this.$(s); if (e._x !== x) { e._x = x; const roll = [...e.querySelectorAll('.roll')].map(r => r.scrollTop); e.innerHTML = x; e.querySelectorAll('.roll').forEach((r, i) => { r.scrollTop = roll[i] ?? 0; }); } };
    setz('#gruss', h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend');
    setz('#datum', `${jetzt.toLocaleDateString('de-DE', {weekday: 'long', day: 'numeric', month: 'long'})}, ${uhr(jetzt)}`);
    if (!this.denkt && Date.now() - (this.gesagt ?? 0) > 180000) { this.gespraech = null; this.$('#du').textContent = ''; this.$('#sie').textContent = 'Was brauchst du?'; }
    const n = d ? {heute: d.aufgaben.filter(a => a.heute && !a.erledigt).length, einkauf: d.einkauf.filter(e => !e.erledigt).length, projekte: 0} : {};
    setz('#nav', this.c.seiten.map(s => `<button data-s="${s}" ${s === this.auf ? 'aria-current="page"' : ''}>${I(SEITEN[s][1])}<span>${SEITEN[s][0]}</span>${n[s] ? `<em>${n[s]}</em>` : ''}</button>`).join(''));
    const da = d && (d.zeit || d.wartend);
    setz('#mitte', this.stoerung ? `<p class="leer">${E(this.stoerung)}</p>` : !d ? '<p class="leer">Einen Moment …</p>' : !da ? '<p class="leer">Dein Handy hat noch nichts geschickt. Trag die Adresse in der App unter Einstellungen, Smart Home, Wandtablet ein.</p>' : this[this.auf]());
    this.$('#neu').hidden = !da || !!this.stoerung || (this.auf === 'projekte' && !this.projekt);
    const f = this.$('#neu input'), platz = this.auf === 'einkauf' ? 'Was fehlt?' : 'Neue Aufgabe'; f.placeholder = platz; f.setAttribute('aria-label', platz);
    const z = d?.zeit ? new Date(d.zeit) : null, w = d?.wartend ?? 0;
    setz('#fuss', !da || this.stoerung ? '' : [z && !isNaN(z) ? `Stand vom Handy: ${tag(z) === tag(jetzt) ? '' : z.toLocaleDateString('de-DE', {day: 'numeric', month: 'long'}) + ', '}${uhr(z)}` : '', w ? `${w} ${w === 1 ? 'Änderung wartet' : 'Änderungen warten'} auf die App` : ''].filter(Boolean).join(' · '));
  }

  // Bedienung
  klick(ev) {
    const b = ev.target.closest('button'); if (!b || b.disabled) return; const x = b.dataset;
    if (x.s) { this.auf = x.s; this.projekt = ''; }
    else if (x.l) this.liste = x.l;
    else if (x.p !== undefined) this.projekt = x.p;
    else if (x.v) return void this.fragen(x.v);
    else if (x.art) { const an = b.getAttribute('aria-pressed') === 'true'; return void this.aendern({art: x.art === 'aufgabe' ? (an ? 'aufgabe_offen' : 'aufgabe_erledigt') : (an ? 'einkauf_offen' : 'einkauf_gekauft'), ziel: x.id}); }
    else if (b.id === 'mic') return void this.sprechen();
    else return;
    this.malen();
  }
  sprechen() {
    if (this.hoeren) return void this.hoeren.stop();
    const S = window.SpeechRecognition || window.webkitSpeechRecognition, h = new S(); let text = '';
    h.lang = 'de-DE'; h.interimResults = true;
    h.onresult = e => { text = [...e.results].map(r => r[0].transcript).join(''); this.sagen(text, 'Ich höre zu …'); };
    h.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') { text = ''; this.sagen('', e.error === 'not-allowed' ? 'Das Tablet lässt mich nicht zuhören. Erlaub das Mikrofon oder schreib mir.' : 'Ich habe nichts verstanden.'); } };
    h.onend = () => { this.hoeren = null; this.zustand(); if (text) this.fragen(text); else if (this.$('#sie').textContent === 'Ich höre zu …') this.sagen('', 'Was brauchst du?'); };
    this.hoeren = h; this.sagen('', 'Ich höre zu …');
    try { h.start(); } catch (_) { this.hoeren = null; this.zustand(); }
  }
}
if (!customElements.get('gisela-karte')) customElements.define('gisela-karte', GiselaKarte);
(window.customCards = window.customCards || []).push({type: 'gisela-karte', name: 'Gisela', description: 'Tag, Einkauf, Projekte und Gespräch'});
})();
