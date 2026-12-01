<div align="center">

**English** · [Español](README.es.md)

<img src="assets/brand/readme-hero-en.png" alt="Monto. Your finances, in order. A preview of the Windows app." width="100%" />

[![Download for Windows](https://img.shields.io/badge/Download%20for%20Windows-x64-226D66?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/eperez98/monto/releases/latest)

</div>

> **Release notice.** Monto **1.0.2.2C — Cotizador Update** was removed from GitHub Releases while critical fixes are being prepared. [Available releases](https://github.com/eperez98/monto/releases)

Monto is an offline desktop app for Windows 10 and 11. Use it to see what you have today, plan what you need to pay this month, and decide how much you can save. You can keep a personal profile or manage finances with a partner or household.

[Money and transactions](#money-and-transactions) · [Monthly planning](#monthly-planning) · [Household and reports](#household-and-reports) · [Quotes and receipts](#quotes-and-receipts) · [Get started](#get-started)

## Money and transactions

- **Overview.** Check your available balance, this month’s income and expenses, upcoming bills and savings goals. Choose a summary style and arrange the cards you want to see.
- **Accounts and cards.** Track cash, bank accounts and cards. An opening balance records what you already have. When a confirmed paycheck is already included in that balance, record the receipt without adding the money again.
- **Transactions.** Record income, expenses and transfers with an account, category, payment method and notes. Search and filter your records, attach receipts, or import a bank statement from CSV. In the desktop app, you can use a receipt photo or PDF to fill in fields and review them before saving.
- **Income and salary.** Set weekly, biweekly, twice-monthly, monthly, hourly or variable income. Monto shows upcoming estimates and keeps confirmed payments separate. Panama profiles also have a calculator for salary and thirteenth-month pay.

| Transactions | Income and salary |
| --- | --- |
| <img src="assets/screenshots/en/transactions.png" alt="Transactions with date, account and category filters" /> | <img src="assets/screenshots/en/income.png" alt="Income sources and payment estimates" /> |

## Monthly planning

The **Monthly plan** starts with the expenses you entered during setup. Choose a month to review pending bills by due date and expand **Paid expenses** to see what has cleared. Each month keeps its own amounts, dates and payment status.

- **Mark a bill paid** to track its status. Turn on **Deduct from the current balance** if Monto should record the expense in your account.
- **Correct payment** updates an expense that was already deducted and adjusts the same transaction. The account balance then reflects the corrected amount.
- **Budgets and savings goals.** Set a spending limit for each category, track how much you have used, and record contributions toward specific savings goals.
- **Loans and calendar.** Review installments, interest and outstanding amounts. The calendar brings together scheduled paydays, bills and recurring payments.

![Monthly plan with a month selector, remaining funds and unpaid expenses](assets/screenshots/en/plan.png)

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

**Quote Builder** is available for Panama profiles. Add the client’s contact details and price work by unit, hour or day. For hourly work, enter the service, hours and rate. Monto calculates the total. You can include instructions for a BAC international transfer and an additional note in the PDF.

A pending quote displays its approval status and 15-day validity. Export a PDF with signature spaces, attach the client’s approval and generate a receipt once payment is confirmed.

| Hourly service | BAC transfer instructions |
| --- | --- |
| <img src="src/assets/whatsnew/cotizador-hours-en.jpg" alt="Service, number of hours and hourly rate" /> | <img src="src/assets/whatsnew/cotizador-wire-en.jpg" alt="BAC SWIFT code, beneficiary address and fee notice" /> |

![Quote Builder showing an example service quote in balboas](assets/screenshots/en/quotes.png)

## Privacy and appearance

The Windows app stores your financial records locally. Monto supports encrypted storage, profile PINs, automatic locking and backups. Save the recovery key so you can restore an encrypted backup on another computer. Core financial features work offline. Monto contacts GitHub when checking for updates.

Choose English or Spanish, light or dark mode, and a visual theme from Settings. The navigation can stay compact or expand with section labels.

![Monto dashboard in dark mode with the Crystal logo](assets/screenshots/en/dashboard-dark.png)

All screenshots use fictional demo data.

## Get started

1. Download the ZIP from the [latest release](https://github.com/eperez98/monto/releases/latest), extract it and run the Windows installer.
2. Choose Panama or Colombia, select a currency and set up a personal, couple or family profile.
3. Add the balance you have today and set up income and recurring expenses. Open **Monthly plan** to review what you can set aside.

Panama profiles support balboas and US dollars, with payment methods such as Yappy and ACH. Colombia profiles use Colombian pesos and local bank options.

## Latest release

The latest available release is **1.0.2.2A — Confianza**. [Release notes and download](https://github.com/eperez98/monto/releases/latest)

## About the project

Monto uses Tauri and Rust for the desktop app, React and TypeScript for the interface, and SQLite for local data. It is open source under the MIT License. [Architecture](docs/arquitectura.md)

[Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT License](LICENSE) · [WinNow](https://github.com/eperez98/WinNow)

## A preview of QL Update

The upcoming design puts available balance and recent activity together, adds list and calendar views for monthly expenses, and adapts the Monto logo to each of the four themes.

<img src="assets/brand/ql-preview-en.png" alt="Preview of the redesigned Monto overview" width="100%" />

<img src="assets/brand/logo-themes.png" alt="Monto logo across the four themes in light and dark mode" width="720" />
