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
