# PCCI Help Desk V2 — Revue de sécurité

## Constats sur le code inspecté
- AuthGuard bloque désormais le rendu des routes privées sans session. Ce contrôle ne remplace pas RLS.
- La page SLA vérifie user_roles côté client. Vérifier que les politiques SQL interdisent toute modification SLA aux non-administrateurs.
- TicketDetail utilise des mises à jour conditionnelles pour éviter certaines courses de prise en charge et résolution. Vérifier les autorisations SQL par rôle et ticket.
- Les comptes rendus utilisent ticket_updates. Vérifier que author_id = auth.uid() et que lecture/insertion exigent un accès au ticket parent. Les commentaires ne sont pas des notes privées.
- Les métadonnées contiennent des données personnelles : limiter lecture, export, impression et conservation selon les règles PCCI.
- Vérifier que ticket-attachments est privé et que les politiques Storage contrôlent l'accès par ticket, pas uniquement par utilisateur authentifié.
- Vérifier les Edge Functions de notification : authentification, autorisation sur le ticket, destinataires déterminés côté serveur et limitation de débit.
- Dépôt public : vérifier l'historique des secrets, ne jamais y stocker de données réelles ni de clés service_role.

## Contrôles SQL en lecture seule à exécuter en environnement de test
```sql
select schemaname, tablename, policyname, roles, cmd, qual, with_check from pg_policies where (schemaname='public' and tablename in ('tickets','ticket_updates','user_roles','sla_policies','profiles')) or (schemaname='storage' and tablename='objects');
select n.nspname,c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('tickets','ticket_updates','user_roles','sla_policies','profiles');
```

## Recette avant fusion
- npm ci, npm run lint, npm run build.
- Tester avec comptes agent, superviseur et admin distincts, y compris accès direct aux URL et appels API non autorisés.
- Tester création, recherche, impression A4, comptes rendus, prise en charge concurrente, délais SLA et affichage mobile.
- Vérifier le calcul serveur des échéances, l'application des politiques SLA et les heures ouvrées. Ne pas supposer que l'éditeur de politiques modifie le calcul existant.
- Vérifier pagination des tickets et recherche au-delà de la limite Supabase.
- Aucun test de production ni migration SQL exécuté pendant cette revue.
