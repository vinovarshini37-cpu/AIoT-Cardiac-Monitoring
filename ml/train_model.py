import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report
import joblib

print("Starting AI/ML training...")

# Load dataset
data = pd.read_csv("ml/dataset.csv")

print("Dataset loaded successfully.")
print("Number of samples:", len(data))

# Input features
X = data[["heart_rate", "spo2", "temperature"]]

# Target
y = data["risk"]

# Split dataset
X_train, X_test, y_train, y_test = train_test_split(
    X,
    y,
    test_size=0.25,
    random_state=42,
    stratify=y
)

print("Training Random Forest model...")

# Create model
model = RandomForestClassifier(
    n_estimators=100,
    random_state=42
)

# Train
model.fit(X_train, y_train)

# Test
predictions = model.predict(X_test)

# Calculate accuracy
accuracy = accuracy_score(y_test, predictions)

print()
print("--------------------------------")
print("AIoT Cardiac Risk Model")
print("--------------------------------")
print(f"Accuracy: {accuracy * 100:.2f}%")
print()
print("Classification Report:")
print(classification_report(y_test, predictions))

# Save model
joblib.dump(model, "ml/cardiac_risk_model.pkl")

print("--------------------------------")
print("Model saved successfully!")
print("File: ml/cardiac_risk_model.pkl")
print("--------------------------------")