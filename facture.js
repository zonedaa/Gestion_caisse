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
  bandeau(String(f.centre).toUpperCase(), 10);
  txt('Commune : ' + f.commune, 8, false, 'center'); y += 1; sep();
  txt('FACTURE', 12, true, 'center'); txt('N° ' + f.numero, 8, false, 'center'); y += 1;
  if (f.annulee) bandeau('ANNULÉE', 12);
  info('Date', f.date); info('Caissier', f.caissier); info('Service', f.service); info('Patient', f.patientNom);
  const hautCode = y - 1.5, code = String(f.patientCode);
  ops.push(d => { d.setLineDashPattern([], 0).setLineWidth(0.4).roundedRect(M, hautCode, U, 10.5, 1.2, 1.2, 'S');
    font(d, 6.5); d.text('Code patient', M + U / 2, hautCode + 3.4, {align: 'center'});
    font(d, 10, true); let t = 10; d.setFontSize(t); while (d.getTextWidth(code) > U - 4 && t > 5) { t -= 0.5; d.setFontSize(t); }   // le code est réduit au besoin pour tenir dans le cadre
    d.text(code, M + U / 2, hautCode + 8.2, {align: 'center'}); });
  y += 13.5;
  if (window.qrcode && code) { const q = qrcode(0, 'M'); q.addData(code); q.make(); const n = q.getModuleCount(), m = 18 / n, haut = y;
    ops.push(d => { d.setFillColor(0, 0, 0); for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (q.isDark(l, c)) d.rect((W - 18) / 2 + c * m, haut + l * m, m, m, 'F'); });
    y += 21; }
  // Tableau des produits : désignation, quantité, prix unitaire, montant
  const cols = [U - 28, 6, 10.5, 11.5];
  const ligne = (cellules, entete) => {
    font(mes, 7, entete);
    const des = mes.splitTextToSize(String(cellules[0]), cols[0] - 2), top = y - 3, h = des.length * 3.1 + 2;
    ops.push(d => {
      let x = M; d.setLineDashPattern([], 0).setLineWidth(entete ? 0.4 : 0.2);
      cols.forEach((w, i) => {
        d.rect(x, top, w, h, 'S'); font(d, 7, entete);
        if (!i) des.forEach((p, k) => d.text(p, x + 1, top + 3.2 + k * 3.1));
        else { const v = String(cellules[i]), tw = d.getTextWidth(v); if (tw > w - 1) d.setFontSize(7 * (w - 1) / tw); d.text(v, x + w / 2, top + 3.2, {align: 'center'}); }
        x += w;
      });
    });
    y += h;
  };
  ligne(['Désignation', 'Qté', 'P.U.', 'Montant'], true);
  f.lignes.forEach(l => ligne([l.libelle, l.qte, n(l.pu), n(l.qte * l.pu)]));
  y += 2;
  sep(); y += 1; bandeau('TOTAL', 11, n(f.total) + ' F');
  if (f.recu) { y += 1; info('Montant reçu', n(f.recu) + ' F'); info('Monnaie rendue', n(f.recu - f.total) + ' F'); }
  sep(); txt('Merci et prompt rétablissement', 7, true, 'center'); txt('Conservez cette facture', 7, false, 'center'); y += 2;
  const hautSig = y;
  ops.push(d => { d.setLineDashPattern([], 0).setLineWidth(0.3).roundedRect(M, hautSig, U, 22, 1.2, 1.2, 'S');
    font(d, 8, true); d.text('Signature du caissier', W / 2, hautSig + 4.5, {align: 'center'}); });
  y += 22;
  const H = Math.ceil(y + 4), doc = new J({unit: 'mm', format: [W, H], orientation: H >= W ? 'p' : 'l'});
  ops.forEach(o => o(doc));
  return doc;
}
