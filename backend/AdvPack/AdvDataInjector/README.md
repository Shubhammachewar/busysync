# AdvDataInjector - BUSY to AdvPACK / PFA 9.1 Direct Database Injector

**AdvDataInjector** injects accounts, opening balances, inventory items, and stock batches directly into **AdvPACK / PFA 9.1** binary FoxPro database tables (`$s_*.dat`, `$S_*.BK2`, `$S_*.BK4`).

This solves the problem when AdvPACK does not provide an "Import" button in its user interface.

---

## 🚀 How to Run the Injector

### Inject All BUSY Accounts & Items into Company 002 (shubham demo)
```bash
node AdvDataInjector/cli.js COMP0001 26002
```

### Inject a Limited Sample (e.g., First 50 records)
```bash
node AdvDataInjector/cli.js COMP0001 26002 50
```

---

## 🛡️ Safety & Automatic Backups
Before making any changes to target database tables in `C:\pfa91`, the injector automatically creates a timestamped safety backup in:
`C:\pfa91\Backup_{targetCompany}_{timestamp}\`

---

## 📊 Database Target Tables
- **`$s_*.dat`**: Master database storing Account Ledgers (Series `101`) and Item Masters (Series `131`).
- **`$S_*.BK2`**: Ledger balance table tracking Debit (`LINE04DB`) and Credit (`LINE04CR`) opening balances.
- **`$S_*.BK4`**: Item stock & batch table tracking Quantity (`LINE04A`), Closing Stock (`LINE05DB`), Manufacturing Date (`LINE06MFG`), and Expiry Date (`LINE06EXP`).
