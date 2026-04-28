# National Negotiated Drug Dual-Channel Security Detection Tool

Cross-references medical insurance payment directory (dual-channel marked), pharmacy inventory ledger, and prescription details to identify broken chains such as "listed in directory / not in stock / prescription not blocked", outputting a movable and stampable "Drug Security Anomaly Notice" for direct submission to the Medical Insurance Office to initiate an appeal process.

## Features

- **Three-way Data Cross-Detection**: Medical Insurance Directory × Pharmacy Inventory × Prescription Details
- **Broken Chain Identification**: Automatically detects anomalies such as "dual-channel listed + zero stock + prescriptions in last 30 days"
- **Automatic Notice Generation**: Outputs anomaly notice templates conforming to hospital practices
- **LLM-Assisted Enhancement** (optional): Uses LLM to generate more formal notice text

## Tech Stack

- **Frontend**: React + Vite + TypeScript
- **Backend API**: Express + TypeScript
- **Data Processing**: Python (Detection Engine) + Node.js
- **Data Formats**: Excel/CSV/JSON

## Project Structure

```
drug-channel-detector/
├── src/
│   ├── api/           # Express API Service
│   ├── web/           # React Frontend
│   ├── engine/        # Detection Engine
│   └── shared/        # Shared Type Definitions
├── data/              # Sample Data
├── package.json
└── requirements.txt
```

## Quick Start

### Install Dependencies

```bash
# Node.js dependencies
npm install

# Python dependencies
pip install -r requirements.txt
```

### Start Services

```bash
# Start API server
npm run api

# Start frontend (another terminal)
npm run web
```

### Usage

1. Upload medical insurance directory Excel file
2. Upload pharmacy inventory CSV file
3. Upload prescription details JSON file
4. Click "Start Detection"
5. View anomaly list and generate notice

## API Documentation

| Method | Path | Description |
|--------|------|-------------|
| GET | /health | Health Check |
| GET | /api/drug-list | Get Medical Insurance Directory |
| GET | /api/stock | Get Pharmacy Inventory |
| GET | /api/prescriptions | Get Prescription Details |
| POST | /api/detect | Trigger Detection |
| GET | /api/gaps | Get Anomaly List |
| POST | /api/notice | Generate Notice |

## Data Formats

### Medical Insurance Directory (Excel/CSV)

| Column | Description |
|--------|-------------|
| drug_code | Drug Code |
| drug_name | Drug Name |
| dual_channel | Dual-Channel (Yes/No) |
| limit_condition | Usage Restrictions |

### Pharmacy Inventory (CSV)

| Column | Description |
|--------|-------------|
| drug_code | Drug Code |
| drug_name | Drug Name |
| stock_quantity | Stock Quantity |
| expiry_date | Expiry Date |

### Prescription Details (JSON)

| Field | Description |
|-------|-------------|
| prescription_id | Prescription ID |
| drug_code | Drug Code |
| dept | Department |
| doctor | Doctor |
| prescribed_date | Prescription Date |

---

## Support the Author

If you find this project helpful, feel free to donate!
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Currency | Address |
|----------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
