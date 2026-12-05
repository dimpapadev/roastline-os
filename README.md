# Roastline OS — Multi-Department Hospitality & Inventory Management

Full-stack, real-time coffee shop & restaurant management platform localized for the **Greek market** (`el-GR` with instant `EL / EN` toggle, Euro `€`, Greek VAT 13% / 24%, EFT-POS, IRIS Payments QR, Apple/Google Pay, and AADE myDATA).

## Key Features
- **Ingredient-Level Inventory Engine**: Every menu item and customization (size scaling, Greek coffee sweetness × sugar type, milk/cold foam, Decaf bean replacement, syrups, toppings, takeaway packaging) validates live stock including cart-level reservations.
- **Strict Role-Isolated Department Dashboards**:
  - **Server / Floor POS**: Interactive floor map, deep order customizer, active table editing & table transfer, live Kitchen/Barista pickup & call alerts, Shift Handover guard (blocks clock-out until open tables are settled or reassigned), and full/split Greek payments.
  - **Kitchen / Barista / Bakery KDS**: Locked to each staff member's station, live timers, per-item Recipe & Preparation Steps card, instant **Call for Server** alerts, and wastage logging.
  - **Manager Command Center**: Grouped sidebar with Live Analytics & Greek Z-Report, Smart Restock ("What to Fill") & High-Moving Products Intelligence, Employee Shifts & Labor Cost tracking, full CRUD for Vendors, Inventory, Menu/Recipes/Modifiers/Categories, Departments, Tables & Staff, UTF-8 BOM CSV exports (Full Stock & Low Stock Only), End-of-Day Store Closing with Daily KPI Reports, and a dedicated **Payments & myDATA Integrations Setup** hub.
- **Configurable Greek Payment & Fiscal Integrations** (`Demo` / `Sandbox` / `Production`, AES-256-GCM encrypted secrets):
  - **EFT-POS:** Viva.com Cloud Terminal, Cardlink/Worldline, Nexi (Alpha Bank), epay/Euronet (Piraeus), Eurobank, NBG Pay
  - **IRIS Payments:** Viva IRIS, DIAS Direct API, Eurobank, Alpha Bank, Piraeus, NBG, Static Business QR (real scannable ISO QR codes)
  - **Mobile Wallets:** Apple Pay & Google Pay (Viva NFC, Bank POS Pass-Through, Stripe Terminal, Direct)
  - **AADE myDATA & ΥΠΑΗΕΣ:** Direct AADE myDATA v1.0.8 XML API, Epsilon Net/Smart, SoftOne, Prosvasis, Simply, Custom ΥΠΑΗΕΣ, ΦΗΜ Local Bridge
- **Real-Time Inter-Department Messaging**: Live WebSocket team chat across Floor, Barista, Kitchen, Bakery, and Manager.

## Quick Start (Fresh Clone)
Requires **Node.js 22+** (uses built-in `node:sqlite` — zero native DB compilation required).

```bash
npm install
npm run dev
```
- Frontend: `http://localhost:5173`
- API & WebSocket: `http://localhost:3001`

On first start, the SQLite database (`server/data/roastline.sqlite`) is automatically created, migrated, and seeded with Greek café demo data.

## Database & Environment Scripts
```bash
# Create & seed DB if empty (demo dataset)
npm run seed

# Wipe and recreate full Greek café demo dataset
npm run reset-db

# Wipe and initialize a CLEAN empty production store (schema + Manager PIN 9999 only)
npm run init-empty-db
```

Optional environment variables are documented in `server/.env.example`. Payment & myDATA credentials can be configured either via `server/.env` or directly in the **Manager UI → Πληρωμές & myDATA**.

### Demo Staff PINs
- **Server**: `1111` (Νίκος Παπαδόπουλος) / `1122` (Ελένη Κωνσταντίνου)
- **Barista Bar (KDS)**: `2222` (Κώστας Γεωργίου)
- **Hot Kitchen (KDS)**: `3333` (Δημήτρης Αλεξίου)
- **Bakery & Cold Prep (KDS)**: `4444` (Σοφία Μαρίνη)
- **Manager**: `9999` (Μαρία Νικολάου)
