-- This fixture runs ONLY in the disposable CI PostgreSQL 17 service.
-- Do not run against the VPS or customer databases.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE SCHEMA storage;
CREATE TABLE storage.objects(id uuid PRIMARY KEY);
CREATE TABLE public.unrelated_project_sentinel(id integer PRIMARY KEY);
INSERT INTO public.unrelated_project_sentinel VALUES(1);
