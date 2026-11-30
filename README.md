# GX Ledger — GarudawnX Group Financial Command Center

Private finance dashboard for **GarudawnX** and its sub-companies **GX Academy**, **The GX Group** and **GX Properties**, run by the founders **J C Buven Kumaar** and **Teja Char**.

- Group dashboard + a full dashboard for every company
- Revenue, company expenses (rent, current bill…), transfers, bank & cash balances
- Founders' daily personal expenses, money owed back, capital, drawings, profit split
- Invoice / quotation / proforma / receipt generator with a template per business niche, GarudawnX logo on every document, UPI QR, PDF, print and WhatsApp
- Projects, clients, recurring bills, budgets and alerts
- Excel download everywhere + full workbook; Excel import; JSON backup
- Works on phone, tablet and desktop; installable as an app

## Hosting & data (all free)

| Part | Where |
|---|---|
| Website | GitHub Pages (this repo) — **contains no financial data** |
| Database | The founders' own Google Sheet, via Google Apps Script |
| Receipts & files | The founders' Google Drive |

Data is only reachable with the Apps Script URL **and** the passcode, which never appear in this repo. Each device connects once with a private link (Settings → Connect another device).

## Backend setup (one time)

1. Open [script.google.com](https://script.google.com) → **New project**, paste `apps-script/Code.gs`.
2. Change `PASSCODE` at the top to a strong secret.
3. **Deploy → New deployment → Web app** · Execute as **Me** · Who has access **Anyone** → copy the URL.
4. On the website: **Settings → Cloud sync**, paste the URL + passcode → Connect.

The script creates the Google Sheet **"GX Ledger — Database"** (styled tabs + a live *Dashboard* tab) and the Drive folder **"GX Ledger — Receipts & Files"** automatically.

> After editing `Code.gs`, use **Deploy → Manage deployments → Edit → New version** so the same URL keeps working.

## Tech

Plain HTML/CSS/ES modules — no build step. Vendored: Chart.js, SheetJS, html2pdf.js, qrcode-generator, Lucide icons.
