# ComptaFS – Comptabilité des formations sanitaires (Rapport A12a) – version 2

## Contenu
- `apps-script/Code.gs` → backend, à coller dans Google Apps Script (lié au Google Sheet)
- `github/`            → tous les fichiers à envoyer à la racine du dépôt GitHub

## Étape 1 – Backend
1. Google Sheet du projet > Extensions > Apps Script. Remplacer tout le contenu par `Code.gs`, enregistrer.
2. (Facultatif) Modifier en haut du fichier : `ADMIN_NOM`, `ADMIN_PRENOM`, `ADMIN_PW` (compte administrateur),
   `SALT`, et `ADMIN_NOTIF_EMAIL` (adresse qui reçoit un e-mail à chaque nouvelle inscription).
   ⚠ Ne changez plus `SALT` après la création des comptes, sinon les mots de passe ne fonctionneront plus.
3. Exécuter la fonction `setup` une fois (autoriser). Les onglets et le compte administrateur se créent aussi
   automatiquement à la première connexion.
   Si vous aviez la version 1, l'ancien onglet « Utilisateurs » est renommé « Utilisateurs_ancien_… » et un nouveau est créé.
4. Déployer > Gérer les déploiements > (crayon) > Version : Nouvelle version > Déployer.
   Paramètres : Exécuter en tant que : moi ; Accès : Tout le monde. L'URL /exec reste la même.
   Test : ouvrir l'URL /exec dans le navigateur → doit afficher {"ok":true,"data":"ComptaFS en ligne"}.

## Étape 2 – GitHub Pages
Envoyer tout le contenu de `github/` à la racine du dépôt, activer Settings > Pages (branche main, /root).
Si l'URL /exec change un jour, la modifier dans la constante `API` de `index.html`.

## Connexion
- Identification par NOM + PRÉNOM + mot de passe (plus d'e-mail).
- Administrateur par défaut : Nom « Admin », Prénom « ComptaFS », mot de passe « Admin@2026 »
  (à changer dans l'onglet « Mon compte »).
- Deux personnes ne peuvent pas avoir exactement le même nom et prénom : ajouter un second prénom si besoin.

## Fonctionnement
- Inscription libre ; le compte est activé par l'autorité directe. L'administrateur voit une alerte 🔔 et un compteur
  sur l'onglet « Utilisateurs » (et reçoit un e-mail si `ADMIN_NOTIF_EMAIL` est renseigné). Il peut valider, refuser,
  désactiver et réinitialiser le mot de passe de n'importe quel compte.
  Chaîne de validation : commis ← chef de poste ; chef de poste ← gestionnaire / médecin-chef commune ;
  gestionnaire / médecin-chef commune ← gestionnaire zone sanitaire ; zone sanitaire ← administrateur.
- Onglet « Établissements » (administrateur, gestionnaire zone sanitaire) : liste modifiable, ajout direct,
  suppression (refusée s'il existe déjà des opérations ou des comptes), renommage d'une commune ; l'import CSV
  reste disponible en option.
- Onglet « Catalogue des prix » (gestionnaire commune, médecin-chef commune, gestionnaire zone sanitaire, administrateur) :
  import d'un fichier actualisé (code ; libellé ; prix ; cadran 1-12). Mode « Mettre à jour » : prix modifiés,
  nouveaux produits ajoutés, le reste conservé. Mode « Remplacer » : le fichier devient le catalogue. La zone sanitaire
  peut appliquer le fichier à une commune ou à toutes. Les opérations déjà validées gardent leur ancien prix.
- Les opérations validées (prestations, dépenses, versements, soldes initiaux) ne sont jamais modifiables.

## Installation sur téléphone
Android/Chrome : bouton « Installer ». iPhone/Safari : Partager > Sur l'écran d'accueil.

## Mise à jour v3
- Catalogue S2 2026 (572 produits) préchargé : il est copié automatiquement dans chaque commune qui n'a pas encore de catalogue.
  Un nouveau catalogue (canevas : code ; libellé ; prix ; cadran) peut être importé **uniquement par le gestionnaire commune ou le gestionnaire zone sanitaire**
  (bouton « Télécharger le canevas » dans l'onglet Catalogue). Les médecins et l'administrateur le consultent seulement.
- Validation des inscriptions : administrateur (tous), gestionnaire zone sanitaire (tous les comptes de la zone),
  gestionnaire commune / médecin-chef / médecin de commune (chefs de poste et commis de leur commune), chef de poste (commis de son poste).
- Nouveau rôle « Médecin de commune » ; médecin-chef et médecin de commune ont les mêmes onglets et statistiques que le gestionnaire commune.
- Création directe de comptes (activés immédiatement) depuis l'onglet « Utilisateurs ».
- Redéployer Code.gs (nouvelle version) puis envoyer `github/` ; exécuter `setup` une fois pour charger le catalogue.

## v9
- Le rôle « Médecin de commune » est supprimé : les comptes existants deviennent « Médecin-chef commune ».
- Onglet « Patients » : historique consultable par commis, chef de poste, gestionnaire commune, médecin-chef et gestionnaire zone sanitaire.

## Mots de passe visibles (v4)
- Onglet « Utilisateurs » du Google Sheet, colonne `mdp` : mot de passe en clair, modifiable directement.
- Chaque utilisateur voit le sien dans « Mon compte ».
- Les anciens mots de passe (suite de 64 caractères) deviennent lisibles à la prochaine connexion. Ne changez pas `SALT` d'ici là.
- ⚠ Ne partagez pas le Google Sheet : toute personne qui l'ouvre peut se connecter à la place des autres.
