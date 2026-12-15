// Export Excel du tableau de bord (mise en forme + graphique en image)
async function classeurTB(ExcelJS, d, titre, image) {
  const wb = new ExcelJS.Workbook(), M = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
  const bord = {style: 'thin'}, cadre = {top: bord, left: bord, bottom: bord, right: bord};
  const feuille = (nom, entetes, largeurs, lignes) => {
    const s = wb.addWorksheet(nom, {pageSetup: {paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0}});
    s.addRow([titre]).font = {bold: true, size: 14, color: {argb: 'FF0B6E4F'}}; s.addRow([]);
    [entetes, ...lignes].forEach((l, i) => { const r = s.addRow(l); r.eachCell({includeEmpty: true}, c => {
      c.border = cadre; if (typeof c.value === 'number') c.numFmt = '#,##0'; c.alignment = {vertical: 'top', wrapText: true};
      if (!i) { c.font = {bold: true, color: {argb: 'FFFFFFFF'}}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF0B6E4F'}}; } }); });
    largeurs.forEach((w, i) => s.getColumn(i + 1).width = w); return s;
  };
  const s = feuille('Tableau de bord', ['Mois', 'Recettes', 'Dépenses', 'Écart'], [18, 16, 16, 16], d.mois.map((m, i) => [M[i], m.rec, m.dep, m.rec - m.dep]));
  const t = s.addRow(['Total', ...['rec', 'dep'].map(k => d.mois.reduce((a, m) => a + m[k], 0))]); t.getCell(4).value = t.getCell(2).value - t.getCell(3).value;
  t.eachCell(c => { c.font = {bold: true}; c.border = cadre; c.numFmt = '#,##0'; });
  if (image) s.addImage(wb.addImage({base64: image, extension: 'png'}), {tl: {col: 0, row: 17}, ext: {width: 600, height: 300}});
  feuille('Point journalier', ['Date', 'Formation sanitaire', 'Recette', 'Patient', 'Code', 'Passages'], [13, 28, 14, 26, 18, 10],
    d.jours.flatMap(j => (j.patients.length ? j.patients : [{nom: '', code: '', fois: ''}]).map((p, i) => [j.date.split('-').reverse().join('/'), j.centre, i ? '' : j.recette, p.nom, p.code, p.fois])));
  feuille('Services', ['Date', 'Formation sanitaire', 'Service', 'Demandes', 'Montant', 'Actes demandés'], [13, 28, 16, 11, 14, 60], d.services.map(e => [e.date.split('-').reverse().join('/'), e.centre, e.service, e.demandes, e.montant, e.actes]));
  return wb;
}

// Export Excel du rapport mensuel : un tableau par formation sanitaire (pas de synthèse A12a de zone)
async function classeurRapport(ExcelJS, L, titre) {
  const wb = new ExcelJS.Workbook(), bord = {style: 'thin'}, cadre = {top: bord, left: bord, bottom: bord, right: bord};
  const REC = {1: 'Médicaments', 2: 'Carnets', 3: 'Consultations', 4: 'Accouchements', 5: 'SMI', 6: 'Hospitalisation', 7: 'Chirurgie', 8: 'Laboratoire', 9: 'Radiologie', 10: 'Autres prestations', 11: 'Intérêts', 12: 'Autres recettes'};
  const feuille = (nom, entetes, largeurs, lignes) => {
    const s = wb.addWorksheet(nom, {pageSetup: {paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0}});
    s.addRow([titre]).font = {bold: true, size: 14, color: {argb: 'FF0B6E4F'}}; s.addRow([]);
    [entetes, ...lignes].forEach((l, i) => { const r = s.addRow(l); r.eachCell({includeEmpty: true}, c => { c.border = cadre; if (typeof c.value === 'number') c.numFmt = '#,##0';
      if (!i) { c.font = {bold: true, color: {argb: 'FFFFFFFF'}}; c.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF0B6E4F'}}; c.alignment = {wrapText: true, vertical: 'middle'}; } }); });
    largeurs.forEach((w, i) => s.getColumn(i + 1).width = w); return s;
  };
  feuille('Par formation', ['Commune', 'Formation sanitaire', 'Recettes', 'Dépenses', 'Versements en banque', 'Caisse fin de mois', 'Banque médicaments', 'Banque fonctionnement', 'Banque amortissement'], [18, 30, 14, 14, 16, 16, 16, 16, 16],
    L.map(x => [x.commune, x.nom, x.r.T13, x.r.T30, x.r.TV, x.r.fin.caisse, x.r.fin.med, x.r.fin.fonct, x.r.fin.amort]));
  feuille('Recettes par cadran', ['Commune', 'Formation sanitaire', ...Object.entries(REC).map(([k, v]) => k + '. ' + v)], [18, 30, ...Array(12).fill(14)], L.map(x => [x.commune, x.nom, ...Object.keys(REC).map(k => x.r.rec[k] || 0)]));
  const DEP = [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 27, 28];
  feuille('Dépenses par cadran', ['Commune', 'Formation sanitaire', ...DEP.map(k => 'Cadran ' + k)], [18, 30, ...Array(DEP.length).fill(12)], L.map(x => [x.commune, x.nom, ...DEP.map(k => x.r.dep[k] || 0)]));
  return wb;
}
