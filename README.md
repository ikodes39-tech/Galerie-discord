# Galerie d'images Discord

Une page web qui affiche sous forme de galerie les images postées dans un ou plusieurs salons de votre Discord. Elle se met à jour toute seule toutes les heures grâce à GitHub Actions, et elle est hébergée gratuitement sur GitHub Pages.

**Fonctionnalités :** grille en mosaïque, filtres par salon, texte du message sous chaque image, visionneuse plein écran (flèches du clavier, glissement sur mobile), lien vers le message d'origine, images « spoiler » floutées.

```
config.json                  ← les salons à afficher et le titre de la page
scripts/fetch.mjs            ← récupère les images via l'API Discord
site/index.html              ← la page de la galerie
site/images/, site/data.json ← générés automatiquement
.github/workflows/update.yml ← mise à jour toutes les heures + déploiement
```

---

## Installation (environ 15 minutes)

### 1. Créer le bot Discord

1. Allez sur <https://discord.com/developers/applications>, puis **New Application** et donnez-lui un nom (par ex. « Galerie »).
2. Ouvrez l'onglet **Bot** :
   - cliquez sur **Reset Token** et copiez le jeton. **Gardez-le secret** : il ne doit jamais apparaître dans le code.
   - activez **Message Content Intent**. Sans cette option, le bot ne voit ni les images ni le texte des messages.
3. Ouvrez l'onglet **OAuth2 → URL Generator** :
   - Scopes : `bot`
   - Permissions : `View Channels` et `Read Message History`. Rien d'autre n'est nécessaire, le bot ne fait que lire.
   - Ouvrez l'URL générée et invitez le bot sur votre serveur.
4. Si les salons sont privés, donnez au bot (ou à son rôle) l'accès à ces salons.

### 2. Récupérer les identifiants des salons

Dans Discord : **Paramètres utilisateur → Avancés → Mode développeur** (à activer). Ensuite, faites un clic droit sur un salon, puis **Copier l'identifiant du salon**.

Mettez ces identifiants dans `config.json` :

```json
{
  "title": "Galerie de notre Discord",
  "channels": [
    { "id": "123456789012345678", "name": "créations" },
    { "id": "234567890123456789" }
  ]
}
```

`name` est facultatif : sans lui, la page utilise le nom réel du salon.

### 3. Mettre le projet sur GitHub

1. Créez un nouveau dépôt sur GitHub. Il peut être public ou privé, mais GitHub Pages sur un dépôt privé demande un compte payant.
2. Envoyez-y tous les fichiers de ce dossier, y compris le dossier caché `.github`.
3. Dans le dépôt, ouvrez **Settings → Secrets and variables → Actions → New repository secret** :
   - Name : `DISCORD_TOKEN`
   - Secret : le jeton du bot copié à l'étape 1
4. Ouvrez **Settings → Pages** et, sous *Source*, choisissez **GitHub Actions**.

### 4. Lancer la première mise à jour

Ouvrez **Actions → Mettre à jour la galerie → Run workflow**. Au premier passage, le bot parcourt tout l'historique des salons, ce qui peut prendre quelques minutes. Une fois terminé, l'adresse de la galerie s'affiche dans le résultat du job (de la forme `https://votre-nom.github.io/votre-depot/`).

Ensuite, tout est automatique : toutes les heures, seuls les nouveaux messages sont lus.

---

## Bon à savoir

- **Les images sont copiées dans le dépôt.** C'est nécessaire, car les liens des images Discord expirent au bout de quelques heures. GitHub recommande de rester sous 1 Go par dépôt, ce qui représente plusieurs milliers d'images.
- **Messages supprimés :** la mise à jour horaire ne les détecte pas. Pour les retirer, lancez le workflow manuellement en cochant **Tout reconstruire**.
- **Changer la fréquence :** modifiez la ligne `cron` dans `.github/workflows/update.yml`. Par exemple, `"17 */6 * * *"` lance la mise à jour toutes les 6 heures.
- **Inactivité :** GitHub met en pause les tâches planifiées d'un dépôt resté 60 jours sans commit. Si votre serveur est calme pendant longtemps, il suffit de réactiver le workflow dans l'onglet Actions.
- **Vie privée :** la page est publique et affiche les pseudos et les messages. Prévenez les membres du serveur, par exemple avec un message épinglé dans les salons concernés.
- **Tester en local :**
  ```bash
  DISCORD_TOKEN=votre_jeton node scripts/fetch.mjs
  cd site && python3 -m http.server 8000   # puis ouvrir http://localhost:8000
  ```
  Ce test demande Node.js 18 ou une version plus récente.
