# AI Pin Firmware Plan (ESP32-S3)

A push-to-talk wearable pin: hold the button, speak your update, release.
Audio goes to the phone/backend; the dashboard creates the widgets.
**No always-listening. Recording LED always on while capturing.**

## Hardware BOM options

| Part | Option A (quick prototype) | Option B (custom pin) |
|---|---|---|
| MCU board | Seeed XIAO ESP32S3 Sense (mic + camera on board) | ESP32-S3 module (e.g. ESP32-S3-WROOM-1, 8 MB PSRAM) |
| Microphone | On-board PDM mic (Sense) | I2S MEMS mic (INMP441 / ICS-43434) |
| Button | On-board / tactile switch | Large tactile switch + capacitive touch pad |
| Feedback | On-board LED | RGB LED (WS2812) + vibration motor |
| Battery | 3.7 V LiPo 400–600 mAh + TP4056 charger | Same, with fuel gauge (MAX17048) |
| Enclosure | 3D-printed clip case | 3D-printed / CNC pin case with magnetic clip |
| Optional display | — | 0.96" OLED or round 1.28" LCD for status/task count |

Rough India prototype cost: ₹1,500–₹3,500 depending on board and battery.

## Behaviour

1. **Deep sleep** by default (target < 50 µA). Button press wakes via RTC GPIO.
2. Hold button → LED red, record 16 kHz mono audio to PSRAM/flash buffer (max ~30 s).
3. Release → LED blue, send audio:
   - **BLE** to phone app (companion relays to backend), or
   - **Wi-Fi** directly to backend when on a known network.
4. Backend transcribes + parses; phone/dashboard creates tasklist widget etc.
5. LED green + short buzz on success; amber blink on failure, audio kept for retry.

## Firmware sketch outline (ESP-IDF / Arduino-ESP32)

```text
setup:  init button (wake source), LED, mic (I2S/PDM), BLE/Wi-Fi, battery ADC
loop:
  deep_sleep_until_button()
  on_press_hold:  start_capture()
  on_release:     stop_capture(); upload_audio(); signal_result()
  idle_timeout:   deep_sleep()
```

Key modules to write:

- `audio_capture` — I2S/PDM ring buffer, WAV/Opus encode (Opus saves BLE bandwidth)
- `transport_ble` — GATT service streaming audio chunks to the phone
- `transport_wifi` — HTTPS POST to `/api/parse-audio` (see `../docs/ai-adapters.md`)
- `power` — deep sleep, battery %, low-battery LED pattern
- `ota` — signed OTA updates once the pin leaves the bench

## Power notes

- Push-to-talk + deep sleep is what makes a tiny battery viable: aim for days, not hours.
- Wi-Fi uploads are the biggest energy cost; prefer BLE-to-phone when available.
- Charge over USB-C; add over-discharge protection if the LiPo lacks it.

## Privacy

- Physical button + LED = explicit consent per capture.
- No audio stored on-device after successful upload.
- Pairing required; pin only talks to its owner's phone/backend.
