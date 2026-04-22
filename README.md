# svg-schematic-js

A zero-dependency JavaScript port of [KenKundert/svg_schematic](https://github.com/KenKundert/svg_schematic) — programmatically generate SVG circuit schematics in Node.js **or** the browser.

## Live Demo

Open **`demo.html`** in any browser to see four rendered schematics side-by-side (no server needed).

---

## Quick start

### Node.js
```js
const {
  Schematic, Wire, Resistor, Capacitor, Ground, Source, Pin, Dot, shift
} = require('./svg_schematic.js');

const sch = new Schematic('out.svg', { pad: 25, background: 'white' });

const vin = new Source({ kind: 'sine', orient: 'v', C: [100, 200], name: 'Vin' });
const r1  = new Resistor({ orient: 'h', n: vin.p, name: 'R1', value: '1 kΩ' });
const c1  = new Capacitor({ orient: 'v', p: r1.p, name: 'C1', value: '100 nF' });

new Ground({ t: vin.n });
new Ground({ t: c1.n });
new Dot({ C: r1.p });

const svg = sch.close();   // writes out.svg, also returns the SVG string
```

### Browser
```html
<script src="svg_schematic.js"></script>
<script>
  const sch = new Schematic(null, { pad: 25, background: 'white' });
  const r = new Resistor({ orient: 'h', C: [100, 100], name: 'R1', value: '1 kΩ' });
  document.getElementById('my-div').innerHTML = sch.close();
</script>
```

---

## Run examples

```bash
node svg_schematic_example.js
# → writes rc_lowpass.svg, opamp_inv.svg, bjt_amp.svg
```

## Run tests

```bash
node test/test_components.js
```

---

## API

### `new Schematic(filename, options)`

| Option | Default | Description |
|---|---|---|
| `filename` | `'schematic.svg'` | Output file path (Node.js only; pass `null` in browser) |
| `pad` | `0` | Uniform padding around all components |
| `left_pad / right_pad / top_pad / bottom_pad` | `0` | Per-side padding |
| `line_width` | `1` | Default stroke width |
| `font_size` | `18` | Label font size |
| `font_family` | `'sans-serif'` | Label font family |
| `dot_radius` | `4` | Radius of junction dots |
| `background` | `'white'` | Background fill (`'none'` for transparent) |
| `outline` | `'none'` | Border stroke |

`sch.close()` — finalises the viewBox, writes the file (Node.js), returns the SVG string.

---

### Components

Every component accepts a **position key** (`C`, `N`, `S`, `E`, `W`, `NE`, `NW`, `SE`, `SW`, or any named **pin**) to place it relative to a known point — the easiest way to chain components together.

#### Passive

| Class | Key pins | Default orient |
|---|---|---|
| `Resistor` | `p` (+), `n` (−) | `'h'` |
| `Capacitor` | `p` (+), `n` (−) | `'v'` |
| `Inductor` | `p` (+), `n` (−) | `'h'` |
| `Diode` | `a` (anode), `c` (cathode) | `'h'` |

#### Semiconductor

| Class | Key pins | Options |
|---|---|---|
| `BJT` | `c`, `b`, `e` | `kind: 'npn' \| 'pnp'` |
| `MOS` | `d`, `g`, `s` | `kind: 'n' \| 'p'` |

#### Sources

```js
new Source({ kind: 'sine' | 'vdc' | 'idc' | 'noise' | 'cv' | 'ci' | 'sum' | 'mult' | 'empty', orient, C, name, value })
```

#### Amplifiers

```js
new Amp({ kind: 'se' | 'oa' | 'da' | 'comp', orient, C })
new Converter({ ... })   // same API as Amp, draws a pentagon body
new Gate({ kind: 'inv', orient, C })
```

Amp pins: `i`, `pi` (+in), `ni` (−in), `o`, `po`, `no`.

#### Annotations

```js
new Ground({ orient: 'v' | 'h' | '-v' | '-h', t: point })
new Pin({ kind: 'in' | 'out' | 'dot' | 'none', t: point, name })
new Dot({ C: point })          // junction dot
new Label({ kind: 'plain' | 'arrow' | 'slash' | 'dot', loc: 'n'|'s'|'e'|'w', C: point, name })
new Box({ orient, C, name, value, w, h })
new Switch({ kind: 'spst' | 'spdt', orient, C, dots: true })
new Crossing({ orient, C })
```

#### Wire

```js
new Wire(points, { kind: 'plain' | '|-' | '-|' | '|-|' | '-|-', color, line_width })
```

Manhattan routing: `|-` turns vertical-first, `-|` turns horizontal-first, `|-|` / `-|-` insert a mid-point jog.

---

### Coordinate utilities

```js
shift(p, dx, dy)        // [p[0]+dx, p[1]+dy]
shift_x(p, dx)
shift_y(p, dy)
with_x(p, x)            // replace x coordinate
with_y(p, y)
midpoint(p1, p2)
midpoint_x(p1, p2)
midpoint_y(p1, p2)
with_min_x / with_max_x / with_min_y / with_max_y
```

---

## Orient flags

| Flag | Meaning |
|---|---|
| `'h'` | horizontal (default for Resistor, Inductor) |
| `'v'` | vertical (default for Capacitor, Source, BJT) |
| `'\|'` | mirror left–right |
| `'-'` | mirror top–bottom |
| Combine: `'h\|'`, `'-v'`, etc. | flip + orientation |

---

## Compatibility

- **Node.js 8+** (no class fields, no nullish coalescing — all handled internally)
- All modern browsers (Chrome, Firefox, Safari, Edge)
- Zero dependencies

---

## Credits

Original Python library: [Kenneth S. Kundert](https://github.com/KenKundert/svg_schematic) (GPLv3+)  
JS port: [melvin-akino](https://github.com/melvin-akino)
