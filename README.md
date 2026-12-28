# Parquet

Scores en direct, classements et statistiques NBA, pour mobile, tablette et ordinateur.

## Lancer

Node.js 18 ou plus récent ; aucune dépendance à installer.

```sh
npm start        # http://localhost:3000, accessible depuis cette machine seulement
npm run lan      # accessible aussi depuis un téléphone sur le même réseau (l'adresse s'affiche)
npm run dev      # redémarre à chaque modification du serveur
npm test
```

Le port se change avec `PORT=8080 npm start`.

## Mot de passe et hébergement

Avec la variable `APP_PASSWORD`, l'application demande ce mot de passe (session de 180 jours par appareil). Sans elle,
l'accès est libre. Changer le mot de passe déconnecte tous les appareils.

Sur Render (Web Service, instance Free) : build `npm install`, démarrage `npm run lan`, variable `APP_PASSWORD`.
Sur Render, le serveur refuse de démarrer sans cette variable. Ne mettez jamais le mot de passe dans le dépôt.

## Organisation

- `server/` : serveur HTTP. `espn.js` (sources et cache), `transform.js` (allègement des réponses), `api.js` (routes), `auth.js` (mot de passe).
- `public/` : interface en modules JavaScript natifs, sans étape de build. Une page par fichier dans `views/`.

## À savoir

- Les données viennent d'API publiques d'ESPN, **non documentées et sans garantie** : leur format peut changer, et leurs
  conditions d'utilisation sont à vérifier avant toute mise en ligne publique. Tout l'accès est isolé dans `server/espn.js`
  et `server/transform.js`.
- Articles, commentaires d'action et détails de blessures sont fournis en anglais.
- L'installation sur l'écran d'accueil et le mode hors ligne demandent HTTPS (ou localhost).
