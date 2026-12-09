# ComptaFS – Comptabilité des formations sanitaires (Rapport A12a)

Application web mobile installable (PWA) : enregistrement des prestations par patient,
catalogue de prix par commune, dépenses, versements, rapport financier mensuel A12a
généré automatiquement, tableaux de bord par niveau hiérarchique.

## Contenu du dossier
- `apps-script/Code.gs`  → backend, à coller dans Google Apps Script (lié au Google Sheet)
- `github/`              → tous les fichiers à envoyer dans le dépôt GitHub (à la racine)

## Étape 1 – Backend (Google Sheet + Apps Script)
1. Ouvrir le Google Sheet du projet > Extensions > Apps Script.
2. Remplacer le contenu par `apps-script/Code.gs`, enregistrer.
3. Choisir la fonction `setup` et cliquer sur Exécuter (autoriser l'accès). Cela crée les onglets
   Utilisateurs, FS, Catalogue, Patients, Operations, Soldes et le compte administrateur.
4. Déployer > Nouveau déploiement > Application Web :
   Exécuter en tant que : moi / Accès : Tout le monde. Copier l'URL se terminant par /exec.
   (Après toute modification de Code.gs : Déployer > Gérer les déploiements > Nouvelle version.)
5. Conseil : changer la valeur de `SALT` dans Code.gs AVANT d'exécuter setup().

## Étape 2 – Frontend (GitHub Pages)
1. Créer un dépôt GitHub et y envoyer TOUT le contenu du dossier `github/` à la racine.
2. Vérifier dans `index.html` que la constante `API` contient l'URL /exec de l'étape 1
   (déjà renseignée avec l'URL fournie ; à remplacer si vous redéployez avec une nouvelle URL).
3. Settings > Pages > Source : branche main, dossier /(root). Attendre quelques minutes.
4. Ouvrir le lien https://<compte>.github.io/<depot>/

## Premier démarrage
- Connexion admin : admin@comptafs.bj / Admin@2026. Pour un autre mot de passe, modifier 'Admin@2026' dans la fonction setup() de Code.gs AVANT de l'exécuter.
- Onglet Établissements : importer `commune ; arrondissement ; formation sanitaire`.
- Les utilisateurs créent leur compte ; leur autorité directe le valide (onglet Utilisateurs) :
  commis ← chef de poste ; chef de poste ← gestionnaire/médecin-chef commune ;
  gestionnaire/médecin-chef commune ← gestionnaire zone sanitaire ; zone sanitaire ← administrateur.
- Gestionnaire comptable de la commune : onglet Catalogue, import `code ; libellé ; prix ; cadran (1-12)`.
- Chef de poste : saisir une seule fois les soldes initiaux (onglet Dépenses / Versements).
- Commis : onglet Caisse → patient (code automatique) → prestations → Valider le lot (définitif).

## Cadrans du A12a (catalogue)
1 Médicaments et consommables · 2 Carnets et cartes · 3 Consultations · 4 Accouchements · 5 SMI ·
6 Hospitalisations · 7 Chirurgie · 8 Laboratoire · 9 Radiologie · 10 Autres prestations ·
11 Intérêts reçus · 12 Autres recettes

## Installation sur téléphone
Android/Chrome : bouton « Installer » affiché à l'ouverture. iPhone/Safari : Partager > Sur l'écran d'accueil.

## Limites de cette version
Pas de mode hors ligne pour la saisie, pas d'export Excel, pas de changement de mot de passe dans l'application.
