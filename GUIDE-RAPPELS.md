# Karnet : onglet Horaire et rappels de cours

## Ce qui change
- Nouvel onglet **Horaire** : créneaux chaque semaine (jour, heures, classe, école, matière), valables toute l'année ou pour un **semestre** précis. Le bouton « Faire l'appel » ouvre directement la bonne classe.
- **Rappels de cours** (5, 10, 15, 30 min ou 1 h avant), qui arrivent **même quand Karnet est fermée**.
- Rien n'est supprimé de l'existant. Les créneaux sont enregistrés avec les autres données du prof (table `app_data`).

## Étape A : publier la nouvelle version (l'onglet Horaire marche déjà)
Remplace `index.html` et `sw.js` dans ton dépôt GitHub par ceux de ce dossier. Les autres fichiers (icônes, manifest) ne changent pas. Le dossier `serveur` n'a pas besoin d'être publié.

## Étape B : installer les rappels (une seule fois, environ 20 minutes)

**1. Créer les clés d'envoi** (sur ton Ubuntu) :
```
npx web-push generate-vapid-keys
```
Tu obtiens une clé *Public Key* et une clé *Private Key*.
- Colle la **Public Key** dans `index.html`, à la ligne `const VAPID_PUBLIC='';` (entre les guillemets).
- Garde la **Private Key** secrète : elle ne va jamais dans `index.html` ni sur GitHub.

**2. Créer les tables** : Supabase > SQL Editor > colle tout le contenu de `serveur/1-tables.sql` > Run.

**3. Créer la fonction** : Supabase > Edge Functions > Deploy a new function (via l'éditeur) > nom exact `send-reminders` > colle le contenu de `serveur/send-reminders.ts` > Deploy.
Dans les réglages de la fonction, **désactive « Verify JWT »** : elle est protégée par un secret à la place.

**4. Ajouter les secrets** : Edge Functions > Secrets (ou Project Settings > Edge Functions) :
| Nom | Valeur |
|---|---|
| `VAPID_PUBLIC_KEY` | la Public Key de l'étape 1 |
| `VAPID_PRIVATE_KEY` | la Private Key de l'étape 1 |
| `VAPID_SUBJECT` | `mailto:` suivi de ton e-mail |
| `CRON_SECRET` | une longue suite au hasard, par exemple le résultat de `openssl rand -hex 24` |

**5. Lancer l'envoi chaque minute** : ouvre `serveur/2-planification.sql`, remplace `REMPLACE_PAR_TON_SECRET` par ton `CRON_SECRET`, puis colle dans SQL Editor > Run.

**6. Publier** `index.html` (avec la clé publique) sur GitHub.

## Test
1. Ouvre Karnet installée sur le téléphone > Horaire > **Activer les rappels** > Autoriser.
2. Crée un créneau pour aujourd'hui qui commence dans 20 minutes, avec le rappel « 15 min avant ».
3. Ferme complètement Karnet. Dans 5 minutes, la notification doit arriver. Un clic dessus ouvre l'appel de la bonne classe.
4. Si rien n'arrive : Supabase > Edge Functions > send-reminders > Logs.

## À savoir
- **iPhone** : les rappels ne marchent que si Karnet est installée sur l'écran d'accueil (iOS 16.4 ou plus).
- **Android** : certains téléphones coupent les notifications des applis en économie de batterie. Il faut alors autoriser Karnet dans les réglages de batterie.
- **Supabase gratuit** : un projet inactif est mis en pause, et les rappels s'arrêtent avec lui. Le passage en Pro règle ce point.
- Le prof peut désactiver les rappels à tout moment dans l'onglet Horaire.
