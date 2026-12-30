// The one place where sizes are written down. mm. Heights here are relative to the centre of the lower process connection; D.y0 puts it above the floor.
export const D = {
  y0: 480, span: 500, normal: 60,                                    // floor to lower connection (leaves room to drop the float out), centre to centre, normal level %
  top: 690, bottom: -205,                                            // sealing faces of the chamber's flanges
  chamber: { od: 114.3, wall: 3.05, id: 108.2 },                     // NPS 4 schedule 10S
  float: { r: 31.75, L: 230, wall: 0.9, end: 15, z: 19.5 },          // titanium shell with dished ends; z: its centre, pushed towards the flags by the baffle
  magnet: { n: 10, r: 4, L: 22, ring: 24, carrier: 16 },             // bar magnets standing in a ring: works at any turn of the float
  baffle: { z: -16, t: 2, w: 102.4, y: [-172, 672], hole: 12, pitch: 25 },
  probe: { z: -36, od: 22.2, wall: 1.6, rod: 8, L: 800, low: -85, blind80: 110, blind2: 160 },
  stop: { bottom: -154, top: 668 },                                  // spring cup, stop pin under the top flange
  flag: { pitch: 10, from: -20, n: 54, w: 36, h: 9.2, t: 1.8, z: 72 },
  guide: { r: 3, x: 31.9, z: 39.6 },                                 // two rods on the wall that keep the float in the middle
  rail: { w: 52, z: [59.5, 86], y: [-44, 544], mounts: [-36, 536], ear: 37 },  // two clamps: saddle plate behind the channel, steel band round the chamber
  scale: { x: [27, 57], y: [-22, 522] },
  reed: { h: 450, band: 19, az: 62, len: 92 },                       // 90 %
  window: { az: [-150, -42], y: [-70, 560] },                        // piece cut out of the chamber wall so that the inside can be seen
  valve: { bore: 25, ff: 127, z: [-134, -137.2, -264.2, -267.4], lever: 128 },
  shell: { R: 450, t: 10, z: -390, half: 20, y: [-112, 625] },       // slice of the vessel wall
  tank: { z: -522, x: 150 },                                         // its clear back and sides
  board: { x: [76, 92], z: [-388, -158], y: [-324, 772] },           // drawn 1:1: heights on it are the real heights. Narrow enough that the chamber never covers its text from the front left
  head: { y: 907 },                                                  // axis of the transmitter housing
};
