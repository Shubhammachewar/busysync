# BusySync — Your Business Software, Accessible Anywhere.

> BusySync is a smart software bridge that connects traditional desktop accounting and business management software, such as BUSY, Tally, AdvPack, and other compatible applications, with online accessibility and web automation.

BusySync helps businesses extend their existing software beyond the office, enabling authorized users to access, record, and manage business operations remotely with or without Desktop software open.

---

## 🌟 Key Benefits

- 🌐 **Access Anywhere**: Work with your business software directly from any web browser or counter.
- 💻 **Keep Your Existing Software**: Continue using compatible desktop applications with zero workflow changes.
- ⚡ **Standalone BDS Engine**: Direct bidirectional read and write into Busy database without requiring Busy Desktop application open.
- ✏️ **Remote Editing & POS**: Create, edit, and manage sales bills, purchase inwards, payments, receipts, contra, and credit/debit notes.
- 📊 **Executive Dashboards**: Real-time CFO insights, GST filing reconcilers, stock ageing, and multi-industry suites.
- 🔒 **Controlled Access**: Secure local and remote access with multi-tenant company authorization.
- ⚙️ **WhatsApp & Cloud Automation**: Automated invoice PDF dispatch, live customer passbook, and smart reminders.

---

## 📁 Project Architecture & Directory Structure

```
BusySync/
├── BusySync.ico                     # Desktop Application Icon
├── start.bat                        # One-Click Launch Script (Backend + Frontend)
├── start_hidden.vbs                 # Silent Background Launcher
├── stop.bat                         # Graceful Stop Script (kills orphaned Node processes)
├── setup_prerequisites.bat          # Automated System Prerequisites & Dependency Setup
├── install_chrome.bat               # Puppeteer Chrome Browser Installer
├── package_app.js                   # Application Packaging & .EXE Compilation Script
├── build_exe.bat                    # Batch Wrapper for Package Builder
├── README.md                        # Project Documentation
│
├── backend/                         # Node.js / Express Backend & Microservices
│   ├── index.js                     # Core API Server & WebSocket Hub
│   ├── package.json                 # Backend Dependencies & Configuration
│   ├── prisma/                      # Database Schema & Data Layer
│   │   └── schema.prisma            # Prisma Data Models (Ledgers, Items, Accounts, Vouchers)
│   ├── src/                         # Application Source Modules
│   │   ├── routes/                  # Express API Route Handlers
│   │   │   ├── busyWebRoutes.js     # Direct BDS Read/Write & Web ERP Endpoints
│   │   │   ├── crmRoutes.js         # Customer Relationship & PDF Dispatches
│   │   │   ├── dashboardRoutes.js   # Analytics, Financial Reports & Inventory Engine
│   │   │   └── loyaltyRoutes.js     # Customer Reward & Loyalty Points Management
│   │   ├── services/                # Core Business Services
│   │   │   ├── syncEngine.js        # Real-time Access BDS/MDB & Busy ERP Data Sync Engine
│   │   │   ├── standaloneBdsEngine.js# Direct BDS Standalone Parser & Writer
│   │   │   └── whatsappService.js   # WhatsApp Web Automation Engine
│   │   └── utils/                   # Helpers & Utilities
│   └── uploads/                     # Uploaded Invoices, Reports & Attachments
│
└── frontend/                        # Modern React + Vite + Custom CSS Design System
    ├── index.html                   # HTML Entry Point
    ├── vite.config.js               # Vite Bundler & Proxy Configuration
    ├── package.json                 # Frontend Dependencies
    └── src/                         # React UI Source Code
        ├── App.jsx                  # Main Application Router & Shell
        ├── components/              # Modular UI Components (Navbar, Modals, Tables, Charts)
        │   └── busyWeb/             # Busy On Web POS, Voucher Modifiers & Fast Billing
        ├── pages/                   # Views & Dashboards (Executive, BusyOnWeb, GST, CRM)
        └── styles/                  # BusySync Premium Design System
```

---

## 🚀 Quick Start Guide

### 1. One-Click Setup & Launch (Any Windows PC)
Double-click:
```cmd
quick_setup_and_start.bat
```
*This automatically verifies Node.js, installs dependencies, syncs the database, compiles the app, and opens BusySync in your browser.*

### 2. Daily Launching
- **Standard Launch (Console)**: Double-click `start.bat`
- **Background Silent Launch**: Double-click `start_hidden.vbs`

### 3. Stopping BusySync
Double-click `stop.bat` to gracefully terminate backend processes.

---

## 🛠️ Technology Stack
- **Backend**: Node.js, Express.js, Prisma ORM, Node-ADODB
- **Frontend**: React 18, Vite, Lucide Icons, Recharts, Custom BusySync Design System
- **Automation & PDF**: Puppeteer, Baileys / WhatsApp Web Automation
- **Data Engine**: Microsoft Access Database Engine (BDS/MDB Direct OLEDB Interface)

---

## 🎯 Our Vision
To make traditional business software more accessible, connected, and automation-ready—without forcing businesses to abandon the software they already know.

**BusySync — Automating Business, Simplifying Growth.**
