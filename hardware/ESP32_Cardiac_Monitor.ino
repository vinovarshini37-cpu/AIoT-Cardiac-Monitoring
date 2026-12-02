/*
  AIoT Cardiac Monitoring - ESP32 firmware
  Sensors: AD8232 ECG, MAX30102 pulse sensor, LM35 temperature
  API: FastAPI running on the laptop at http://LAPTOP_IP:8001

  IMPORTANT:
  - Replace WIFI_SSID, WIFI_PASSWORD and SERVER_IP before uploading.
  - MAX30102 SpO2 is a rough educational estimate, not a medical measurement.
  - Use a proper USB data cable.
*/

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include "MAX30105.h"
#include "heartRate.h"

const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SERVER_IP = "192.168.1.100";  // Replace with laptop IPv4 address
const int SERVER_PORT = 8001;

const int ECG_PIN = 34;
const int LO_PLUS_PIN = 25;
const int LO_MINUS_PIN = 26;
const int LM35_PIN = 35;
const int SDA_PIN = 21;
const int SCL_PIN = 22;

const unsigned long VITAL_SEND_INTERVAL_MS = 2000;
const unsigned long ECG_SAMPLE_INTERVAL_US = 4000; // 250 samples/second
const int ECG_BATCH_SIZE = 50;

MAX30105 particleSensor;
bool max30102Ready = false;

float heartRate = 0;
float spo2Estimate = 0;
float temperatureC = 0;

float redSamples[100];
float irSamples[100];
int ppgIndex = 0;
int ppgCount = 0;
float beatRates[4] = {0, 0, 0, 0};
int beatIndex = 0;
long lastBeat = 0;

float ecgBatch[ECG_BATCH_SIZE];
int ecgCount = 0;
unsigned long lastEcgSampleUs = 0;
unsigned long lastVitalSendMs = 0;
unsigned long lastPpgReadMs = 0;

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  Serial.print("Connecting to Wi-Fi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) {
    delay(500);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWi-Fi connected.");
    Serial.print("ESP32 IP: ");
    Serial.println(WiFi.localIP());
    Serial.print("Backend: http://");
    Serial.print(SERVER_IP);
    Serial.print(":");
    Serial.println(SERVER_PORT);
  } else {
    Serial.println("\nWi-Fi connection failed. Will retry.");
  }
}

float readLM35Celsius() {
  uint32_t totalMilliVolts = 0;
  for (int i = 0; i < 10; i++) {
    totalMilliVolts += analogReadMilliVolts(LM35_PIN);
    delay(2);
  }
  float averageMilliVolts = totalMilliVolts / 10.0;
  // LM35 output is 10 mV per degree Celsius.
  return averageMilliVolts / 10.0;
}

void updatePulseSensor() {
  if (!max30102Ready) return;

  particleSensor.check();
  while (particleSensor.available()) {
    long irValue = particleSensor.getIR();
    long redValue = particleSensor.getRed();

    if (irValue > 20000) {
      if (checkForBeat(irValue)) {
        long now = millis();
        long delta = now - lastBeat;
        lastBeat = now;

        if (delta > 300 && delta < 2000) {
          float bpm = 60000.0 / delta;
          if (bpm >= 40 && bpm <= 180) {
            beatRates[beatIndex] = bpm;
            beatIndex = (beatIndex + 1) % 4;
            float sum = 0;
            int n = 0;
            for (int i = 0; i < 4; i++) {
              if (beatRates[i] > 0) { sum += beatRates[i]; n++; }
            }
            if (n > 0) heartRate = sum / n;
          }
        }
      }

      redSamples[ppgIndex] = (float)redValue;
      irSamples[ppgIndex] = (float)irValue;
      ppgIndex = (ppgIndex + 1) % 100;
      if (ppgCount < 100) ppgCount++;

      if (ppgCount >= 80) {
        float redMin = 1e9, redMax = 0, irMin = 1e9, irMax = 0;
        float redMean = 0, irMean = 0;
        for (int i = 0; i < ppgCount; i++) {
          redMean += redSamples[i];
          irMean += irSamples[i];
          if (redSamples[i] < redMin) redMin = redSamples[i];
          if (redSamples[i] > redMax) redMax = redSamples[i];
          if (irSamples[i] < irMin) irMin = irSamples[i];
          if (irSamples[i] > irMax) irMax = irSamples[i];
        }
        redMean /= ppgCount;
        irMean /= ppgCount;

        if (redMean > 0 && irMean > 0 && (irMax - irMin) > 100) {
          float redACDC = (redMax - redMin) / redMean;
          float irACDC = (irMax - irMin) / irMean;
          float ratio = redACDC / (irACDC + 0.0001);
          float estimate = 110.0 - 25.0 * ratio;
          if (estimate >= 70 && estimate <= 100) spo2Estimate = estimate;
        }
      }
    } else {
      // No finger detected: clear displayed pulse values.
      heartRate = 0;
      spo2Estimate = 0;
      ppgCount = 0;
      for (int i = 0; i < 4; i++) beatRates[i] = 0;
    }

    particleSensor.nextSample();
  }
}

void postJson(const String& path, const String& payload) {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
    if (WiFi.status() != WL_CONNECTED) return;
  }

  HTTPClient http;
  String url = String("http://") + SERVER_IP + ":" + String(SERVER_PORT) + path;
  http.setTimeout(1500);
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(payload);

  Serial.print("POST ");
  Serial.print(path);
  Serial.print(" -> HTTP ");
  Serial.println(code);

  if (code > 0) http.getString();
  http.end();
}

void sendVitals() {
  temperatureC = readLM35Celsius();

  char payload[180];
  snprintf(payload, sizeof(payload),
    "{\"heart_rate\":%.1f,\"spo2\":%.1f,\"temperature\":%.2f,\"source\":\"esp32\"}",
    heartRate, spo2Estimate, temperatureC);

  postJson("/vitals", String(payload));

  Serial.print("HR: "); Serial.print(heartRate, 1);
  Serial.print(" BPM | SpO2 estimate: "); Serial.print(spo2Estimate, 1);
  Serial.print(" % | LM35: "); Serial.print(temperatureC, 2);
  Serial.println(" C");
}

void sendEcgBatch() {
  if (ecgCount == 0) return;

  String payload = "{\"values\":[";
  for (int i = 0; i < ecgCount; i++) {
    if (i > 0) payload += ",";
    payload += String(ecgBatch[i], 3);
  }
  payload += "]}";

  postJson("/ecg/batch", payload);
  ecgCount = 0;
}

void setup() {
  Serial.begin(115200);
  delay(500);

  pinMode(LO_PLUS_PIN, INPUT);
  pinMode(LO_MINUS_PIN, INPUT);
  analogReadResolution(12);
  analogSetPinAttenuation(LM35_PIN, ADC_11db);
  analogSetPinAttenuation(ECG_PIN, ADC_11db);

  Wire.begin(SDA_PIN, SCL_PIN);
  if (particleSensor.begin(Wire, I2C_SPEED_FAST)) {
    max30102Ready = true;
    particleSensor.setup(60, 4, 2, 100, 411, 4096);
    particleSensor.setPulseAmplitudeRed(0x2A);
    particleSensor.setPulseAmplitudeIR(0x2A);
    particleSensor.setPulseAmplitudeGreen(0);
    Serial.println("MAX30102 detected.");
  } else {
    Serial.println("ERROR: MAX30102 not detected. Check 3V3, GND, SDA 21, SCL 22.");
  }

  connectWiFi();
  lastEcgSampleUs = micros();
  lastVitalSendMs = millis();

  Serial.println("Cardiac monitoring firmware started.");
  Serial.println("Keep a finger steady on the MAX30102 sensor.");
}

void loop() {
  updatePulseSensor();

  unsigned long nowUs = micros();
  if ((unsigned long)(nowUs - lastEcgSampleUs) >= ECG_SAMPLE_INTERVAL_US) {
    lastEcgSampleUs += ECG_SAMPLE_INTERVAL_US;

    bool leadsOff = digitalRead(LO_PLUS_PIN) || digitalRead(LO_MINUS_PIN);
    float sample = leadsOff ? 0.0 : (float)analogRead(ECG_PIN);

    ecgBatch[ecgCount++] = sample;
    if (ecgCount >= ECG_BATCH_SIZE) sendEcgBatch();
  }

  if (millis() - lastVitalSendMs >= VITAL_SEND_INTERVAL_MS) {
    lastVitalSendMs = millis();
    sendVitals();
  }

  if (WiFi.status() != WL_CONNECTED) connectWiFi();
}
