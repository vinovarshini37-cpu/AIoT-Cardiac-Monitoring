import joblib
import pandas as pd

# Load trained model
model = joblib.load("ml/cardiac_risk_model.pkl")

# Example patient data
patient_data = pd.DataFrame([
    {
        "heart_rate": 76,
        "spo2": 98,
        "temperature": 36.7
    }
])

# Make prediction
prediction = model.predict(patient_data)[0]

# Convert prediction to readable result
if prediction == 0:
    result = "Normal"
else:
    result = "Attention"

print("--------------------------------")
print("AIoT Cardiac Risk Prediction")
print("--------------------------------")
print(f"Heart Rate   : {patient_data.iloc[0]['heart_rate']} BPM")
print(f"SpO2         : {patient_data.iloc[0]['spo2']}%")
print(f"Temperature  : {patient_data.iloc[0]['temperature']} °C")
print(f"Risk Level   : {result}")
print("--------------------------------")