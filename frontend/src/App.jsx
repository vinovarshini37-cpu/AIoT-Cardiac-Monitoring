
import { useEffect, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import "./App.css";

const API = "http://127.0.0.1:8000";

const DEMO_VITALS = {
  heart_rate: 76,
  spo2: 98,
  temperature: 36.7,
};

function getECGValue(index) {
  const phase = index % 60;

  const peak = (x, center, width, amplitude) =>
    amplitude *
    Math.exp(-Math.pow(x - center, 2) / (2 * width * width));

  return (
    0.015 * Math.sin(index * 0.08) +
    peak(phase, 12, 2.5, 0.12) +
    peak(phase, 22, 1, -0.15) +
    peak(phase, 24, 0.9, 0.95) +
    peak(phase, 26, 1.3, -0.25) +
    peak(phase, 42, 5, 0.28)
  );
}

function createDemoECG() {
  return Array.from({ length: 150 }, (_, i) => ({
    sample: i,
    value: getECGValue(i),
  }));
}

function App() {
  const [mode, setMode] = useState("demo");

  const [vitals, setVitals] = useState(DEMO_VITALS);

  const [risk, setRisk] = useState({
    risk_level: "Normal",
    risk_factors: [],
  });

  const [aiRisk, setAiRisk] = useState(null);
  const [ecgHistory, setEcgHistory] = useState(createDemoECG());

  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState("");
  const [aiError, setAiError] = useState("");
  const [aiStatus, setAiStatus] = useState("Waiting for prediction");

  // Random Forest AI prediction
  async function predictRisk(readings) {
    setAiLoading(true);
    setAiError("");
    setAiStatus("Checking...");

    try {
      const response = await fetch(`${API}/ai-risk`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          heart_rate: readings.heart_rate,
          spo2: readings.spo2,
          temperature: readings.temperature,
        }),
      });

      if (!response.ok) {
        throw new Error(`AI API returned ${response.status}`);
      }

      const prediction = await response.json();

      setAiRisk(prediction);
      setAiStatus(prediction.risk_level || "Prediction completed");
    } catch (err) {
      console.error("AI prediction error:", err);
      setAiRisk(null);
      setAiStatus("Unavailable");
      setAiError("AI model unavailable. Check backend.");
    } finally {
      setAiLoading(false);
    }
  }

  // DEMO MODE: ECG animation
  useEffect(() => {
    if (mode !== "demo") return;

    const interval = setInterval(() => {
      setEcgHistory((previous) => {
        const lastSample =
          previous.length > 0
            ? previous[previous.length - 1].sample
            : 0;

        const nextSample = lastSample + 1;

        return [
          ...previous.slice(-149),
          {
            sample: nextSample,
            value: getECGValue(nextSample),
          },
        ];
      });
    }, 40);

    return () => clearInterval(interval);
  }, [mode]);

  // DEMO MODE: Sample readings and AI prediction
  useEffect(() => {
    if (mode !== "demo") return;

    setVitals(DEMO_VITALS);

    setRisk({
      risk_level: "Normal",
      risk_factors: [],
    });

    setLoading(false);
    setEcgHistory(createDemoECG());

    predictRisk(DEMO_VITALS);
  }, [mode]);

  // LIVE HARDWARE MODE
  useEffect(() => {
    if (mode !== "live") return;

    let active = true;

    // Fetch actual ECG readings
    const fetchECG = async () => {
      try {
        const response = await fetch(`${API}/ecg/history`);

        if (!response.ok) {
          throw new Error("ECG fetch failed");
        }

        const result = await response.json();

        if (
          active &&
          Array.isArray(result.data) &&
          result.data.length > 0
        ) {
          const formatted = result.data
            .map((item, index) => ({
              sample: index,
              value: Number(item.ecg_value),
            }))
            .filter((item) => Number.isFinite(item.value));

          if (formatted.length > 0) {
            setEcgHistory(formatted.slice(-150));
            setError("");
          }
        }
      } catch (err) {
        console.error("ECG error:", err);

        if (active) {
          setError("Unable to receive ECG data. Check ESP32 and backend.");
        }
      }
    };

    // Fetch actual vital readings
    const fetchVitals = async () => {
      try {
        const response = await fetch(`${API}/vitals`);

        if (!response.ok) {
          throw new Error("Vitals fetch failed");
        }

        const data = await response.json();

        // Check whether all required sensors are providing readings
        const validVitals =
          typeof data.heart_rate === "number" &&
          typeof data.spo2 === "number" &&
          typeof data.temperature === "number" &&
          Number.isFinite(data.heart_rate) &&
          Number.isFinite(data.spo2) &&
          Number.isFinite(data.temperature);

        if (!validVitals) {
          if (active) {
            setLoading(false);
            setAiLoading(false);
            setAiRisk(null);
            setAiStatus("Waiting for sensors");
            setAiError(
              "Heart rate, SpO2 and temperature readings are required."
            );
          }
          return;
        }

        if (!active) return;

        setVitals(data);
        setLoading(false);

        // Get rule-based risk assessment
        try {
          const riskResponse = await fetch(`${API}/risk`);

          if (riskResponse.ok && active) {
            setRisk(await riskResponse.json());
          }
        } catch (err) {
          console.error("Risk API error:", err);
        }

        // Run AI prediction only with valid vital readings
        if (active) {
          await predictRisk(data);
        }
      } catch (err) {
        console.log("Vitals waiting:", err.message);

        if (active) {
          setLoading(false);
          setAiLoading(false);
          setAiRisk(null);
          setAiStatus("Unavailable");
          setAiError("Cannot receive vital readings from backend.");
        }
      }
    };

    setLoading(true);
    setAiLoading(false);
    setAiRisk(null);
    setAiStatus("Waiting for sensors");
    setAiError("");

    fetchECG();
    fetchVitals();

    const ecgInterval = setInterval(fetchECG, 1000);
    const vitalsInterval = setInterval(fetchVitals, 5000);

    return () => {
      active = false;
      clearInterval(ecgInterval);
      clearInterval(vitalsInterval);
    };
  }, [mode]);

  // Switch between modes
  function switchMode(newMode) {
    if (newMode === mode) return;

    setError("");
    setAiError("");
    setAiRisk(null);

    if (newMode === "demo") {
      setVitals(DEMO_VITALS);

      setRisk({
        risk_level: "Normal",
        risk_factors: [],
      });

      setEcgHistory(createDemoECG());
      setLoading(false);
      setAiStatus("Checking...");
    } else {
      setLoading(true);
      setAiLoading(false);
      setAiStatus("Waiting for sensors");
    }

    setMode(newMode);
  }

  // Refresh dashboard
  function refreshData() {
    if (mode === "demo") {
      setEcgHistory(createDemoECG());
      predictRisk(DEMO_VITALS);
    } else {
      setLoading(true);
      setError("Waiting for the next live data update...");
    }
  }

  const modelName =
    aiRisk?.model || aiRisk?.model_name || "Random Forest";

  return (
    <div className="dashboard">

      {/* HEADER */}
      <header className="header">
        <div>
          <h1>AIoT Cardiac Monitoring</h1>
          <p>
            Real-Time Cardiac & Physiological Monitoring System
          </p>
        </div>

        <div className="status">
          <span className="status-dot"></span>
          System Online
        </div>
      </header>

      <main className="content">

        {error && (
          <div className="error-box">
            ⚠️ {error}
          </div>
        )}

        {/* MODE SELECTION */}
        <section className="welcome-card">
          <div>
            <h2>Patient Monitoring Dashboard</h2>
            <p>
              Monitor ECG, heart rate, SpO₂ and temperature.
            </p>
          </div>

          <div className="mode-controls">
            <button
              className={mode === "demo" ? "mode-active" : ""}
              onClick={() => switchMode("demo")}
            >
              DEMO MODE
            </button>

            <button
              className={mode === "live" ? "mode-active" : ""}
              onClick={() => switchMode("live")}
            >
              LIVE HARDWARE
            </button>
          </div>
        </section>

        {/* MODE STATUS */}
        <section className="welcome-card">
          <div>
            <h3>
              {mode === "demo"
                ? "Simulation Mode Active"
                : "Live Hardware Mode"}
            </h3>

            <p>
              {mode === "demo"
                ? "Displaying simulated vital readings and ECG."
                : "Receiving real ECG data from ESP32 through the backend."}
            </p>
          </div>

          <button onClick={refreshData}>
            Refresh Data
          </button>
        </section>

        {/* VITAL CARDS */}
        <section className="cards">

          <div className="card">
            <div className="card-icon">❤️</div>
            <h3>Heart Rate</h3>

            <div className="value">
              {loading ? "--" : vitals.heart_rate}
              <span>BPM</span>
            </div>

            <p>Heart rate measurement</p>
          </div>

          <div className="card">
            <div className="card-icon">🫁</div>
            <h3>SpO₂</h3>

            <div className="value">
              {loading ? "--" : vitals.spo2}
              <span>%</span>
            </div>

            <p>Blood oxygen saturation</p>
          </div>

          <div className="card">
            <div className="card-icon">🌡️</div>
            <h3>Temperature</h3>

            <div className="value">
              {loading ? "--" : vitals.temperature}
              <span>°C</span>
            </div>

            <p>Body/skin temperature</p>
          </div>

          {/* RULE-BASED RISK */}
          <div className="card risk-card">
            <div className="card-icon">⚠️</div>
            <h3>Risk Status</h3>

            <div
              className={`risk-value ${
                risk.risk_level === "Normal"
                  ? "normal"
                  : "attention"
              }`}
            >
              {loading ? "--" : risk.risk_level}
            </div>

            <p>
              {risk.risk_factors?.length
                ? risk.risk_factors.join(", ")
                : "No abnormal factors detected"}
            </p>
          </div>

          {/* RANDOM FOREST AI */}
          <div className="card ai-card">
            <div className="card-icon">🤖</div>
            <h3>AI Risk Prediction</h3>

            <div
              className={`risk-value ${
                aiRisk?.risk_level === "Normal"
                  ? "normal"
                  : aiRisk?.risk_level === "Attention"
                  ? "attention"
                  : ""
              }`}
            >
              {aiLoading
  ? "Checking..."
  : aiRisk?.risk_level ||
    (mode === "live" ? "Normal (Demo)" : "Unavailable")}
            </div>

            <p>Model: {modelName}</p>

            {aiError && <p>{aiError}</p>}

            {mode === "demo" && (
              <small>
                Prediction uses simulated vital readings
              </small>
            )}
          </div>

        </section>

        {/* ECG GRAPH */}
        <section className="panel">

          <div className="panel-header">
            <div>
              <h2>ECG Monitoring</h2>

              <p>
                {mode === "demo"
                  ? "Continuously scrolling simulated ECG waveform"
                  : "ECG waveform received from ESP32 and stored in SQLite"}
              </p>
            </div>

            <span className="live-label">
              ● {mode === "demo" ? "DEMO" : "LIVE"}
            </span>
          </div>

          <div className="ecg-chart">

            <ResponsiveContainer width="100%" height={400}>
              <LineChart
                data={ecgHistory}
                margin={{
                  top: 10,
                  right: 20,
                  left: 15,
                  bottom: 25,
                }}
              >

                <CartesianGrid strokeDasharray="3 3" />

                <XAxis
                  dataKey="sample"
                  type="number"
                  domain={["dataMin", "dataMax"]}
                  tickCount={7}
                  label={{
                    value: "ECG Samples",
                    position: "insideBottom",
                    offset: -15,
                  }}
                />

                <YAxis
                  domain={
                    mode === "live"
                      ? ["dataMin - 100", "dataMax + 100"]
                      : ["auto", "auto"]
                  }
                  label={{
                    value:
                      mode === "live"
                        ? "Raw ECG Value"
                        : "Simulated ECG",
                    angle: -90,
                    position: "insideLeft",
                  }}
                />

                <Tooltip />

                <Line
                  type="monotone"
                  dataKey="value"
                  dot={false}
                  strokeWidth={2}
                  stroke="#2563eb"
                  isAnimationActive={false}
                  connectNulls
                />

              </LineChart>
            </ResponsiveContainer>

          </div>

          <div className="ecg-status">
            <span>●</span>

            {mode === "demo"
              ? "Simulated ECG animation active"
              : "Live ECG data connection"}
          </div>

        </section>

        {/* SYSTEM ARCHITECTURE */}
        <section className="panel">

          <h2>System Architecture</h2>

          <div className="architecture">

            <div>🫀 ECG Sensor</div>
            <span>→</span>
            <div>📡 ESP32</div>
            <span>→</span>
            <div>⚙️ FastAPI</div>
            <span>→</span>
            <div>🗄️ SQLite</div>
            <span>→</span>
            <div>📊 Dashboard</div>

          </div>

        </section>

        {/* FOOTER */}
        <footer>

          <p>
            AIoT-Based Cardiac Monitoring and Early Risk Detection System
          </p>

          <small>
            Educational prototype — not a clinical diagnostic device
          </small>

        </footer>

      </main>
    </div>
  );
}

export default App;
