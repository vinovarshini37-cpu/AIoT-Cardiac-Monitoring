import { useCallback, useEffect, useState } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import "./App.css";

const API = "http://127.0.0.1:8001";

function App() {
  const [vitals, setVitals] = useState(null);
  const [risk, setRisk] = useState(null);
  const [aiRisk, setAiRisk] = useState(null);
  const [ecgHistory, setEcgHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [connection, setConnection] = useState("Checking backend…");
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    try {
      const healthResponse = await fetch(`${API}/health`);
      if (!healthResponse.ok) throw new Error("Backend health check failed");
      setConnection("Backend connected · SQLite");

      const [vitalsResponse, riskResponse, ecgResponse] = await Promise.all([
        fetch(`${API}/vitals`),
        fetch(`${API}/risk`),
        fetch(`${API}/ecg/history`),
      ]);

      const vitalData = await vitalsResponse.json();
      const riskData = await riskResponse.json();
      const ecgData = await ecgResponse.json();

      if (typeof vitalData.heart_rate === "number") {
        setVitals(vitalData);
        try {
          const aiResponse = await fetch(`${API}/ai-risk`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              heart_rate: vitalData.heart_rate,
              spo2: vitalData.spo2,
              temperature: vitalData.temperature,
            }),
          });
          setAiRisk(aiResponse.ok ? await aiResponse.json() : null);
        } catch {
          setAiRisk(null);
        }
      } else {
        setVitals(null);
        setAiRisk(null);
      }

      setRisk(riskData);
      if (Array.isArray(ecgData.data)) {
        setEcgHistory(ecgData.data.map((item, index) => ({
          sample: index + 1,
          value: item.ecg_value,
        })));
      }
      setError("");
    } catch (err) {
      setConnection("Backend disconnected");
      setError("Cannot reach the backend. Start the backend terminal and refresh.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, 2000);
    return () => clearInterval(timer);
  }, [fetchData]);

  const sourceLabel = vitals?.data_source === "esp32" ? "LIVE ESP32 DATA" : "WAITING FOR ESP32";

  return (
    <div className="dashboard">
      <header className="header">
        <div>
          <h1>AIoT Cardiac Monitoring</h1>
          <p>Real-Time Cardiac & Physiological Monitoring System</p>
        </div>
        <div className="status"><span className="status-dot" />{connection}</div>
      </header>

      <main className="content">
        {error && <div className="error-box">⚠️ {error}</div>}

        <section className="welcome-card">
          <div>
            <h2>Patient Monitoring Dashboard</h2>
            <p>Live readings received from ESP32 through Wi-Fi.</p>
            <span className={`source-pill ${vitals ? "live" : "waiting"}`}>{sourceLabel}</span>
          </div>
          <button onClick={fetchData}>Refresh Data</button>
        </section>

        <section className="cards">
          <div className="card">
            <div className="card-icon">❤️</div><h3>Heart Rate</h3>
            <div className="value">{loading ? "--" : (vitals?.heart_rate ?? "--")}<span>BPM</span></div>
            <p>From MAX30102 sensor</p>
          </div>
          <div className="card">
            <div className="card-icon">🫁</div><h3>SpO₂</h3>
            <div className="value">{loading ? "--" : (vitals?.spo2 ?? "--")}<span>%</span></div>
            <p>Prototype estimate from MAX30102</p>
          </div>
          <div className="card">
            <div className="card-icon">🌡️</div><h3>Temperature</h3>
            <div className="value">{loading ? "--" : (vitals?.temperature ?? "--")}<span>°C</span></div>
            <p>LM35 sensor reading</p>
          </div>
          <div className="card">
            <div className="card-icon">⚠️</div><h3>Threshold Status</h3>
            <div className={`risk-value ${risk?.risk_level === "Normal" ? "normal" : risk?.risk_level === "Attention" ? "attention" : ""}`}>
              {risk?.risk_level ?? "Waiting"}
            </div>
            <p>{risk?.risk_factors?.length ? risk.risk_factors.join(", ") : "No threshold alert reported"}</p>
          </div>
          <div className="card ai-card">
            <div className="card-icon">🤖</div><h3>ML Risk Prediction</h3>
            <div className={`risk-value ${aiRisk?.risk_level === "Normal" ? "normal" : aiRisk?.risk_level === "Attention" ? "attention" : ""}`}>
              {aiRisk?.risk_level ?? "Waiting"}
            </div>
            <p>{aiRisk?.model ?? "Random Forest model"}</p>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <div><h2>ECG Monitoring</h2><p>ECG samples received from AD8232 via ESP32</p></div>
            <span className="live-label">● {ecgHistory.length ? "DATA RECEIVED" : "WAITING FOR ECG"}</span>
          </div>
          <div className="ecg-chart">
            {ecgHistory.length ? (
              <ResponsiveContainer width="100%" height={340}>
                <LineChart data={ecgHistory}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="sample" />
                  <YAxis />
                  <Tooltip />
                  <Line type="monotone" dataKey="value" dot={false} strokeWidth={2} stroke="#16a34a" isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : <div className="empty-ecg">Connect the ESP32 to start receiving ECG samples.</div>}
          </div>
          <div className="ecg-status">ECG values are displayed as received; waveform quality depends on electrode contact.</div>
        </section>

        <section className="panel">
          <h2>System Architecture</h2>
          <div className="architecture">
            <div>🫀 Sensors</div><span>→</span><div>📡 ESP32</div><span>→</span>
            <div>⚙️ FastAPI</div><span>→</span><div>🗄️ SQLite</div><span>→</span><div>📊 Dashboard</div>
          </div>
        </section>
        <footer>
          <p>AIoT-Based Cardiac Monitoring and Early Risk Detection System</p>
          <small>Educational prototype only. Not a medical diagnostic device. SpO₂ estimate requires validation.</small>
        </footer>
      </main>
    </div>
  );
}
export default App;
