# TallyConverter — Busy ⇄ Tally Bi-Directional Converter

A high-performance conversion engine and UI module integrated into BusySync for converting data between **Busy ERP** and **TallyPrime / Tally.ERP 9**.

---

## 🚀 Features

### 1. Busy ➔ Tally XML Converter
* **Full Masters Conversion**:
  - **Ledgers**: Sundry Debtors, Sundry Creditors, Bank Accounts, Cash-in-hand, Duties & Taxes, etc., with Address, GSTIN, State, PAN, Opening Balances.
  - **Stock Items**: Units of measurement (PCS, NOS, KGS, LTR, etc.), HSN codes, Tax categories, and Standard prices.
* **Full Vouchers Conversion**:
  - Sales (`F8`), Purchases (`F9`), Receipts (`F6`), Payments (`F5`), Credit Notes, Debit Notes.
* **⚡ Contra Auto-Fix (Resolves Cash/Bank Balance Discrepancy)**:
  - Busy stores cash deposits to banks as `JOURNAL` vouchers (`"CASH DEPOSITS"`).
  - Tally strictly disallows Cash in Journal vouchers by default, causing millions of rupees in cash deposits to be rejected (leaving Cash at +₹55.72 Lakhs and Bank at -₹27.78 Lakhs).
  - **The Fix**: Automatically maps all cash deposit journals to valid Tally **`Contra (F4)`** vouchers (`Dr: Bank, Cr: Cash`), balancing Cash in Hand & Bank Accounts perfectly.
* **Bank CC / OD Classification**:
  - Automatically maps Overdraft / Cash Credit limit accounts (e.g. `BANK MH`) to **`Bank OCC A/c`** (Liability), preventing utilized limits from showing as red negative balances in Current Assets.
* **Exports**:
  - `Tally_Masters.xml` (Units, Ledgers, Items)
  - `Tally_Vouchers.xml` (All transactions)
  - `Tally_Complete.xml` (All-in-one XML for 1-click import)
  - Direct HTTP push to TallyPrime via Port 9000.

---

### 2. Tally ➔ Busy Format Converter
* Converts any Tally XML export into normalized BusySync format (`company_data.json`, `masters.json`, `vouchers.json`).
* Ingests Ledgers, Stock Items with Units & HSN, and Vouchers.
* Saves directly into BusySync `Data/<companyCode>` for immediate use across dashboards and reporting.

---

## 📂 Directory Structure

```
c:\Software\BusySync\TallyConverter\
├── busyToTally.js      # Busy -> Tally XML converter with Contra auto-fix
├── tallyToBusy.js      # Tally XML -> Busy converter
├── index.js            # Main conversion API, file manager, and HTTP push client
├── README.md           # Documentation
└── output/             # Generated XML export files
    └── COMP0001/
        ├── manifest.json
        ├── Tally_Masters.xml
        ├── Tally_Vouchers.xml
        └── Tally_Complete.xml
```

---

## 🖥️ UI Access
Inside BusySync:
1. Open **Settings** dashboard.
2. Go to the **Tally** tab.
3. Use the new **Busy Data ➔ Tally XML Converter** tab or **Tally XML ➔ Busy Format Converter** tab.
4. Click **Convert to Tally XML** and download or push directly to TallyPrime!
