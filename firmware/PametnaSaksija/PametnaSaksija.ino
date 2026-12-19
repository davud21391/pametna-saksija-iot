#include <ArduinoJson.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <sys/time.h>

#include "BlinkPattern.h"
#include "FirebaseRoots.h"
#if __has_include("secrets.h")
#include "secrets.h"
#else
#include "secrets.example.h"
#endif

constexpr int LED_PIN = 25;
constexpr int BLINK_PIN = 33;
constexpr int LIGHT_PIN = 35;
constexpr int MOISTURE_PIN = 34;
constexpr int MOISTURE_POWER_PIN = 32;
constexpr int WATER_WARNING_PCT = 30;
constexpr uint32_t COMMAND_INTERVAL = 2000;
constexpr uint32_t READING_INTERVAL = 10000;
constexpr uint32_t HISTORY_INTERVAL = 60000;
constexpr int MIN_CALIBRATION_SPAN = 100;
constexpr int DARK_ENTER_PCT = 20;
constexpr int DARK_EXIT_PCT = 30;
constexpr bool CLOUD_ENABLED = WIFI_SSID[0] && DEVICE_EMAIL[0] && DEVICE_PASSWORD[0];
constexpr char FIREBASE_API_KEY[] = "AIzaSyAoBKUax6dOozHnz2WAvV51__bG5u49qrE";
constexpr char DEVICE_URL[] =
    "https://pametna-saksija-iot-default-rtdb.europe-west1.firebasedatabase.app/devices/pot-01";

Preferences preferences;
BlinkPattern blink;
String idToken;
String commandId;
String mode = "auto";
int darkAdc = -1;
int lightAdc = -1;
int rawLight = 0;
int rawMoisture = 0;
int dryAdc = -1;
int wetAdc = -1;
int moisturePct = 0;
bool moistureAvailable = false;
int lightPct = 0;
bool calibrated = false;
bool isDark = false;
bool ledOn = false;
bool reportedLed = false;
bool havePublished = false;
bool stateDirty = true;
uint32_t lastReading = 0;
uint32_t lastHistory = 0;
uint32_t lastCommandCheck = 0;
uint32_t lastAuthAttempt = 0;
uint32_t tokenCreatedAt = 0;
uint32_t tokenLifetime = 0;

int64_t currentEpochMs() {
  timeval now;
  gettimeofday(&now, nullptr);
  return int64_t(now.tv_sec) * 1000 + now.tv_usec / 1000;
}

String serialize(const JsonDocument &json) {
  String body;
  serializeJson(json, body);
  return body;
}

bool validMode(const String &value) {
  return value == "auto" || value == "off" || value == "on";
}

int request(const char *method, const String &url, const String &body, String &response) {
  WiFiClientSecure tls;
  tls.setCACert(FIREBASE_ROOT_CERTS);
  tls.setHandshakeTimeout(3);
  HTTPClient http;
  http.setConnectTimeout(2500);
  http.setTimeout(2500);
  if (!http.begin(tls, url)) return -1;

  if (body.length()) http.addHeader("Content-Type", "application/json");
  const int status = http.sendRequest(method, body);
  if (status >= 200 && status < 300) response = http.getString();
  http.end();
  return status;
}

bool authenticate() {
  const uint32_t now = millis();
  if (idToken.length() && now - tokenCreatedAt < tokenLifetime) return true;
  if (lastAuthAttempt != 0 && now - lastAuthAttempt < READING_INTERVAL) return false;
  lastAuthAttempt = now;

  JsonDocument body;
  body["email"] = DEVICE_EMAIL;
  body["password"] = DEVICE_PASSWORD;
  body["returnSecureToken"] = true;
  String response;
  const String url =
      String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") +
      FIREBASE_API_KEY;
  const int status = request("POST", url, serialize(body), response);
  JsonDocument result;
  if (status != 200 || deserializeJson(result, response)) {
    Serial.printf("Firebase login failed (%d)\n", status);
    return false;
  }

  const unsigned expires = String(result["expiresIn"] | "3600").toInt();
  idToken = result["idToken"] | "";
  tokenCreatedAt = millis();
  tokenLifetime = (expires > 120 ? expires - 60 : expires) * 1000UL;
  return idToken.length() > 0 && tokenLifetime > 0;
}

int databaseRequest(const char *method, const String &path, const String &body, String &response,
                    const String &query = "") {
  const int status = request(method, String(DEVICE_URL) + path + ".json?auth=" + idToken + query,
                             body, response);
  if (status == 401) idToken = "";
  if (status < 200 || status >= 300) {
    Serial.printf("Firebase %s %s failed (%d)\n", method, path.c_str(), status);
  }
  return status;
}

int readAdc(int pin) {
  analogRead(pin);
  uint32_t sum = 0;
  for (int sample = 0; sample < 16; ++sample) sum += analogRead(pin);
  return sum / 16;
}

void refreshMoisture() {
  static uint32_t lastSample = 0;
  if (millis() - lastSample < 1500) return;
  lastSample = millis();
  digitalWrite(MOISTURE_POWER_PIN, HIGH);
  delay(12);
  rawMoisture = readAdc(MOISTURE_PIN);
  digitalWrite(MOISTURE_POWER_PIN, LOW);
  // An air calibration can reach zero; at that endpoint an open probe reads as dry.
  const bool distinguishOpenProbe = dryAdc >= 100;
  moistureAvailable = dryAdc >= 0 && wetAdc - dryAdc >= MIN_CALIBRATION_SPAN &&
                      (!distinguishOpenProbe || rawMoisture >= 50);
  if (moistureAvailable) {
    moisturePct = constrain((rawMoisture - dryAdc) * 100 / (wetAdc - dryAdc), 0, 100);
  }
}

void refreshLight() {
  rawLight = readAdc(LIGHT_PIN);
  calibrated = darkAdc >= 0 && lightAdc >= 0 && abs(lightAdc - darkAdc) >= MIN_CALIBRATION_SPAN;
  if (!calibrated) return;

  lightPct = constrain((rawLight - darkAdc) * 100 / (lightAdc - darkAdc), 0, 100);
  if (lightPct <= DARK_ENTER_PCT) isDark = true;
  if (lightPct >= DARK_EXIT_PCT) isDark = false;
}

void applyLed() {
  const bool next = mode == "on" || (mode == "auto" && calibrated && isDark);
  stateDirty = stateDirty || next != ledOn;
  ledOn = next;
  digitalWrite(LED_PIN, ledOn ? HIGH : LOW);
}

void handleSerial() {
  static String line;
  while (Serial.available()) {
    const char ch = Serial.read();
    if (ch == '\r') continue;
    if (ch != '\n') {
      if (line.length() < 16) line += ch;
      continue;
    }

    if (line == "dark") {
      darkAdc = rawLight;
      preferences.putInt("dark", darkAdc);
      Serial.printf("Saved dark ADC: %d\n", darkAdc);
    } else if (line == "light") {
      lightAdc = rawLight;
      preferences.putInt("light", lightAdc);
      Serial.printf("Saved light ADC: %d\n", lightAdc);
    } else if (line == "dry" || line == "wet") {
      if (line == "wet" && rawMoisture < 100) {
        Serial.println("Moisture calibration: check the probe and GPIO34.");
      } else {
        if (line == "dry") dryAdc = rawMoisture;
        else wetAdc = rawMoisture;
        preferences.putInt(line.c_str(), rawMoisture);
        stateDirty = true;
        Serial.printf("Saved %s soil ADC: %d\n", line.c_str(), rawMoisture);
      }
    } else if (!CLOUD_ENABLED && validMode(line)) {
      mode = line;
    }
    line = "";
  }
}

void pollCommand() {
  String response;
  if (databaseRequest("GET", "/ledCommand", "", response) != 200) return;

  JsonDocument command;
  if (deserializeJson(command, response) || command.isNull()) return;
  const String nextId = command["id"] | "";
  const String nextMode = command["mode"] | "";
  const int64_t issuedAt = command["issuedAt"] | int64_t(0);
  const int64_t age = currentEpochMs() - issuedAt;
  if (nextId.length() != 36 || nextId == commandId || !validMode(nextMode) ||
      age < -3000 || age > 15000) return;

  mode = nextMode;
  commandId = nextId;
  applyLed();
  stateDirty = true;
  preferences.putString("command", commandId + mode);
}

void publish() {
  const uint32_t now = millis();
  const bool saveHistory = !havePublished || now - lastHistory >= HISTORY_INTERVAL;
  static String pendingEventPath;
  static int64_t pendingEventTime = 0;
  static bool pendingEventLed = false;
  static bool pendingEventAuto = false;
  if (havePublished && reportedLed != ledOn && !pendingEventPath.length()) {
    pendingEventTime = currentEpochMs() - 1000;
    pendingEventLed = ledOn;
    pendingEventAuto = mode == "auto";
    char key[45];
    snprintf(key, sizeof(key), "ledHistory/%013lld-%08lx",
             static_cast<long long>(pendingEventTime), static_cast<unsigned long>(esp_random()));
    pendingEventPath = key;
  }

  JsonDocument changes;
  JsonObject latest = changes["latest"].to<JsonObject>();
  latest["lightPct"] = lightPct;
  latest["isDark"] = isDark;
  if (moistureAvailable) {
    latest["moisturePct"] = moisturePct;
    latest["needsWater"] = moisturePct <= WATER_WARNING_PCT;
  }
  latest["ledOn"] = ledOn;
  latest["updatedAt"][".sv"] = "timestamp";
  if (saveHistory) {
    char key[40];
    snprintf(key, sizeof(key), "history/%013lld", static_cast<long long>(currentEpochMs()));
    changes[key].set(latest);
  }
  if (commandId.length()) {
    JsonObject state = changes["ledState"].to<JsonObject>();
    state["appliedCommandId"] = commandId;
    state["mode"] = mode;
    state["ledOn"] = ledOn;
  }
  if (pendingEventPath.length()) {
    JsonObject event = changes[pendingEventPath].to<JsonObject>();
    event["ledOn"] = pendingEventLed;
    event["source"] = pendingEventAuto ? "automatic" : "manual";
    // An event gets a fixed timestamp after the first attempt so an identical retry can be allowed.
    event["timestamp"] = pendingEventTime;
  }

  String response;
  if (databaseRequest("PATCH", "", serialize(changes), response) != 200) return;
  if (saveHistory) lastHistory = now;
  reportedLed = pendingEventPath.length() ? pendingEventLed : ledOn;
  pendingEventPath = "";
  havePublished = true;
  stateDirty = reportedLed != ledOn;
}

bool blinkDatabase(const char *method, const String &path, JsonDocument &data, const String &query) {
  String response;
  const bool read = strcmp(method, "GET") == 0;
  if (databaseRequest(method, path, read ? "" : serialize(data), response, query) != 200) return false;
  return !read || !deserializeJson(data, response);
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  blink.begin(BLINK_PIN, "blink-pot");
  digitalWrite(LED_PIN, LOW);
  analogReadResolution(12);
  digitalWrite(MOISTURE_POWER_PIN, LOW);
  pinMode(MOISTURE_POWER_PIN, OUTPUT);
  preferences.begin("smart-planter", false);
  darkAdc = preferences.getInt("dark", -1);
  lightAdc = preferences.getInt("light", -1);
  dryAdc = preferences.getInt("dry", -1);
  wetAdc = preferences.getInt("wet", -1);
  if (CLOUD_ENABLED) {
    const String saved = preferences.getString("command", "");
    if (saved.length() > 36 && validMode(saved.substring(36))) {
      commandId = saved.substring(0, 36);
      mode = saved.substring(36);
    }
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    configTime(0, 0, "time.google.com", "pool.ntp.org");
  } else {
    Serial.println("Local mode. Serial commands: dark, light, on, off, auto.");
  }
}

void loop() {
  const uint32_t now = millis();
  static uint32_t lastLog = 0;
  refreshLight();
  refreshMoisture();
  handleSerial();
  applyLed();
  if (now - lastLog >= 500) {
    lastLog = now;
    Serial.printf("LDR %d darkADC %d lightADC %d pct %d dark %d LED %d mode %s calibrated %d\n",
                  rawLight, darkAdc, lightAdc, calibrated ? lightPct : -1, isDark, ledOn,
                  mode.c_str(), calibrated);
    Serial.printf("Moisture ADC %d dry %d wet %d pct %d\n", rawMoisture, dryAdc, wetAdc,
                  moistureAvailable ? moisturePct : -1);
  }

  if (CLOUD_ENABLED && WiFi.status() == WL_CONNECTED &&
      currentEpochMs() > 1700000000000LL && now - lastCommandCheck >= COMMAND_INTERVAL) {
    lastCommandCheck = now;
    if (authenticate()) {
      if (calibrated) {
        pollCommand();
        if (stateDirty || !havePublished || now - lastReading >= READING_INTERVAL) {
          lastReading = now;
          publish();
        }
      }
      blink.poll(currentEpochMs(), blinkDatabase);
    }
  }
  delay(30);
}
