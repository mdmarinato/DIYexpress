Optional digital audio • two independent expansions

Original Tony DiCola drivers for Adafruit Industries are in the subfolders,
under MIT license with Git identifiers in ORIGIN.txt. Neither is loaded by
the collector. Use only with a CircuitPython-compatible microcontroller,
available I²C and verified electrical levels. Choose an expansion only if
you own the other equipment or the entire set fits the budget. Do not add
both by default.

MCP4725 • modulation control
Search "MCP4725 DAC 12 bit I2C breakout". Check module address: driver assumes
0x62, some use 0x60. Also requires CircuitPython adafruit_bus_device. Put
adafruit_mcp4725.py in the board's lib folder. Example of a slow triangle
ramp for a high-impedance 0–3.3 V control input, DAC at 3.3 V and common
grounds. Check first with a multimeter.

import board, time, adafruit_mcp4725
dac = adafruit_mcp4725.MCP4725(board.I2C(), address=0x62)
while True:
    for i in range(200):
        dac.raw_value = abs(100-i)*40
        time.sleep(0.01)

Do not connect output to another output, headphones or the CMOS circuit's
4.5 V supply. The basic prototype lacks a dedicated CV input. Timing depends
on the board.

MAX9744 • stereo amplifier volume
Search "MAX9744 stereo amplifier I2C". Verify digital mode, pull-up voltage
and I²C address (default 0x4B). The driver is not for PAM8403. Check DC
supply, current, dissipation and speaker impedance against the purchased
board. Each speaker uses its own channel output pair; do not ground
negative terminals. Do not use these outputs for line or headphones.
Copy adafruit_max9744.py into lib. Start with minimum input signal.

import board, adafruit_max9744
amp = adafruit_max9744.MAX9744(board.I2C(), address=0x4B)
amp.volume = 0

Increase volume gradually as needed. These development examples have not
been physically tested. Adafruit board documentation:
https://learn.adafruit.com/adafruit-20w-stereo-audio-amplifier-class-d-max9744

2.0 AUDIT • Both references were inspected. Local Git blobs recomputed
with git hash-object match all four identifiers in ORIGIN.txt
(two Python modules and their licenses). These identify content, not
unverified version tags or commits. MCP4725 requires 2.7–5.5 V and decoupling
per DS20002039E. The ramp reaches code 4000, ideally about 3.22 V at 3.3 V.
MAX9744: the included API writes volume 0–63. The property is write-only.
Neither driver is loaded by the runtime. See SOURCES.md. No physical
microcontroller tests were performed.
