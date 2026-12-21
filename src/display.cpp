#include "display.h"
#include "landscape.h"

/** The ST7789 driver needs native panel dimensions before applying rotation. */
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
      cfg.panel_width = landscape::HEIGHT;
      cfg.panel_height = landscape::WIDTH;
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

/** Allocate one shared landscape canvas for the lifetime of the display. */
static bool makeSprite() {
  canvas.setColorDepth(16);
  if (!canvas.createSprite(landscape::WIDTH, landscape::HEIGHT)) {
    Serial.println("[display] landscape sprite allocation failed");
    return false;
  }
  return true;
}

static bool g_inited = false;

/** Idempotent: powerWakeCheck() may already have brought the panel up. */
bool displayInit(uint8_t rotation, uint8_t brightness) {
  if (g_inited) return canvas.getBuffer() || makeSprite();
  g_inited = true;
  tft.init();
  displaySetRotation(rotation);
  tft.setBrightness(brightness);
  return makeSprite();
}

void displaySetRotation(uint8_t rotation) {
  tft.setRotation(landscape::normalize(rotation));
  tft.fillScreen(TFT_BLACK);
}

void displaySetBrightness(uint8_t b) { tft.setBrightness(b); }
uint8_t displayRotation() { return tft.getRotation(); }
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
