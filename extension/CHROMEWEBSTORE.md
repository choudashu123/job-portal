# Chrome Web Store Listing — JobPortal QuickFill & Clipper

> **Last Updated:** 2026-12-30  
> **Version:** 0.1.0  
> **Category:** Productivity  
> **Single Purpose:** Help job seekers auto-fill application forms, help employers populate job posting forms from raw text, and save public job postings locally.

## Short Description (≤ 132 chars)
Auto-fill job applications, populate job posting forms from raw descriptions, and save public job listings in your browser.

## Detailed Description
JobPortal QuickFill saves time for both candidates and hiring teams:

- **Apply faster:** Store your contact details, experience, skills, notice period, and profile links in your browser. Click once to fill empty matching fields on job application forms and highlight every filled input so you can review before submitting.
- **Sync your portal profile:** Optionally pull your saved profile from your signed-in JobPortal account.
- **Fill job posting forms:** Choose a preset template or paste a raw job description to parse role title, Indian city, work mode, salary/stipend range, experience, and skills, then fill the posting form in one click.
- **Clip public job listings:** Save metadata from the job page you are currently viewing (title, company, location, salary, link) to a local list and export it as JSON anytime.

Your data stays in your browser unless you explicitly click Sync Profile to read from your own signed-in JobPortal account. Nothing is sold, tracked, or uploaded to third parties.

## Permissions Justification

| Permission | Justification |
| --- | --- |
| `storage` | Stores the user's saved application profile, employer job draft, portal URL preference, and clipped job list locally on the device. |
| `scripting` | Injects the auto-fill and job-clipping helper into the active tab only when the user clicks an action button or context menu item. |
| `tabs` | Reads the active tab's URL and title to identify the site hostname, request permission for unlisted career sites, and open clipped/search links in a new tab. |
| `contextMenus` | Adds right-click shortcuts to auto-fill the current application form or clip the current job posting. |

## Host Permissions Justification

- `http://localhost:3000/*`, `https://*.vercel.app/*`: Connect to local/staging JobPortal instances for optional profile sync and form filling.
- `https://boards.greenhouse.io/*`, `https://job-boards.greenhouse.io/*`, `https://jobs.lever.co/*`, `https://jobs.ashbyhq.com/*`, `https://apply.workable.com/*`, `https://jobs.smartrecruiters.com/*`, `https://*.keka.com/*`: Pre-authorized public ATS career boards where users commonly fill job applications.
- `optional_host_permissions` (`https://*/*`, `http://*/*`): Requested on demand only when the user clicks an extension button on another career site.

## Privacy & Data Use Disclosure

- **Data collected locally:** User-entered profile fields (name, email, phone, city, skills, CTC, links), job drafts, and clipped job URLs/titles.
- **Remote transmission:** Only when the user clicks **Sync Profile** (sends a credentialed GET request to the user-configured JobPortal URL's `/api/account/profile` endpoint).
- **No analytics, ads, tracking pixels, or background scraping.**
- **No data sold or transferred to third parties.**

## Pre-Publish Asset Checklist

- [x] `icons/icon-16.png` (16×16 PNG)
- [x] `icons/icon-48.png` (48×48 PNG)
- [x] `icons/icon-128.png` (128×128 PNG)
- [ ] Store screenshots (1280×800): Apply Fill tab, Job Fill tab, Clip Job tab
- [ ] Public privacy policy URL (host alongside portal `/privacy`)
- [ ] Zip excluding `.git/`, `node_modules/`, `.env`, `CHROMEWEBSTORE.md`
