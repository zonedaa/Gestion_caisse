/* ComptaFS – Backend Google Apps Script (lié au Google Sheet).
   1) Extensions > Apps Script, coller ce fichier  2) exécuter setup() une fois
   3) Déployer > Application Web (Exécuter en tant que : moi ; Accès : tout le monde) */
const SALT = 'comptafs-2026-change-moi';
const SH = {
  Utilisateurs: ['id','nom','email','role','commune','fs','hash','statut','token','date'],
  FS: ['id','commune','arrondissement','nom'],
  Catalogue: ['id','commune','code','libelle','prix','cadran'],
  Patients: ['code','fs','nom','tel','date'],
  Operations: ['id','date','fs','type','cadran','libelle','qte','pu','montant','patient','compte','lot','user'],
  Soldes: ['fs','mois','banque_med','banque_fonct','banque_amort','caisse']
};
const VAL = {commis:['chef_poste'],chef_poste:['gest_commune','medchef'],gest_commune:['gest_zs'],medchef:['gest_zs'],gest_zs:[]};

function setup() {
  const ss = SpreadsheetApp.getActive();
  Object.keys(SH).forEach(n => {
    const s = ss.getSheetByName(n) || ss.insertSheet(n);
    s.getRange(1, 1, 1, SH[n].length).setValues([SH[n]]).setFontWeight('bold');
    s.getRange(2, 1, 5000, SH[n].length).setNumberFormat('@');
    s.setFrozenRows(1);
  });
  if (!all('Utilisateurs').length)
    add('Utilisateurs', {id: uid(), nom: 'Administrateur', email: 'admin@comptafs.bj', role: 'admin', hash: hash('Admin@2026'), statut: 'actif', date: today()});
  // Identifiant initial : admin@comptafs.bj / Admin@2026 (à changer dans la feuille)
}

const T = n => SpreadsheetApp.getActive().getSheetByName(n);
const uid = () => Utilities.getUuid().slice(0, 8);
const today = () => Utilities.formatDate(new Date(), 'Africa/Lagos', 'yyyy-MM-dd');
const hash = p => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, p + SALT).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
function all(n) { const v = T(n).getDataRange().getValues(); const h = v.shift(); return v.filter(r => r[0] !== '').map(r => Object.fromEntries(h.map((k, i) => [k, r[i]]))); }
function add(n, o) { T(n).appendRow(SH[n].map(k => o[k] === undefined ? '' : o[k])); }
function upd(n, key, val, o) {
  const s = T(n), v = s.getDataRange().getValues(), h = v[0], c = h.indexOf(key);
  for (let i = 1; i < v.length; i++) if (String(v[i][c]) === String(val)) { Object.keys(o).forEach(k => s.getRange(i + 1, h.indexOf(k) + 1).setValue(o[k])); return; }
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const p = JSON.parse(e.postData.contents), f = A[p.action];
    if (!f) throw 'Action inconnue';
    const u = ['login', 'register', 'fsPublic'].includes(p.action) ? null : auth(p.token);
    return out({ok: true, data: f(p, u)});
  } catch (err) { return out({ok: false, error: String(err)}); } finally { lock.releaseLock(); }
}
function auth(t) {
  const u = t && all('Utilisateurs').find(x => x.token === t && x.statut === 'actif');
  if (!u) throw 'Session expirée';
  return u;
}
function need(u, roles) { if (!roles.includes(u.role)) throw 'Action non autorisée pour votre rôle'; }
function scope(u) {
  const f = all('FS');
  if (['admin', 'gest_zs'].includes(u.role)) return f;
  if (['medchef', 'gest_commune'].includes(u.role)) return f.filter(x => x.commune == u.commune);
  return f.filter(x => String(x.id) == String(u.fs));
}
function canValidate(v, t) {
  if (v.role === 'admin') return t.role !== 'admin';
  if (!(VAL[t.role] || []).includes(v.role)) return false;
  if (v.role === 'gest_zs') return true;
  if (v.role === 'chef_poste') return v.fs == t.fs;
  return v.commune == t.commune;
}

const A = {
  fsPublic: () => all('FS'),
  register: p => {
    if (!VAL[p.role]) throw 'Rôle invalide';
    if (!p.nom || !p.email || !p.pw || p.pw.length < 6) throw 'Champs obligatoires (mot de passe ≥ 6 caractères)';
    if (all('Utilisateurs').some(x => x.email.toLowerCase() === p.email.toLowerCase())) throw 'Email déjà utilisé';
    add('Utilisateurs', {id: uid(), nom: p.nom, email: p.email, role: p.role, commune: p.commune || '', fs: p.fs || '', hash: hash(p.pw), statut: 'en_attente', date: today()});
    return 'Compte créé. Il sera actif après validation par votre autorité directe.';
  },
  login: p => {
    const u = all('Utilisateurs').find(x => x.email.toLowerCase() === String(p.email).toLowerCase() && x.hash === hash(p.pw));
    if (!u) throw 'Identifiants incorrects';
    if (u.statut !== 'actif') throw 'Compte en attente de validation';
    const t = uid() + uid(); upd('Utilisateurs', 'id', u.id, {token: t});
    return {token: t, nom: u.nom, role: u.role, commune: u.commune, fs: u.fs};
  },
  myFs: (p, u) => scope(u),
  users: (p, u) => all('Utilisateurs').filter(t => canValidate(u, t)).map(t => ({id: t.id, nom: t.nom, email: t.email, role: t.role, commune: t.commune, fs: t.fs, statut: t.statut})),
  validate: (p, u) => {
    const t = all('Utilisateurs').find(x => x.id == p.id);
    if (!t || !canValidate(u, t)) throw 'Non autorisé';
    upd('Utilisateurs', 'id', t.id, {statut: p.statut === 'refuse' ? 'refuse' : 'actif'}); return 'ok';
  },
  fsImport: (p, u) => {
    need(u, ['admin', 'gest_zs']);
    const ex = all('FS'); let n = ex.length, c = 0;
    p.rows.forEach(r => { const [co, ar, nom] = r.map(x => String(x).trim());
      if (co && nom && !ex.some(x => x.commune == co && x.nom == nom)) { add('FS', {id: 'FS' + (++n), commune: co, arrondissement: ar, nom: nom}); c++; } });
    return c + ' formation(s) sanitaire(s) ajoutée(s)';
  },
  catList: (p, u) => all('Catalogue').filter(x => x.commune == (p.commune || u.commune)),
  catImport: (p, u) => {
    need(u, ['admin', 'gest_commune']);
    const co = u.role === 'admin' ? p.commune : u.commune; if (!co) throw 'Commune requise';
    const keep = all('Catalogue').filter(x => x.commune != co), s = T('Catalogue');
    const rows = p.rows.map(r => [uid(), co, String(r[0]).trim(), String(r[1]).trim(), String(r[2]).replace(',', '.').trim(), String(r[3]).trim()]).filter(r => r[3] && !isNaN(r[4]) && +r[5] >= 1 && +r[5] <= 12);
    s.getRange(2, 1, Math.max(s.getLastRow() - 1, 1), 6).clearContent();
    const data = keep.map(x => SH.Catalogue.map(k => x[k])).concat(rows);
    if (data.length) s.getRange(2, 1, data.length, 6).setValues(data);
    return rows.length + ' prestation(s) importée(s)';
  },
  patientNew: (p, u) => {
    need(u, ['commis', 'chef_poste']);
    const n = all('Patients').filter(x => x.fs == u.fs).length + 1, d = today();
    const code = u.fs + '-' + d.slice(2, 4) + '-' + ('0000' + n).slice(-5);
    add('Patients', {code: code, fs: u.fs, nom: p.nom, tel: p.tel || '', date: d}); return {code: code, nom: p.nom};
  },
  patientFind: (p, u) => all('Patients').filter(x => x.fs == u.fs && (String(x.code).includes(p.q) || String(x.nom).toLowerCase().includes(String(p.q).toLowerCase()))).slice(0, 8),
  ops: (p, u) => {  // recettes : prix lus côté serveur depuis le catalogue ; écritures non modifiables
    need(u, ['commis', 'chef_poste']);
    const lot = uid(), d = today(), cat = all('Catalogue').filter(x => x.commune == u.commune);
    if (!p.lines || !p.lines.length) throw 'Lot vide';
    let tot = 0;
    p.lines.forEach(l => { const c = cat.find(x => x.id == l.id); const q = +l.qte; if (!c || !(q > 0)) throw 'Ligne invalide';
      add('Operations', {id: uid(), date: d, fs: u.fs, type: 'recette', cadran: c.cadran, libelle: c.libelle, qte: q, pu: c.prix, montant: q * c.prix, patient: p.patient || '', lot: lot, user: u.email}); tot += q * c.prix; });
    return {lot: lot, total: tot};
  },
  depense: (p, u) => {
    need(u, ['chef_poste']); const m = +p.montant, c = +p.cadran;
    if (!(m > 0) || !((c >= 14 && c <= 25) || c === 27 || c === 28)) throw 'Dépense invalide';
    if (m > calc([String(u.fs)], today().slice(0, 7), all('Operations'), all('Soldes')).fin.caisse) throw 'Montant supérieur à la caisse disponible';
    add('Operations', {id: uid(), date: today(), fs: u.fs, type: 'depense', cadran: c, libelle: p.libelle || '', qte: 1, pu: m, montant: m, lot: uid(), user: u.email}); return 'ok';
  },
  versement: (p, u) => {
    need(u, ['chef_poste']); const m = +p.montant;
    if (!(m > 0) || !['med', 'fonct', 'amort'].includes(p.compte)) throw 'Versement invalide';
    if (m > calc([String(u.fs)], today().slice(0, 7), all('Operations'), all('Soldes')).fin.caisse) throw 'Montant supérieur à la caisse disponible';
    add('Operations', {id: uid(), date: today(), fs: u.fs, type: 'versement', libelle: 'Versement en banque', qte: 1, pu: m, montant: m, compte: p.compte, lot: uid(), user: u.email}); return 'ok';
  },
  soldeInit: (p, u) => {
    need(u, ['chef_poste']);
    if (all('Soldes').some(s => s.fs == u.fs)) throw 'Soldes initiaux déjà enregistrés (non modifiables)';
    add('Soldes', {fs: u.fs, mois: p.mois, banque_med: +p.med || 0, banque_fonct: +p.fonct || 0, banque_amort: +p.amort || 0, caisse: +p.caisse || 0}); return 'ok';
  },
  report: (p, u) => {
    const ids = scope(u).map(x => String(x.id)).filter(i => p.fs === 'all' || i === String(p.fs));
    if (!ids.length) throw 'Aucune formation sanitaire dans votre périmètre';
    return calc(ids, p.mois, all('Operations'), all('Soldes'));
  },
  dashboard: (p, u) => {
    need(u, ['chef_poste', 'medchef', 'gest_commune', 'gest_zs', 'admin']);
    const O = all('Operations'), S = all('Soldes'), fs = scope(u), ids = fs.map(x => String(x.id));
    const rows = fs.map(f => { const r = calc([String(f.id)], p.mois, O, S); return {fs: f.nom, commune: f.commune, rec: r.T13, dep: r.T30, vers: r.TV, caisse: r.fin.caisse}; });
    const trend = []; let [y, m] = p.mois.split('-').map(Number);
    for (let i = 0; i < 6; i++) { const k = y + '-' + ('0' + m).slice(-2), r = calc(ids, k, O, S); trend.unshift({mois: k, rec: r.T13, dep: r.T30}); if (--m < 1) { m = 12; y--; } }
    return {rows: rows, trend: trend};
  }
};

function calc(ids, mois, O, S) {
  const d = {med: 0, fonct: 0, amort: 0, caisse: 0}, rec = {}, dep = {}, vers = {med: 0, fonct: 0, amort: 0};
  ids.forEach(id => {
    const s = S.find(x => String(x.fs) === id), st = s ? String(s.mois) : '0000-00';
    if (st > mois) return;
    if (s) { d.med += +s.banque_med; d.fonct += +s.banque_fonct; d.amort += +s.banque_amort; d.caisse += +s.caisse; }
    O.filter(o => String(o.fs) === id).forEach(o => {
      const m = String(o.date).slice(0, 7), a = +o.montant; if (m < st || m > mois) return;
      if (m < mois) {
        if (o.type === 'recette') d.caisse += a; else d.caisse -= a;
        if (o.type === 'versement') d[o.compte] += a;
      } else if (o.type === 'recette') rec[o.cadran] = (rec[o.cadran] || 0) + a;
      else if (o.type === 'depense') dep[o.cadran] = (dep[o.cadran] || 0) + a;
      else vers[o.compte] += a;
    });
  });
  const sum = (o, a, b) => Object.keys(o).reduce((t, k) => t + (+k >= a && +k <= b ? o[k] : 0), 0);
  const T13 = sum(rec, 1, 12), T26 = sum(dep, 15, 25), T29 = sum(dep, 27, 28), T30 = (dep[14] || 0) + T26 + T29, TV = vers.med + vers.fonct + vers.amort;
  const fin = {med: d.med + vers.med, fonct: d.fonct + vers.fonct, amort: d.amort + vers.amort, caisse: d.caisse + T13 - T30 - TV};
  return {debut: d, rec: rec, dep: dep, vers: vers, T13: T13, T26: T26, T29: T29, T30: T30, TV: TV, fin: fin};
}
