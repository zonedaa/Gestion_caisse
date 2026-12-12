/* ComptaFS – « Mot de passe oublié » (à AJOUTER à la fin de votre Code.gs, sans rien supprimer)

   Ce fichier est autonome : il ne dépend que du onglet « Utilisateurs » et de votre SALT existant.
   ÉTAPES
   1) APP_URL est déjà renseignée (https://zonedaa.github.io/Gestion_caisse/) : rien à modifier.
   2) Dans votre fonction doPost, juste APRÈS la ligne qui lit la requête
      (celle qui commence par  const p = JSON.parse(e.postData.contents)  ), ajouter UNE ligne :

        if (p.action === 'mdpOublie' || p.action === 'mdpReset') return ContentService.createTextOutput(JSON.stringify({ok: true, data: routeMdp_(p)})).setMimeType(ContentService.MimeType.JSON);

      (elle doit être placée AVANT la ligne qui vérifie que l'action existe ou qui contrôle la session).
   3) Enregistrer, puis Déployer > Gérer les déploiements > crayon > Nouvelle version > Déployer.
   4) Exécuter une fois la fonction  testerEnvoi  (menu Exécuter) pour autoriser l'envoi d'e-mails.
   5) (Facultatif) Exécuter  verifierMdp('Nom','Prénom','MotDePasse')  : doit afficher true dans le journal,
      ce qui confirme que ce module calcule les mots de passe comme votre application. */

const APP_URL = 'https://zonedaa.github.io/Gestion_caisse/';   // adresse de l'application (GitHub Pages)
const RESET_MIN = 60;                                            // validité du lien (minutes)

function rs_nk_(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
function rs_hash_(p) {
  if (typeof hash === 'function') return hash(p);   // utilise le hachage de votre application
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, p + SALT).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function rs_users_() {
  const sh = SpreadsheetApp.getActive().getSheetByName('Utilisateurs');
  if (!sh) throw 'Onglet Utilisateurs introuvable';
  const v = sh.getDataRange().getValues(), h = v[0].map(x => String(x).trim());
  const col = k => h.indexOf(k);
  ['nom', 'prenom', 'hash', 'email', 'statut'].forEach(k => { if (col(k) < 0) throw 'Colonne « ' + k + ' » introuvable dans l’onglet Utilisateurs'; });
  return {sh: sh, v: v, col: col};
}
function rs_find_(U, nom, prenom) {
  for (let i = 1; i < U.v.length; i++)
    if (rs_nk_(U.v[i][U.col('nom')]) === rs_nk_(nom) && rs_nk_(U.v[i][U.col('prenom')]) === rs_nk_(prenom)) return i;
  return -1;
}
function routeMdp_(p) { return p.action === 'mdpOublie' ? mdpOublie_(p) : mdpReset_(p); }

function mdpOublie_(p) {
  const rep = 'Si une adresse e-mail est enregistrée pour ce compte, un lien vient d’être envoyé (valable ' + RESET_MIN + ' min). Pensez à vérifier les courriers indésirables.';
  const U = rs_users_(), i = rs_find_(U, p.nom, p.prenom);
  if (i < 0) return rep;
  const email = String(U.v[i][U.col('email')] || '').trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || String(U.v[i][U.col('statut')]) !== 'actif') return rep;
  const cache = CacheService.getScriptCache(), who = rs_nk_(p.nom) + '|' + rs_nk_(p.prenom);
  if (cache.get('rsl_' + who)) return rep;                       // 1 demande par minute et par compte
  cache.put('rsl_' + who, '1', 60);
  const t = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  cache.put('rst_' + t, who, RESET_MIN * 60);
  MailApp.sendEmail(email, 'ComptaFS – Nouveau mot de passe',
    'Bonjour,\n\nVous avez demandé à changer votre mot de passe ComptaFS.\nCliquez sur ce lien (valable ' + RESET_MIN + ' minutes) :\n\n' +
    APP_URL + '?reset=' + t + '\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.',
    {name: 'ComptaFS'});
  return rep;
}

function mdpReset_(p) {
  if (!p.pw || String(p.pw).length < 6) throw 'Mot de passe : 6 caractères minimum';
  const cache = CacheService.getScriptCache(), k = 'rst_' + p.token, who = p.token && cache.get(k);
  if (!who) throw 'Lien invalide ou expiré. Refaites une demande « Mot de passe oublié ».';
  const a = who.split('|'), U = rs_users_(), i = rs_find_(U, a[0], a[1]);
  if (i < 0) throw 'Compte introuvable';
  const row = i + 1;
  U.sh.getRange(row, U.col('hash') + 1).setValue(rs_hash_(String(p.pw)));
  if (U.col('mdp') >= 0) U.sh.getRange(row, U.col('mdp') + 1).setValue(String(p.pw));   // colonne affichée à l'administrateur, si elle existe
  if (U.col('token') >= 0) U.sh.getRange(row, U.col('token') + 1).setValue('');          // ferme les anciennes sessions
  cache.remove(k);
  return 'Mot de passe modifié. Vous pouvez vous connecter.';
}

/* Outils de contrôle (facultatifs) */
function testerEnvoi() { MailApp.sendEmail(Session.getActiveUser().getEmail(), 'ComptaFS – test', 'L’envoi d’e-mails est autorisé.'); }
function verifierMdp(nom, prenom, pw) {
  const U = rs_users_(), i = rs_find_(U, nom, prenom);
  if (i < 0) { Logger.log('Compte introuvable'); return false; }
  const ok = String(U.v[i][U.col('hash')]) === rs_hash_(String(pw));
  Logger.log(ok); return ok;
}
