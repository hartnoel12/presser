-- Fix: sleeper_connections.user_id needs UNIQUE so app-level
-- upsert(..., { onConflict: "user_id" }) actually works.
--
-- Before running: deduplicate any rows that slipped through while the
-- constraint was missing (keep the most recent connection per user).

with ranked as (
  select id,
         row_number() over (partition by user_id order by connected_at desc) as rn
  from sleeper_connections
)
delete from sleeper_connections
where id in (select id from ranked where rn > 1);

alter table sleeper_connections
  add constraint sleeper_connections_user_id_key unique (user_id);
