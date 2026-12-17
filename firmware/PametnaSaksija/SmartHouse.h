#pragma once

#include <Adafruit_SSD1306.h>
#include <Wire.h>

namespace smartHouse {
constexpr int SELECT_PIN = 23;
constexpr int LIGHT_PIN = 26;
constexpr int RELAY_PIN = 27;  // HIGH drives the external transistor; LOW releases the relay.
constexpr int SDA_PIN = 21;
constexpr int SCL_PIN = 22;
constexpr uint32_t POLL_MS = 1500;
constexpr int64_t COMMAND_MAX_AGE_MS = 20000;
constexpr char API_KEY[] = "AIzaSyA4q5zEOGLuEr_f1jHtziyt00LGEYWmmzk";
constexpr char BASE_URL[] =
    "https://pametna-kuca-iot-default-rtdb.europe-west1.firebasedatabase.app/home";
constexpr char IDS[][6] = {"light", "air", "tv"};
constexpr char PUSH_ALPHABET[] = "-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz";
constexpr char INITIAL_REPORT_ID[] = "____________________";

Adafruit_SSD1306 screen(128, 64, &Wire, -1);
bool displayReady = false;
bool initialized = false;
String token;
uint32_t authenticatedAt = 0;
uint32_t tokenValidity = 0;
uint32_t lastAuthTry = 0;

bool selected() {
  pinMode(SELECT_PIN, INPUT_PULLUP);
  delay(10);
  return digitalRead(SELECT_PIN) == LOW;
}

void setup() {
  digitalWrite(LIGHT_PIN, LOW);
  digitalWrite(RELAY_PIN, LOW);
  pinMode(LIGHT_PIN, OUTPUT);
  pinMode(RELAY_PIN, OUTPUT);

  Wire.begin(SDA_PIN, SCL_PIN);
  for (uint8_t address : {0x3c, 0x3d}) {
    Wire.beginTransmission(address);
    if (Wire.endTransmission() != 0) continue;
    displayReady = screen.begin(SSD1306_SWITCHCAPVCC, address, false, false);
    if (displayReady) screen.ssd1306_command(SSD1306_DISPLAYOFF);
    break;
  }
  Serial.printf("House mode; OLED %s\n", displayReady ? "ready" : "unavailable");
  if (!WIFI_SSID[0]) return;
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  configTime(0, 0, "time.google.com", "pool.ntp.org");
}

bool authenticate() {
  const uint32_t now = millis();
  if (token.length() && now - authenticatedAt < tokenValidity) return true;
  if (lastAuthTry && now - lastAuthTry < 10000) return false;
  lastAuthTry = now;

  JsonDocument credentials;
  credentials["email"] = HOUSE_EMAIL;
  credentials["password"] = HOUSE_PASSWORD;
  credentials["returnSecureToken"] = true;
  String response;
  const int status = request("POST",
      String("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=") + API_KEY,
      serialize(credentials), response);
  JsonDocument result;
  if (status != 200 || deserializeJson(result, response)) {
    Serial.printf("House Firebase login failed (%d)\n", status);
    return false;
  }
  token = result["idToken"] | "";
  const int expiry = String(result["expiresIn"] | "3600").toInt();
  tokenValidity = (expiry > 120 ? expiry - 60 : expiry) * 1000UL;
  authenticatedAt = millis();
  return token.length() && tokenValidity;
}

bool database(const char *method, const char *path, JsonDocument &data) {
  String response;
  const String url = String(BASE_URL) + path + ".json?auth=" + token;
  const bool read = strcmp(method, "GET") == 0;
  const int status = request(method, url, read ? "" : serialize(data), response);
  if (status == 401) token = "";
  if (status != 200) {
    Serial.printf("House Firebase %s %s failed (%d)\n", method, path, status);
    return false;
  }
  return !read || !deserializeJson(data, response);
}

bool powerOutput(const String &id, bool on) {
  if (id == "light") {
    digitalWrite(LIGHT_PIN, on ? HIGH : LOW);
  } else if (id == "air") {
    if (on && !HOUSE_MOTOR_ENABLED) return false;
    digitalWrite(RELAY_PIN, on ? HIGH : LOW);
  } else {
    if (!displayReady) return !on;
    if (on) {
      screen.clearDisplay();
      screen.setTextColor(SSD1306_WHITE);
      screen.setTextSize(2);
      screen.setCursor(0, 16);
      screen.print("TV radi");
      screen.display();
    }
    screen.ssd1306_command(on ? SSD1306_DISPLAYON : SSD1306_DISPLAYOFF);
  }
  return true;
}

bool freshOnCommand(const String &id) {
  if (id.length() != 20) return false;
  // Firebase push IDs encode their creation timestamp in the first eight characters.
  int64_t timestamp = 0;
  for (int index = 0; index < 8; ++index) {
    const char *symbol = strchr(PUSH_ALPHABET, id[index]);
    if (!symbol) return false;
    timestamp = timestamp * 64 + (symbol - PUSH_ALPHABET);
  }
  const int64_t age = currentEpochMs() - timestamp;
  return age >= -5000 && age <= COMMAND_MAX_AGE_MS;
}

void reconcile() {
  JsonDocument commands;
  JsonDocument reported;
  if (!database("GET", "/commands", commands) || !database("GET", "/reported", reported)) return;

  JsonDocument updates;
  if (!initialized) {
    for (const char *id : IDS) {
      const String path = String("reported/") + id;
      auto state = updates[path].to<JsonObject>();
      state["id"] = reported[id]["id"] | INITIAL_REPORT_ID;
      state["on"] = false;
    }
    if (!database("PATCH", "", updates)) return;
    initialized = true;
    updates.clear();
  }

  for (const char *id : IDS) {
    JsonVariantConst command = commands[id];
    const String nextId = command["id"] | "";
    const String previousId = reported[id]["id"] | INITIAL_REPORT_ID;
    const bool on = command["on"] | false;
    const bool newCommand = nextId.length() == 20 && nextId != previousId &&
                            command["on"].is<bool>() && (!on || freshOnCommand(nextId));
    const String path = String("reported/") + id;
    if (newCommand && powerOutput(id, on)) {
      updates[path].set(command);
      const String eventPath = String("history/") + nextId;
      auto event = updates[eventPath].to<JsonObject>();
      event["id"] = id;
      event["on"] = on;
      event["at"][".sv"] = "timestamp";
    }
  }
  if (updates.size()) database("PATCH", "", updates);
}

void loop() {
  static uint32_t lastPoll = 0;
  if (WiFi.status() != WL_CONNECTED || !HOUSE_EMAIL[0] || !HOUSE_PASSWORD[0] ||
      currentEpochMs() < 1700000000000LL) {
    delay(50);
    return;
  }
  const uint32_t now = millis();
  if (now - lastPoll < POLL_MS) {
    delay(30);
    return;
  }
  lastPoll = now;
  if (authenticate()) reconcile();
}
}  // namespace smartHouse
