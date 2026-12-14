# Meimai

Meimai is a Tamil history and science publication platform with article management, AI-assisted writing, newsletter subscriptions, categories, and Supabase-backed storage.

## Requirements

- Node.js 20+
- npm
- Supabase project for persistent database and image storage
- Gemini API key for AI article generation

## Local development

```bash
npm install
npm run dev
```

The server runs at `http://localhost:3000`.

Copy `.env.example` to `.env` and configure the required values before using production features.

## Production

```bash
npm run build
npm start
```

Set `NODE_ENV=production`, `PORT`, `SESSION_SECRET`, `ADMIN_PASSWORD`, `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_ANON_KEY` in the hosting provider.

- `PORT` defaults to `3000`.
- `SESSION_SECRET` must be a long random value.
- Use a strong `ADMIN_PASSWORD`; it must not be committed to source control.
- `APP_URL` should be the public HTTPS URL of the deployed site.

## Database

Use `supabase-schema.sql` to initialize the Supabase database schema. The server also attempts to initialize the configured schema at startup.

## Health check

`GET /api/health` returns HTTP 200 when the server process is running.

## Docker deployment

```bash
docker build -t meimai .
docker run --rm -p 3000:3000 \
  -e NODE_ENV=production \
  -e SESSION_SECRET='replace-with-a-long-random-value' \
  -e ADMIN_PASSWORD='replace-with-a-strong-password' \
  -e GEMINI_API_KEY='replace-with-the-server-api-key' \
  -e SUPABASE_URL='replace-with-the-project-url' \
  -e SUPABASE_SERVICE_ROLE_KEY='replace-with-the-service-role-key' \
  -e SUPABASE_ANON_KEY='replace-with-the-public-anon-key' \
  -e APP_URL='https://your-domain.example' \
  meimai
```
