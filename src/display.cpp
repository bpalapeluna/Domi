#include "display.h"

/** T-Display ST7789 135x240 on VSPI, backlight PWM on GPIO4. */
class LGFX_Domi : public lgfx::LGFX_Device {
  lgfx::Panel_ST7789 _panel;
  lgfx::Bus_SPI _bus;
  lgfx::Light_PWM _light;

 public:
  LGFX_Domi() {
    {
      auto cfg = _bus.config();
      cfg.spi_host = SPI3_HOST;
      cfg.spi_mode = 0;
      cfg.freq_write = 40000000;
      cfg.freq_read = 16000000;
      cfg.spi_3wire = true;
      cfg.use_lock = true;
      cfg.dma_channel = SPI_DMA_CH_AUTO;
      cfg.pin_sclk = 18;
      cfg.pin_mosi = 19;
      cfg.pin_miso = -1;
      cfg.pin_dc = 16;
      _bus.config(cfg);
      _panel.setBus(&_bus);
    }
    {
      auto cfg = _panel.config();
      cfg.pin_cs = 5;
      cfg.pin_rst = 23;
      cfg.pin_busy = -1;
      cfg.panel_width = 135;
      cfg.panel_height = 240;
      cfg.offset_x = 52;
      cfg.offset_y = 40;
      cfg.offset_rotation = 0;
      cfg.readable = false;
      cfg.invert = true;
      cfg.rgb_order = false;
      cfg.dlen_16bit = false;
      cfg.bus_shared = false;
      _panel.config(cfg);
    }
    {
      auto cfg = _light.config();
      cfg.pin_bl = 4;
      cfg.invert = false;
      cfg.freq = 12000;
      cfg.pwm_channel = 7;
      _light.config(cfg);
      _panel.setLight(&_light);
    }
    setPanel(&_panel);
  }
};

static LGFX_Domi tft;
static LGFX_Sprite canvas(&tft);

/** (Re)creates the 16-bit sprite matching the current panel size. */
static bool makeSprite() {
  canvas.deleteSprite();
  canvas.setColorDepth(16);
  if (!canvas.createSprite(tft.width(), tft.height())) {
    Serial.printf("[display] sprite %dx%d allocation failed\n", tft.width(), tft.height());
    return false;
  }
  return true;
}

static bool g_inited = false;

/** Idempotent: powerWakeCheck() may already have brought the panel up. */
bool displayInit(uint8_t rotation, uint8_t brightness) {
  if (g_inited) return true;
  g_inited = true;
  tft.init();
  tft.setRotation(rotation);
  tft.fillScreen(TFT_BLACK);
  tft.setBrightness(brightness);
  return makeSprite();
}

bool displaySetRotation(uint8_t rotation) {
  tft.setRotation(rotation);
  tft.fillScreen(TFT_BLACK);
  return makeSprite();
}

void displaySetBrightness(uint8_t b) { tft.setBrightness(b); }
LGFX_Sprite& displayCanvas() { return canvas; }
int displayWidth() { return tft.width(); }
int displayHeight() { return tft.height(); }

void displayPush() {
  if (canvas.getBuffer()) canvas.pushSprite(0, 0);
}

void displayMessage(const char* text) {
  if (!canvas.getBuffer()) return;
  canvas.fillScreen(TFT_BLACK);
  canvas.setFont(&fonts::Font4);
  canvas.setTextColor(TFT_WHITE);
  canvas.setTextDatum(lgfx::middle_center);
  canvas.drawString(text, canvas.width() / 2, canvas.height() / 2);
  displayPush();
}

void displaySleep() {
  if (!g_inited) return;  // panel never initialized this boot
  tft.setBrightness(0);
  tft.sleep();
}
