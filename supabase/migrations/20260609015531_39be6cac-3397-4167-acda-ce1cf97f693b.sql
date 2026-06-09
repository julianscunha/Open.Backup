
-- ============ ENUMS ============
CREATE TYPE public.file_category AS ENUM ('photo', 'video', 'document', 'audio', 'other');
CREATE TYPE public.storage_class AS ENUM ('STANDARD', 'STANDARD_IA', 'GLACIER_IR', 'GLACIER', 'DEEP_ARCHIVE');
CREATE TYPE public.backup_job_status AS ENUM ('running', 'completed', 'failed', 'cancelled');

-- ============ PROFILES ============
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  email TEXT,
  display_name TEXT,
  encryption_salt TEXT NOT NULL,
  default_region TEXT NOT NULL DEFAULT 'us-east-1',
  default_storage_class public.storage_class NOT NULL DEFAULT 'STANDARD',
  retention_days INTEGER NOT NULL DEFAULT 365,
  quota_bytes BIGINT NOT NULL DEFAULT 10737418240, -- 10 GB
  used_bytes BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users manage own profile" ON public.profiles FOR ALL
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- ============ FILES ============
CREATE TABLE public.files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  folder_path TEXT NOT NULL DEFAULT '/',
  original_name_encrypted TEXT NOT NULL,
  original_name_hint TEXT, -- e.g. extension only, for UI grouping
  content_hash TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  encrypted_size_bytes BIGINT NOT NULL,
  mime_type TEXT,
  category public.file_category NOT NULL DEFAULT 'other',
  region TEXT NOT NULL,
  storage_class public.storage_class NOT NULL DEFAULT 'STANDARD',
  s3_bucket TEXT NOT NULL,
  s3_key TEXT NOT NULL,
  s3_version_id TEXT,
  s3_etag TEXT,
  iv TEXT NOT NULL, -- base64 IV for AES-GCM
  thumbnail_s3_key TEXT,
  last_modified_cloud TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, content_hash)
);
CREATE INDEX files_user_category_idx ON public.files (user_id, category);
CREATE INDEX files_user_folder_idx ON public.files (user_id, folder_path);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.files TO authenticated;
GRANT ALL ON public.files TO service_role;
ALTER TABLE public.files ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users manage own files" ON public.files FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ BACKUP JOBS ============
CREATE TABLE public.backup_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  files_uploaded INTEGER NOT NULL DEFAULT 0,
  files_skipped INTEGER NOT NULL DEFAULT 0,
  bytes_uploaded BIGINT NOT NULL DEFAULT 0,
  status public.backup_job_status NOT NULL DEFAULT 'running',
  error_message TEXT
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.backup_jobs TO authenticated;
GRANT ALL ON public.backup_jobs TO service_role;
ALTER TABLE public.backup_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users manage own jobs" ON public.backup_jobs FOR ALL
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ============ PRICING ============
CREATE TABLE public.pricing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  region TEXT NOT NULL,
  region_label TEXT NOT NULL,
  storage_class public.storage_class NOT NULL,
  price_per_gb_month NUMERIC(10,6) NOT NULL,
  price_put_per_1k NUMERIC(10,6) NOT NULL DEFAULT 0.005,
  price_get_per_1k NUMERIC(10,6) NOT NULL DEFAULT 0.0004,
  price_transfer_out_per_gb NUMERIC(10,6) NOT NULL DEFAULT 0.09,
  min_storage_days INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (region, storage_class)
);
GRANT SELECT ON public.pricing TO authenticated, anon;
GRANT ALL ON public.pricing TO service_role;
ALTER TABLE public.pricing ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pricing public read" ON public.pricing FOR SELECT USING (true);

-- ============ TRIGGERS ============
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER files_touch BEFORE UPDATE ON public.files
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, encryption_salt)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    encode(gen_random_bytes(16), 'base64')
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Maintain used_bytes via trigger on files
CREATE OR REPLACE FUNCTION public.update_used_bytes()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.profiles SET used_bytes = used_bytes + NEW.encrypted_size_bytes WHERE id = NEW.user_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.profiles SET used_bytes = GREATEST(0, used_bytes - OLD.encrypted_size_bytes) WHERE id = OLD.user_id;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER files_used_bytes
  AFTER INSERT OR DELETE ON public.files
  FOR EACH ROW EXECUTE FUNCTION public.update_used_bytes();
