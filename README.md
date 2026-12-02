# AIoT-Based Cardiac Monitoring and Early Risk Detection System

An AIoT-based healthcare monitoring prototype that combines biomedical sensors, Internet of Things (IoT), and Machine Learning to monitor vital signs and identify potential cardiac risk indicators.

## Project Overview

The **AIoT-Based Cardiac Monitoring and Early Risk Detection System** is designed to monitor important physiological parameters such as heart rate, blood oxygen saturation (SpO₂), body temperature, and ECG signals.

The system collects sensor data using an ESP32 microcontroller and displays the readings through a web-based dashboard. A machine learning model is integrated to provide an experimental cardiac risk prediction based on the available input parameters.

## Objectives

- Monitor heart rate, SpO₂, body temperature, and ECG signals.
- Collect physiological data using biomedical sensors.
- Display readings through a real-time web dashboard.
- Store and retrieve monitoring data using SQLite.
- Apply machine learning for experimental cardiac risk prediction.
- Provide a simple interface for viewing physiological parameters and risk indicators.

## Technologies Used

| Category | Technologies |
|---|---|
| Microcontroller | ESP32 |
| Biomedical Sensors | AD8232 ECG, MAX30102, LM35 |
| Frontend | React.js, HTML, CSS, JavaScript |
| Backend | Python, FastAPI |
| Database | SQLite |
| Machine Learning | Python, Scikit-learn |
| Development Tools | VS Code, Arduino IDE, Git, GitHub |

## Hardware Components

- **ESP32:** Microcontroller for sensor data acquisition and communication.
- **AD8232 ECG Sensor:** Used to acquire ECG signals.
- **MAX30102:** Used to measure heart rate and SpO₂.
- **LM35:** Used to measure temperature.

## System Architecture

1. **Data Acquisition:** Biomedical sensors collect physiological signals and measurements.
2. **Microcontroller Processing:** ESP32 reads the sensor outputs.
3. **Backend Processing:** FastAPI handles data processing and API communication.
4. **Database Storage:** SQLite stores monitoring records.
5. **Machine Learning:** The trained model generates experimental risk predictions.
6. **Dashboard:** React displays vital signs, ECG waveform, and risk status.

## Features

- Real-time heart rate monitoring (BPM)
- Real-time SpO₂ monitoring
- Body temperature monitoring
- Live ECG waveform visualization
- **Live Hardware Mode** using connected ESP32 and biomedical sensors
- **Demo Mode** using simulated physiological readings
- Seamless switching between Live Hardware Mode and Demo Mode
- Normal and Attention status indicators
- Machine learning-based experimental cardiac risk prediction
- Web-based dashboard for monitoring physiological parameters
- Backend API and database integration

## Operating Modes

### 1. Live Hardware Mode

When the ESP32 and biomedical sensors are connected, the system receives live physiological measurements.

- AD8232 ECG sensor for ECG signal acquisition
- MAX30102 sensor for heart rate and SpO₂ monitoring
- LM35 sensor for temperature measurement
- Real-time data display through the web dashboard

### 2. Demo Mode

Demo Mode allows the application to operate without physical hardware connections.

- Displays simulated physiological readings.
- Demonstrates ECG waveform visualization.
- Shows vital sign status and AI risk prediction.
- Useful for software testing, presentations, and demonstrations.

Both operating modes are implemented and functional.

## Project Status

**Completed Functional Prototype**

The software application, dashboard, demo mode, and live hardware monitoring mode are implemented and working. Live monitoring requires the connected and functioning ESP32 and sensors.

## Project Structure

```text
AIoT-Cardiac-Monitoring/
│
├── backend/
│   ├── database.py
│   └── main.py
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── App.css
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
│
├── hardware/
│   └── ESP32_Cardiac_Monitor.ino
│
├── ml/
│   ├── cardiac_risk_model.pkl
│   ├── dataset.csv
│   ├── predict.py
│   └── train_model.py
│
├── .gitignore
└── README.md
```

## Installation and Execution

### 1. Clone the Repository

```bash
git clone https://github.com/vinovarshini37-cpu/AIoT-Cardiac-Monitoring.git
cd AIoT-Cardiac-Monitoring
```

### 2. Start the Backend

Open a terminal in the project directory.

```bash
cd backend
pip install fastapi uvicorn
```

Install any additional Python dependencies required by the project.

Start the backend:

```bash
uvicorn main:app --reload --port 8002
```

Backend API:

```text
http://127.0.0.1:8002
```

### 3. Start the Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL displayed in the terminal to access the dashboard.

## Expected Output

The dashboard is designed to display:

- Heart Rate (BPM)
- SpO₂ (%)
- Body Temperature (°C)
- ECG waveform
- Cardiac risk status
- Machine learning prediction

## Future Enhancements

- Complete live ESP32 hardware integration.
- Improve ECG signal processing and analysis.
- Enhance machine learning model performance.
- Develop a mobile application.
- Add secure remote monitoring and data access.
- Evaluate the prototype using validated clinical datasets.

## Disclaimer

This project is an academic and experimental biomedical engineering prototype. Its risk predictions and sensor readings are not clinically validated and must not be used for medical diagnosis, treatment, or emergency decisions.

## Author

**Vinovarshini M**  
B.E. Biomedical Engineering  
GitHub: [vinovarshini37-cpu](https://github.com/vinovarshini37-cpu)