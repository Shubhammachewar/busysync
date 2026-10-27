# TallyPrime Connector for BusySync (TALLYConnections)

> High-speed XML/TDL connector bridging **TallyPrime** & **Tally.ERP 9** with the BusySync ERP synchronization, WhatsApp automation engine, and customer relationship suite.

---

## 📁 Architecture & File Layout

```
TALLYConnections/
├── tallyClient.js       # Low-level HTTP communication client (Port 9000 XML Gateway)
├── tallyXmlBuilder.js   # TDL / XML Query Envelope Generator
├── tallyParser.js       # High-speed Zero-Dependency Tally XML-to-JSON Parser
├── tallySyncEngine.js   # Prisma SQLite & Data directory sync orchestrator
├── tallyRoutes.js       # Express REST API routes (/api/tally/*)
├── index.js             # Unified module export & programmatic helpers
├── cli.js               # Terminal diagnosis and manual sync tool
└── README.md            # Connector Documentation & Setup Guide
```

---

## ⚙️ 1. Configuring TallyPrime

To allow BusySync to communicate with TallyPrime:

1. Launch **TallyPrime**.
2. Press **F1 (Help) → Settings → Connectivity**.
3. Under **Client/Server configuration**:
   - **TallyPrime acts as**: Select `Server` or `Both`.
   - **Enable ODBC**: `Yes`.
   - **Port**: Set to `9000` (default).
4. Restart TallyPrime and **open your desired company**.

---

## 🚀 2. CLI Usage

You can test and sync directly from your terminal:

```bash
# 1. Test connection to TallyPrime
node TALLYConnections/cli.js --test

# 2. View open companies in TallyPrime
node TALLYConnections/cli.js --companies

# 3. Synchronize data into BusySync
node TALLYConnections/cli.js --sync
```

---

## 🌐 3. REST API Endpoints

Once mounted in BusySync backend, the following endpoints are available:

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/tally/status` | `GET` | Health check & latency test to TallyPrime gateway |
| `/api/tally/companies` | `GET` | Lists all companies currently open in TallyPrime |
| `/api/tally/sync` | `POST` | Initiates real-time background sync into BusySync |
| `/api/tally/stats` | `GET` | Fetches counts and metrics from the last sync |

---

## 🔄 4. Data Mappings

| TallyPrime Object | BusySync SQLite Model | Details |
| :--- | :--- | :--- |
| **Company** | `Company` & `FinancialYear` | Company Code, Name, GSTIN, Address, Dates |
| **Ledger** | `Account` | Master Code, Name, Mobile, Address, Opening Balance, Credit Limit/Days |
| **StockItem** | `Item` & `Batch` | Item Code, Name, Unit, HSN, Opening Stock, Closing Stock |
| **Voucher** | `Voucher` & `VoucherItem` | Voucher Number, Type, Date, Party Name, Total Amount, Narration, Line Items |
