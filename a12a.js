// Rapport A12a : les montants sont écrits sur l'image du canevas officiel (a12a.png)
function dessinerA12a(cv, fond, r, e) {
  cv.width = fond.naturalWidth; cv.height = fond.naturalHeight;
  const c = cv.getContext('2d'), k = cv.width / 920;   // positions exprimées sur une page de 920 de large
  c.drawImage(fond, 0, 0); c.fillStyle = '#000'; c.textBaseline = 'middle';
  const ecrire = (t, x, y, max, centre = true, gras = false) => { c.font = `${gras ? 'bold ' : ''}${15 * k}px "Times New Roman", serif`; c.textAlign = centre ? 'center' : 'left'; c.fillText(String(t), x * k, y * k, max * k); };
  const champ = (t, x, y, w) => { if (!t) return; c.fillStyle = '#fff'; c.fillRect(x * k, (y - 9) * k, w * k, 17 * k); c.fillStyle = '#000'; ecrire(t, x + 3, y, w - 6, false, true); };
  const n = v => Math.round(v || 0).toLocaleString('fr-FR').replace(/\u202f/g, ' ');
  champ(e.departement, 120, 243, 200); champ(e.zone, 140, 264, 200); champ(e.mois, 622, 264, 88); champ(e.annee, 793, 264, 30); champ(e.fs, 191, 284, 320);
  const soldes = (s, y1, y2) => {
    const banque = s.med + s.fonct + s.amort;
    [[s.med, 312], [s.fonct, 435], [s.amort, 640], [banque, 837]].forEach(([v, x]) => ecrire(n(v), x, y1, 105));
    ecrire(n(s.caisse), 377, y2, 230); ecrire(n(s.caisse), 837, y2, 105);   // une seule caisse suivie : colonne Recette
  };
  soldes(r.debut, 365, 415); soldes(r.fin, 1042, 1098);
  const Y = [479, 507, 535, 569, 603, 631, 659, 687, 715, 743, 781, 819, 847, 875, 903, 931, 959];
  for (let i = 1; i <= 12; i++) ecrire(n(r.rec[i]), 420, Y[i - 1], 92);
  ecrire(n(r.T13), 420, Y[12], 92, true, true);
  for (let i = 14; i <= 30; i++) { const t = {26: r.T26, 29: r.T29, 30: r.T30}[i]; ecrire(n(t ?? r.dep[i]), 838, Y[i - 14], 105, true, t !== undefined); }
  ecrire(e.date, 75, 1176, 120, false);
  // remonte le canevas et agrandit le cadre en bas pour la signature et le cachet
  c.drawImage(cv, 0, -75 * k); c.fillStyle = '#fff'; c.fillRect(0, 1119 * k, cv.width, cv.height);
  c.fillStyle = '#000'; [29, 889.3].forEach(x => c.fillRect((x - 0.7) * k, 1113 * k, 1.4 * k, 167 * k)); c.fillRect(28.3 * k, 1279 * k, 861.7 * k, 1.4 * k);
}
