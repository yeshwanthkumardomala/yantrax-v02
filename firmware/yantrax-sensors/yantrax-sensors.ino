/*
  YantraX body sensors — firmware 1.0.0
  Board: Arduino Uno (ATmega328P). Only built-in libraries (Wire).

  Wiring
    MPU-6050 (GY-521)   VCC -> 5V, GND -> GND, SDA -> A4, SCL -> A5
    Ultrasonic LEFT     TRIG -> D4, ECHO -> D5
    Ultrasonic CENTRE   TRIG -> D6, ECHO -> D7
    Ultrasonic RIGHT    TRIG -> D8, ECHO -> D9
    (HC-SR04 VCC -> 5V, GND -> GND)

  Serial 115200, one JSON object per line.
    Board -> laptop
      {"hello":"yantrax-sensors","fw":"1.0.0","board":"uno","mpu":104}
      {"d":[L,C,R],"a":[ax,ay,az],"g":[gx,gy,gz],"p":pitch,"r":roll}
          d = distance in cm (0 = nothing in range, -1 = sensor not detected)
          a = acceleration in milli-g, g = rotation in 0.1 deg/s
          p, r = tilt in 0.1 degrees;  a/g/p/r are null if the MPU is missing
      {"test":{"mpu":"ok","mpuId":104,"us":["ok","clear","missing"],"cm":[42,0,-1]}}
    Laptop -> board
      ?   say hello          T   run self-test
      S0  stop streaming     S1  start streaming
      Z   re-zero the gyro (keep the body still)
*/
#include <Wire.h>

#define FW_VERSION "1.0.0"
#define MPU_ADDR   0x68

const uint8_t TRIG[3] = {4, 6, 8};
const uint8_t ECHO[3] = {5, 7, 9};

int  dist[3]   = {0, 0, 0};
bool streaming = true;
uint8_t mpuId  = 0;          // 0 = not found
bool mpuOk     = false;
long gOff[3]   = {0, 0, 0};
float pitch = 0, roll = 0;
int16_t acc[3], gyr[3];
unsigned long lastMpu = 0, lastSend = 0, lastPing = 0;
uint8_t nextSonar = 0;
char line[24];
uint8_t lineLen = 0;

/* ---------- MPU-6050 ---------- */
bool mpuWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(reg); Wire.write(val);
  return Wire.endTransmission() == 0;
}

uint8_t mpuWhoAmI() {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x75);
  if (Wire.endTransmission(false) != 0) return 0;
  if (Wire.requestFrom((uint8_t)MPU_ADDR, (uint8_t)1) != 1) return 0;
  uint8_t id = Wire.read();
  return (id == 0xFF) ? 0 : id;
}

bool mpuInit() {
  mpuId = mpuWhoAmI();
  if (!mpuId) return false;
  mpuWrite(0x6B, 0x01);   // wake, gyro clock
  mpuWrite(0x1A, 0x03);   // low-pass ~44 Hz
  mpuWrite(0x1B, 0x08);   // gyro +-500 dps  (65.5 LSB/dps)
  mpuWrite(0x1C, 0x08);   // accel +-4 g     (8192 LSB/g)
  delay(50);
  return true;
}

bool mpuRead() {
  Wire.beginTransmission(MPU_ADDR);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom((uint8_t)MPU_ADDR, (uint8_t)14) != 14) return false;
  for (uint8_t i = 0; i < 3; i++) acc[i] = (Wire.read() << 8) | Wire.read();
  Wire.read(); Wire.read();                      // temperature
  for (uint8_t i = 0; i < 3; i++) gyr[i] = (Wire.read() << 8) | Wire.read();
  return true;
}

void zeroGyro() {
  if (!mpuOk) return;
  long sum[3] = {0, 0, 0};
  uint8_t n = 0;
  for (uint8_t k = 0; k < 100; k++) {
    if (mpuRead()) { for (uint8_t i = 0; i < 3; i++) sum[i] += gyr[i]; n++; }
    delay(3);
  }
  if (n) for (uint8_t i = 0; i < 3; i++) gOff[i] = sum[i] / n;
}

void mpuUpdate(float dt) {
  if (!mpuOk) return;
  if (!mpuRead()) { mpuOk = false; return; }
  float ax = acc[0], ay = acc[1], az = acc[2];
  float accPitch = atan2(-ax, sqrt(ay * ay + az * az)) * 57.2958;
  float accRoll  = atan2(ay, az) * 57.2958;
  float gx = (gyr[0] - gOff[0]) / 65.5, gy = (gyr[1] - gOff[1]) / 65.5;
  roll  = 0.96 * (roll  + gx * dt) + 0.04 * accRoll;   // complementary filter
  pitch = 0.96 * (pitch + gy * dt) + 0.04 * accPitch;
}

/* ---------- Ultrasonic ---------- */
// cm; 0 = connected but nothing in range; -1 = no sensor answering
int sonar(uint8_t i, unsigned long timeoutUs) {
  digitalWrite(TRIG[i], LOW);  delayMicroseconds(3);
  digitalWrite(TRIG[i], HIGH); delayMicroseconds(10);
  digitalWrite(TRIG[i], LOW);
  // a connected HC-SR04 raises ECHO within ~0.5 ms of the trigger
  unsigned long t0 = micros();
  while (digitalRead(ECHO[i]) == LOW) {
    if (micros() - t0 > 3000) return -1;
  }
  unsigned long start = micros();
  while (digitalRead(ECHO[i]) == HIGH) {
    if (micros() - start > timeoutUs) return 0;
  }
  unsigned long us = micros() - start;
  if (us > 25000) return 0;                 // sensor's own "no echo" pulse
  int cm = us / 58;
  return (cm < 2 || cm > 400) ? 0 : cm;
}

/* ---------- Output ---------- */
void sayHello() {
  Serial.print(F("{\"hello\":\"yantrax-sensors\",\"fw\":\"" FW_VERSION "\",\"board\":\"uno\",\"mpu\":"));
  Serial.print(mpuOk ? mpuId : 0);
  Serial.println('}');
}

void sendData() {
  Serial.print(F("{\"d\":["));
  Serial.print(dist[0]); Serial.print(','); Serial.print(dist[1]); Serial.print(','); Serial.print(dist[2]);
  if (mpuOk) {
    Serial.print(F("],\"a\":["));
    for (uint8_t i = 0; i < 3; i++) { if (i) Serial.print(','); Serial.print((long)acc[i] * 1000L / 8192L); }
    Serial.print(F("],\"g\":["));
    for (uint8_t i = 0; i < 3; i++) { if (i) Serial.print(','); Serial.print((long)(gyr[i] - gOff[i]) * 10L / 65L); }
    Serial.print(F("],\"p\":")); Serial.print((int)(pitch * 10));
    Serial.print(F(",\"r\":"));  Serial.print((int)(roll * 10));
    Serial.println('}');
  } else {
    Serial.println(F("],\"a\":null,\"g\":null,\"p\":null,\"r\":null}"));
  }
}

void selfTest() {
  mpuOk = mpuInit();
  if (mpuOk) zeroGyro();
  int cm[3]; const char* st[3];
  for (uint8_t i = 0; i < 3; i++) {
    int best = -1;
    for (uint8_t k = 0; k < 3; k++) {       // three tries each
      int v = sonar(i, 40000);
      if (v > 0) { best = v; break; }
      if (v == 0) best = 0;
      delay(30);
    }
    cm[i] = best;
    st[i] = best > 0 ? "ok" : (best == 0 ? "clear" : "missing");
  }
  Serial.print(F("{\"test\":{\"mpu\":\""));
  Serial.print(mpuOk ? F("ok") : F("missing"));
  Serial.print(F("\",\"mpuId\":")); Serial.print(mpuOk ? mpuId : 0);
  Serial.print(F(",\"us\":[\""));
  Serial.print(st[0]); Serial.print(F("\",\"")); Serial.print(st[1]); Serial.print(F("\",\"")); Serial.print(st[2]);
  Serial.print(F("\"],\"cm\":["));
  Serial.print(cm[0]); Serial.print(','); Serial.print(cm[1]); Serial.print(','); Serial.print(cm[2]);
  Serial.println(F("]}}"));
}

void handleLine() {
  line[lineLen] = 0;
  if (line[0] == '?') sayHello();
  else if (line[0] == 'T') selfTest();
  else if (line[0] == 'S') streaming = (line[1] != '0');
  else if (line[0] == 'Z') { zeroGyro(); Serial.println(F("{\"zeroed\":true}")); }
  lineLen = 0;
}

/* ---------- Main ---------- */
void setup() {
  Serial.begin(115200);
  for (uint8_t i = 0; i < 3; i++) { pinMode(TRIG[i], OUTPUT); pinMode(ECHO[i], INPUT); }
  Wire.begin();
  Wire.setClock(400000);
#if defined(WIRE_HAS_TIMEOUT)
  Wire.setWireTimeout(3000, true);          // never hang if the MPU is unplugged
#endif
  mpuOk = mpuInit();
  zeroGyro();
  sayHello();
  lastMpu = micros();
}

void loop() {
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') { if (lineLen) handleLine(); }
    else if (lineLen < sizeof(line) - 1) line[lineLen++] = c;
  }

  unsigned long now = millis();
  if (now - lastPing >= 25) {               // one sensor at a time: no cross-talk
    lastPing = now;
    dist[nextSonar] = sonar(nextSonar, 25000);
    nextSonar = (nextSonar + 1) % 3;
  }

  unsigned long us = micros();
  if (us - lastMpu >= 10000) {              // 100 Hz filter update
    float dt = (us - lastMpu) / 1000000.0;
    lastMpu = us;
    if (!mpuOk && (now % 2000) < 12) { mpuOk = mpuInit(); if (mpuOk) zeroGyro(); }   // re-try if plugged in later
    mpuUpdate(dt);
  }

  if (streaming && now - lastSend >= 50) {  // 20 lines per second
    lastSend = now;
    sendData();
  }
}
