# Roastline OS — Multi-Department Hospitality & Inventory Management

Full-stack, real-time coffee shop & restaurant management platform localized for the **Greek market** (`el-GR` with instant `EL / EN` toggle, Euro `€`, Greek VAT 13% / 24%, Viva.com EFT-POS, IRIS Payments QR, and myDATA receipts).

## Key Features
- **Ingredient-Level Inventory Engine**: Every menu item and customization (size scaling, Greek coffee sweetness × sugar type, milk/cold foam, Decaf bean replacement, syrups, toppings, takeaway packaging) validates live stock including cart-level reservations.
- **Strict Role-Isolated Department Dashboards**:
  - **Server / Floor POS**: Interactive floor map, deep order customizer, active table editing & table transfer, live Kitchen/Barista pickup & call alerts, Shift Handover guard (blocks clock-out until open tables are settled or reassigned), and full/split Greek payments.
  - **Kitchen / Barista / Bakery KDS**: Locked to each staff member's station, live timers, per-item Recipe & Preparation Steps card, instant **Call for Server** alerts, and wastage logging.
  - **Manager Command Center**: Grouped sidebar with Live Analytics & Greek Z-Report, Smart Restock ("What to Fill") & High-Moving Products Intelligence, Employee Shifts & Labor Cost tracking, full CRUD for Vendors, Inventory, Menu/Recipes/Modifiers/Categories, Departments, Tables & Staff, UTF-8 BOM CSV exports (Full Stock & Low Stock Only), and End-of-Day Store Closing with Daily KPI Reports.
- **Real-Time Inter-Department Messaging**: Live WebSocket team chat across Floor, Barista, Kitchen, Bakery, and Manager.

## Quick Start
```bash
npm install
npm run dev
```
- Frontend: `http://localhost:5173`
- API & WebSocket: `http://localhost:3001`

### Demo Staff PINs
- **Server**: `1111` (Νίκος Παπαδόπουλος) / `1122` (Ελένη Κωνσταντίνου)
- **Barista Bar (KDS)**: `2222` (Κώστας Γεωργίου)
- **Hot Kitchen (KDS)**: `3333` (Δημήτρης Αλεξίου)
- **Bakery & Cold Prep (KDS)**: `4444` (Σοφία Μαρίνη)
- **Manager**: `9999` (Μαρία Νικολάου)
