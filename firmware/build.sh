#!/usr/bin/env bash
# Builds yantrax-sensors for the Arduino Uno without the Arduino IDE.
# Needs: avr-gcc, avr-libc, binutils-avr, and a checkout of github.com/arduino/ArduinoCore-avr
#   CORE=/path/to/ArduinoCore-avr ./build.sh
# Output: yantrax-sensors/yantrax-sensors.uno.hex  (the file the Control Centre flashes)
# Same result as Arduino IDE > Sketch > Export Compiled Binary (board: Arduino Uno).
set -euo pipefail
cd "$(dirname "$0")"
CORE="${CORE:?set CORE to an ArduinoCore-avr checkout}"
OUT=build; rm -rf "$OUT"; mkdir -p "$OUT"
MCU=atmega328p
DEFS="-DF_CPU=16000000L -DARDUINO=10819 -DARDUINO_AVR_UNO -DARDUINO_ARCH_AVR"
INC="-I$CORE/cores/arduino -I$CORE/variants/standard -I$CORE/libraries/Wire/src -I$CORE/libraries/Wire/src/utility"
CF="-mmcu=$MCU -Os -g -flto -ffunction-sections -fdata-sections -w $DEFS $INC"
CXXF="$CF -std=gnu++11 -fpermissive -fno-exceptions -fno-threadsafe-statics -fno-devirtualize -x c++"
objs=()
for f in "$CORE"/cores/arduino/*.c "$CORE"/libraries/Wire/src/utility/*.c; do
  o="$OUT/$(basename "$f").o"; avr-gcc $CF -c "$f" -o "$o"; objs+=("$o"); done
for f in "$CORE"/cores/arduino/*.cpp "$CORE"/libraries/Wire/src/*.cpp; do
  o="$OUT/$(basename "$f").o"; avr-g++ $CXXF -c "$f" -o "$o"; objs+=("$o"); done
avr-gcc -mmcu=$MCU -x assembler-with-cpp -flto -c "$CORE/cores/arduino/wiring_pulse.S" -o "$OUT/wiring_pulse.S.o" $DEFS $INC; objs+=("$OUT/wiring_pulse.S.o")
printf '#include <Arduino.h>\n#include "../yantrax-sensors/yantrax-sensors.ino"\n' > "$OUT/sketch.cpp"
avr-g++ $CXXF -c "$OUT/sketch.cpp" -o "$OUT/sketch.o"
avr-gcc -mmcu=$MCU -Os -g -flto -fuse-linker-plugin -Wl,--gc-sections -o "$OUT/fw.elf" "$OUT/sketch.o" "${objs[@]}" -lm
avr-objcopy -O ihex -R .eeprom "$OUT/fw.elf" yantrax-sensors/yantrax-sensors.uno.hex
avr-size -C --mcu=$MCU "$OUT/fw.elf" | grep -E 'Program|Data'
rm -rf "$OUT"
