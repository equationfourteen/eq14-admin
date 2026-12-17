# eq14-admin

Standalone Next.js operations, SEO/AEO/GEO & content management console for EQ14 Corporate Training, Corporate Canvas Events, and the Resource Person network, backed by the EQ14 Express API (`backend/`) using Google Sheets as database and Google Drive for backup storage.

## Features

- **Workspace Access Gate** (`sessionStorage`-backed JWT + IAM sign-in)
- **Live Google Sheets Persistence** via `/api/admin/*` and `/api/public/*` (12 worksheet tabs auto-initialize and seed on first connection, or via `cd backend && npm run db:init`)
- **Overview Dashboard** with live KPIs, weekly channel activity chart, pipeline share bars, and recent triage feed
- **Corporate Training Inquiries (`/inquiries`)**, **Contact Messages (`/messages`)**, **Corporate Canvas Events (`/events`)**, and **Resource Person Network (`/faculty`)** with search, status filters, slide-over detail drawers, internal notes, CSV export, and `mailto:` quick replies
- **SEO, AEO & GEO Command Center (`/seo`)** for page metadata, keyword replacement with live market trending discovery, Google Search Console sync/CSV import, FAQ schema, and `llms.txt` / AI bot controls
- **Programs & Canvases Catalog (`/catalog`)** and **Site Content CMS (`/content`)** streaming live updates to `frontend/`
- **Security & Google Drive Storage (`/settings`)** showing frontend security controls, audit trail, Google Sheet link, and database snapshot backups

## Getting Started

1. Configure `admin/.env.local` (template in [env.example](file:///c:/Users/rt191/Music/eq14/admin/env.example)):

```env
NEXT_PUBLIC_API_URL=http://localhost:4000
```

2. Initialize Google Sheets tabs and start the Express API (`backend/`):

```bash
cd backend
npm install
npm run db:init
npm run dev
```

3. Run the Admin Console (`admin/`):

```bash
cd admin
npm install
npm run dev
```

Admin runs on [http://localhost:3001](http://localhost:3001) alongside `frontend/` on [http://localhost:3000](http://localhost:3000) and `backend/` on [http://localhost:4000](http://localhost:4000).
