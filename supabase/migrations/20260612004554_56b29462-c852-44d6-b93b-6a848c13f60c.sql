ALTER TABLE public.files ADD COLUMN retention_days integer;

UPDATE public.files f
SET retention_days = p.retention_days
FROM public.profiles p
WHERE f.user_id = p.id AND f.retention_days IS NULL;