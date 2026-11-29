# ModernERP - Enterprise Multi-Industry ERP Suite

An enterprise-grade, full-spectrum **Enterprise Resource Planning (ERP)** platform built with **Next.js 16 (Turbopack)**, **React 19**, **TypeScript**, **Tailwind CSS**, and **Prisma ORM**.

Designed with 30-year tier-1 ERP architectural principles (SAP, Oracle NetSuite, Microsoft Dynamics 365), ModernERP features an intelligent **Dynamic Business Category Engine**: users select their specific industry, and the platform automatically adapts in real time—showing only the exact modules needed while hiding irrelevant ones.

![Next.js](https://img.shields.io/badge/Next.js-16.2.4-black?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19.2.4-blue?style=for-the-badge&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-blue?style=for-the-badge&logo=typescript&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7.8.0-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-4.0-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Turbopack](https://img.shields.io/badge/Turbopack-Enabled-violet?style=for-the-badge)

---

## 🌟 Flagship Feature: Dynamic Business Category Engine

In tier-1 ERP systems, a retail storefront does not need factory shop-floor work orders, and an IT consulting agency does not need heavy warehouse logistics. 

ModernERP includes an instant **Business Category Switcher** directly in the top navigation and dashboard. When an industry is chosen, the system **automatically filters the sidebar, updates KPI metrics, and configures active modules**:

| Business Category | Industry Focus | Active Modules (Auto-Filtered) | Automatically Hidden |
| :--- | :--- | :--- | :--- |
| **🛍️ Retail & Supermarket (POS)** | Storefront register, fast barcode scan, cash drawer & receipts | POS, Products/Inventory, Sales, Customers, Procurement, Warehouses, Accounting, Reports | Manufacturing BOM, Logistics Fleet, Projects |
| **🏭 Manufacturing & Industrial** | Assembly shop floor, BOM explosion, machine centers & QA | Manufacturing & BOM, Products, Quality & Maintenance, Procurement, Warehouses, Accounting | Retail POS, Fleet Dispatch, Retainer Projects |
| **🏢 Wholesale & Distribution** | B2B high-volume trade, multi-hub inventory, freight logistics | Products, Warehouses, Logistics & Fleet, Procurement, Sales, Suppliers, Customers, Accounting | Manufacturing BOM, Retail POS, Timesheets |
| **💼 Professional Services & Agency** | Client milestones, billable timesheets, retainers & payroll | Projects & Timesheets, Sales Invoicing, Customers CRM, Employees HR, Payroll, Accounting | Physical Warehouses, Manufacturing, Logistics |
| **🍽️ Restaurant & Hospitality** | Fast touch counter POS, food stock, supplier orders & shifts | POS Register, Menu Products, Procurement, Suppliers, Employees, Accounting, Reports | Manufacturing BOM, Fleet Logistics, Projects |
| **🏥 Healthcare & Clinic** | Patients EHR, pharmacy medicine, regulatory audit compliance | Customers (Patients), Products (Pharma), Sales, Employees (Doctors), Audit Trail, Accounting | Manufacturing BOM, Logistics Fleet, Retail POS |
| **🏗️ Construction & Contracting** | Job costing, subcontractor POs, heavy equipment QA & phases | Projects, Subcontractor Procurement, Quality & Maintenance, Customers, Accounting | Retail POS, Storefront Sales, Warehouses |
| **🌐 Enterprise Master** | Complete 360° suite | **All 20+ Modules Enabled** without restrictions | None |

> **Custom Module Fine-Tuning**: In **Settings ➔ Business & Modules**, administrators can also toggle individual modules ON or OFF with single-click switches. Preferences are automatically persisted across browser sessions.

---

## 📦 Complete Operational Modules (100% Working)

Every module includes rich dark-mode aesthetics, interactive modal creation, real-time calculations, status pipelines, search, and filtering:

### 1. 💳 Point of Sale (POS) (`/dashboard/pos`)
*   **Touch & Barcode Terminal:** Real-time item lookup with barcode / SKU scanner input.
*   **Category Navigation:** Filter by Electronics, Peripherals, Food & Beverage, Hardware, etc.
*   **Interactive Ticket:** Live subtotal, customizable discount presets (0%, 5%, 10%, 15%), and tax calculation.
*   **Multi-Tender Payment:** Tender payment via **Credit Card**, **Cash** (with automated change calculation), or **Mobile QR**.
*   **Printable Receipts:** Complete thermal receipt modal with tax breakdown and order identifiers.
*   **Hold & Recall:** Hold customer tickets and resume them anytime.

### 2. 💰 Finance & General Ledger (`/dashboard/accounting`)
*   **Double-Entry Bookkeeping:** General Journal Vouchers with strict debit/credit balance validation (GAAP/IFRS standard).
*   **Chart of Accounts (COA):** Structured ledger hierarchy across Assets (1000s), Liabilities (2000s), Equity (3000s), Revenue (4000s), and Expenses (5000s).
*   **Balance Sheet KPIs:** Real-time visibility into working capital, liabilities, and operating margins.

### 3. 🏭 Manufacturing & Production (`/dashboard/manufacturing`)
*   **Bill of Materials (BOM):** Multi-component assemblies, unit cost rollups, and target yield percentages.
*   **Work Orders (MES):** 1-click shop floor status lifecycle (`Planned` ➔ `In-Progress` ➔ `QA-Check` ➔ `Completed`).
*   **Resource Allocation:** Station assignment across Assembly Lines, SMT Surface Mount, and Machine Cells.

### 4. 📋 Procurement & Purchase Orders (`/dashboard/procurement`)
*   **Purchase Orders (PO):** Requisitions with line items, vendor selection, and promised delivery dates.
*   **3-Way Matching & GRN:** Advance status through `Draft` ➔ `Approved` ➔ `Shipped` ➔ `Stock Received`.

### 5. 🚀 Projects & Timesheets (`/dashboard/projects`)
*   **Client Project Engagements:** Milestone tracking, visual progress bars, and budget vs. spent analysis.
*   **Billable Timesheet Logger:** Log consultant hours, hourly rates, project attribution, and activity descriptions.

### 6. 🚚 Logistics & Fleet Telematics (`/dashboard/logistics`)
*   **Consignment Tracking:** Waybill dispatches with GPS tracking IDs, destination depots, and cargo weight.
*   **Vehicle Fleet Management:** Telematics for payload capacity, fuel tank/battery levels, and route assignments.

### 7. 💵 HR Payroll & Compensation (`/dashboard/payroll`)
*   **Salary Roster:** Automatic breakdown of base pay, executive allowances, and statutory tax withholdings.
*   **Batch Disbursal:** 1-click automated monthly payroll run with direct-deposit instructions.
*   **Confidential Payslips:** Itemized electronic salary statement view and printable format.

### 8. 🛡️ Quality Assurance & Maintenance (`/dashboard/quality`)
*   **Asset Health Telematics:** Preventive maintenance schedules and health index monitoring for plant machinery.
*   **QA Batch Inspections:** Record defect counts with `Passed`, `Conditional Pass`, or `Rejected` audit verdicts.

### 9. 📈 Executive BI Analytics & Reports (`/dashboard/reports`)
*   **Financial Trends:** Revenue vs. operating expenses comparative bar chart.
*   **Product Segmentation:** Category sales contribution and margin ratios.
*   **Data Export:** Instant **CSV export** across custom timeframes (30D, 90D, YTD, 1Y).

### 10. Core Enterprise Modules
*   **📦 Products & Inventory (`/dashboard/products`):** SKU tracking, stock counts, reorder alerts, and price margins.
*   **🏢 Multi-Warehouses (`/dashboard/warehouses`):** Location hubs, default warehouse settings, and stock transfers.
*   **🛒 Sales & Invoicing (`/dashboard/sales`):** Commercial sales invoices, due dates, and settlement status.
*   **👥 HR Employees Master (`/dashboard/employees`):** Staff directory, departments, designations, and leave status.
*   **💼 CRM Customers (`/dashboard/customers`):** Accounts, credit limits, and contact communication records.
*   **🚛 Suppliers & Vendors (`/dashboard/suppliers`):** Vendor profiles, supply lines, and payment terms.
*   **🔐 Roles & RBAC Matrix (`/dashboard/roles`):** Granular Create, Read, Update, Delete access controls.
*   **👤 System Users (`/dashboard/users`):** Platform accounts, administrative roles, and active statuses.
*   **📜 Security Audit Trail (`/dashboard/audit`):** Immutable logging of all user and system operations.
*   **⚙️ Settings & Modules (`/dashboard/settings`):** Business profile selector, individual module switches, and legal info.

---

## 🛠️ Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | [Next.js 16](https://nextjs.org/) (App Router, Turbopack) |
| **Language** | [TypeScript 5](https://www.typescriptlang.org/) (Strict Mode) |
| **UI & Styling** | [Tailwind CSS 4](https://tailwindcss.com/) (Custom Dark Glassmorphic Theme) |
| **Database ORM** | [Prisma 7](https://www.prisma.io/) |
| **Database Engines** | MariaDB / MySQL / PostgreSQL |
| **Icons** | [Lucide React](https://lucide.dev/) |
| **State & Context** | React Context + LocalStorage Persistence |

---

## 🚀 Getting Started & Installation

### 1. Clone the repository
```bash
git clone https://github.com/imranbru99/modern-erp-nextjs.git
cd modern-erp-nextjs
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Create a `.env` file in the root directory:
```env
DATABASE_URL="mysql://root:password@localhost:3306/erp_system"
```

### 4. Setup Prisma Database & Seed Data
Generate the Prisma Client and seed demo enterprise data:
```bash
# Generate the Prisma Client
npx prisma generate

# Push the schema to your database
npx prisma db push

# (Optional) Seed demo data
npx tsx prisma/seed.ts
```

### 5. Launch the Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

> ⚡ **Quick Demo Access**: On the login page ([`/login`](http://localhost:3000/login)), click **"⚡ One-Click Instant Demo Login (Enterprise Admin)"** to immediately enter the dashboard without typing credentials.

---

## 📂 Project Architecture

```
modern-erp-nextjs/
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx         # Sign-in with 1-Click Instant Demo Access
│   │   ├── register/page.tsx      # User registration
│   │   └── forgot-password/       # Password recovery
│   ├── dashboard/
│   │   ├── layout.tsx             # Responsive shell with Dynamic Industry Switcher
│   │   ├── page.tsx               # Executive Dashboard with category fast-pills & KPIs
│   │   ├── pos/page.tsx           # Point of Sale (POS) Cashier Terminal
│   │   ├── accounting/page.tsx    # Finance, Chart of Accounts & General Ledger
│   │   ├── manufacturing/page.tsx # Manufacturing BOM & Shop Floor Work Orders
│   │   ├── procurement/page.tsx   # Purchase Orders & Goods Receipt Notes
│   │   ├── projects/page.tsx      # Client Milestones & Billable Timesheets
│   │   ├── logistics/page.tsx     # Consignments & Vehicle Fleet Telematics
│   │   ├── payroll/page.tsx       # Monthly Salary Run & Electronic Payslips
│   │   ├── quality/page.tsx       # Asset Maintenance & QA Batch Inspections
│   │   ├── products/page.tsx      # Inventory SKUs & Stock Reorder Alerts
│   │   ├── warehouses/page.tsx    # Multi-Location Storage Hubs
│   │   ├── sales/page.tsx         # Commercial Invoices & Collections
│   │   ├── customers/page.tsx     # CRM Accounts & Credit Limits
│   │   ├── suppliers/page.tsx     # Vendor Directory & Supply Chains
│   │   ├── employees/page.tsx     # HR Staff Directory & Designations
│   │   ├── users/page.tsx         # System Users Management
│   │   ├── roles/page.tsx         # Granular RBAC Permissions Matrix
│   │   ├── audit/page.tsx         # Immutable Security Audit Logs
│   │   ├── reports/page.tsx       # BI Visualizations & CSV Export
│   │   └── settings/page.tsx      # Business Preset & Individual Module Customizer
│   ├── globals.css                # Tailwind CSS theme tokens
│   └── page.tsx                   # Redirect to /login
├── lib/
│   ├── businessModules.ts         # Industry categories & module definitions
│   ├── erpContext.tsx             # React Context for dynamic category state
│   └── prisma.ts                  # Prisma Client singleton
└── prisma/
    ├── schema.prisma              # Complete database schema
    └── seed.ts                    # Enterprise demo data seeder
```

---

## 🤝 Contributing
Contributions, suggestions, and pull requests are welcome! Feel free to open an issue on the repository.

---

## 🤝 Let's Connect & Collaborate

I am open to **Senior Remote Full-Stack Roles**, **AI Platform Architecture Contracts**, and **Enterprise Technical Advisory**.

* **Timezone:** UTC+6 (Dhaka / Rangpur, Bangladesh) — Flexible overlap with US, UK, and European business hours.
* **Delivery Mode:** Async-ready, Slack, Discord, Jira, GitHub, and production-first accountability.

| Channel | Address / Handle | Quick Action |
| :--- | :--- | :--- |
| 🌐 **Primary Portfolio** | [imrandev.bd](https://imrandev.bd/) | [Visit Site ↗](https://imrandev.bd/) |
| 📦 **Packagist Packages** | [packagist.org/packages/imrandevbd/](https://packagist.org/packages/imrandevbd/) | [View Packages ↗](https://packagist.org/packages/imrandevbd/) |
| 💼 **LinkedIn Profile** | [linkedin.com/in/imranbru99](https://linkedin.com/in/imranbru99) | [Connect ↗](https://linkedin.com/in/imranbru99) |
| 🐙 **GitHub Profile** | [github.com/imranbru99](https://github.com/imranbru99) | [Follow ↗](https://github.com/imranbru99) |
| 💬 **WhatsApp Direct** | [+880 1576-918420](http://wa.me/+8801576918420) | [Chat Now ↗](http://wa.me/+8801576918420) |
| 📧 **Direct Email** | [me@imrandev.bd](mailto:me@imrandev.bd) | [Send Email ↗](mailto:me@imrandev.bd) |
| 🐦 **X (Twitter)** | [@imrandev_bd](https://x.com/imrandev_bd) | [Follow ↗](https://x.com/imrandev_bd) |
| 📺 **YouTube Tech** | [@ImranDevBD](https://youtube.com/@ImranDevBD) | [Subscribe ↗](https://youtube.com/@ImranDevBD) |

