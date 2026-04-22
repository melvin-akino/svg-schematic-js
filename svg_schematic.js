'use strict';
// JavaScript port of https://github.com/KenKundert/svg_schematic
// Original: Copyright (C) 2018-2023 Kenneth S. Kundert (GPLv3+)

// ── Number formatting ─────────────────────────────────────────────────────────
function fmt(n) {
  if (typeof n !== 'number') return String(n);
  return parseFloat(n.toFixed(3));
}
function escapeXml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ── Coordinate utilities ──────────────────────────────────────────────────────
function shift(p, dx, dy) { return [p[0]+dx, p[1]+dy]; }
function shift_x(p, dx)   { return [p[0]+dx, p[1]]; }
function shift_y(p, dy)   { return [p[0], p[1]+dy]; }
function with_x(p1, a2)   { return [Array.isArray(a2) ? a2[0] : a2, p1[1]]; }
function with_y(p1, a2)   { return [p1[0], Array.isArray(a2) ? a2[1] : a2]; }
function with_min_x(p1, ...a) { return [a.length ? Math.min(...a.map(v=>Array.isArray(v)?v[0]:v)) : p1[0], p1[1]]; }
function with_max_x(p1, ...a) { return [a.length ? Math.max(...a.map(v=>Array.isArray(v)?v[0]:v)) : p1[0], p1[1]]; }
function with_min_y(p1, ...a) { return [p1[0], a.length ? Math.min(...a.map(v=>Array.isArray(v)?v[1]:v)) : p1[1]]; }
function with_max_y(p1, ...a) { return [p1[0], a.length ? Math.max(...a.map(v=>Array.isArray(v)?v[1]:v)) : p1[1]]; }
function midpoint(p1, p2)   { return [(p1[0]+p2[0])/2, (p1[1]+p2[1])/2]; }
function midpoint_x(p1, p2) { return [(p1[0]+p2[0])/2, p1[1]]; }
function midpoint_y(p1, p2) { return [p1[0], (p1[1]+p2[1])/2]; }

// ── SVG element builder ───────────────────────────────────────────────────────
class SVGElement {
  constructor(tag, attrs={}) {
    this.tag = tag;
    this.attrs = attrs;
    this.children = [];
    this._transforms = [];
    this._text = undefined;
  }
  add(child) { this.children.push(child); return child; }
  translate(x_or_pt, y) {
    if (Array.isArray(x_or_pt)) { [x_or_pt, y] = x_or_pt; }
    this._transforms.push(`translate(${fmt(x_or_pt)},${fmt(y)})`);
    return this;
  }
  scale(sx, sy) {
    this._transforms.push(`scale(${fmt(sx)},${fmt(sy===undefined?sx:sy)})`);
    return this;
  }
  rotate(angle, center) {
    if (center) this._transforms.push(`rotate(${fmt(angle)},${fmt(center[0])},${fmt(center[1])})`);
    else        this._transforms.push(`rotate(${fmt(angle)})`);
    return this;
  }
  _attrStr() {
    const all = {...this.attrs};
    if (this._transforms.length) all.transform = this._transforms.join(' ');
    const parts = Object.entries(all).map(([k,v]) => `${k.replace(/_/g,'-')}="${fmt(v)}"`);
    return parts.length ? ' '+parts.join(' ') : '';
  }
  render(ind='') {
    const a = this._attrStr();
    if (this._text !== undefined) return `${ind}<${this.tag}${a}>${escapeXml(this._text)}</${this.tag}>\n`;
    if (!this.children.length)   return `${ind}<${this.tag}${a}/>\n`;
    const inner = this.children.map(c=>c.render(ind+'  ')).join('');
    return `${ind}<${this.tag}${a}>\n${inner}${ind}</${this.tag}>\n`;
  }
}

class SVGPath extends SVGElement {
  constructor(attrs={}) { super('path', attrs); this._d=[]; }
  push(cmd, args) {
    if (!Array.isArray(args)) {
      this._d.push(`${cmd} ${fmt(args[0])},${fmt(args[1])}`);
    } else if (args.length && !Array.isArray(args[0])) {
      this._d.push(`${cmd} ${args.map(fmt).join(' ')}`);
    } else {
      this._d.push(`${cmd} ${args.map(p=>`${fmt(p[0])},${fmt(p[1])}`).join(' ')}`);
    }
    return this;
  }
  _attrStr() { this.attrs.d = this._d.join(' '); return super._attrStr(); }
}

// ── Schematic ─────────────────────────────────────────────────────────────────
// nvl(value, default) – like the ?? operator, works on Node.js < 14
function nvl(v, d) { return (v !== null && v !== undefined) ? v : d; }

class Schematic {
  // _current set as a class property below (Node.js 8 compat)
  constructor(filename, opts) {
    filename = nvl(filename, 'schematic.svg');
    opts = nvl(opts, {});
    this.filename    = filename;
    this.line_width  = nvl(opts.line_width,  1);
    this.font_size   = nvl(opts.font_size,   18);
    this.font_family = nvl(opts.font_family, 'sans-serif');
    this.dot_radius  = nvl(opts.dot_radius,  4);
    this.background  = nvl(opts.background,  'white');
    this.outline     = nvl(opts.outline,     'none');
    const pad = nvl(opts.pad, 0);
    this.left_pad   = nvl(opts.left_pad,   0) + pad;
    this.right_pad  = nvl(opts.right_pad,  0) + pad;
    this.top_pad    = nvl(opts.top_pad,    0) + pad;
    this.bottom_pad = nvl(opts.bottom_pad, 0) + pad;
    this._min_x=9999; this._min_y=9999; this._max_x=-9999; this._max_y=-9999;
    this._elements = [];
    this._viewbox  = null;
    Schematic._current = this;
    if (this.background !== 'none' || this.outline !== 'none') {
      this._bg_group = new SVGElement('g', {id:'bkgnd'});
      this._elements.push(this._bg_group);
    }
  }
  static get current() { return Schematic._current; }  // class property

  _update_bounds(x0,y0,x1,y1) {
    if (this._min_x>x0) this._min_x=x0;
    if (this._min_y>y0) this._min_y=y0;
    if (this._max_x<x1) this._max_x=x1;
    if (this._max_y<y1) this._max_y=y1;
  }

  g(attrs={})                    { return new SVGElement('g', attrs); }
  rect({insert,size,...a})       { return new SVGElement('rect',   {x:insert[0],y:insert[1],width:size[0],height:size[1],...a}); }
  line({start,end,...a})         { return new SVGElement('line',   {x1:start[0],y1:start[1],x2:end[0],y2:end[1],...a}); }
  circle({center,r,...a})        { return new SVGElement('circle', {cx:center[0],cy:center[1],r,...a}); }
  polyline(pts, a={})            { return new SVGElement('polyline',{points:pts.map(p=>`${fmt(p[0])},${fmt(p[1])}`).join(' '),...a}); }
  polygon(pts, a={})             { return new SVGElement('polygon', {points:pts.map(p=>`${fmt(p[0])},${fmt(p[1])}`).join(' '),...a}); }
  path(a={})                     { return new SVGPath(a); }
  text(content, {insert,...a})   { const el=new SVGElement('text',{x:insert[0],y:insert[1],...a}); el._text=content; return el; }
  add(el)                        { this._elements.push(el); return el; }

  close() {
    const lw = this.line_width;
    const min_x  = this._min_x - this.left_pad   - lw;
    const min_y  = this._min_y - this.bottom_pad  - lw;
    const width  = this._max_x + this.right_pad  + this.right_pad  - min_x + 2*lw;
    const height = this._max_y + this.top_pad    + this.bottom_pad - min_y + 2*lw;
    if (this._bg_group) {
      this._bg_group.add(this.rect({
        insert:[min_x,min_y], size:[width,height],
        fill:this.background, stroke:this.outline, stroke_width:1,
      }));
    }
    this._viewbox = [min_x, min_y, width, height];
    const svg = this.toSVG();
    if (typeof process!=='undefined' && process.versions && process.versions.node) {
      require('fs').writeFileSync(this.filename, svg, 'utf8');
    }
    Schematic._current = null;
    return svg;
  }

  toSVG() {
    const [vx,vy,vw,vh] = nvl(this._viewbox, [0,0,100,100]);
    const inner = this._elements.map(el=>el.render('  ')).join('');
    return `<?xml version="1.0" encoding="utf-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(vx)} ${fmt(vy)} ${fmt(vw)} ${fmt(vh)}" width="${fmt(vw)}" height="${fmt(vh)}">\n${inner}</svg>\n`;
  }
}

Schematic._current = null;  // static class property (Node.js 8 compat)

// ── Wire ──────────────────────────────────────────────────────────────────────
class Wire {
  constructor(points, {kind='plain', line_width=null, color='black', ...extra}={}) {
    const sch = Schematic.current;
    if (!sch) throw new Error('no active schematic');
    const lw = nvl(line_width, sch.line_width);
    for (const [x,y] of points) sch._update_bounds(x,y,x,y);
    this.b = points[0];
    this.e = points[points.length-1];
    this.m = midpoint(this.b, this.e);

    if (kind !== 'plain') {
      let prev = points[0], newPts=[prev];
      for (const p of points.slice(1)) {
        if (p[0]!==prev[0] && p[1]!==prev[1]) {
          if (kind==='|-')  newPts.push([prev[0], p[1]]);
          else if (kind==='-|') newPts.push([p[0], prev[1]]);
          else if (kind==='|-|') { const ym=(p[1]+prev[1])/2; newPts.push([prev[0],ym],[p[0],ym]); }
          else if (kind==='-|-') { const xm=(p[0]+prev[0])/2; newPts.push([xm,prev[1]],[xm,p[1]]); }
        }
        newPts.push(p); prev=p;
      }
      points = newPts;
    }
    const wire = sch.g({id:'wire'});
    wire.add(sch.polyline(points,{fill:'none',stroke_width:lw,stroke:color,stroke_linecap:'round',...extra}));
    sch.add(wire);
  }
}

// ── Tile base class ───────────────────────────────────────────────────────────
const UNIT_WIDTH=50, UNIT_HEIGHT=50;
const COORD_OFFSETS = {
  C:[0,0], N:[0,-1/2], NW:[-1/2,-1/2], W:[-1/2,0], SW:[-1/2,1/2],
  S:[0,1/2], SE:[1/2,1/2], E:[1/2,0], NE:[1/2,-1/2],
};

class Tile {
  get _coordOffsets() { return COORD_OFFSETS; }

  _update_bounds(x0,y0,x1,y1) { Schematic.current._update_bounds(x0,y0,x1,y1); }

  _init_tile() {
    const sch = Schematic.current;
    if (!sch) throw new Error('no active schematic');
    const [w,h] = this.size, [x0,y0] = this.center;
    this._update_bounds(x0-w/2, y0-h/2, x0+w/2, y0+h/2);
    this.symbol = sch.g({id:'symbol'});
    this.symbol.add(sch.rect({insert:[-w/2,-h/2],size:[w,h],stroke:'none',fill:'none'}));
    sch.add(this.symbol);
    this.textLayer = sch.g({id:'text'});
    sch.add(this.textLayer);
  }

  add_text(content, position, alignment) {
    const sch = Schematic.current;
    const [v,h] = alignment;
    let [px,py] = position;
    const yOff = {u:0.8, m:0.4, l:0}[v];
    if (yOff !== undefined) py += yOff * sch.font_size;
    const anchor = {l:'start', m:'middle', r:'end'}[h];
    const el = sch.text(String(content), {
      insert:[px,py],
      font_family: sch.font_family,
      font_size:   sch.font_size,
      fill:'black',
      ...(anchor ? {text_anchor:anchor} : {}),
    });
    this.textLayer.add(el);
  }

  set_coordinates(kwargs, pins={}, orient='', rotate='', h=2, w=2, extra=false) {
    w *= UNIT_WIDTH; h *= UNIT_HEIGHT;
    this.size = [w, h];

    // Scale pins
    const scaledPins={};
    for (const [k,v] of Object.entries(pins)) scaledPins[k]=[w*v[0], h*v[1]];
    this.pins = {...scaledPins};

    // Apply orientation to pins
    const rotPins={};
    for (const [name,[px,py]] of Object.entries(scaledPins)) {
      let x=px, y=py;
      if (rotate && orient.includes(rotate)) [x,y]=[y,-x];
      if (orient.includes('|')) x=-x;
      if (orient.includes('-')) y=-y;
      rotPins[name]=[x,y];
    }

    // Principle coordinates
    const offsets={};
    for (const [k,v] of Object.entries(this._coordOffsets)) offsets[k]=[w*v[0],h*v[1]];
    Object.assign(offsets, rotPins);

    // Find location specifier
    let x0=0, y0=0;
    const locKey = Object.keys(offsets).find(k => k in kwargs);
    if (locKey) {
      const off=offsets[locKey], loc=kwargs[locKey];
      delete kwargs[locKey];
      x0=loc[0]-off[0]; y0=loc[1]-off[1];
    }
    if ('off' in kwargs) { x0+=kwargs.off[0]; y0+=kwargs.off[1]; delete kwargs.off; }
    else { x0+=nvl(kwargs.xoff,0); y0+=nvl(kwargs.yoff,0); delete kwargs.xoff; delete kwargs.yoff; }

    this.center=[x0,y0];
    for (const [k,v] of Object.entries(offsets)) this[k]=[v[0]+x0,v[1]+y0];
    if (extra) return kwargs;
  }
}

// ── Resistor ──────────────────────────────────────────────────────────────────
class Resistor extends Tile {
  constructor({orient='h', name=null, value=null, nudge=5, ...kwargs}={}) {
    super();
    this.set_coordinates(kwargs,{p:[1/2,0],n:[-1/2,0]},orient,'v');
    this._init_tile();
    const sch=Schematic.current, [w,h]=this.size, lw=sch.line_width;
    const dr=Math.max(2*lw,sch.dot_radius), dx=5, dy=10, N=6;
    const p=this.pins.p, n=this.pins.n;
    this.symbol.add(sch.rect({insert:[-w/2+dr,-2*lw],size:[w-2*dr,4*lw],stroke:'none',fill:sch.background}));
    const path=[n];
    let x=-dx*N;
    for (let i=0;i<N;i++) {
      path.push([x,0],[x+dx,(i%2?dy:-dy)]);
      x+=2*dx;
      path.push([x,0]);
    }
    path.push(p);
    this.symbol.add(sch.polyline(path,{fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('v')) this.symbol.rotate(-90);
    if (orient.includes('v')) {
      if (name)  this.add_text(name,  shift(this.center,1.5*dy,-nudge),'ll');
      if (value) this.add_text(value, shift(this.center,1.5*dy, nudge),'ul');
    } else {
      if (name)  this.add_text(name,  shift(this.center,0,-2*dy),'lm');
      if (value) this.add_text(value, shift(this.center,0, 2*dy),'um');
    }
  }
}

// ── Capacitor ─────────────────────────────────────────────────────────────────
class Capacitor extends Tile {
  constructor({orient='v', name=null, value=null, nudge=5, ...kwargs}={}) {
    super();
    this.set_coordinates(kwargs,{p:[0,-1/2],n:[0,1/2]},orient,'h');
    this._init_tile();
    const sch=Schematic.current, [w,h]=this.size, lw=sch.line_width;
    const dr=Math.max(2*lw,sch.dot_radius), gap=15, dgap=5, cw=40;
    const p=this.pins.p, n=this.pins.n;
    this.symbol.add(sch.rect({insert:[-2*lw,-h/2+dr],size:[4*lw,w-2*dr],stroke:'none',fill:sch.background}));
    this.symbol.add(sch.line({start:p,           end:[0,-gap/2],         fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    this.symbol.add(sch.line({start:[0,gap/2-dgap],end:n,                fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    this.symbol.add(sch.line({start:[-cw/2,-gap/2],end:[cw/2,-gap/2],   fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    const bp=sch.path({fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'});
    bp.push('M',[-cw/2,+gap/2]);
    bp.push('c',[[cw/4,-1.5*dgap],[3*cw/4,-1.5*dgap],[cw,0]]);
    this.symbol.add(bp);
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('h')) this.symbol.rotate(-90);
    if (orient.includes('h')) {
      if (name)  this.add_text(name,  shift(this.center, gap,-nudge),'ll');
      if (value) this.add_text(value, shift(this.center, gap, nudge),'ul');
    } else {
      if (name)  this.add_text(name,  shift(this.center, nudge,-gap),'ll');
      if (value) this.add_text(value, shift(this.center, nudge, gap),'ul');
    }
  }
}

// ── Inductor ──────────────────────────────────────────────────────────────────
class Inductor extends Tile {
  constructor({orient='h', name=null, value=null, nudge=5, ...kwargs}={}) {
    super();
    this.set_coordinates(kwargs,{p:[1/2,0],n:[-1/2,0]},orient,'v');
    this._init_tile();
    const sch=Schematic.current, [w,h]=this.size, lw=sch.line_width;
    const dr=Math.max(2*lw,sch.dot_radius);
    const xinc=20, xdec=-5, ypeak=15, ytrough=-10, N=4, dy=5;
    const p=this.pins.p, n=this.pins.n;
    this.symbol.add(sch.rect({insert:[-w/2+dr,-2*lw],size:[w-2*dr,4*lw],stroke:'none',fill:sch.background}));
    let cx=-xinc*(N/2-0.5);
    const coil=sch.path({fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'});
    coil.push('M',n);
    coil.push('L',[cx,0]);
    const curve=[];
    for (let i=0;i<N;i++) {
      curve.push(cx,-ypeak, cx+xinc,-ypeak, cx+xinc,0, cx+xinc,-ytrough, cx+xinc+xdec,-ytrough, cx+xinc+xdec,0);
      cx+=xinc+xdec;
    }
    coil.push('C',curve.slice(0,-6));
    coil.push('L',p);
    this.symbol.add(coil);
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('v')) this.symbol.rotate(-90);
    if (orient.includes('v')) {
      const [just,xn]=orient.includes('|') ? ['r',ytrough-nudge] : ['l',-ytrough+nudge];
      if (name)  this.add_text(name,  shift(this.center,xn,-nudge),'l'+just);
      if (value) this.add_text(value, shift(this.center,xn, nudge),'u'+just);
    } else {
      if (name)  this.add_text(name,  shift(this.center,0,-ypeak-dy),'lm');
      if (value) this.add_text(value, shift(this.center,0, ypeak+dy),'um');
    }
  }
}

// ── Diode ─────────────────────────────────────────────────────────────────────
class Diode extends Tile {
  constructor({orient='h', name=null, value=null, nudge=5, color='black', ...kwargs}={}) {
    super();
    this.set_coordinates(kwargs,{a:[0,-1/2],c:[0,1/2]},orient,'h');
    this._init_tile();
    const sch=Schematic.current, [w,h]=this.size, lw=sch.line_width;
    const dr=Math.max(2*lw,sch.dot_radius), dh=35, dw=40;
    const a=this.pins.a, c=this.pins.c;
    this.symbol.add(sch.rect({insert:[-2*lw,-h/2+dr],size:[4*lw,w-2*dr],stroke:'none',fill:sch.background}));
    this.symbol.add(sch.line({start:a,end:[0,-dh/2],fill:'none',stroke_width:lw,stroke:color,stroke_linecap:'round'}));
    this.symbol.add(sch.line({start:[0,dh/2],end:c,fill:'none',stroke_width:lw,stroke:color,stroke_linecap:'round'}));
    this.symbol.add(sch.line({start:[-dw/2,dh/2],end:[dw/2,dh/2],fill:'none',stroke_width:lw,stroke:color,stroke_linecap:'round'}));
    this.symbol.add(sch.polygon([[0,dh/2],[-dw/2,-dh/2],[dw/2,-dh/2]],{fill:'none',stroke_width:lw,stroke:color,stroke_linecap:'round'}));
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('h')) this.symbol.rotate(-90);
    if (orient.includes('h')) {
      if (name)  this.add_text(name,  shift(this.center,dh/2+nudge,-nudge),'ll');
      if (value) this.add_text(value, shift(this.center,dh/2+nudge, nudge),'ul');
    } else {
      if (name)  this.add_text(name,  shift(this.center,nudge/2,-dh/2-nudge),'ll');
      if (value) this.add_text(value, shift(this.center,nudge/2, dh/2+nudge),'ul');
    }
  }
}

// ── BJT ───────────────────────────────────────────────────────────────────────
class BJT extends Tile {
  constructor({kind='npn', orient='v', name=null, value=null, nudge=5, ...kwargs}={}) {
    super();
    const isPNP = kind[0].toLowerCase()==='p';
    const pins = isPNP
      ? {c:[1/2,1/2],b:[-1/2,0],e:[1/2,-1/2]}
      : {c:[1/2,-1/2],b:[-1/2,0],e:[1/2,1/2]};
    this.set_coordinates(kwargs,pins,orient,'h');
    this._init_tile();
    const sch=Schematic.current, [w,h]=this.size, lw=sch.line_width;
    const dr=Math.max(2*lw,sch.dot_radius), aw=12, ah=30;
    let c=this.pins.c, b=this.pins.b, e=this.pins.e;
    if (isPNP) [c,e]=[e,c];
    this.symbol.add(sch.rect({insert:[w/2-2*lw,-h/2+dr],size:[4*lw,h-2*dr],stroke:'none',fill:sch.background}));
    this.symbol.add(sch.polyline([c,[w/2,-3*h/8],[0,-h/4],[0,h/4],[w/2,3*h/8],e],{fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    this.symbol.add(sch.line({start:[0,-3*h/8],end:[0,3*h/8],fill:'none',stroke_width:3*lw,stroke:'black',stroke_linecap:'square'}));
    this.symbol.add(sch.line({start:b,end:[0,0],fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    if (kind) {
      const ax0=w/4, rotA=180*Math.atan2(1/8,1/2)/Math.PI;
      let ay0,aleft,aright,rot;
      if (isPNP) { ay0=-h/4; aleft=ax0+ah/2; aright=ax0-ah/2; rot=-rotA; }
      else        { ay0=h/4;  aleft=ax0-ah/2; aright=ax0+ah/2; rot=rotA;  }
      const arrow=sch.polygon([[aleft,ay0-aw/2],[aright,ay0],[aleft,ay0+aw/2]],{fill:'black',stroke:'none'});
      arrow.rotate(rot,[0,ay0]);
      this.symbol.add(arrow);
    }
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('h')) this.symbol.rotate(-90);
    if (orient.includes('h')) {
      const [nj,vj,off,nd] = orient.includes('-') ? ['um','lm',h/2,nudge] : ['lm','um',-h/2,-nudge];
      if (name)  this.add_text(name,  shift(this.center,0,nd),nj);
      if (value) this.add_text(value, shift(this.center,0,off-nd),vj);
    } else {
      const [xj,xn] = orient.includes('|') ? ['r',-nudge] : ['l',nudge];
      if (name && value) this.add_text(name,  shift(this.center,xn,-nudge),'l'+xj);
      else if (name)     this.add_text(name,  shift(this.center,xn,0),     'm'+xj);
      if (value)         this.add_text(value, shift(this.center,xn, nudge),'u'+xj);
    }
  }
}

// ── MOS ───────────────────────────────────────────────────────────────────────
class MOS extends Tile {
  constructor({kind='n', orient='v', name=null, value=null, nudge=5, ...kwargs}={}) {
    super();
    const isPMOS = kind[0].toLowerCase()==='p';
    const pins = isPMOS
      ? {d:[1/2,1/2],g:[-1/2,0],s:[1/2,-1/2]}
      : {d:[1/2,-1/2],g:[-1/2,0],s:[1/2,1/2]};
    this.set_coordinates(kwargs,pins,orient,'h');
    this._init_tile();
    const sch=Schematic.current, [w,h]=this.size, lw=sch.line_width;
    const dr=Math.max(2*lw,sch.dot_radius), aw=12, ah=30;
    let d=this.pins.d, g=this.pins.g, s=this.pins.s;
    if (isPMOS) [d,s]=[s,d];
    this.symbol.add(sch.rect({insert:[w/2-2*lw,-h/2+dr],size:[4*lw,h-2*dr],stroke:'none',fill:sch.background}));
    this.symbol.add(sch.polyline([d,[w/2,-h/4],[0,-h/4],[0,h/4],[w/2,h/4],s],{fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    this.symbol.add(sch.line({start:[0,-3*h/8],end:[0,3*h/8],fill:'none',stroke_width:2*lw,stroke:'black',stroke_linecap:'square'}));
    this.symbol.add(sch.line({start:[-w/8,-h/4],end:[-w/8,h/4],fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'square'}));
    this.symbol.add(sch.line({start:g,end:[-w/8,0],fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    if (kind) {
      const ax0=w/4;
      let ay0,aleft,aright;
      if (isPMOS) { ay0=-h/4; aleft=ax0+ah/2; aright=ax0-ah/2; }
      else        { ay0=h/4;  aleft=ax0-ah/2; aright=ax0+ah/2; }
      this.symbol.add(sch.polygon([[aleft,ay0-aw/2],[aright,ay0],[aleft,ay0+aw/2]],{fill:'black',stroke:'none'}));
    }
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('h')) this.symbol.rotate(-90);
    if (orient.includes('h')) {
      const [nj,vj,off,nd]=orient.includes('-')?['um','lm',h/2,nudge]:['lm','um',-h/2,-nudge];
      if (name)  this.add_text(name,  shift(this.center,0,nd),nj);
      if (value) this.add_text(value, shift(this.center,0,off-nd),vj);
    } else {
      const [xj,xn]=orient.includes('|')?['r',-nudge]:['l',nudge];
      if (name && value) this.add_text(name,  shift(this.center,xn,-nudge),'l'+xj);
      else if (name)     this.add_text(name,  shift(this.center,xn,0),     'm'+xj);
      if (value)         this.add_text(value, shift(this.center,xn, nudge),'u'+xj);
    }
  }
}

// ── Amp ───────────────────────────────────────────────────────────────────────
class Amp extends Tile {
  constructor({kind='se', orient='h', name=null, value=null, w=2, h=2, ...kwargs}={}) {
    super();
    const pins={i:[-1/2,0],pi:[-1/2,-1/4],ni:[-1/2,1/4],o:[1/2,0],po:[1/2,1/4],no:[1/2,-1/4]};
    this.set_coordinates(kwargs,pins,orient,'v',h,w);
    this._init_tile();
    const sch=Schematic.current;
    const [sw,sh]=this.size, lw=sch.line_width, ss=14, delta=5;
    let nudge=0, out_x;
    const isConverter = this instanceof Converter;
    if (isConverter) {
      this.symbol.add(sch.polygon([[sw/2,0],[0,-sh/2],[-sw/2,-sh/2],[-sw/2,sh/2],[0,sh/2]],
        {fill:sch.background,stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
      out_x=sw/4;
    } else {
      this.symbol.add(sch.polygon([[sw/2,0],[-sw/2,-sh/2],[-sw/2,sh/2]],
        {fill:sch.background,stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
      out_x=0;
    }
    if (['oa','da','comp'].includes(kind)) {
      this.symbol.add(sch.line({start:[-sw/2+delta,sh/4],end:[-sw/2+delta+ss,sh/4],stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:[-sw/2+delta,-sh/4],end:[-sw/2+delta+ss,-sh/4],stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:[-sw/2+delta+ss/2,-sh/4+ss/2],end:[-sw/2+delta+ss/2,-sh/4-ss/2],stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    }
    if (kind==='da') {
      this.symbol.add(sch.line({start:[out_x-2*ss+delta,-sh/4],end:[out_x-ss+delta,-sh/4],stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:[out_x-2*ss+delta,sh/4], end:[out_x-ss+delta,sh/4], stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:[out_x-3*ss/2+delta,sh/4+ss/2-1],end:[out_x-3*ss/2+delta,sh/4-ss/2],stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:[out_x,sh/4],end:[sw/2,sh/4],stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:[out_x,-sh/4],end:[sw/2,-sh/4],stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    }
    if (kind==='comp') {
      nudge+=10;
      this.symbol.add(sch.polyline(
        [[-sw/2+sw/8-delta,sh/8],[-sw/2+sw/8,sh/8],[-sw/2+sw/8,-sh/8],[-sw/2+sw/8+delta,-sh/8]],
        {fill:'none',stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    }
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('v')) this.symbol.rotate(-90);
    if (name) {
      if (orient.includes('v')) {
        const nd=orient.includes('-')?-sh/8:sh/8;
        this.add_text(name,shift(this.center,0,nd),'mm');
      } else {
        const nd=orient.includes('|')?sw/8-nudge:-sw/8+nudge;
        this.add_text(name,shift(this.center,nd,0),'mm');
      }
    }
  }
}
class Converter extends Amp {}

// ── Gate ──────────────────────────────────────────────────────────────────────
class Gate extends Tile {
  constructor({kind='inv', orient='h', name=null, value=null, ...kwargs}={}) {
    super();
    this.set_coordinates(kwargs,{i:[-1/2,0],o:[1/2,0]},orient,'v');
    this._init_tile();
    const sch=Schematic.current, [w,h]=this.size, lw=sch.line_width;
    const r=8, ix=55, iy=70;
    if (kind!=='inv') throw new Error(`Gate kind '${kind}' not implemented`);
    this.symbol.add(sch.polygon([[ix/2-r,0],[-ix/2-r,-iy/2],[-ix/2-r,iy/2]],{fill:sch.background,stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    this.symbol.add(sch.circle({center:[ix/2,0],r,fill:sch.background,stroke_width:lw,stroke:'black'}));
    this.symbol.add(sch.line({start:[-w/2,0],end:[-ix/2-r,0],stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    this.symbol.add(sch.line({start:[w/2,0],end:[ix/2+r,0],stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('v')) this.symbol.rotate(-90);
    if (name) {
      if (orient.includes('v')) { const nd=orient.includes('-')?-h/8:h/8; this.add_text(name,shift(this.center,0,nd),'mm'); }
      else { const nd=orient.includes('|')?w/8:-w/8; this.add_text(name,shift(this.center,nd,0),'mm'); }
    }
  }
}

// ── Ground ────────────────────────────────────────────────────────────────────
class Ground extends Tile {
  constructor({orient='v', name=null, nudge=5, ...kwargs}={}) {
    super();
    this.set_coordinates(kwargs,{t:[0,0]},orient,'h',1,1);
    this._init_tile();
    const sch=Schematic.current, [w,h]=this.size, lw=sch.line_width, sc=0.4;
    this.symbol.add(sch.polyline([[0,0],[sc*w,0],[0,sc*h],[-sc*w,0],[0,0]],
      {fill:sch.background,stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('h')) this.symbol.rotate(-90);
    if (name) {
      let xn=0,yn=0,just;
      if (orient.includes('h')) { xn=orient.includes('|')?-nudge:nudge; just=orient.includes('|')?'mr':'ml'; }
      else { yn=orient.includes('-')?-nudge:nudge; just=orient.includes('-')?'lm':'um'; }
      this.add_text(name,shift(this.center,xn,yn),just);
    }
  }
}

// ── Source ────────────────────────────────────────────────────────────────────
const SOURCE_COORD_OFFSETS={
  C:[0,0],N:[0,-1/4],NW:[-0.70711/4,-0.70711/4],W:[-1/4,0],SW:[-0.70711/4,0.70711/4],
  S:[0,1/4],SE:[0.70711/4,0.70711/4],E:[1/4,0],NE:[0.70711/4,-0.70711/4],
};
class Source extends Tile {
  get _coordOffsets() { return SOURCE_COORD_OFFSETS; }
  constructor({kind='empty', orient='v', name=null, value=null, color='black', nudge=5, ...kwargs}={}) {
    super();
    this.set_coordinates(kwargs,{p:[1/2,0],n:[-1/2,0]},orient,'v');
    this._init_tile();
    const sch=Schematic.current, [w]=this.size, lw=sch.line_width;
    const r=w/4, dr=5*w/16, elong=w/16, ss=14, arw=5;
    let src_t,src_b;
    if (['cv','ci'].includes(kind)) {
      this.symbol.add(sch.polygon([[0,-dr-elong],[dr-elong,0],[0,dr+elong],[-dr+elong,0]],
        {fill:sch.background,stroke_width:lw,stroke:color,stroke_linecap:'round'}));
      src_t=[0,-dr-elong]; src_b=[0,dr+elong];
    } else {
      this.symbol.add(sch.circle({center:[0,0],r,fill:sch.background,stroke_width:lw,stroke:color}));
      src_t=[0,-r]; src_b=[0,r];
    }
    if (!['sum','mult'].includes(kind)) {
      this.symbol.add(sch.line({start:src_t,end:[0,-w/2],stroke_width:lw,stroke:color,stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:src_b,end:[0, w/2],stroke_width:lw,stroke:color,stroke_linecap:'round'}));
    }
    if (['vdc','cv'].includes(kind)) {
      this.symbol.add(sch.line({start:[-ss/2,r/2],end:[ss/2,r/2],stroke_width:lw,stroke:color,stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:[-ss/2,-r/2],end:[ss/2,-r/2],stroke_width:lw,stroke:color,stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:[0,-r/2+ss/2],end:[0,-r/2-ss/2],stroke_width:lw,stroke:color,stroke_linecap:'round'}));
    } else if (['idc','ci'].includes(kind)) {
      this.symbol.add(sch.polygon([[0,-3*r/4],[0,r/4],[arw,r/4],[0,3*r/4],[-arw,r/4],[0,r/4]],
        {fill:color,stroke_width:lw,stroke:color,stroke_linecap:'round'}));
    } else if (kind==='sine') {
      const sine=sch.path({fill:'none',stroke_width:lw,stroke:color,stroke_linecap:'round'});
      sine.push('M',[-12*r/16,0]);
      sine.push('C',[[-9*r/16,-r/2],[-3*r/16,-r/2],[0,0],[3*r/16,r/2],[9*r/16,r/2],[12*r/16,0]]);
      this.symbol.add(sine);
    } else if (kind==='noise') {
      const rw=[[-1,-0.76],[-0.96,-0.29],[-0.92,0.19],[-0.88,0.62],[-0.84,-0.8],[-0.8,-0.71],[-0.76,0.35],[-0.72,0.54],[-0.68,0.87],[-0.64,0.02],[-0.6,-0.42],[-0.56,0.59],[-0.52,0.08],[-0.48,-0.87],[-0.44,0.34],[-0.4,0],[-0.36,-0.55],[-0.32,0.77],[-0.28,-0.41],[-0.24,0.66],[-0.2,-0.42],[-0.16,-0.1],[-0.12,0.25],[-0.08,-0.95],[-0.04,0.52],[0,0.9],[0.04,0.98],[0.08,-0.79],[0.12,0.43],[0.16,-0.4],[0.2,-0.92],[0.24,0.82],[0.28,-0.42],[0.32,0.1],[0.36,0.52],[0.4,0.85],[0.44,-0.97],[0.48,0.48],[0.52,0.18],[0.56,0.94],[0.6,0.91],[0.64,0.19],[0.68,-0.26],[0.72,-0.47],[0.76,1],[0.8,0.7],[0.84,-0.67],[0.88,0.1],[0.92,-0.84],[0.96,0.78],[1,-0.95]];
      this.symbol.add(sch.polyline(rw.map(([x,y])=>[3*r*x/4,r*y/3]),{fill:'none',stroke_width:lw,stroke:color,stroke_linecap:'round'}));
    } else if (kind==='sum') {
      this.symbol.add(sch.line({start:[-r/2,0],end:[r/2,0],stroke_width:lw,stroke:color,stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:[0,-r/2],end:[0,r/2],stroke_width:lw,stroke:color,stroke_linecap:'round'}));
    } else if (kind==='mult') {
      this.symbol.add(sch.line({start:[-0.71*r/2,-0.71*r/2],end:[0.71*r/2,0.71*r/2],stroke_width:lw,stroke:color,stroke_linecap:'round'}));
      this.symbol.add(sch.line({start:[0.71*r/2,-0.71*r/2],end:[-0.71*r/2,0.71*r/2],stroke_width:lw,stroke:color,stroke_linecap:'round'}));
    } else if (kind!=='empty') {
      throw new Error(`Source kind '${kind}' not implemented`);
    }
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('h')) this.symbol.rotate(-90);
    if (orient.includes('h')) {
      if (name)  this.add_text(name,  shift(this.center,r+nudge,-nudge),'ll');
      if (value) this.add_text(value, shift(this.center,r+nudge, nudge),'ul');
    } else {
      if (name)  this.add_text(name,  shift(this.center,nudge,-r-nudge),'ll');
      if (value) this.add_text(value, shift(this.center,nudge, r+nudge),'ul');
    }
  }
}

// ── Pin / Dot ─────────────────────────────────────────────────────────────────
class Pin extends Tile {
  constructor({kind=null, orient='v', name=null, value=null, w=1, h=1, color='black', nudge=5, ...kwargs}={}) {
    super();
    if (kind===null) kind = nvl(new.target && new.target.DEFAULT_KIND, Pin.DEFAULT_KIND);
    this.set_coordinates(kwargs,{t:[0,0]},orient,'v',h,w);
    this._init_tile();
    const sch=Schematic.current, r=sch.dot_radius, lw=sch.line_width;
    if (kind!=='none') {
      const cx = kind==='in'?-r : kind==='out'?r : 0;
      this.symbol.add(sch.circle({center:[cx,0],r,
        fill:kind==='dot'?color:sch.background,stroke_width:lw,stroke:color}));
    }
    this.symbol.translate(this.center);
    const xn=r+nudge;
    if (kind==='out' && name)      this.add_text(name,shift(this.center,2*r+nudge,0),'ml');
    else if (kind==='in' && name)  this.add_text(name,shift(this.center,-(2*r+nudge),0),'mr');
    else {
      const [xk,just]=orient.includes('|')?[-xn,'r']:[xn,'l'];
      if (name)  this.add_text(name,  shift(this.center,xk,-nudge),'l'+just);
      if (value) this.add_text(value, shift(this.center,xk, nudge),'u'+just);
    }
  }
}
Pin.DEFAULT_KIND = 'out';   // static class property (Node.js 8 compat)

class Dot extends Pin {}
Dot.DEFAULT_KIND = 'dot';

// ── Label ─────────────────────────────────────────────────────────────────────
class Label extends Tile {
  constructor({kind='plain', loc='c', orient='h', name=null, w=1, h=1, color='black', nudge=5, ...kwargs}={}) {
    super();
    this.set_coordinates(kwargs,{},orient,'v',h,w);
    this._init_tile();
    const sch=Schematic.current, lw=sch.line_width, r=sch.dot_radius;
    const aw=12, ah=30, sl=12;
    let xn=nudge, yn=nudge;
    if (kind==='arrow') {
      this.symbol.add(sch.polygon([[ah/2,0],[-ah/2,aw/2],[-ah/2,-aw/2]],{fill:color,stroke:'none'}));
      yn+=aw/2;
    } else if (kind==='arrow|') {
      this.symbol.add(sch.polygon([[0,0],[-ah,aw/2],[-ah,-aw/2]],{fill:color,stroke:'none'}));
      yn+=aw/2;
    } else if (kind==='slash') {
      this.symbol.add(sch.line({start:[-sl/2,sl/2],end:[sl/2,-sl/2],stroke_width:lw,stroke:color}));
      yn+=sl/2;
    } else if (kind==='dot') {
      this.symbol.add(sch.circle({center:[0,0],r,fill:color,stroke_width:lw,stroke:color}));
      yn+=r; xn+=r;
    }
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('v')) this.symbol.rotate(-90);
    if (name) {
      const l=loc.toLowerCase();
      let dx=0,dy=0,vj='m',hj='m';
      if (l.includes('n')) { dy=-yn; vj='l'; }
      if (l.includes('s')) { dy= yn; vj='u'; }
      if (l.includes('e')) { dx= xn; hj='l'; }
      if (l.includes('w')) { dx=-xn; hj='r'; }
      this.add_text(name,shift(this.center,dx,dy),vj+hj);
    }
  }
}

// ── Box ───────────────────────────────────────────────────────────────────────
class Box extends Tile {
  constructor({orient='h', name=null, value=null, nudge=5, line_width=null, background=null, w=2, h=1.5, ...kwargs}={}) {
    super();
    const pins={i:[-1/2,0],pi:[-1/2,-1/4],ni:[-1/2,1/4],o:[1/2,0],po:[1/2,-1/4],no:[1/2,1/4]};
    const extra=this.set_coordinates(kwargs,pins,orient,'v',h,w,true);
    this._init_tile();
    const sch=Schematic.current, [sw,sh]=this.size;
    const lw=nvl(line_width,sch.line_width), fill=nvl(background,sch.background);
    this.symbol.add(sch.rect({insert:[-sw/2,-sh/2],size:[sw,sh],fill,stroke_width:lw,stroke:'black',...(extra||{})}));
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('v')) this.symbol.rotate(-90);
    if (value) {
      if (name)  this.add_text(name,  shift(this.center,0,-nudge),'lm');
      this.add_text(value,shift(this.center,0,nudge),'um');
    } else if (name) {
      this.add_text(name,shift(this.center,0,0),'mm');
    }
  }
}

// ── Switch ────────────────────────────────────────────────────────────────────
class Switch extends Tile {
  constructor({kind='spst', orient='h', name=null, value=null, dots=false, nudge=5, ...kwargs}={}) {
    super();
    const pins={i:[-1/2,0],o:[1/2,0],ot:[1/2,-1/4],ob:[1/2,1/4]};
    this.set_coordinates(kwargs,pins,orient,'v');
    this._init_tile();
    const sch=Schematic.current, [w,h]=this.size, lw=sch.line_width, r=3;
    const i=this.pins.i, o=this.pins.o, ot=this.pins.ot, ob=this.pins.ob;
    const sep=h/2, gap=w/2;
    this.symbol.add(sch.rect({insert:[-gap/2,-sep/2-2*lw],size:[gap,sep+4*lw],stroke:'none',fill:sch.background}));
    this.symbol.add(sch.line({start:[-gap/2,0],end:[gap/2,-sep/2],stroke_width:lw,stroke:'black',stroke_linecap:'round'}));
    if (dots) this.symbol.add(sch.circle({center:[-gap/2,0],r,fill:'black',stroke_width:lw,stroke:'black'}));
    this.symbol.add(sch.line({start:i,end:[-gap/2,0],stroke_width:lw,stroke:'black'}));
    if (kind==='spdt') {
      if (dots) this.symbol.add(sch.circle({center:[gap/2,-sep/2],r,fill:'black',stroke_width:lw,stroke:'black'}));
      this.symbol.add(sch.line({start:ot,end:[gap/2,-sep/2],stroke_width:lw,stroke:'black'}));
      if (dots) this.symbol.add(sch.circle({center:[gap/2,sep/2],r,fill:'black',stroke_width:lw,stroke:'black'}));
      this.symbol.add(sch.line({start:ob,end:[gap/2,sep/2],stroke_width:lw,stroke:'black'}));
    } else {
      if (dots) this.symbol.add(sch.circle({center:[gap/2,0],r,fill:'black',stroke_width:lw,stroke:'black'}));
      this.symbol.add(sch.line({start:o,end:[gap/2,0],stroke_width:lw,stroke:'black'}));
    }
    this.symbol.translate(this.center);
    if (orient.includes('|')) this.symbol.scale(-1,1);
    if (orient.includes('-')) this.symbol.scale(1,-1);
    if (orient.includes('v')) this.symbol.rotate(-90);
    if (orient.includes('v')) {
      const [hj,nd]=orient.includes('|')?['r',-nudge]:['l',nudge];
      const off=orient.includes('-')?gap/2+r:-gap/2-r;
      if (value) { this.add_text(value,shift(this.center,nd,-(off+nudge)),'u'+hj); }
      const dy=value?off+nudge:0;
      const vj=value?'l':'m';
      if (name) this.add_text(name,shift(this.center,nd,-dy),vj+hj);
    } else {
      const [vj,nd]=orient.includes('-')?['l',-nudge]:['u',nudge];
      if (value) { const dx=gap/2+r+nudge; this.add_text(value,shift(this.center,dx,nd),vj+'l'); }
      const dx=value?gap/2+r+nudge:0;
      const hj=value?'r':'m';
      if (name) this.add_text(name,shift(this.center,-dx,nd),vj+hj);
    }
  }
}

// ── Crossing ──────────────────────────────────────────────────────────────────
class Crossing extends Tile {
  constructor({orient='h', w=1, h=1, pass_under=null, ...kwargs}={}) {
    super();
    const pins={pi:[-1/2,-1/2],ni:[-1/2,1/2],po:[1/2,1/2],no:[1/2,-1/2]};
    this.set_coordinates(kwargs,pins,orient,'v',h,w);
    this._init_tile();
    const sch=Schematic.current, [sw,sh]=this.size, lw=sch.line_width, r=3;
    this.symbol.add(sch.rect({insert:[-sw/2,-sh/2],size:[sw,sh],stroke:sch.background,stroke_width:2*lw,fill:sch.background}));
    this.symbol.add(sch.line({start:[-sw/2,sh/2],end:[sw/2,-sh/2],stroke_width:lw,stroke:'black'}));
    this.symbol.add(sch.circle({center:[0,0],r,stroke:'none',fill:nvl(pass_under,sch.background)}));
    this.symbol.add(sch.line({start:[-sw/2,-sh/2],end:[sw/2,sh/2],stroke_width:lw,stroke:'black'}));
    this.symbol.translate(this.center);
  }
}

// ── Exports ───────────────────────────────────────────────────────────────────
const exports_ = {
  Schematic, Wire,
  Resistor, Capacitor, Inductor, Diode, BJT, MOS,
  Amp, Converter, Gate, Ground, Source,
  Pin, Dot, Label, Box, Switch, Crossing,
  shift, shift_x, shift_y, with_x, with_y,
  with_min_x, with_max_x, with_min_y, with_max_y,
  midpoint, midpoint_x, midpoint_y,
};

if (typeof module !== 'undefined' && module.exports) module.exports = exports_;
if (typeof globalThis !== 'undefined') Object.assign(globalThis, exports_);
