// Facture au format ticket (PDF). Largeur en mm (80 pour une imprimante 80 mm, 100 au maximum). La longueur suit le contenu.
const LARGEUR_TICKET = 58;
function facturePDF(f) {
  const W = Math.min(LARGEUR_TICKET, 100), M = W < 70 ? 5 : 4, U = W - 2 * M, R = W - M;
  const n = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const J = window.jspdf.jsPDF, mes = new J({unit: 'mm', format: [W, 200]}), ops = [];
  let y = 6;
  const font = (d, s, b) => d.setFont('courier', b ? 'bold' : 'normal').setFontSize(s);
  const txt = (t, s = 8, b = false, a = 'left', right) => {
    font(mes, s, b);
    const parts = mes.splitTextToSize(String(t), right ? U - mes.getTextWidth(right) - 2 : U);
    parts.forEach((p, i) => {
      const yy = y; ops.push(d => { font(d, s, b); d.text(p, a === 'center' ? W / 2 : M, yy, {align: a});
        if (right && i === parts.length - 1) d.text(right, R, yy, {align: 'right'}); });
      y += s * 0.45;
    });
  };
  const sep = () => { const yy = y - 1.5; ops.push(d => d.setLineDashPattern([0.6, 0.8], 0).setLineWidth(0.2).line(M, yy, R, yy)); y += 2.8; };
  // Bandeau noir (texte blanc) : nom du centre, total
  const bandeau = (texte, s, droite) => {
    font(mes, s, true);
    const parts = mes.splitTextToSize(String(texte), droite ? U - mes.getTextWidth(droite) - 6 : U - 4);
    const lh = s * 0.45, h = parts.length * lh + 3.5, top = y - 3;
    ops.push(d => {
      d.setFillColor(0).roundedRect(M, top, U, h, 1.5, 1.5, 'F'); font(d, s, true); d.setTextColor(255);
      parts.forEach((p, i) => d.text(p, droite ? M + 2 : W / 2, top + 1.75 + lh * (i + 0.78), {align: droite ? 'left' : 'center'}));
      if (droite) d.text(droite, R - 2, top + 1.75 + lh * (parts.length - 0.22), {align: 'right'});
      d.setTextColor(0);
    });
    y += h + 1.5;
  };
  // Libellé à gauche, valeur en gras à droite (la valeur passe à la ligne si elle est longue)
  const info = (cle, val) => {
    font(mes, 8, true); const parts = mes.splitTextToSize(String(val), U - 18);
    parts.forEach((p, i) => { const yy = y; ops.push(d => { if (!i) { font(d, 8); d.text(cle, M, yy); } font(d, 8, true); d.text(p, R, yy, {align: 'right'}); }); y += 3.7; });
  };
  // Nom du patient : NOM en majuscules, Prénom(s) avec la première lettre en majuscule, quelle que soit la saisie
  const maj = t => String(t || '').trim().split(/\s+/).filter(Boolean);
  const cap = w => w.split('-').map(x => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase()).join('-');
  const nomPatient = t => { const m = maj(t); return m.length ? [m[0].toUpperCase()].concat(m.slice(1).map(cap)).join(' ') : ''; };
  // Ligne unique ajustée à la largeur (la taille diminue si le texte est long)
  const ajustee = (t, s, b) => { font(mes, s, b); while (mes.getTextWidth(t) > U && s > 5) { s -= 0.5; font(mes, s, b); } txt(t, s, b, 'center'); };
  bandeau(String(f.centre).toUpperCase(), 10);
  ajustee('FACTURE N° ' + f.numero, 10, true); y += 0.5;
  if (f.annulee) bandeau('ANNULÉE', 12);
  info('Date', f.date); info('Caissier', f.caissier); info('Service', f.service); info('Patient', nomPatient(f.patientNom));
  // Cadre unique : QR code (petit) à gauche, code patient à droite
  y += 0.5;
  const code = String(f.patientCode), QR = 17, cadreH = QR + 3, hautCode = y - 1.5;
  let q = null;
  if (window.qrcode && code) { q = qrcode(0, 'M'); q.addData(code); q.make(); }
  const zoneTxt = q ? U - QR - 6 : U - 4, xTxt = q ? M + QR + 4 + zoneTxt / 2 : M + U / 2;
  ops.push(d => {
    d.setLineDashPattern([], 0).setLineWidth(0.4).setDrawColor(0).roundedRect(M, hautCode, U, cadreH, 1.2, 1.2, 'S');
    if (q) { const nm = q.getModuleCount(), m = QR / nm; d.setFillColor(0, 0, 0);
      for (let l = 0; l < nm; l++) for (let c = 0; c < nm; c++) if (q.isDark(l, c)) d.rect(M + 2 + c * m, hautCode + 1.5 + l * m, m, m, 'F'); }
    font(d, 6.5); d.text('Code patient', xTxt, hautCode + cadreH / 2 - 1.5, {align: 'center'});
    let t = 10; font(d, t, true); while (d.getTextWidth(code) > zoneTxt && t > 4) { t -= 0.5; d.setFontSize(t); }   // le code est réduit au besoin pour tenir dans le cadre
    d.text(code, xTxt, hautCode + cadreH / 2 + 2.5, {align: 'center'}); });
  y += cadreH + 3.5;
  // Tableau des produits : désignation, quantité, prix unitaire, montant
  const cols = [U - 28, 6, 10.5, 11.5];
  const ligne = (cellules, entete) => {
    font(mes, 7, entete);
    const des = mes.splitTextToSize(String(cellules[0]), cols[0] - 2), top = y - 3, h = des.length * 3.2 + 3.2, dy = (h - des.length * 3.2) / 2 + 2.3;
    ops.push(d => {
      let x = M; d.setLineDashPattern([], 0).setLineWidth(entete ? 0.4 : 0.2).setDrawColor(0);
      cols.forEach((w, i) => {
        if (entete) d.setFillColor(225).rect(x, top, w, h, 'FD'); else d.rect(x, top, w, h, 'S'); font(d, 7, entete);
        if (!i) des.forEach((p, k) => d.text(p, x + 1, top + dy + k * 3.2));
        else { const v = String(cellules[i]), tw = d.getTextWidth(v); if (tw > w - 1) d.setFontSize(7 * (w - 1) / tw); d.text(v, x + w / 2, top + (h + 2) / 2, {align: 'center'}); }
        x += w;
      });
    });
    y += h;
  };
  ligne(['Désignation', 'Qté', 'P.U.', 'Montant'], true);
  f.lignes.forEach(l => ligne([l.libelle, l.qte, n(l.pu), n(l.qte * l.pu)]));
  y += 3;
  bandeau('TOTAL', 11, n(f.total) + ' F');
  if (f.recu) { y += 1; info('Montant reçu', n(f.recu) + ' F'); y += 0.5; info('Monnaie rendue', n(f.recu - f.total) + ' F'); }
  y += 1; sep(); txt('Merci et prompt rétablissement', 7, true, 'center'); txt('Conservez cette facture', 7, false, 'center'); y += 2;
  // Signature du caissier (image bleue enregistrée dans « Mon compte »)
  const hautSig = y, sig = f.signature || '';
  ops.push(d => { d.setLineDashPattern([], 0).setLineWidth(0.3).setDrawColor(0).roundedRect(M, hautSig, U, 22, 1.2, 1.2, 'S');
    font(d, 8, true); d.setTextColor(0); d.text('Signature du caissier', W / 2, hautSig + 4.5, {align: 'center'});
    if (sig) { try { d.addImage(sig, 'PNG', M + 4, hautSig + 5.5, U - 8, (U - 8) / 3); } catch (e) {} } });
  y += 22;
  const H = Math.ceil(y + 4), doc = new J({unit: 'mm', format: [W, H], orientation: H >= W ? 'p' : 'l'});
  ops.forEach(o => o(doc));
  return doc;
}

// Ticket patient (réimpression du QR code : ticket perdu). Même largeur que la facture.
function cartePDF(p) {
  const W = Math.min(LARGEUR_TICKET, 100), M = 4, U = W - 2 * M, J = window.jspdf.jsPDF, d = new J({unit: 'mm', format: [W, 90]});
  const code = String(p.code), centre = String(p.centre || 'ComptaFS').toUpperCase();
  d.setFillColor(0).roundedRect(M, 5, U, 9, 1.5, 1.5, 'F'); d.setTextColor(255).setFont('courier', 'bold').setFontSize(9);
  d.text(d.splitTextToSize(centre, U - 3)[0], W / 2, 10.6, {align: 'center'}); d.setTextColor(0);
  const nm = String(p.nom || '').trim().split(/\s+/).filter(Boolean), nom = nm.length ? [nm[0].toUpperCase()].concat(nm.slice(1).map(x => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase())).join(' ') : '';
  d.setFontSize(9); d.splitTextToSize(nom, U).slice(0, 2).forEach((l, i) => d.text(l, W / 2, 20 + i * 4, {align: 'center'}));
  const q = qrcode(0, 'M'); q.addData(code); q.make();
  const n = q.getModuleCount(), Q = 36, m = Q / n, x0 = (W - Q) / 2, y0 = 29;
  d.setFillColor(0, 0, 0); for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (q.isDark(l, c)) d.rect(x0 + c * m, y0 + l * m, m, m, 'F');
  let t = 10; d.setFont('courier', 'bold').setFontSize(t); while (d.getTextWidth(code) > U && t > 4) { t -= 0.5; d.setFontSize(t); }
  d.text(code, W / 2, y0 + Q + 6, {align: 'center'});
  d.setFont('courier', 'normal').setFontSize(7); d.text('Présentez ce ticket à chaque visite', W / 2, y0 + Q + 11, {align: 'center'});
  return d;
}
