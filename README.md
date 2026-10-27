# BusySync ERP & Agricultural Automation Suite

> Modern Agricultural ERP Synchronization, Statutory License Management, and WhatsApp Web Automation Engine.

---

## 📁 Project Architecture & Directory Structure

```
BusySync/
├── BusySync.exe                     # Desktop Application Launcher
├── start.bat                        # One-Click Launch Script (Backend + Frontend)
├── start_hidden.vbs                 # Silent Background Launcher
├── stop.bat                         # Graceful Stop Script (kills orphaned Node/Chrome processes)
├── setup_prerequisites.bat          # Automated System Prerequisites & Dependency Setup
├── install_chrome.bat               # Puppeteer Chrome Browser Installer (v146)
├── package_app.js                   # Application Packaging & .EXE Compilation Script
├── build_exe.bat                    # Batch Wrapper for Package Builder
├── README.md                        # Project Documentation
├── Data/                            # Busy Accounting Data
│
├── backend/                         # Node.js / Express Backend & Microservices
│   ├── index.js                     # Core API Server & WebSocket Hub
│   ├── package.json                 # Backend Dependencies & Configuration
│   ├── .env                         # Server Environment Variables
│   ├── busyApiKey.json              # Local API Security Key
│   ├── prisma/                      # Database Schema & SQLite Data Layer
│   │   ├── schema.prisma            # Prisma Data Models (Ledgers, Items, Accounts, Vouchers)
│   │   └── dev.db                   # SQLite Local Database
│   ├── src/                         # Application Source Modules
│   │   ├── routes/                  # Express API Route Handlers
│   │   │   ├── authRoutes.js        # Authentication & Session Handlers
│   │   │   ├── crmRoutes.js         # Customer Relationship, Reminders & PDF Dispatches
│   │   │   ├── cropSchedulerRoutes.js# Agricultural Crop Advisory Schedules
│   │   │   ├── dashboardRoutes.js   # Analytics, Financial Reports & Inventory Engine
│   │   │   └── loyaltyRoutes.js     # Customer Reward & Loyalty Points Management
│   │   ├── services/                # Core Business Services
│   │   │   ├── syncEngine.js        # Real-time Access BDS/MDB & Busy ERP Data Sync Engine
│   │   │   ├── whatsappService.js   # WhatsApp Web Automation, Multi-Level Interactive Bot
│   │   │   ├── pdfService.js        # Puppeteer Headless PDF Invoice & Statement Renderer
│   │   │   ├── busyReader.js        # Microsoft Access MDB/BDS Driver Interface
│   │   │   ├── smartMessaging.js    # AI Smart Notification & Template Generator
│   │   │   └── cropSchedulerService.js# Crop Pest/Fertilizer Schedule Engine
│   │   └── utils/                   # Helpers & Utilities
│   │       ├── apiKeyManager.js     # API Key Generation & Management
│   │       ├── companyHelper.js     # Multi-Company Configuration Helpers
│   │       ├── outstandingHelper.js # Ageing & Outstanding Balance Calculations
│   │       └── reportScheduleHelper.js# Automated PDF Report Dispatch Helpers
│   └── uploads/                     # Uploaded Invoices, Reports & Attachments
│
├── frontend/                        # Modern React + Vite + Tailwind/Vanilla CSS SPA
│   ├── index.html                   # HTML Entry Point
│   ├── vite.config.js               # Vite Bundler & Proxy Configuration
│   ├── package.json                 # Frontend Dependencies
│   ├── src/                         # React UI Source Code
│   │   ├── App.jsx                  # Main Application Router & Shell
│   │   ├── index.css                # Global Design System, Glassmorphism & Themes
│   │   ├── components/              # Modular UI Components (Navbar, Modals, Tables, Charts)
│   │   ├── pages/                   # Views & Dashboards (Ledgers, CRM, Stock, Loyalty, Settings)
│   │   ├── context/                 # Application State & Dark/Light Theme Context
│   │   └── utils/                   # Client-side Formatters & API Clients
│   ├── public/                      # Static Assets
│   └── dist/                        # Optimized Production Static Build Bundle
│
└── dist_installer/                  # Distribution & Setup Package Artifacts
    ├── BusySync_v1.3.1_Installer.exe# Standalone Windows Setup Executable
    ├── BusySync_v1.3.1_Setup.bat    # Automated Deployment Batch File
    ├── BusySync_v1.3.1_Setup_Manifest.json # Setup Package Verification Manifest
    └── installer_source.cs          # Native C# GUI Installer Source Code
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
- **Desktop Executable**: Double-click `BusySync.exe`
- **Standard Launch (Console)**: Double-click `start.bat`
- **Background Silent Launch**: Double-click `start_hidden.vbs`

### 3. Stopping BusySync
Double-click `stop.bat` to gracefully terminate backend processes and clear browser lockfiles.

---

## 🛠️ Technology Stack
- **Backend**: Node.js, Express.js 5.x, Prisma ORM 5.x, SQLite 3
- **Frontend**: React 18, Vite, Lucide Icons, Recharts, Custom Glassmorphic CSS Design System
- **Desktop & Native Layer**: C# / .NET 4.0 WinForms Launcher, Node-ADODB
- **PDF & Automation Engine**: Puppeteer (Headless Chrome v146), WhatsApp Web JS (`whatsapp-web.js`)
- **Data Engine**: Microsoft Access Database Engine (BDS/MDB 32-bit & 64-bit)

---

## 📦 Packaging & Compiling .EXE
To re-bundle frontend assets and compile the Windows executable:
```cmd
build_exe.bat
```
or
```cmd
node package_app.js
```
