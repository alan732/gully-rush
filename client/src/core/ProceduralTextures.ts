import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!];
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createAsphaltPbrSet(): PbrTextureSet {
  const size = 1024;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cRough, rCtx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);

  ctx.fillStyle = '#2e3138';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d8'; // ~0.83 dry roughness
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle tire-wear tracks (slightly smoother, darker)
  for (const tx of [220, 340, 680, 800]) {
    ctx.fillStyle = 'rgba(18, 20, 24, 0.22)';
    ctx.fillRect(tx - 38, 0, 76, size);
    rCtx.fillStyle = 'rgba(120, 120, 120, 0.35)';
    rCtx.fillRect(tx - 38, 0, 76, size);
  }

  // Fine mineral aggregate speckles across diffuse, roughness, bump
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const s = 1 + Math.random() * 2.4;
    const v = 34 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, s, s);
    const bv = 95 + Math.floor(Math.random() * 75);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, s, s);
  }

  // Soft radial road dust wear & subtle oil smears (no hard circular edges!)
  for (let i = 0; i < 36; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const rad = 32 + Math.random() * 82;
    const isOil = i < 8;
    const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
    if (isOil) {
      g.addColorStop(0, 'rgba(12, 13, 16, 0.22)');
      g.addColorStop(1, 'rgba(12, 13, 16, 0)');
    } else {
      g.addColorStop(0, 'rgba(168, 136, 98, 0.08)');
      g.addColorStop(1, 'rgba(168, 136, 98, 0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    if (isOil) {
      const rg = rCtx.createRadialGradient(px, py, 2, px, py, rad * 0.7);
      rg.addColorStop(0, 'rgba(42, 42, 42, 0.55)');
      rg.addColorStop(1, 'rgba(42, 42, 42, 0)');
      rCtx.fillStyle = rg;
      rCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
  }

  // Fine hairline asphalt cracks
  ctx.strokeStyle = 'rgba(14, 15, 18, 0.55)';
  bCtx.strokeStyle = 'rgba(20, 20, 20, 0.85)';
  ctx.lineWidth = 1.6;
  bCtx.lineWidth = 2.0;
  for (let c = 0; c < 14; c++) {
    let x = Math.random() * size;
    let y = Math.random() * size;
    ctx.beginPath();
    bCtx.beginPath();
    ctx.moveTo(x, y);
    bCtx.moveTo(x, y);
    for (let s = 0; s < 6; s++) {
      x += (Math.random() - 0.5) * 34;
      y += (Math.random() - 0.5) * 34;
      ctx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  const wrap = (tex: THREE.CanvasTexture) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    tex.anisotropy = 8;
    return tex;
  };
  const map = wrap(new THREE.CanvasTexture(cMap));
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = wrap(new THREE.CanvasTexture(cRough));
  const bumpMap = wrap(new THREE.CanvasTexture(cBump));
  return { map, roughnessMap, bumpMap };
}

export function createCobblePbrSet(): PbrTextureSet {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cRough, rCtx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);

  ctx.fillStyle = '#4a4540';
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e5e5e5';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);

  const brickW = 64;
  const brickH = 32;
  for (let row = 0; row < size / brickH; row++) {
    const offset = row % 2 === 0 ? 0 : brickW / 2;
    for (let col = -1; col < size / brickW + 1; col++) {
      const bx = col * brickW + offset;
      const by = row * brickH;
      const shade = 102 + Math.floor(Math.random() * 28);
      const warm = Math.floor(Math.random() * 14);
      ctx.fillStyle = `rgb(${shade + warm},${shade + 4},${shade - 6})`;
      ctx.fillRect(bx + 2, by + 2, brickW - 4, brickH - 4);
      bCtx.fillStyle = `rgb(${180 + Math.floor(Math.random() * 40)},180,180)`;
      bCtx.fillRect(bx + 2, by + 2, brickW - 4, brickH - 4);
      const rv = 155 + Math.floor(Math.random() * 65);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(bx + 2, by + 2, brickW - 4, brickH - 4);
    }
  }

  const wrap = (tex: THREE.CanvasTexture) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 6);
    tex.anisotropy = 4;
    return tex;
  };
  const map = wrap(new THREE.CanvasTexture(cMap));
  map.colorSpace = THREE.SRGBColorSpace;
  return {
    map,
    roughnessMap: wrap(new THREE.CanvasTexture(cRough)),
    bumpMap: wrap(new THREE.CanvasTexture(cBump)),
  };
}

export function createFacadePbrSet(baseHex: string, trimHex: string, hasWindows = true): PbrTextureSet {
  const size = 512;
  const [cMap, ctx] = makeCanvas(size, size);
  const [cRough, rCtx] = makeCanvas(size, size);
  const [cBump, bCtx] = makeCanvas(size, size);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#dcdcdc';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, size, size);

  // Subtle weathered plaster speckle + rain drip streaks
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.035)';
    ctx.fillRect(x, y, 2, 2);
  }
  for (let i = 0; i < 38; i++) {
    const sx = Math.random() * size;
    ctx.fillStyle = 'rgba(60, 45, 30, 0.055)';
    ctx.fillRect(sx, 0, 3 + Math.random() * 8, 40 + Math.random() * 140);
  }

  // Floor cornices & ground plinth band
  ctx.fillStyle = trimHex;
  bCtx.fillStyle = '#e0e0e0';
  for (const cy of [0, 170, 340]) {
    ctx.fillRect(0, cy, size, 16);
    bCtx.fillRect(0, cy, size, 16);
  }
  // Darker damp lower wall grime
  const damp = ctx.createLinearGradient(0, size - 70, 0, size);
  damp.addColorStop(0, 'rgba(30,24,18,0)');
  damp.addColorStop(1, 'rgba(30,24,18,0.28)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, size - 70, size, 70);

  if (hasWindows) {
    // Upper 2 rows: realistic recessed Indian residential windows with shutters & grilles
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const wx = 44 + col * 156;
        const wy = 42 + row * 170;
        const ww = 96;
        const wh = 96;
        // Shadow recess
        ctx.fillStyle = 'rgba(0,0,0,0.24)';
        ctx.fillRect(wx - 4, wy - 4, ww + 12, wh + 14);
        // Frame
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
        bCtx.fillStyle = '#303030';
        bCtx.fillRect(wx, wy, ww, wh);
        // Reflective glass
        const lit = (row * 3 + col) % 2 === 0;
        ctx.fillStyle = lit ? '#334155' : '#1e293b';
        ctx.fillRect(wx, wy, ww, wh);
        rCtx.fillStyle = '#242424'; // glossy window pane!
        rCtx.fillRect(wx, wy, ww, wh);
        // Warm indoor curtain hint
        ctx.fillStyle = lit ? 'rgba(253, 224, 71, 0.24)' : 'rgba(186, 230, 253, 0.16)';
        ctx.fillRect(wx + 6, wy + 6, 36, wh - 12);
        // Iron grille
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        for (let g = 1; g < 3; g++) {
          ctx.beginPath();
          ctx.moveTo(wx + (ww / 3) * g, wy);
          ctx.lineTo(wx + (ww / 3) * g, wy + wh);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(wx, wy + wh * 0.5);
        ctx.lineTo(wx + ww, wy + wh * 0.5);
        ctx.stroke();
        // Ledge sill
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 10, wy + wh + 4, ww + 20, 12);
      }
    }

    // Ground floor: rolled metal shop shutter slats!
    for (let s = 0; s < 2; s++) {
      const sx = 46 + s * 224;
      const sy = 378;
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(sx, sy, 186, 132);
      bCtx.fillStyle = '#606060';
      bCtx.fillRect(sx, sy, 186, 132);
      for (let slat = sy + 6; slat < sy + 130; slat += 10) {
        ctx.fillStyle = slat % 20 === 6 ? '#52525b' : '#27272a';
        ctx.fillRect(sx + 4, slat, 178, 5);
        bCtx.fillStyle = '#c8c8c8';
        bCtx.fillRect(sx + 4, slat, 178, 4);
      }
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.colorSpace = THREE.SRGBColorSpace;
  return {
    map,
    roughnessMap: new THREE.CanvasTexture(cRough),
    bumpMap: new THREE.CanvasTexture(cBump),
  };
}

export function createShopSignTexture(text: string, bgHex: string, accentHex = '#FACC15'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);

  // Subtle metallic wear grain
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(Math.random() * 512, Math.random() * 128, 3, 2);
  }

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.strokeStyle = '#FEF3C7';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(18, 18, 476, 92);

  for (const [cx, cy] of [[28, 28], [484, 28], [28, 100], [484, 100]]) {
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#FEF9C3';
  ctx.font = '700 38px Poppins, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66, 430);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createStripeTexture(colorA = '#FACC15', colorB = '#18181B'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 64);
  const step = 32;
  for (let x = -64; x < 320; x += step * 2) {
    ctx.fillStyle = colorA;
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + step, 64);
    ctx.lineTo(x + step + 28, 0);
    ctx.lineTo(x + 28, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = colorB;
    ctx.beginPath();
    ctx.moveTo(x + step, 64);
    ctx.lineTo(x + step * 2, 64);
    ctx.lineTo(x + step * 2 + 28, 0);
    ctx.lineTo(x + step + 28, 0);
    ctx.closePath();
    ctx.fill();
  }
  // Light wear grime
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * 256, Math.random() * 64, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(10, 8, 6, 0.65)');
  g.addColorStop(0.55, 'rgba(10, 8, 6, 0.28)');
  g.addColorStop(1, 'rgba(10, 8, 6, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBoostPadTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#18181b';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) {
    const y = 32 + i * 60;
    ctx.strokeStyle = i % 2 === 0 ? '#FACC15' : '#F97316';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(40, y + 32);
    ctx.lineTo(128, y - 8);
    ctx.lineTo(216, y + 32);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type SkyPreset = 'day' | 'evening' | 'night' | 'rain';

export function createSkyEquirectTexture(preset: SkyPreset = 'evening'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  if (preset === 'day') {
    grad.addColorStop(0, '#0284C7');
    grad.addColorStop(0.38, '#38BDF8');
    grad.addColorStop(0.5, '#E0F2FE');
    grad.addColorStop(0.62, '#D6C7B2');
    grad.addColorStop(1, '#57534E');
  } else if (preset === 'night') {
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.35, '#0F172A');
    grad.addColorStop(0.5, '#1E293B');
    grad.addColorStop(0.6, '#312E81');
    grad.addColorStop(1, '#09090B');
  } else if (preset === 'rain') {
    grad.addColorStop(0, '#334155');
    grad.addColorStop(0.36, '#475569');
    grad.addColorStop(0.5, '#94A3B8');
    grad.addColorStop(0.62, '#475569');
    grad.addColorStop(1, '#1E293B');
  } else {
    grad.addColorStop(0, '#1D4ED8');
    grad.addColorStop(0.32, '#3B82F6');
    grad.addColorStop(0.5, '#FCD34D');
    grad.addColorStop(0.56, '#FB923C');
    grad.addColorStop(0.68, '#78350F');
    grad.addColorStop(1, '#292524');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (preset === 'day' || preset === 'evening') {
    const sunY = preset === 'day' ? 76 : 112;
    const sunGrad = ctx.createRadialGradient(340, sunY, 4, 340, sunY, preset === 'day' ? 42 : 68);
    sunGrad.addColorStop(0, 'rgba(255, 254, 240, 1)');
    sunGrad.addColorStop(0.35, preset === 'day' ? 'rgba(254,249,195,0.65)' : 'rgba(253,224,71,0.72)');
    sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, 512, 256);
  } else if (preset === 'night') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 65; i++) {
      ctx.fillRect(Math.random() * 512, Math.random() * 110, 1.5, 1.5);
    }
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(360, 62, 11, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
