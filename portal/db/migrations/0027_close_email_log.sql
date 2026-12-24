-- The email log's pages are gone: Cal wants people to connect their own mailbox instead of typing emails in.
-- What was written in it stays in portal.email_log and portal.email_days, but nobody can open or change it any more.
revoke select on portal.email_log, portal.email_days from authenticated;
revoke execute on function portal.save_email(uuid, integer, uuid, date, text, text, text, text, text, text, text, date, text, text, text, text), portal.save_email_day(integer, text, text), portal.email_counts() from authenticated;
