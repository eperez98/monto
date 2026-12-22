<div align="center">

**English** · [Español](README.es.md)

<img src="assets/brand/readme-hero-en.png" alt="Monto. Your finances, in order. A preview of the Windows app." width="100%" />

[![Download Monto 1.1A — Conectado for Windows](https://img.shields.io/badge/Download%20for%20Windows-1.1A%20Conectado-226D66?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/eperez98/monto/releases/tag/v1.1.0)

**Merry Christmas and Happy New Year!** Thank you for using Monto and helping improve it with your feedback.

[![CI](https://github.com/eperez98/monto/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/eperez98/monto/actions/workflows/ci.yml)
![Compatible with Windows 10 and 11 x64](https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-14304D)
![Works offline](https://img.shields.io/badge/works-offline-14304D)
![English and Spanish](https://img.shields.io/badge/languages-English%20%7C%20Espa%C3%B1ol-14304D)
[![MIT License](https://img.shields.io/badge/license-MIT-14304D)](LICENSE)

</div>

> **Release notice.** Monto **1.0.2.2C — Cotizador Update** was removed from GitHub Releases while critical fixes are being prepared. [Available releases](https://github.com/eperez98/monto/releases)

Monto is an offline desktop app for Windows 10 and 11. Use it to see what you have today, plan what you need to pay this month, and decide how much you can save. You can keep a personal profile or manage finances with a partner or household.

[Money and transactions](#money-and-transactions) · [Monthly planning](#monthly-planning) · [Household and reports](#household-and-reports) · [Quotes and receipts](#quotes-and-receipts) · [Get started](#get-started)

## Money and transactions

- **Overview.** See your available balance, recorded income and expenses in one strip. Recent transactions and upcoming payments appear below. Choose a summary style and arrange the cards you want to see.
- **Accounts and cards.** Track cash, bank accounts and cards. An opening balance records what you already have. When a confirmed paycheck is already included in that balance, record the receipt without adding the money again.
- **Transactions.** Record income, expenses and transfers with an account, category, payment method and notes. Search and filter your records, attach receipts, or import a bank statement from CSV. In the desktop app, you can use a receipt photo or PDF to fill in fields and review them before saving.
- **Income and salary.** Set weekly, biweekly, twice-monthly, monthly, hourly or variable income. Monto keeps estimates for each configured source separate from confirmed payments.

| Transactions | Income and salary |
| --- | --- |
| <img src="assets/screenshots/en/transactions.png" alt="Transactions with date, account and category filters" /> | <img src="assets/screenshots/en/income.png" alt="Income sources and payment estimates" /> |

## Monthly planning

Open **Monthly expenses** next to Accounts and Transactions. Choose a month and switch between **Upcoming payments** and **Calendar**. Both views share the month's bills and payment status. Expand **Paid expenses** to see what has cleared.

- **Mark a bill paid** to track its status. Turn on **Deduct from the current balance** if Monto should record the expense in your account.
- **Correct payment** updates an expense that was already deducted and adjusts the same transaction. The account balance then reflects the corrected amount.
- **Budgets and savings goals.** Set a spending limit for each category, track how much you have used, and record contributions toward specific savings goals.
- **Loans and calendar.** Review installments, interest and outstanding amounts. The calendar brings together scheduled paydays, bills and recurring payments.

| Upcoming payments | Monthly calendar |
| --- | --- |
| <img src="assets/screenshots/en/plan.png" alt="Monthly expenses list with upcoming payments and estimated savings" /> | <img src="assets/screenshots/en/plan-calendar.png" alt="Calendar view of the same monthly expenses" /> |

| Category budgets | Savings goals |
| --- | --- |
| <img src="assets/screenshots/en/budgets.png" alt="Category budgets showing a spending limit and progress" /> | <img src="assets/screenshots/en/goals.png" alt="Savings goal with target amount and progress" /> |

## Household and reports

Use separate profiles for personal and household finances. In a couple profile, you can inspect each person’s plan and view their totals together. In a family profile, members have permission levels and can split shared expenses, record who owes whom, and log settlements.

Reports cover income, expenses, cash flow and trends by category or period. You can export tables to **Excel**, **PDF**, **CSV**, or **Markdown for Notion**.

| Household members | Reports and exports |
| --- | --- |
| <img src="assets/screenshots/en/family.png" alt="Members, roles and shared finances in the Family module" /> | <img src="assets/screenshots/en/reports.png" alt="Reports screen with data export options" /> |

## Quotes and receipts

**Quote Builder** is available for Panama profiles. Price work in USD by unit, hour or day. Set the quote’s expiration date, add the client’s country and contact emails, and include your logo, payment instructions and an optional note in the PDF. Payment instructions can use ACH, international ACH, PayPal or Yappy.

Open and edit quotes in the inventory. Attach the client’s approval, or remove it to edit and request approval again. When a payment arrives, you can attach proof and add the net income to Transactions. Monto deducts any international ACH fee you enter. The paid-stamped quote and the receipt are available as separate PDFs.

![A paid service quote expanded in the inventory, with amounts in USD](assets/screenshots/en/quotes.png)

On creation, Monto prepares the quote and a separate service invoice awaiting payment. When you record payment, Monto prepares an updated invoice with the same reference, the payment details, and a paid stamp. The inventory also keeps the quote and receipt available for download.

[See a paid invoice with sample data](assets/screenshots/es/paid-service-invoice.png)

## Privacy and appearance

The Windows app stores your financial records locally. Monto supports encrypted storage, profile PINs, automatic locking and backups. Save the recovery key so you can restore an encrypted backup on another computer. Core financial features work offline. Monto contacts GitHub when checking for updates.

Choose English or Spanish and pick a visual style in Settings. Glass, Essential, Soft Glass, Mica, Christmas and New Year each support Light, Dark and System modes. The navigation can stay compact or expand with section labels.

The Monto mark follows the active theme and color mode.

![Monto mark in Glass, Essential, Soft Glass and Mica, in light and dark mode](assets/brand/logo-themes.png)

| Mica in dark mode | Appearance settings |
| --- | --- |
| <img src="assets/screenshots/en/dashboard-dark.png" alt="Monto Overview with the Mica theme in dark mode" /> | <img src="assets/screenshots/en/appearance.png" alt="Four visual styles and independent light, dark and system settings" /> |

All screenshots use fictional demo data.

## Get started

1. Download the ZIP from the [latest release](https://github.com/eperez98/monto/releases/latest), extract it and run the Windows installer.
2. Choose Panama, Colombia, Costa Rica or the Dominican Republic, select a currency and set up a personal, couple or family profile.
3. Add the balance you have today and set up income and recurring expenses. Open **Monthly expenses** to review what you can set aside.

Panama profiles support balboas and US dollars, with payment methods such as Yappy and ACH. In Colombia, Costa Rica and the Dominican Republic, you can use local currencies and US dollars and set the exchange rate for your profile.

## What's new in 1.1A

- **Optional sync.** Choose a folder you sync between computers. Monto encrypts the copy and asks which one to keep when both computers have changes.
- **Subscriptions.** Review recurring charges detected in Transactions and schedule them from Calendar.
- **Seasonal themes.** Switch to Christmas or New Year in **Settings → Appearance**.

[Release notes](https://github.com/eperez98/monto/releases/tag/v1.1.0)

## Monthly close

**Review your month.** Compare an account's closing balance with its bank statement. Mark the transactions you checked and save a review for the closing date.

**Import and export.** Preview a CSV, correct dates and amounts, and decide which rows to import. Save your frequently used filters in Transactions and reapply them before exporting to PDF, Excel or CSV.

| Account review | CSV preview |
| --- | --- |
| <img src="assets/screenshots/en/account-review.png" alt="Account reconciliation and confirmed transactions" /> | <img src="assets/screenshots/en/csv-preview.png" alt="Editable CSV rows with potential duplicates marked" /> |

| Christmas | New Year |
| --- | --- |
| <img src="assets/screenshots/en/christmas-theme.png" alt="Monto with its Christmas theme in Light mode" /> | <img src="assets/screenshots/en/new-year-theme.png" alt="Monto with its New Year theme in Dark mode" /> |

[Release notes](https://github.com/eperez98/monto/releases/tag/v1.0.13) · [Changelog](CHANGELOG.md#105a---2026-12-14--cierre-mensual)

## Export transactions

Export **Transactions** as CSV, PDF or Excel. Pick a period, search for a description or note, and filter by account, category, type or member. The export includes every matching transaction in the order shown on screen.

The PDF and Excel workbook show the Monto logo and the filters used. Excel also freezes the headers and lets you sort and filter each column. The CSV is ready to import into other apps.

![Transaction PDF with the Monto logo and filters, using sample data](assets/screenshots/en/transactions-export-pdf.png)

## About the project

Monto uses Tauri and Rust for the desktop app, React and TypeScript for the interface, and SQLite for local data. It is open source under the MIT License. [Architecture](docs/arquitectura.md)

[Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT License](LICENSE) · [WinNow](https://github.com/eperez98/WinNow)
