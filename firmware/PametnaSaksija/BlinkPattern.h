#pragma once

#include <Arduino.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <atomic>
#include <sys/time.h>

class BlinkPattern {
 public:
  void begin(int pin, const char *storageName) {
    pin_ = pin;
    digitalWrite(pin_, LOW);
    pinMode(pin_, OUTPUT);
    if (!preferences_.begin(storageName, false)) return;
    lastId_ = preferences_.getString("lastId", "");
    if (xTaskCreate(run, "blink", 2048, this, 1, &worker_) != pdPASS) {
      Serial.println("Blink: could not start task");
    }
  }

  bool active() const { return running_ && !finished_.load(std::memory_order_acquire); }

  template <typename Database>
  void poll(int64_t epochMs, Database database) {
    const uint32_t now = millis();
    if (!worker_ || now - lastPoll_ < POLL_MS) return;
    if (running_ && !finished_.load(std::memory_order_acquire)) return;
    lastPoll_ = now;

    if (running_) {
      JsonDocument result;
      result["finishedAt"] = finishedAt_;
      if (database("PUT", "/blink/requests/" + lastId_ + "/result", result, "")) running_ = false;
      return;
    }

    char query[90];
    snprintf(query, sizeof(query), "&orderBy=%%22issuedAt%%22&startAt=%lld&limitToLast=12",
             static_cast<long long>(epochMs - MAX_AGE_MS));
    JsonDocument requests;
    if (!database("GET", "/blink/requests", requests, query)) return;

    String nextId;
    int fast = 0;
    int slow = 0;
    for (JsonPairConst entry : requests.as<JsonObjectConst>()) {
      const char *id = entry.key().c_str();
      JsonVariantConst command = entry.value();
      if (strlen(id) != 20 || (lastId_.length() && strcmp(id, lastId_.c_str()) <= 0) ||
          (nextId.length() && strcmp(id, nextId.c_str()) >= 0) || !command["result"].isNull()) continue;
      const int64_t age = epochMs - (command["issuedAt"] | int64_t(0));
      if (age < -3000 || age > MAX_AGE_MS || !command["fast"].is<int>() || !command["slow"].is<int>()) continue;
      const int candidateFast = command["fast"].as<int>();
      const int candidateSlow = command["slow"].as<int>();
      if (candidateFast < 0 || candidateFast > MAX_COUNT || candidateSlow < 0 ||
          candidateSlow > MAX_COUNT || candidateFast + candidateSlow == 0) continue;
      nextId = id;
      fast = candidateFast;
      slow = candidateSlow;
    }

    if (!nextId.length()) return;
    // Persist before touching the pin so a restart cannot repeat the request.
    if (preferences_.putString("lastId", nextId) == 0) return;
    lastId_ = nextId;
    fast_ = fast;
    slow_ = slow;
    finished_.store(false, std::memory_order_relaxed);
    running_ = true;
    xTaskNotifyGive(worker_);
  }

 private:
  static constexpr uint32_t POLL_MS = 2500;
  static constexpr int64_t MAX_AGE_MS = 30000;
  static constexpr int MAX_COUNT = 10;
  static constexpr uint32_t FAST_MS = 125;
  static constexpr uint32_t SLOW_MS = 450;
  static constexpr uint32_t GROUP_PAUSE_MS = 350;

  static void run(void *argument) {
    auto &blink = *static_cast<BlinkPattern *>(argument);
    for (;;) {
      ulTaskNotifyTake(pdTRUE, portMAX_DELAY);
      blink.flash(blink.fast_, FAST_MS);
      if (blink.fast_ && blink.slow_) vTaskDelay(pdMS_TO_TICKS(GROUP_PAUSE_MS));
      blink.flash(blink.slow_, SLOW_MS);
      if (blink.fast_ && blink.slow_) vTaskDelay(pdMS_TO_TICKS(GROUP_PAUSE_MS));
      if (blink.slow_) blink.flash(blink.fast_, FAST_MS);
      timeval time;
      gettimeofday(&time, nullptr);
      blink.finishedAt_ = int64_t(time.tv_sec) * 1000 + time.tv_usec / 1000;
      blink.finished_.store(true, std::memory_order_release);
    }
  }

  void flash(int count, uint32_t interval) const {
    for (int i = 0; i < count; ++i) {
      digitalWrite(pin_, HIGH);
      vTaskDelay(pdMS_TO_TICKS(interval));
      digitalWrite(pin_, LOW);
      if (i + 1 < count) vTaskDelay(pdMS_TO_TICKS(interval));
    }
  }

  int pin_ = -1;
  uint32_t lastPoll_ = 0;
  Preferences preferences_;
  String lastId_;
  TaskHandle_t worker_ = nullptr;
  bool running_ = false;
  int fast_ = 0;
  int slow_ = 0;
  int64_t finishedAt_ = 0;
  std::atomic<bool> finished_{false};
};
