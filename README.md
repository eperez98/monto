<div align="center">

**English** · [Español](README.es.md)

<img src="assets/brand/monto-crystal-light-dark.png" alt="Monto in light and dark mode, with a teal glass mark and amber coin" width="760" />

<br />

[![Download for Windows](https://img.shields.io/badge/Download%20for%20Windows-1.0.2.2A%20Confianza-226D66?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/eperez98/monto/releases/latest)

[![CI](https://github.com/eperez98/monto/actions/workflows/ci.yml/badge.svg)](https://github.com/eperez98/monto/actions/workflows/ci.yml)
![Windows 10 | 11](https://img.shields.io/badge/Windows-10%20%7C%2011-14304D)
![Offline](https://img.shields.io/badge/works-offline-14304D)
![English | Español](https://img.shields.io/badge/English%20%7C%20Espa%C3%B1ol-14304D)
![MIT](https://img.shields.io/badge/license-MIT-14304D)

**Income, paydays, expenses, budgets, savings and debts — in balboas and dollars, for you or your whole household.**<br />
No cloud, no account: your data stays on your computer.

[Features](#features) · [Screenshots](#screenshots) · [Download](#download) · [License](#license)

</div>

---

## Why Monto

<table>
<tr>
<td width="33%" valign="top">

### 🇵🇦 Made for Panama
Balboa (`B/.`) and dollar at 1:1 parity, **semi‑monthly paydays**, CSS and Seguro Educativo, 13th‑month pay, Yappy, ACH and Panapass.

</td>
<td width="33%" valign="top">

### 👨‍👩‍👧 For the whole household
Individual, couple or family profiles with roles, shared expenses, who‑owes‑whom and a **Personal / Household** view.

</td>
<td width="33%" valign="top">

### 🔒 Private by design
100 % local SQLite database, optional **AES‑256** encryption, auto‑lock and daily backups. Nothing leaves your PC.

</td>
</tr>
</table>

## Screenshots

### Correct a recorded payment

In **Monthly plan → Paid expenses**, choose **Correct payment** to enter the amount you actually paid. Monto updates the bill and its existing transaction together, and the account balance reflects the corrected amount.

![Correcting a recorded payment in Monto's monthly plan](assets/screenshots/en/payment-correction-1022a.png)

### Monthly planning

Open the current month, review upcoming bills and expand the paid section to see what has cleared. Use the arrows to review another month. Each month keeps its own amounts, due dates and payment status.

![Monthly plan with month navigation, upcoming expenses and paid bills](assets/screenshots/en/monthly-plan-1021a.png)

### Navigation

Find accounts, transactions and income under **Money**. **Planning** brings together the monthly plan, budgets, savings goals, debts and calendar. Expand the sidebar when you want to see the labels.

![Monto dashboard with the expanded sidebar](assets/screenshots/en/navigation-1021a.png)

The screenshots show fictional demo data.

## Features

For Panama profiles, **Quote Builder** prices services by unit, hour or day. Each quote includes the client’s contact details, ACH terms (upfront, within 15 days after completion, or a percentage split), a 15-day validity period and spaces for both signatures. Attach the client’s acceptance to approve the quote, then confirm payment to issue a receipt.

<details open>
<summary><b>Income and salary</b></summary>

- Weekly, biweekly, **semi‑monthly** (first and second payday can differ), monthly, hourly, variable/freelance.
- Pay per payday, monthly, annual and real average, next pay date and total received this year.
- Optional statutory deductions (**CSS 9.75 %**, **Seguro Educativo 1.25 %**) and estimated **13th‑month pay** (April, August, December).
- **Estimated ≠ received:** a payment only counts once you confirm it, never with a future date.
</details>

<details>
<summary><b>Monthly plan</b></summary>

- Monto asks for your monthly expenses **one at a time** (housing, utilities, internet, food, transport, loans, cards, health, education, entertainment…) and lets you add your own.
- It subtracts them from your net monthly income and shows the **money left over**, whether you **can save** and **how much**.
- Available to every member in individual, couple and family modes.
</details>

<details>
<summary><b>Everyday money</b></summary>

- Income, expenses, transfers, card payments, loans, refunds — with category, account, payment method (ACH, **Yappy**, cash, cards), notes, member and **attached receipts**.
- Search, filters, CSV import and export. Savings, checking, cash, credit/debit cards and investments in PAB or USD.
- Custom categories and subcategories.
</details>

<details>
<summary><b>Planning</b></summary>

- **Budgets** per category with alerts at 70, 90 and 100 %.
- **Savings goals** with progress rings and a celebration when you reach them.
- **Loans and debts** with installment, interest, outstanding balance and **amortization schedule**.
- **Financial calendar** with paydays, installments, recurring payments and reminders.
</details>

<details>
<summary><b>Family</b></summary>

- Members with avatars and roles (**Admin, Adult, Member, Read‑only**) enforced in the data layer too.
- **Personal / Household** view, shared expenses split between members, debts between members with settlements, household history.
</details>

<details>
<summary><b>Reports, insights and privacy</b></summary>

- Income, expenses, cash flow, savings, debts, by category, monthly trend and year‑over‑year.
- **Export clean, minimal tables** to **Excel** (sortable, filterable), **PDF**, **Notion** (Markdown tables) and CSV — one report or *All data* at once.
- Duplicate detection, budget alerts, payment reminders, spending habits and savings projections — always labeled as estimates.
- Optional password with **AES‑256‑GCM** encryption, auto‑lock (`Ctrl + L`), per‑member PIN, session log, daily and manual backups, integrity check.
- **Updates:** at startup Monto tells you when a new version is out and asks whether to download it. Nothing installs without your OK; the installer is verified with SHA‑256 and your data is backed up first.
</details>

## Download

Already on **1.0.2.1a**? Open **Settings → Updates → Check for updates**. The prompt may show the technical version `1.0.5`. The installed app displays **1.0.2.2A**.

1. Go to **[Releases](https://github.com/eperez98/monto/releases)** and download `Monto_1.0.5_x64.zip`.
2. Unzip it and run `Monto_1.0.2.2A_x64-setup.exe`. Choose **English** or **Español**. No administrator rights needed.
3. Windows SmartScreen may warn you because the installer isn't code‑signed yet: **More info → Run anyway**.

The zip also includes `SHA256SUMS.txt` (to verify the installer) and `LEEME.txt`. Updating keeps your data in `%APPDATA%\com.monto.finanzas`. See the [installation guide](docs/instalacion.md).

**Requirements:** Windows 10 (1803+) or 11, 64‑bit. WebView2 ships with Windows 11; the installer adds it if missing.

## Tech stack

| Layer | Technology |
|---|---|
| Desktop | [Tauri 2](https://tauri.app) (Rust + WebView2), NSIS installer |
| UI | React 18, TypeScript (strict), Vite 7, Tailwind CSS 4, Motion, Recharts |
| Data | SQLite via sql.js (WebAssembly), Zod validation, Zustand state |
| Export | ExcelJS, jsPDF + AutoTable |
| i18n | Own lightweight system — Spanish source strings, English dictionary |
| Quality | Vitest, Playwright E2E, ESLint, GitHub Actions (build + install test on Windows) |

More in [docs/arquitectura.md](docs/arquitectura.md) and the [architecture decisions](docs/decisiones/).


## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Changes are tracked in [CHANGELOG.md](CHANGELOG.md) using [Semantic Versioning](https://semver.org/).

## Another project

**[WinNow](https://github.com/eperez98/WinNow)** — sift Windows 10/11 down to what matters: debloat, privacy and maintenance from the terminal or a window, in English and Spanish. Every change is backed up first and can be undone. Also made in Panama.

## License

**MIT** — see [LICENSE](LICENSE). © 2026 Erick Arturo Pérez Cazorla.

<div align="center"><br /><sub>Monto · Made in Panama 🇵🇦</sub></div>
