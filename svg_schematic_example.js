'use strict';
/**
 * svg_schematic_example.js
 *
 * Demonstrates the JavaScript port of svg_schematic.
 *
 * Node.js usage:
 *   node svg_schematic_example.js
 *   → writes rc_lowpass.svg, opamp_inv.svg, bjt_amp.svg
 *
 * Browser usage:
 *   <script src="svg_schematic.js"></script>
 *   <script src="svg_schematic_example.js"></script>
 *   Then call, e.g.:  document.body.innerHTML = example_rc_filter();
 */

// In Node.js the require() below loads the library.
// In the browser, svg_schematic.js must be loaded first via <script>; the
// globals are already on `window` so the destructuring just reads them.
const _lib = (typeof require !== 'undefined') ? require('./svg_schematic.js') : globalThis;
const {
  Schematic, Wire,
  Resistor, Capacitor, Amp, BJT, Ground, Source,
  Pin, Dot, Label,
  shift,
} = _lib;


// ═══════════════════════════════════════════════════════════════════════════
//  Example 1 – RC Low-pass Filter
//
//  Coordinate sketch (all units are SVG pixels):
//
//  vin.p=[100,150]──────── r1 ──────── r1.p=[200,150] ──[wire]── Vout
//       │                                    │
//      Vin                                  C1
//  (C=[100,200])                       (c1.n=[200,250])
//       │                                    │
//   vin.n=[100,250]                       GND
//       │
//      GND
//
// ═══════════════════════════════════════════════════════════════════════════
function example_rc_filter() {
  const sch = new Schematic('rc_lowpass.svg', { pad: 25, background: 'white' });

  // Sine-wave voltage source (vertical; + pin = p at top, – pin = n at bottom)
  // With orient='v' and the default 100×100 tile:  p = C + [0, –50],  n = C + [0, +50]
  const vin = new Source({
    kind: 'sine', orient: 'v', C: [100, 200],
    name: 'Vin', value: '1 V',
  });
  // → vin.p = [100, 150],  vin.n = [100, 250]

  // Series resistor – left (n) pin chained to vin.p
  // orient='h': p = center+[+50,0],  n = center+[−50,0]
  const r1 = new Resistor({
    orient: 'h', n: vin.p,
    name: 'R1', value: '1 kΩ',
  });
  // → r1.p = [200, 150],  r1.n = [100, 150] = vin.p  ✓

  // Shunt capacitor – + (p) pin at the R/C junction
  // orient='v': p = center+[0,−50],  n = center+[0,+50]
  const c1 = new Capacitor({
    orient: 'v', p: r1.p,
    name: 'C1', value: '100 nF',
  });
  // → c1.p = [200, 150] = r1.p  ✓,  c1.n = [200, 250]

  // Output: short wire to the right, then an output pin
  const vout_pt = shift(r1.p, 60, 0);   // [260, 150]
  new Wire([r1.p, vout_pt]);
  new Pin({ kind: 'out', t: vout_pt, name: 'Vout' });

  // Junction dot at the R/C node
  new Dot({ C: r1.p });

  // Ground symbols at both bottom nodes
  new Ground({ t: vin.n });
  new Ground({ t: c1.n });

  return sch.close();   // Node: writes file; returns SVG string in both envs
}


// ═══════════════════════════════════════════════════════════════════════════
//  Example 2 – Inverting Op-amp Amplifier  (gain = –Rf / Rin)
//
//                 Rf (100 kΩ)
//            ┌────/\/\/────────────────┐
//            │                        │
//  Vin─┤Rin├─(–)                      │
//              op-amp ── out ── Vout
//          GND─(+)
//
//  Op-amp pins (orient='h', 100×100 tile, center=[300,200]):
//    ni  (inverting –)   : [250, 225]
//    pi  (non-inverting +): [250, 175]
//    o   (output)         : [350, 200]
// ═══════════════════════════════════════════════════════════════════════════
function example_opamp_inverting() {
  const sch = new Schematic('opamp_inv.svg', { pad: 25, background: 'white' });

  // Op-amp body (kind='oa' draws +/– labels inside the triangle)
  const oa = new Amp({ kind: 'oa', orient: 'h', C: [300, 200] });
  // → oa.ni = [250, 225],  oa.pi = [250, 175],  oa.o = [350, 200]

  // Input resistor – right (p) pin placed at inverting input
  const rin = new Resistor({
    orient: 'h', p: oa.ni,
    name: 'Rin', value: '10 kΩ',
  });
  // → rin.n = [150, 225]

  // AC voltage source – + (p) pin placed at Rin's left pin
  const vin = new Source({
    kind: 'sine', orient: 'v', p: rin.n,
    name: 'Vin', value: '100 mV',
  });
  // → vin.n = [150, 325]

  // Feedback resistor Rf – route above the op-amp
  const fb_y = oa.center[1] - 90;   // 110  (90 px above op-amp centre)
  const rf = new Resistor({
    orient: 'h', p: [oa.o[0], fb_y],   // right pin above output: [350, 110]
    name: 'Rf', value: '100 kΩ',
  });
  // → rf.n = [250, 110],  rf.p = [350, 110]

  // Feedback loop wires
  new Wire([oa.o,  rf.p]);    // output ↑ to Rf right pin  (vertical x=350)
  new Wire([rf.n,  oa.ni]);   // Rf left pin ↓ to inverting input  (vertical x=250)
  new Dot({ C: oa.ni });      // junction dot at inverting input

  // Non-inverting input (+) grounded via short horizontal stub
  const pi_gnd = shift(oa.pi, -50, 0);   // [200, 175]
  new Wire([oa.pi, pi_gnd]);
  new Ground({ t: pi_gnd });

  // Output pin to the right of the op-amp
  const out_pt = shift(oa.o, 60, 0);     // [410, 200]
  new Wire([oa.o, out_pt]);
  new Pin({ kind: 'out', t: out_pt, name: 'Vout' });

  // Source return ground
  new Ground({ t: vin.n });

  return sch.close();
}


// ═══════════════════════════════════════════════════════════════════════════
//  Example 3 – NPN Common-Emitter Amplifier
//
//         Vcc
//          │
//         Rc
//          │
//  Vin─Rb─┤c   ← Dot + Vout wire
//          Q1 (NPN)
//          ├e
//         Re
//          │
//         GND
//
//  BJT pins (orient='v', default, 100×100 tile, center=[200,200]):
//    c (collector) : [250, 150]   (top-right)
//    b (base)      : [150, 200]   (left)
//    e (emitter)   : [250, 250]   (bottom-right)
// ═══════════════════════════════════════════════════════════════════════════
function example_bjt_amp() {
  const sch = new Schematic('bjt_amp.svg', { pad: 25, background: 'white' });

  // NPN transistor
  const q1 = new BJT({ kind: 'npn', orient: 'v', C: [200, 200], name: 'Q1' });
  // → q1.c=[250,150], q1.b=[150,200], q1.e=[250,250]

  // Collector resistor (vertical) – lower (n) pin at collector
  // orient='v': p = center+[0,−50] (upper),  n = center+[0,+50] (lower)
  const rc = new Resistor({ orient: 'v', n: q1.c, name: 'Rc', value: '2.2 kΩ' });
  // → rc.p = [250, 50]  (top, Vcc end)

  // Emitter resistor (vertical) – upper (p) pin at emitter
  const re = new Resistor({ orient: 'v', p: q1.e, name: 'Re', value: '470 Ω' });
  // → re.n = [250, 350]  (bottom, GND end)

  // Base bias resistor (horizontal) – right (p) pin at base
  const rb = new Resistor({ orient: 'h', p: q1.b, name: 'Rb', value: '47 kΩ' });
  // → rb.n = [50, 200]

  // Supply voltage label above Rc
  new Label({ kind: 'plain', loc: 'n', C: rc.p, name: 'Vcc' });

  // Input pin at base (driven through Rb)
  new Pin({ kind: 'in', t: rb.n, name: 'Vin' });

  // Ground at emitter resistor bottom
  new Ground({ t: re.n });

  // Output taken from collector node
  const out_pt = shift(q1.c, 60, 0);   // [310, 150]
  new Wire([q1.c, out_pt]);
  new Pin({ kind: 'out', t: out_pt, name: 'Vout' });
  new Dot({ C: q1.c });    // junction dot: Rc–Q1.c–Vout

  return sch.close();
}


// ─── Entry point ────────────────────────────────────────────────────────────
if (typeof module !== 'undefined' && require.main === module) {
  console.log('Generating SVG schematics…');

  example_rc_filter();
  console.log('  ✓  rc_lowpass.svg');

  example_opamp_inverting();
  console.log('  ✓  opamp_inv.svg');

  example_bjt_amp();
  console.log('  ✓  bjt_amp.svg');

  console.log('\nDone. Open the .svg files in a browser to view the schematics.');
}

// Export so the functions can be called from other scripts or a test suite
if (typeof module !== 'undefined') {
  module.exports = { example_rc_filter, example_opamp_inverting, example_bjt_amp };
}
