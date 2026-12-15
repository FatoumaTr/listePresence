-- KARNET : lance l'envoi des rappels toutes les minutes.
-- À exécuter APRÈS avoir déployé la fonction "send-reminders" (voir GUIDE-RAPPELS.md).
-- Remplace REMPLACE_PAR_TON_SECRET par le même secret que CRON_SECRET (étape 4 du guide).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('karnet-rappels', '* * * * *', $$
  select net.http_post(
    url := 'https://zyywovtekdyovxtypgvz.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','REMPLACE_PAR_TON_SECRET'),
    body := '{}'::jsonb
  );
$$);

-- Pour arrêter les rappels un jour :  select cron.unschedule('karnet-rappels');
