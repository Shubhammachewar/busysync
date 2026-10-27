# AdvExportGenerator - BUSY to AdvPACK / PFA 9.1 Import File Generator

**AdvExportGenerator** is an independent, non-destructive bridge that extracts accounts, items, inventory batches, and transactions from **BUSY ERP** and converts them into standard import files (**Excel `.xlsx`**, **CSV**, and **XML**) ready for **AdvPACK / PFA 9.1**.

> [!NOTE]
> This module operates in its own dedicated folder (`AdvExportGenerator`) and does **not** overwrite any existing files in BusySync or `C:\pfa91`.

---

## 📁 Generated Output Formats

For any target company (e.g. `COMP0001` - *Shubham Krushi Kendra*), the generator produces:

### 1. Excel Workbook (`AdvPACK_{companyCode}_Import.xlsx`)
A multi-sheet Excel file containing:
- **`Company_Info`**: Company Code, Name, GSTIN, Address, and Summary metrics.
- **`Accounts_Master`**: Account ID, Name, Mapped AdvPACK Ledger Group, Balance, Dr/Cr, GSTIN, State Code.
- **`Items_Master`**: Item Code, Name, Category/Group, Unit, Tax Category, GST Rate (%), HSN, Opening Stock.
- **`Batches_Stock`**: Item Code, Item Name, Batch Number, Closing Stock, MRP, Mfg Date, Expiry Date.
- **`Vouchers_Summary`**: Voucher No, Type (Sales, Purchase, Receipt, Payment), Date, Party, Amount.
- **`Voucher_Details`**: Line-item details with item names, quantities, rates, and tax.

### 2. Standalone CSV Files (`output/{companyCode}/csv/`)
Clean, standard comma-separated files:
- `Adv_Accounts_Import.csv` (575 account records)
- `Adv_Items_Import.csv` (652 inventory items)
- `Adv_Batches_Import.csv` (1,198 batch records with stock & expiry dates)
- `Adv_Vouchers_Import.csv` (1,000 transaction vouchers)

### 3. Structured XML (`AdvPACK_{companyCode}_Import.xml`)
Standard hierarchical XML file with schema tags:
- `<AdvPACKDataImport>`
  - `<CompanyHeader>`
  - `<AccountsMaster>`
  - `<ItemsMaster>`
  - `<BatchesMaster>`
  - `<Vouchers>`

---

## 🚀 How to Run the Generator

### Export Default Company (COMP0001)
```bash
node AdvExportGenerator/cli.js export COMP0001
```

### Export to a Custom Destination (e.g., C:\pfa91\Imports)
```bash
node AdvExportGenerator/cli.js export COMP0001 "C:\pfa91\Imports"
```

---

## 💻 Programmatic Usage

```javascript
const { AdvExportGenerator } = require('./AdvExportGenerator');

async function run() {
  const generator = new AdvExportGenerator({ maxVouchers: 5000 });
  const manifest = await generator.generateAll('COMP0001');
  console.log('Export complete:', manifest);
}

run();
```

---

## 📥 How to Import into AdvPACK / PFA 9.1

1. **Open AdvPACK 9.1**: Launch `C:\pfa91\PFA91.EXE`.
2. **Select Company**: Choose or create company code `26001` (FY 2025-2026).
3. **Masters Import**:
   - Go to **Utilities / Masters / Data Import**.
   - Choose **Excel / CSV** format.
   - Select `AdvPACK_COMP0001_Import.xlsx` or `Adv_Accounts_Import.csv` for Accounts.
   - Select `Adv_Items_Import.csv` and `Adv_Batches_Import.csv` for Items and Batches.
4. **Vouchers Import**:
   - Go to **Transactions / Import / Vouchers**.
   - Select `Adv_Vouchers_Import.csv`.
5. **Verify**: Open Trial Balance and Stock Summary in AdvPACK to confirm figures match BUSY ERP.
