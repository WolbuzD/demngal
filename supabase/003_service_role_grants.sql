-- Ɗemngal: give the server-side "secret key" (service_role) access to our tables.
-- Needed on Supabase projects created after May 2026: new tables are no longer
-- opened to the API roles automatically, so service_role got no rights and the
-- AI draft server saw "403 Forbidden". Safe to run more than once.
-- service_role is only used by our servers (Modal drafts, account deletion);
-- the browser never has this key.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;
