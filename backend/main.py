from datetime import datetime, timezone
from pathlib import Path
import os
import sqlite3
import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import List

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = Path(__file__).resolve().parent / "cardiac_monitoring.db"
MODEL_PATH = ROOT / "ml" / "cardiac_risk_model.pkl"

app = FastAPI(title="AIoT Cardiac Monitoring System")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173", "http://127.0.0.1:5173",
        "http://localhost:5174", "http://127.0.0.1:5174",
        "http://localhost:5175", "http://127.0.0.1:5175",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def get_connection():
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS vitals (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                heart_rate REAL NOT NULL,
                spo2 REAL NOT NULL,
                temperature REAL NOT NULL,
                source TEXT NOT NULL DEFAULT 'esp32',
                timestamp TEXT NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS ecg (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ecg_value REAL NOT NULL,
                timestamp TEXT NOT NULL
            )
        """)
        conn.commit()

init_db()

try:
    model = joblib.load(MODEL_PATH)
    MODEL_STATUS = "loaded"
except Exception as exc:
    model = None
    MODEL_STATUS = f"unavailable: {exc}"
    print("Warning: ML model could not be loaded:", exc)

def now_iso():
    return datetime.now(timezone.utc).isoformat()

class VitalData(BaseModel):
    heart_rate: float = Field(ge=0, le=250)
    spo2: float = Field(ge=0, le=100)
    temperature: float = Field(ge=0, le=100)
    source: str = "esp32"

class ECGData(BaseModel):
    ecg_value: float

class ECGBatch(BaseModel):
    values: List[float] = Field(min_length=1, max_length=200)

class AIRiskInput(BaseModel):
    heart_rate: float
    spo2: float
    temperature: float

@app.get("/")
def home():
    return {
        "message": "AIoT Cardiac Monitoring Backend is running",
        "database": "SQLite",
        "database_file": str(DB_PATH),
        "ml_model": MODEL_STATUS
    }

@app.get("/health")
def health():
    with get_connection() as conn:
        conn.execute("SELECT 1").fetchone()
    return {"status": "ok", "database": "SQLite"}

@app.post("/vitals")
def receive_vitals(data: VitalData):
    stamp = now_iso()
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO vitals (heart_rate, spo2, temperature, source, timestamp) VALUES (?, ?, ?, ?, ?)",
            (data.heart_rate, data.spo2, data.temperature, data.source, stamp)
        )
        conn.commit()
        record_id = cur.lastrowid
    return {"message": "Vital data stored", "record_id": record_id, "timestamp": stamp}

@app.get("/vitals")
def get_vitals():
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM vitals ORDER BY id DESC LIMIT 1").fetchone()
    if row is None:
        return {"message": "Waiting for ESP32 data", "data_source": "waiting"}
    return {
        "heart_rate": row["heart_rate"],
        "spo2": row["spo2"],
        "temperature": row["temperature"],
        "timestamp": row["timestamp"],
        "data_source": row["source"]
    }

@app.get("/vitals/history")
def get_vitals_history():
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM vitals ORDER BY id DESC LIMIT 50").fetchall()
    data = [{
        "heart_rate": r["heart_rate"], "spo2": r["spo2"],
        "temperature": r["temperature"], "timestamp": r["timestamp"],
        "source": r["source"]
    } for r in rows]
    return {"count": len(data), "data": data}

def calculate_risk(hr, spo2, temp):
    factors = []
    if hr < 60 or hr > 100:
        factors.append("Heart rate outside configured range")
    if spo2 < 94:
        factors.append("SpO2 below configured threshold")
    if temp < 36 or temp > 38:
        factors.append("Temperature outside configured range")
    return {"risk_level": "Attention" if factors else "Normal", "risk_factors": factors}

@app.get("/risk")
def get_risk():
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM vitals ORDER BY id DESC LIMIT 1").fetchone()
    if row is None:
        return {"message": "Waiting for ESP32 data", "risk_level": "Waiting"}
    result = calculate_risk(row["heart_rate"], row["spo2"], row["temperature"])
    result.update({
        "heart_rate": row["heart_rate"], "spo2": row["spo2"],
        "temperature": row["temperature"], "timestamp": row["timestamp"],
        "data_source": row["source"]
    })
    return result

@app.post("/ecg")
def receive_ecg(data: ECGData):
    stamp = now_iso()
    with get_connection() as conn:
        cur = conn.execute("INSERT INTO ecg (ecg_value, timestamp) VALUES (?, ?)", (data.ecg_value, stamp))
        conn.commit()
    return {"message": "ECG sample stored", "record_id": cur.lastrowid}

@app.post("/ecg/batch")
def receive_ecg_batch(data: ECGBatch):
    stamp = now_iso()
    rows = [(float(v), stamp) for v in data.values]
    with get_connection() as conn:
        conn.executemany("INSERT INTO ecg (ecg_value, timestamp) VALUES (?, ?)", rows)
        # Keep the local database small for a classroom demo.
        conn.execute("DELETE FROM ecg WHERE id NOT IN (SELECT id FROM ecg ORDER BY id DESC LIMIT 5000)")
        conn.commit()
    return {"message": "ECG batch stored", "count": len(rows)}

@app.get("/ecg/latest")
def get_latest_ecg():
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM ecg ORDER BY id DESC LIMIT 1").fetchone()
    if row is None:
        return {"message": "Waiting for ECG data"}
    return {"ecg_value": row["ecg_value"], "timestamp": row["timestamp"]}

@app.get("/ecg/history")
def get_ecg_history():
    with get_connection() as conn:
        rows = conn.execute("SELECT ecg_value, timestamp FROM ecg ORDER BY id DESC LIMIT 250").fetchall()
    return {"data": [{"ecg_value": r["ecg_value"], "timestamp": r["timestamp"]} for r in reversed(rows)], "data_source": "SQLite"}

@app.post("/ai-risk")
def predict_ai_risk(data: AIRiskInput):
    if model is None:
        raise HTTPException(status_code=503, detail="ML model is unavailable")
    frame = pd.DataFrame([{
        "heart_rate": data.heart_rate,
        "spo2": data.spo2,
        "temperature": data.temperature
    }])
    prediction = int(model.predict(frame)[0])
    return {
        "risk_level": "Normal" if prediction == 0 else "Attention",
        "heart_rate": data.heart_rate,
        "spo2": data.spo2,
        "temperature": data.temperature,
        "model": "Random Forest (educational model; not clinically validated)"
    }
