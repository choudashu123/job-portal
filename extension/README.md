# JobPortal QuickFill — Chrome Extension (MV3)

Lightweight, zero-dependency Manifest V3 extension for candidates and employers.

## Features

1. **Apply Fill (Seekers)** — Saves your profile locally (`chrome.storage.local`), optionally syncs from your signed-in `/api/account/profile` session on the portal, and auto-fills matching inputs on `/jobs/*`, Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Keka, or any generic web form (with React-safe native setters + visual highlight).
2. **Job Fill (Employers / Demo)** — Built-in role presets (*Full-Stack*, *React Intern*, *Backend Go*) plus a local **Raw JD → Form Parser** that extracts title, city, work mode, employment type, INR/LPA salary range, experience, and skills, then auto-fills `/employer/jobs/new` or generic posting forms.
3. **Clip Job (Bookmarks)** — Extracts `schema.org/JobPosting` JSON-LD (or OpenGraph / H1 metadata) from the **single active page you click on**, saves locally, lets you search the portal, or export JSON. Never scrapes blocked boards.

## Install locally (unpacked)

1. Open `chrome://extensions` in Chrome / Arc / Brave / Edge.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this `extension/` folder.
4. Pin **JobPortal QuickFill** to the toolbar.

## Usage tips

- For **Sync Profile**, sign in at `https://job-portal-mocha-rho-31.vercel.app/login` (or `http://localhost:3000/login`), then click **Sync Profile** in the Apply tab.
- On career sites outside the default host list, Chrome prompts once for site permission when you click **Auto-Fill** or **Clip Active Job Page** (`optional_host_permissions`).
- Right-click any page for quick **Auto-fill application form** and **Clip job posting** context-menu actions.
