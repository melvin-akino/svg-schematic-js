'use strict';
/**
 * test/test_components.js
 * Run: node test/test_components.js
 *
 * Lightweight test suite — no external dependencies.
 * Checks that every component can be instantiated and that
 * the resulting SVG is well-formed XML containing the right elements.
 */

const {
  Schematic, Wire,
  Resistor, Capacitor, Inductor, Diode,
  BJT, MOS, Amp, Converter, Gate,
  Ground, Source, Pin, Dot, Label, Box, Switch, Crossing,
  shift,
} = require('../svg_schematic.js');

let passed = 0, failed = 0;

function assert(desc, fn) {
  try {
    fn();
    console.log('  \u2713 ' + desc);
    passed++;
  } catch (e) {
    console.error('  \u2717 ' + desc);
    console.error('    ' + e.message);
    failed++;
  }
}

function ok(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

function svgFor(buildFn) {
  const sch = new Schematic(null, { pad: 10, background: 'white' });
  buildFn(sch);
  return sch.close();
}

// ── SVG structure ─────────────────────────────────────────────────────────────
console.log('\nSVG structure');

assert('output starts with XML declaration', () => {
  const svg = svgFor(() => new Resistor({ orient: 'h', C: [100, 100] }));
  ok(svg.startsWith('<?xml'), 'missing XML declaration');
});

assert('output contains <svg> root element', () => {
  const svg = svgFor(() => new Resistor({ orient: 'h', C: [100, 100] }));
  ok(svg.includes('<svg ') && svg.includes('</svg>'), 'missing <svg>');
});

assert('viewBox is set on the <svg> element', () => {
  const svg = svgFor(() => new Resistor({ orient: 'h', C: [100, 100] }));
  ok(svg.includes('viewBox='), 'missing viewBox');
});

// ── Coordinate utilities ──────────────────────────────────────────────────────
const { shift: _shift, shift_x, shift_y,
        with_x, with_y, midpoint } = require('../svg_schematic.js');

console.log('\nCoordinate utilities');

assert('shift([10,20], 5, -3) = [15, 17]', () => {
  const r = shift([10, 20], 5, -3);
  ok(r[0] === 15 && r[1] === 17);
});

assert('midpoint([0,0],[100,50]) = [50,25]', () => {
  const r = midpoint([0, 0], [100, 50]);
  ok(r[0] === 50 && r[1] === 25);
});

assert('with_x([10,20], [99,0]) = [99,20]', () => {
  const r = with_x([10, 20], [99, 0]);
  ok(r[0] === 99 && r[1] === 20);
});

// ── Passive components ────────────────────────────────────────────────────────
console.log('\nPassive components');

assert('Resistor (horizontal) renders <polyline>', () => {
  const svg = svgFor(() => new Resistor({ orient: 'h', C: [100, 100], name: 'R1', value: '1k' }));
  ok(svg.includes('<polyline'), 'no polyline in Resistor');
});

assert('Resistor (vertical) renders', () => {
  const svg = svgFor(() => new Resistor({ orient: 'v', C: [100, 100] }));
  ok(svg.includes('<polyline'));
});

assert('Capacitor renders curved plate (<path>)', () => {
  const svg = svgFor(() => new Capacitor({ orient: 'v', C: [100, 100], name: 'C1', value: '100n' }));
  ok(svg.includes('<path'), 'no path in Capacitor');
});

assert('Inductor renders coil (<path>)', () => {
  const svg = svgFor(() => new Inductor({ orient: 'h', C: [100, 100], name: 'L1', value: '10u' }));
  ok(svg.includes('<path'), 'no path in Inductor');
});

assert('Diode renders polygon (triangle body)', () => {
  const svg = svgFor(() => new Diode({ orient: 'v', C: [100, 100], name: 'D1' }));
  ok(svg.includes('<polygon'), 'no polygon in Diode');
});

// ── Semiconductor components ──────────────────────────────────────────────────
console.log('\nSemiconductor components');

assert('BJT NPN renders with arrow polygon', () => {
  const svg = svgFor(() => new BJT({ kind: 'npn', orient: 'v', C: [100, 100] }));
  ok(svg.includes('<polygon'));
});

assert('BJT PNP renders', () => {
  const svg = svgFor(() => new BJT({ kind: 'pnp', orient: 'v', C: [100, 100] }));
  ok(svg.includes('<polygon'));
});

assert('MOS n-type renders', () => {
  const svg = svgFor(() => new MOS({ kind: 'n', orient: 'v', C: [100, 100] }));
  ok(svg.includes('<polygon'));
});

assert('MOS p-type renders', () => {
  const svg = svgFor(() => new MOS({ kind: 'p', orient: 'v', C: [100, 100] }));
  ok(svg.includes('<polygon'));
});

// ── Sources ───────────────────────────────────────────────────────────────────
console.log('\nSources');

['empty', 'vdc', 'idc', 'sine', 'noise', 'sum', 'mult', 'cv', 'ci'].forEach(kind => {
  assert(`Source kind='${kind}' renders`, () => {
    const svg = svgFor(() => new Source({ kind, orient: 'v', C: [100, 100] }));
    ok(svg.includes('<circle') || svg.includes('<polygon') || svg.includes('<polyline'));
  });
});

// ── Amplifiers ────────────────────────────────────────────────────────────────
console.log('\nAmplifiers & gates');

['se', 'oa', 'da', 'comp'].forEach(kind => {
  assert(`Amp kind='${kind}' renders triangle`, () => {
    const svg = svgFor(() => new Amp({ kind, orient: 'h', C: [100, 100] }));
    ok(svg.includes('<polygon'));
  });
});

assert('Converter renders pentagon', () => {
  const svg = svgFor(() => new Converter({ kind: 'se', orient: 'h', C: [100, 100] }));
  ok(svg.includes('<polygon'));
});

assert('Gate inv renders circle + triangle', () => {
  const svg = svgFor(() => new Gate({ kind: 'inv', orient: 'h', C: [100, 100] }));
  ok(svg.includes('<circle') && svg.includes('<polygon'));
});

// ── Connectors & annotations ──────────────────────────────────────────────────
console.log('\nConnectors & annotations');

assert('Ground renders polyline diamond', () => {
  const svg = svgFor(() => new Ground({ orient: 'v', C: [100, 100] }));
  ok(svg.includes('<polyline'));
});

assert('Pin kind=out renders circle', () => {
  const svg = svgFor(() => new Pin({ kind: 'out', t: [100, 100] }));
  ok(svg.includes('<circle'));
});

assert('Dot renders filled circle', () => {
  const svg = svgFor(() => new Dot({ C: [100, 100] }));
  ok(svg.includes('<circle'));
});

assert('Label plain renders text', () => {
  const svg = svgFor(() => new Label({ kind: 'plain', loc: 'n', C: [100, 100], name: 'Vcc' }));
  ok(svg.includes('Vcc'));
});

assert('Box renders rect', () => {
  const svg = svgFor(() => new Box({ orient: 'h', C: [100, 100], name: 'BLK', value: 'Filter' }));
  ok(svg.includes('<rect'));
});

assert('Switch SPST renders', () => {
  const svg = svgFor(() => new Switch({ kind: 'spst', orient: 'h', C: [100, 100] }));
  ok(svg.includes('<line'));
});

assert('Switch SPDT renders', () => {
  const svg = svgFor(() => new Switch({ kind: 'spdt', orient: 'h', C: [100, 100] }));
  ok(svg.includes('<line'));
});

assert('Crossing renders two crossing lines', () => {
  const svg = svgFor(() => new Crossing({ orient: 'h', C: [100, 100] }));
  ok(svg.includes('<line'));
});

// ── Wire routing ──────────────────────────────────────────────────────────────
console.log('\nWire routing');

['plain', '|-', '-|', '|-|', '-|-'].forEach(kind => {
  assert(`Wire kind='${kind}' renders polyline`, () => {
    const svg = svgFor(() => {
      new Wire([[0, 0], [100, 50]], { kind });
    });
    ok(svg.includes('<polyline'));
  });
});

// ── Pin chaining (integration) ────────────────────────────────────────────────
console.log('\nPin chaining (integration)');

assert('RC filter: r1.n equals vin.p', () => {
  const sch = new Schematic(null, { pad: 10 });
  const vin = new Source({ kind: 'vdc', orient: 'v', C: [100, 200] });
  const r1  = new Resistor({ orient: 'h', n: vin.p });
  sch.close();
  ok(r1.n[0] === vin.p[0] && r1.n[1] === vin.p[1], 'pin mismatch');
});

assert('BJT CE: rc.n equals q1.c', () => {
  const sch = new Schematic(null, { pad: 10 });
  const q1  = new BJT({ kind: 'npn', orient: 'v', C: [200, 200] });
  const rc  = new Resistor({ orient: 'v', n: q1.c });
  sch.close();
  ok(rc.n[0] === q1.c[0] && rc.n[1] === q1.c[1], 'pin mismatch');
});

assert('full RC demo produces valid SVG', () => {
  const { example_rc_filter } = require('../svg_schematic_example.js');
  const svg = example_rc_filter();
  ok(svg.startsWith('<?xml') && svg.includes('</svg>'));
});

assert('full op-amp demo produces valid SVG', () => {
  const { example_opamp_inverting } = require('../svg_schematic_example.js');
  const svg = example_opamp_inverting();
  ok(svg.startsWith('<?xml') && svg.includes('</svg>'));
});

assert('full BJT demo produces valid SVG', () => {
  const { example_bjt_amp } = require('../svg_schematic_example.js');
  const svg = example_bjt_amp();
  ok(svg.startsWith('<?xml') && svg.includes('</svg>'));
});

// ── Summary ───────────────────────────────────────────────────────────────────
console.log('\n' + '─'.repeat(44));
console.log(`  ${passed} passed  |  ${failed} failed`);
console.log('─'.repeat(44) + '\n');
if (failed > 0) process.exit(1);
