/* ComptaFS – mode hors ligne du commis
   - données gardées sur l'appareil (IndexedDB) : catalogue, patients, ventes à envoyer
   - numéros de patients et de factures réservés d'avance auprès du serveur (aucun doublon possible)
   - file d'envoi : chaque vente / patient est enregistré d'abord sur l'appareil, puis envoyé dès que la connexion revient
   - connexion sans Internet pour un commis déjà connecté une fois sur cet appareil */
const HL = (() => {
  const BLOC = 150, SEUIL = 75, LOT_ENVOI = 8, PERIODE = 10 * 60000;   // numéros réservés par demande · seuil de recharge · opérations par envoi · rafraîchissement
  const MSG_FAC = 'Plus de numéro de facture disponible hors ligne : connectez-vous une fois à Internet pour en obtenir de nouveaux.';
  const MSG_PAT = 'Plus de numéro de patient disponible hors ligne : connectez-vous une fois à Internet pour en obtenir de nouveaux.';
  const nz = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const pad = (n, l) => String(n).padStart(l, '0');
  const dateLocale = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2);
  const hex = u8 => Array.from(u8, b => pad(b.toString(16), 2)).join('');
  const uuid = () => hex(crypto.getRandomValues(new Uint8Array(12)));
  const copie = x => JSON.parse(JSON.stringify(x));

  /* ---------- Stockage : IndexedDB (repli localStorage si indisponible) ---------- */
  let dbp = null;
  const idb = () => dbp || (dbp = new Promise((ok, ko) => {
    try { const r = indexedDB.open('comptafs', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); r.onblocked = () => ko(new Error('bloqué')); } catch (e) { ko(e); }
  }));
  const base = async () => { try { return await idb(); } catch (e) { return null; } };
  const ls = { get: k => { try { const v = localStorage.getItem('kv_' + k); return v === null ? undefined : JSON.parse(v); } catch (e) { return undefined; } }, set: (k, v) => localStorage.setItem('kv_' + k, JSON.stringify(v)) };
  async function lire(k) {
    const d = await base(); if (!d) return ls.get(k);
    return new Promise((ok, ko) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ko(q.error); });
  }
  async function ecrire(k, v) {
    const d = await base(); if (!d) return ls.set(k, v);
    return new Promise((ok, ko) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => ko(t.error || new Error('Écriture impossible sur cet appareil')); });
  }
  // lecture + modification + écriture en un seul bloc : sûr même si l'appli est ouverte dans deux onglets
  async function modifier(k, fn) {
    const d = await base();
    if (!d) { const res = fn(ls.get(k)); ls.set(k, res.v); return res.r; }
    return new Promise((ok, ko) => {
      const t = d.transaction('kv', 'readwrite'), st = t.objectStore('kv'), q = st.get(k); let res;
      q.onsuccess = () => { try { res = fn(q.result); st.put(res.v, k); } catch (e) { ko(e); try { t.abort(); } catch (_) {} } };
      t.oncomplete = () => ok(res.r); t.onerror = t.onabort = () => ko(t.error || new Error('Écriture impossible sur cet appareil'));
    });
  }

  /* ---------- État du commis connecté ---------- */
  let E = null, rappel = null, file = Promise.resolve(), timer = null, suivi = false;
  const cle = k => E.id + ':' + k;
  const indexer = p => ({ code: p.code, nom: p.nom, tel: p.tel || '', date: p.date || '', n: nz(p.nom) });
  const nu = p => ({ code: p.code, nom: p.nom, tel: p.tel, date: p.date });
  const totalOp = o => (o.lines || []).reduce((s, l) => s + l.qte * l.pu, 0);
  const msgServeur = e => e === 'Action inconnue' ? 'Le serveur n’est pas à jour : redéployez Code.gs (nouvelle version) puis rechargez l’appli.' : srvMsg(e);
  const serie = f => (file = file.then(f, f));   // un seul échange réseau à la fois, dans l'ordre

  async function ouvrir(s) {
    const id = String(s.id || (s.nom + '_' + s.prenom));
    if (E && E.id === id) return E;
    const g = k => lire(id + ':' + k), [out, facs, blk, meta, cat, pats] = await Promise.all(['out', 'facs', 'blk', 'meta', 'cat', 'pats'].map(g));
    E = { id, out: out || [], facs: facs || [], blk: blk || { prefix: '', pat: [], fac: [] }, meta: meta || {}, cat: cat || [], pats: (pats || []).map(indexer), horsLigne: !navigator.onLine, erreur: '', envoi: false };
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}   // demande de ne pas effacer les données de l'appareil
    return E;
  }
  function fermer() { E = null; clearInterval(timer); timer = null; const e = document.getElementById('etat'); if (e) e.innerHTML = ''; }
  const pret = () => !!E;
  const catalogue = () => E ? E.cat : [];
  const etablissements = () => E && E.meta.fs || [];
  const surChangement = f => { rappel = f; };
  const notifier = () => { majEtat(); if (rappel) try { rappel(); } catch (e) {} };

  /* ---------- Numéros réservés ---------- */
  async function prendre(type) {
    const r = await modifier(cle('blk'), b => {
      b = b || { prefix: '', pat: [], fac: [] };
      if (!b.prefix || (type === 'pat' && !b.prefixPat) || !b[type].length) throw type === 'fac' ? MSG_FAC : MSG_PAT;
      const n = b[type].shift(); return { v: b, r: { n, b: copie(b) } };
    });
    E.blk = r.b; return r.n;
  }
  async function reserver() {
    if (!E) return;
    const nP = E.blk.pat.length, nF = E.blk.fac.length;
    if (E.blk.prefix && E.blk.prefixPat && nP >= SEUIL && nF >= SEUIL) return;
    const r = await call('reserver', { nPat: nP < SEUIL ? BLOC : 0, nFac: nF < SEUIL ? BLOC : 0 });
    E.blk = await modifier(cle('blk'), b => { b = b || { prefix: '', pat: [], fac: [] }; b.prefix = r.prefix; b.prefixPat = r.prefixPat; b.pat = b.pat.concat(r.pat); b.fac = b.fac.concat(r.fac); return { v: b, r: copie(b) }; });
  }

  /* ---------- File d'envoi ---------- */
  const ajouterOp = async op => { E.out = await modifier(cle('out'), a => { const n = (a || []).concat([op]); return { v: n, r: n }; }); };
  const majOps = async (retirer, maj) => { E.out = await modifier(cle('out'), a => { const n = (a || []).filter(o => !retirer.has(o.id)).map(o => maj[o.id] ? Object.assign({}, o, maj[o.id]) : o); return { v: n, r: n }; }); };
  const aEnvoyer = () => E.out.filter(o => !o.bloquee);
  const bloquees = () => E.out.filter(o => o.bloquee);
  const enAttente = () => E ? E.out.length : 0;

  async function appliquer(op, data) {
    if (op.t === 'pat') { if (!E.pats.some(p => p.code === op.code)) E.pats.push(indexer(op)); E.patsSale = true; }
    else if (op.t === 'vente') { E.facs = await modifier(cle('facs'), a => { const lim = dateLocale(new Date(Date.now() - 35 * 86400000)), n = (a || []).map(f => f.lot === op.lot ? Object.assign({}, f, { sync: true }) : f).filter(f => !f.sync || f.iso >= lim); return { v: n, r: n }; }); }
    else if (op.t === 'patAnnul' && data === true) { E.pats = E.pats.filter(p => p.code !== op.code); E.patsSale = true; }
  }
  async function synchroniser() {
    if (!E || !S || !aEnvoyer().length) return;
    E.envoi = true; E.erreur = ''; majEtat();
    let envoye = false;
    try {
      for (;;) {
        const lot = aEnvoyer().slice(0, LOT_ENVOI); if (!lot.length) break;
        let res;
        try { res = await call('sync', { ops: lot }, { delai: 90000, garde: true }); E.horsLigne = false; }
        catch (e) {
          if (e === NET || e === BAD) { E.horsLigne = true; break; }
          E.erreur = /Session expirée/.test(e) ? 'Session expirée : reconnectez-vous une fois en ligne. Vos ventes sont conservées sur l’appareil.' : msgServeur(e); break;
        }
        const ok = new Set(), maj = {}; let progres = false;
        for (const r of res) {
          const op = E.out.find(o => o.id === r.id); if (!op) continue;
          if (r.ok) { await appliquer(op, r.data); ok.add(op.id); progres = true; envoye = true; }
          else if (r.perm) { maj[op.id] = { bloquee: true, erreur: r.error }; progres = true; }
          else { maj[op.id] = { essais: (op.essais || 0) + 1 }; E.erreur = r.error; }
        }
        await majOps(ok, maj);
        if (E.patsSale) { E.patsSale = false; await ecrire(cle('pats'), E.pats.map(nu)); }
        notifier();
        if (!progres) break;
      }
      if (envoye) { try { E.meta.jour = { date: dateLocale(), total: Number(await call('jour')) || 0 }; await ecrire(cle('meta'), E.meta); } catch (e) {} }
    } finally { E.envoi = false; notifier(); }
  }
  const declencher = () => { setTimeout(() => serie(synchroniser).catch(() => {}), 250); };

  /* ---------- Données de référence (catalogue, patients, établissement) ---------- */
  const jourAvant = d => new Date(Date.parse(d + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
  async function rafraichir(force) {
    if (!E || !S) return;
    const m = E.meta, vieux = t => !t || Date.now() - t > PERIODE;
    if (force || vieux(m.majCat)) {   // 1) catalogue + établissement : léger, chargé en premier (le travail hors ligne peut déjà commencer)
      const r = await call('donnees', { sansPatients: true }, { delai: 90000 });
      E.horsLigne = false;
      E.cat = (r.cat || []).sort((a, b) => (a.src === b.src ? 0 : a.src === 'a' ? -1 : 1));
      Object.assign(m, { majCat: Date.now(), fs: r.fs, jour: { date: dateLocale(), total: Number(r.jour) || 0 } });
      await Promise.all([ecrire(cle('cat'), E.cat), ecrire(cle('meta'), m)]); notifier();
    }
    if (force || vieux(m.majPats)) {   // 2) patients du centre : peut être long, ne bloque pas le début du travail
      const complet = !m.patsDate || Date.now() - (m.patsFull || 0) > 7 * 86400000;
      const r = await call('donnees', { patientsSeulement: true, since: complet ? '' : jourAvant(m.patsDate) }, { delai: 120000 });
      E.horsLigne = false;
      const idx = new Map(complet ? [] : E.pats.map(p => [p.code, p]));
      (r.patients || []).forEach(p => idx.set(p.code, indexer(p)));
      E.pats = Array.from(idx.values());
      Object.assign(m, { majPats: Date.now(), patsDate: r.date, patsFull: complet ? Date.now() : m.patsFull });
      await Promise.all([ecrire(cle('pats'), E.pats.map(nu)), ecrire(cle('meta'), m)]); notifier();
    }
  }
  const actualiserSiVieux = () => serie(() => rafraichir(false)).catch(erreurReseau);
  function erreurReseau(e) {
    if (!E) return;
    if (e === NET || e === BAD) { E.horsLigne = true; }
    else if (!/Session expirée/.test(e)) E.erreur = msgServeur(e);
    majEtat();
  }
  const cycle = () => serie(async () => { await synchroniser(); await reserver(); await rafraichir(false); }).catch(erreurReseau);
  const forcer = () => serie(async () => { E.erreur = ''; await synchroniser(); await reserver(); await rafraichir(true); }).catch(erreurReseau);

  function demarrer() {
    if (!E) return;
    if (!suivi) {
      suivi = true;
      window.addEventListener('online', () => { if (E) { E.horsLigne = false; cycle(); } });
      window.addEventListener('offline', () => { if (E) { E.horsLigne = true; majEtat(); } });
      document.addEventListener('visibilitychange', () => { if (!document.hidden && E) cycle(); });
    }
    clearInterval(timer); timer = setInterval(() => { if (E && !document.hidden) cycle(); }, 45000);
    cycle(); majEtat();
  }

  /* ---------- Patients ---------- */
  const tousPatients = () => E.pats.concat(E.out.filter(o => o.t === 'pat').map(indexer));
  function chercher(q) {
    q = String(q || '').trim(); if (!E || !q) return [];
    const code = q.toUpperCase(), nq = nz(q);
    return tousPatients().filter(p => String(p.code).toUpperCase() === code || String(p.code).includes(q) || p.n.includes(nq)).slice(0, 8).map(p => ({ code: p.code, nom: p.nom }));
  }
  function sosies(nom, tel) {   // patients du centre (sur l'appareil) qui ressemblent : même téléphone et nom proche, ou même nom sans téléphone
    if (!E) return [];
    const cle = x => nz(x).split(/[^a-z0-9]+/).filter(Boolean).sort().join(' '), t8 = x => String(x || '').replace(/\D/g, '').slice(-8), n = cle(nom), t = t8(tel);
    return tousPatients().filter(p => {
      const pn = cle(p.nom), pt = t8(p.tel);
      if (t.length >= 8 && pt === t) return pn === n || pn.includes(n) || n.includes(pn);
      return pn === n && (t.length < 8 || pt.length < 8);
    }).slice(0, 5).map(p => ({ code: p.code, nom: p.nom, centre: '', date: p.date || '', score: 2 }));
  }
  async function nouveauPatient(nom, tel) {
    nom = String(nom).trim(); tel = String(tel || '').trim();
    const deja = tel && tousPatients().find(p => p.n === nz(nom) && String(p.tel).trim() === tel);
    if (deja) return { code: deja.code, nom: deja.nom };   // pas de second code pour le même patient
    const n = await prendre('pat'), d = dateLocale(), code = E.blk.prefixPat + '-' + pad(n, 6);   // COMMUNE-CENTRE-NNNNNN
    await ajouterOp({ t: 'pat', id: uuid(), code, nom, tel, date: d });
    declencher(); majEtat();
    return { code, nom };
  }
  async function annulerPatient(code) {   // 'supprime' | 'garde' | 'plustard'
    if (E.out.some(o => o.t === 'vente' && o.patient === code) || E.facs.some(f => f.patientCode === code)) return 'garde';
    const loc = E.out.find(o => o.t === 'pat' && o.code === code);
    if (loc) { await majOps(new Set([loc.id]), {}); majEtat(); return 'supprime'; }
    await ajouterOp({ t: 'patAnnul', id: uuid(), code }); declencher(); majEtat();
    return 'plustard';
  }

  /* ---------- Vente ---------- */
  async function vendre(pat, panier, service, recu) {
    if (!E) throw 'Données de l’appareil non chargées : rechargez la page.';
    const lignes = panier.map(l => {
      const c = E.cat.find(x => x.id == l.id); if (!c) throw 'Prestation absente du catalogue : retirez-la du panier.';
      return { id: c.id, libelle: c.libelle, qte: l.qte, pu: Number(c.prix), cadran: parseInt(c.cadran) };
    });
    const total = lignes.reduce((s, l) => s + l.qte * l.pu, 0);
    if (!(recu >= total)) throw 'Paiement non encaissé : montant remis insuffisant';
    const n = await prendre('fac'), numero = E.blk.prefix + '-' + pad(n, 6), now = new Date(), lot = uuid(), iso = dateLocale(now), heure = pad(now.getHours(), 2) + ':' + pad(now.getMinutes(), 2);
    const f = (E.meta.fs || []).find(x => String(x.id) === String(S.fs)) || {};
    const fac = { service, numero, lot, total, iso, recu, lignes: lignes.map(l => ({ libelle: l.libelle, qte: l.qte, pu: l.pu })), date: pad(now.getDate(), 2) + '/' + pad(now.getMonth() + 1, 2) + '/' + now.getFullYear() + ' ' + heure, caissier: S.nom + ' ' + S.prenom, signature: S.signature || '', centre: f.nom || '', commune: f.commune || S.commune || '', patientCode: pat.code, patientNom: pat.nom };
    await ajouterOp({ t: 'vente', id: lot, lot, numero, date: iso, heure, patient: pat.code, service, lines: lignes, recu });
    E.facs = await modifier(cle('facs'), a => { const r = [fac].concat(a || []).slice(0, 600); return { v: r, r }; });
    declencher(); majEtat();
    return fac;
  }
  function ventesJour() {
    const d = dateLocale(), j = E.meta.jour;
    return (j && j.date === d ? j.total : 0) + E.out.filter(o => o.t === 'vente' && o.date === d).reduce((s, o) => s + totalOp(o), 0);
  }
  function ventesPatient(code) {   // ventes faites sur cet appareil (hors ligne : seul historique disponible)
    return E.facs.filter(f => f.patientCode === code).flatMap(f => f.lignes.map(l => ({ date: f.iso, centre: f.centre, libelle: l.libelle, qte: l.qte, pu: l.pu, montant: l.qte * l.pu })));
  }

  /* ---------- Barre d'état ---------- */
  function majEtat() {
    const e = document.getElementById('etat'); if (!e) return;
    if (!E) { e.innerHTML = ''; return; }
    const n = aEnvoyer().length, b = bloquees().length, hors = E.horsLigne || !navigator.onLine;
    const pret = !!(E.meta.majCat && E.blk.prefix && E.blk.prefixPat && E.blk.fac.length && E.blk.pat.length), patsOk = !!E.meta.majPats;
    e.className = b || E.erreur ? 'alerte' : hors || !pret ? 'hors' : 'ok0';
    e.innerHTML = `<span>${hors ? '📴 Hors ligne' : '🟢 En ligne'}${E.envoi ? ' · envoi en cours…' : n ? ` · ${n} opération(s) à envoyer` : ' · tout est envoyé'}</span>`
      + (n && !E.envoi ? ` <button class="s" onclick="HL.forcer()">Envoyer maintenant</button>` : '')
      + (b ? ` <button class="s d" onclick="HL.details()">⚠ ${b} refusée(s)</button>` : '')
      + `<br><small>${pret ? `✅ Prêt à travailler sans Internet · ${E.blk.fac.length} factures et ${E.blk.pat.length} patients possibles${patsOk ? '' : ' · liste des patients en cours de chargement…'}`
        : hors ? '⏳ Cet appareil n’est pas encore prêt pour le travail hors ligne : connectez-le une fois à Internet et attendez le message ✅.' : '⏳ Préparation du travail hors ligne… restez connecté jusqu’au message ✅.'}</small>`
      + (E.erreur ? `<br><small>${esc(E.erreur)}</small>` : '');
  }
  function details() {
    const l = bloquees(), d = document.createElement('dialog'); d.className = 'card'; d.style.width = 'min(92vw,420px)';
    const nom = o => o.t === 'vente' ? `Facture ${esc(o.numero)} (${fm(totalOp(o))} F)` : o.t === 'pat' ? `Patient ${esc(o.nom)} (${esc(o.code)})` : `Annulation du patient ${esc(o.code)}`;
    d.innerHTML = `<h3>Opérations refusées par le serveur</h3><p><small>Elles restent sur l’appareil. Notez le message et prévenez votre responsable.</small></p>${l.map(o => `<p><b>${nom(o)}</b><br><span class="err">${esc(o.erreur)}</span></p>`).join('')}<button class="p" id="rt">Réessayer l’envoi</button> <button class="s" id="fm">Fermer</button>`;
    document.body.appendChild(d); d.showModal(); d.onclose = () => d.remove();
    d.querySelector('#fm').onclick = () => d.close();
    d.querySelector('#rt').onclick = async () => { const m = {}; l.forEach(o => m[o.id] = { bloquee: false, erreur: '' }); await majOps(new Set(), m); d.close(); majEtat(); forcer(); };
  }

  /* ---------- Connexion sans Internet (commis uniquement) ---------- */
  const CLE_LOC = 'cfs_hl', cleCompte = (nom, prenom) => nz(nom) + '|' + nz(prenom);
  const lireComptes = () => { try { return JSON.parse(localStorage.getItem(CLE_LOC)) || {}; } catch (e) { return {}; } };
  const K256 = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  function sha256(str) {   // SHA-256 en JavaScript pur (repli quand WebCrypto est indisponible)
    const m = new TextEncoder().encode(str), l = m.length, n = ((l + 9 + 63) >> 6) << 6, buf = new Uint8Array(n); buf.set(m); buf[l] = 0x80;
    const dv = new DataView(buf.buffer); dv.setUint32(n - 4, (l * 8) >>> 0); dv.setUint32(n - 8, Math.floor(l * 8 / 4294967296));
    let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]; const w = new Uint32Array(64);
    for (let o = 0; o < n; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) { const x = w[i - 15], y = w[i - 2]; w[i] = (w[i - 16] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + w[i - 7] + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0; }
      let [a, b, c, d, e, f, g, k] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (k + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7))) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0;
        const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h = [h[0] + a, h[1] + b, h[2] + c, h[3] + d, h[4] + e, h[5] + f, h[6] + g, h[7] + k].map(x => x | 0);
    }
    return h.map(x => pad((x >>> 0).toString(16), 8)).join('');
  }
  const aSubtle = () => typeof crypto !== 'undefined' && !!crypto.subtle;
  async function empreinte(nom, prenom, pw, selHex, alg) {
    const base = cleCompte(nom, prenom) + '|' + pw;
    if (alg === 'js') { let h = selHex + '|' + base; for (let i = 0; i < 5000; i++) h = sha256(h + '|' + selHex); return h; }
    if (!aSubtle()) return null;
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(base), 'PBKDF2', false, ['deriveBits']);
    return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new Uint8Array(selHex.match(/../g).map(x => parseInt(x, 16))), iterations: 100000, hash: 'SHA-256' }, k, 256)));
  }
  async function retenir(s, nom, prenom, pw) {   // après une connexion réussie en ligne
    try {
      const c = lireComptes(), k = cleCompte(nom, prenom);
      if (s.role !== 'commis') delete c[k];
      else { const sel = hex(crypto.getRandomValues(new Uint8Array(16))), alg = aSubtle() ? 'pbkdf2' : 'js'; c[k] = { sel, alg, h: await empreinte(nom, prenom, pw, sel, alg), s }; }
      localStorage.setItem(CLE_LOC, JSON.stringify(c));
    } catch (e) {}
  }
  const compteConnu = (nom, prenom) => !!lireComptes()[cleCompte(nom, prenom)];
  async function connexionLocale(nom, prenom, pw) {
    try {
      const r = lireComptes()[cleCompte(nom, prenom)]; if (!r) return null;
      return (await empreinte(nom, prenom, pw, r.sel, r.alg || 'pbkdf2')) === r.h ? Object.assign({}, r.s) : null;
    } catch (e) { return null; }
  }

  return { sha256, ouvrir, fermer, pret, demarrer, forcer, details, catalogue, etablissements, surChangement, actualiserSiVieux, chercher, sosies, nouveauPatient, annulerPatient, vendre, ventesJour, ventesPatient, enAttente, majEtat, retenir, compteConnu, connexionLocale };
})();
