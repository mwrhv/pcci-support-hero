# Déploiement Ubuntu — V2
Utiliser un environnement de recette et un projet Supabase distinct. Ne jamais copier de clé service_role dans Vite.
```sh
git clone --branch improvement/helpdesk-search --single-branch https://github.com/mwrhv/pcci-support-hero.git
cd pcci-support-hero
npm ci
npm run build
sudo install -d /var/www/pcci-helpdesk/dist
sudo cp -a dist/. /var/www/pcci-helpdesk/dist/
```
Configurer les variables Vite selon le client Supabase existant avant compilation. Vérifier les URL de redirection Auth, les politiques RLS et les permissions Storage. Installer deploy/nginx-helpdesk.conf dans sites-available, activer le lien sites-enabled, puis nginx -t. Configurer HTTPS avec le certificat PCCI avant ouverture aux utilisateurs. Nginx sert directement les fichiers statiques : PM2 n'est pas nécessaire. Ne pas appliquer de migration à la production sans sauvegarde et validation. Conserver la version précédente pour retour arrière. Vérifier les résultats CI avant publication.
