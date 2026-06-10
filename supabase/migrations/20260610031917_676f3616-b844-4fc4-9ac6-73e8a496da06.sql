
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS compressed boolean NOT NULL DEFAULT false;
ALTER TABLE public.profiles ALTER COLUMN retention_days DROP NOT NULL;
ALTER TABLE public.profiles ALTER COLUMN retention_days SET DEFAULT 0;
