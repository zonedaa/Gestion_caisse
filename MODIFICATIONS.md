# ComptaFS – Modifications depuis la version précédente

## Fichiers modifiés
| Fichier | Changement |
|---|---|
| `index.html` | Écran de connexion en cercle (un seul bord lumineux qui tourne et change de couleur), icônes, œil sur le mot de passe, « Mot de passe oublié ? », champ e-mail à l'inscription, écran « Nouveau mot de passe » |
| `sw.js` | Cache v28 → v33 (les téléphones chargent la nouvelle page) |

## Fichiers ajoutés
| Fichier | Rôle |
|---|---|
| `apps-script/Code_mdp_oublie.gs` | Module serveur « mot de passe oublié » (à ajouter à Apps Script) |
| `MODIFICATIONS.md` | Ce document |

## Inchangés
Tout le reste (dont `Code.gs` : c'est une ANCIENNE version, ne pas le coller dans Apps Script).

## GitHub (racine du dépôt) : remplacer `index.html` et `sw.js`. Attendre 1-2 min, recharger l'appli.

## Apps Script (pour « mot de passe oublié »)
1. Coller `Code_mdp_oublie.gs` À LA FIN de votre code actuel (ne rien supprimer).
2. Modifier `APP_URL` (adresse GitHub Pages, avec le « / » final).
3. Dans `doPost`, juste après la ligne `const p = JSON.parse(e.postData.contents)…`, ajouter UNE ligne :
   `if (p.action === 'mdpOublie' || p.action === 'mdpReset') return ContentService.createTextOutput(JSON.stringify({ok: true, data: routeMdp_(p)})).setMimeType(ContentService.MimeType.JSON);`
4. Déployer > Gérer les déploiements > crayon > Nouvelle version > Déployer.
5. Exécuter `testerEnvoi` une fois (autoriser l'envoi d'e-mails).
6. Facultatif : exécuter `verifierMdp('Nom','Prénom','MotDePasse')` → doit afficher true.

## Limites à connaître
- L'e-mail est lu dans la colonne `email` de l'onglet Utilisateurs (renseignée via « Mon compte »).
- Le champ e-mail du formulaire d'inscription est envoyé au serveur ; il n'est enregistré que si votre `register` actuel le gère.
