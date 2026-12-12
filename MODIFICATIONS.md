# ComptaFS – Modifications depuis la version précédente

## Fichiers modifiés
| Fichier | Changement |
|---|---|
| `index.html` | Nouvel écran de connexion (cercle à bord lumineux tournant), mot de passe oublié, champ e-mail à l'inscription |
| `sw.js` | Version du cache v28 → v31 (oblige les téléphones à charger la nouvelle page) |

## Fichier ajouté
| Fichier | Rôle |
|---|---|
| `apps-script/Code_mdp_oublie.gs` | Code serveur du « mot de passe oublié » (à ajouter à Apps Script) |
| `MODIFICATIONS.md` | Ce document |

## Fichiers inchangés
`Code.gs`, `apps-script/Code.gs`, `facture.js`, `a12a.js`, `excel.js`, `manifest.json`, images/icônes, `README.md`, dossier `github/` (ancienne copie, non utilisée).

## À importer dans GitHub (racine du dépôt)
1. `index.html` (remplacer)
2. `sw.js` (remplacer)
Rien d'autre. Attendre 1-2 minutes (GitHub Pages), puis ouvrir l'application et la recharger une fois.

## À faire dans Google Apps Script (uniquement pour « mot de passe oublié »)
1. Ouvrir le Google Sheet > Extensions > Apps Script.
2. Coller le contenu de `apps-script/Code_mdp_oublie.gs` à la FIN de votre code actuel (ne rien supprimer).
3. Modifier `APP_URL` (adresse GitHub Pages de l'application, avec le / final).
4. Dans `doPost`, ajouter `'mdpOublie'` et `'mdpReset'` à la liste des actions publiques (celle qui contient `'login'`).
5. Dans l'objet des actions (près de `login:` / `register:`), ajouter :
   `mdpOublie: p => mdpOublie_(p),`
   `mdpReset: p => mdpReset_(p),`
6. Enregistrer, puis Déployer > Gérer les déploiements > crayon > Nouvelle version > Déployer.
7. À la première utilisation, Google demandera l'autorisation d'envoyer des e-mails : accepter.

## Important
- Le `Code.gs` du zip est une ancienne version (connexion par e-mail) : ne le collez PAS à la place de votre code actuel.
- L'inscription envoie maintenant aussi `email`. Le serveur doit enregistrer ce champ dans la colonne `email` de l'onglet Utilisateurs. Sinon, l'e-mail se renseigne dans « Mon compte ».
- Sans l'étape Apps Script, l'écran de connexion fonctionne, mais « Mot de passe oublié » affichera « fonction pas encore activée ».
