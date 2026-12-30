// Procedural materials, score plate, particles and the scene assembly bridge.
function createProceduralTexture(kind, seed = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  let s = seed >>> 0;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };

  if (kind === 'wood') {
    ctx.fillStyle = '#4f3524';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 3) {
      const shade = 64 + Math.floor(Math.sin(y * 0.14) * 14 + rand() * 18);
      ctx.fillStyle = `rgb(${shade + 24}, ${shade}, ${Math.floor(shade * 0.65)})`;
      ctx.fillRect(0, y, 256, 3);
    }
    ctx.strokeStyle = 'rgba(24,14,8,0.45)';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 32 + 2);
      ctx.lineTo(256, i * 32 + 2);
      ctx.stroke();
    }
  } else if (kind === 'shingle') {
    ctx.fillStyle = '#333b44';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 12; row++) {
      const y = row * 22;
      for (let col = 0; col < 10; col++) {
        const x = col * 26 + (row % 2) * 13;
        const v = 52 + Math.floor(rand() * 24);
        ctx.fillStyle = `rgb(${v}, ${v + 6}, ${v + 12})`;
        ctx.fillRect(x, y, 24, 20);
        ctx.strokeStyle = 'rgba(12,16,22,0.55)';
        ctx.strokeRect(x, y, 24, 20);
      }
    }
  } else if (kind === 'snow') {
    ctx.fillStyle = '#d8e3ef';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 1 + rand() * 3.5;
      const bright = rand() > 0.45;
      ctx.fillStyle = bright ? 'rgba(255,255,255,0.34)' : 'rgba(145,172,202,0.22)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'ice') {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 148);
    grad.addColorStop(0, '#c6e2f2');
    grad.addColorStop(0.55, '#9ec3dc');
    grad.addColorStop(1, '#79a2c2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 900; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.24)' : 'rgba(65,105,140,0.16)';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(240,250,255,0.16)';
    for (let i = 0; i < 36; i++) {
      ctx.beginPath();
      const sx = rand() * 256;
      const sy = rand() * 256;
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rand() - 0.5) * 44, sy + (rand() - 0.5) * 86);
      ctx.stroke();
    }
  } else if (kind === 'granite') {
    ctx.fillStyle = '#47464b';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9400; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const c = 32 + Math.floor(rand() * 175);
      ctx.fillStyle = `rgb(${c},${c + 2},${c + 5})`;
      ctx.fillRect(x,y,.34+rand()*2,1+rand()*5);
    }
    for (let i=0;i<115;i++){
      ctx.fillStyle='rgba(238,226,203,.25)';
      ctx.fillRect(rand()*256,196+rand()*59,rand()*29,1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function createIceSheetCanvasTexture(config, levelConfig) {
  const S = config.SHEET;
  const W = 1024;
  const H = Math.round(W * S.halfLength / S.halfWidth);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const toX = (wx) => ((wx + S.halfWidth) / (S.halfWidth * 2)) * W;
  const toY = (wz) => ((wz + S.halfLength) / (S.halfLength * 2)) * H;
  const scaleR = (wr) => (wr / (S.halfWidth * 2)) * W;

  const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, H * 0.56);
  const tintHex = '#' + levelConfig.palette.iceTint.toString(16).padStart(6, '0');
  bg.addColorStop(0, '#d8eefc');
  bg.addColorStop(0.55, tintHex);
  bg.addColorStop(1, '#5d83a4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 160; i++) {
    ctx.beginPath();
    const x = (i * 73) % W;
    const y = (i * 197) % H;
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 7) - 3) * 16, y + 70);
    ctx.stroke();
  }

  if (levelConfig.physics.zones && levelConfig.physics.zones.length > 0) {
    for (const z of levelConfig.physics.zones) {
      const cx = toX(z.x);
      const cy = toY(z.z);
      const rx = scaleR(z.rx);
      const ry = (z.rz / (S.halfLength * 2)) * H;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / Math.max(1, rx));
      const zg = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      if (z.kind === 'slick') {
        zg.addColorStop(0, 'rgba(170, 240, 255, 0.52)');
        zg.addColorStop(1, 'rgba(170, 240, 255, 0.0)');
      } else {
        zg.addColorStop(0, 'rgba(246, 250, 255, 0.72)');
        zg.addColorStop(1, 'rgba(246, 250, 255, 0.0)');
      }
      ctx.fillStyle = zg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  if (levelConfig.physics.asymmetryX) {
    const asym = ctx.createLinearGradient(0, 0, W, 0);
    asym.addColorStop(0, 'rgba(130, 225, 255, 0.24)');
    asym.addColorStop(0.5, 'rgba(255, 255, 255, 0.0)');
    asym.addColorStop(1, 'rgba(235, 240, 248, 0.28)');
    ctx.fillStyle = asym;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.strokeStyle = 'rgba(28, 56, 84, 0.34)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 40);
  ctx.lineTo(W * 0.5, H - 40);
  ctx.stroke();
  ctx.setLineDash([]);

  // Hog lines & Tee line
  const drawCrossLine = (wz, color, width) => {
    const y = toY(wz);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(26, y);
    ctx.lineTo(W - 26, y);
    ctx.stroke();
  };
  drawCrossLine(0, 'rgba(25, 52, 78, 0.40)', 4);
  drawCrossLine(S.hogLineZ, 'rgba(180, 62, 54, 0.58)', 7);
  drawCrossLine(-S.hogLineZ, 'rgba(180, 62, 54, 0.58)', 7);
  drawCrossLine(S.deliveryZ, 'rgba(47, 111, 159, 0.65)', 5);
  drawCrossLine(-S.deliveryZ, 'rgba(168, 59, 54, 0.65)', 5);

  const cx = W * 0.5;
  const cy = H * 0.5;
  const rOuter = scaleR(S.outerRingRadius);
  const rInner = scaleR(S.innerRingRadius);
  const rHole = scaleR(S.holeVisualRadius);

  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 77, 151, 0.56)';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(32, 92, 146, 0.88)';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, rOuter * 0.76, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(225, 240, 250, 0.42)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(189, 41, 44, 0.53)';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(176, 56, 48, 0.90)';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, scaleR(config.PHYSICS.suctionRadius), 0, Math.PI * 2);
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 214, 138, 0.68)';
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(25, 58, 92, 0.65)';
  ctx.fillText('1 PT', cx, cy - rOuter + 44);
  ctx.fillText('1 PT', cx, cy + rOuter - 44);
  ctx.fillStyle = 'rgba(145, 36, 30, 0.72)';
  ctx.fillText('2 PTS', cx, cy - rInner + 38);
  ctx.fillText('2 PTS', cx, cy + rInner - 38);

  ctx.beginPath();
  ctx.arc(cx, cy, rHole + 10, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240, 248, 255, 0.85)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, rHole, 0, Math.PI * 2);
  ctx.fillStyle = '#070f18';
  ctx.fill();

  {
    // Surface details stay on the ice atlas, including the six lamp pools.
    const rand=window.SnowHourglassAssets.workshops.seeded(673);
    ctx.save();
    for(const z of [-.934,-.35,.388])for(const side of [-1,1]){
      ctx.save();
      ctx.translate(toX(side*S.halfWidth*.9),toY((z+.105)*S.halfLength));
      ctx.scale(1,2.48);
      const light=ctx.createRadialGradient(0,0,0,0,0,183);
      light.addColorStop(0,'rgba(255,248,205,.93)');
      light.addColorStop(.21,'rgba(255,213,141,.64)');
      light.addColorStop(1,'rgba(255,175,88,0)');
      ctx.fillStyle=light;ctx.fillRect(-183,-183,366,366);
      for(let i=0;i<390;i++){
        ctx.fillStyle='rgba(255,245,220,'+rand()*.65+')';
        ctx.fillRect((rand()+rand()-1)*118,(rand()+rand()-1)*126,2+rand()*21,rand()*2);
      }
      ctx.restore();
    }
    for(let i=0;i<2600;i++){
      const x=W*rand(),y=H*rand(),a=rand()*6.28,d=rand()**3*235;
      ctx.strokeStyle='rgba(247,252,255,'+(.08+.31*rand())+')';
      ctx.lineWidth=.38+rand()*1.32;
      ctx.beginPath();ctx.moveTo(x,y);
      ctx.quadraticCurveTo(x+.53*d*Math.cos(a+.16),y+.53*d*Math.sin(a+.16),x+d*Math.cos(a),y+d*Math.sin(a));
      ctx.stroke();
    }
    for(let i=0;i<29600;i++){
      ctx.fillStyle=rand()>.4?'rgba(255,255,255,.42)':'rgba(35,64,96,.13)';
      ctx.fillRect(W*rand(),H*rand(),rand()*3,rand()*3);
    }
    ctx.restore();
  }
  if(levelConfig.index)window.SnowHourglassAssets.workshops.iceDetail(ctx,levelConfig,toX,toY,scaleR);

  ctx.strokeStyle = 'rgba(235, 245, 255, 0.55)';
  ctx.lineWidth = 14;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
  return tex;
}

function drawSnowflakeEmblem(ctx, cx, cy, r, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.moveTo(-r * 0.28, -r * 0.56);
    ctx.lineTo(0, -r * 0.78);
    ctx.lineTo(r * 0.28, -r * 0.56);
    ctx.moveTo(-r * 0.2, -r * 0.3);
    ctx.lineTo(0, -r * 0.46);
    ctx.lineTo(r * 0.2, -r * 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

function createPlaqueCanvasRig(config) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;

  let lastEngraving = '';
  function update(data) {
    const key = [data.currentEnd, data.totalEnds, data.hammer, data.playerScore, data.aiScore,
      Math.round((data.snowLevel ?? 1) * 100), data.lastPairActive, data.caption, Boolean(data.introMode)].join('|');
    if (key === lastEngraving) return;
    lastEngraving = key;

    // Warm antique parchment-brass face matching the reference cast nameplate.
    const bg = ctx.createRadialGradient(512, 134, 40, 512, 144, 580);
    bg.addColorStop(0, '#efe1c0');
    bg.addColorStop(0.62, '#d8c092');
    bg.addColorStop(1, '#a98a58');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 288);

    // Subtle brushed patina grain.
    ctx.fillStyle = 'rgba(72, 48, 22, 0.05)';
    for (let y = 8; y < 280; y += 6) {
      ctx.fillRect(16, y, 992, 1.5);
    }

    // Outer cast bronze bevel + inner engraved filigree hairline with notched corners.
    ctx.strokeStyle = '#53391d';
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, 1004, 268);
    ctx.strokeStyle = '#f6e4b8';
    ctx.lineWidth = 3;
    ctx.strokeRect(22, 22, 980, 244);
    ctx.strokeStyle = '#6c4d29';
    ctx.lineWidth = 3;
    ctx.strokeRect(32, 32, 960, 224);

    // Symmetrical engraved snowflakes left and right.
    drawSnowflakeEmblem(ctx, 88, 144, 34, '#5a3d1e');
    drawSnowflakeEmblem(ctx, 936, 144, 34, '#5a3d1e');

    if (data.introMode) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#23170c';
      ctx.font = 'bold 64px Georgia, serif';
      ctx.fillText('Snowglass Curling Cup', 512, 136);

      ctx.strokeStyle = '#6b4c28';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(270, 194);
      ctx.lineTo(368, 194);
      ctx.moveTo(656, 194);
      ctx.lineTo(754, 194);
      ctx.stroke();

      ctx.font = 'bold 34px Georgia, serif';
      ctx.fillStyle = '#3f2b16';
      ctx.fillText('Starting Soon', 512, 205);
    } else {
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px Georgia, serif';
      const snowPct = Math.round((data.snowLevel ?? 1) * 100);
      const hammerTxt = data.hammer === 'player' ? 'HAMMER: BLUE' : 'HAMMER: RED';
      const snowTxt = data.lastPairActive ? 'LAST PAIR' : `SNOW ${snowPct}%`;
      ctx.fillStyle = '#473018';
      ctx.fillText(`END ${data.currentEnd}/${data.totalEnds}   ·   ${hammerTxt}   ·   ${snowTxt}`, 512, 78);

      ctx.font = 'bold 92px Georgia, serif';
      ctx.fillStyle = '#174d7a';
      ctx.fillText(`${data.playerScore}`, 364, 178);
      ctx.fillStyle = '#5a3e1f';
      ctx.font = 'bold 58px Georgia, serif';
      ctx.fillText('—', 512, 172);
      ctx.font = 'bold 92px Georgia, serif';
      ctx.fillStyle = '#92261f';
      ctx.fillText(`${data.aiScore}`, 660, 178);

      ctx.font = 'bold 30px Georgia, serif';
      ctx.fillStyle = '#1c5380';
      ctx.fillText('BLUE', 240, 168);
      ctx.fillStyle = '#952921';
      ctx.fillText('RED', 784, 168);

      ctx.font = '700 22px Georgia, serif';
      ctx.fillStyle = '#563c1e';
      ctx.fillText(data.caption || config.GAME_META.scaleCaption, 512, 236);
    }

    tex.needsUpdate = true;
  }

  update({ currentEnd: 1, totalEnds: 8, hammer: 'player', snowLevel: 1, playerScore: 0, aiScore: 0, lastPairActive: false });
  return { canvas, texture: tex, update };
}

function createSubPlaqueRig() {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;

  let lastMode = '';
  function update(introMode, statusLine) {
    const key = `${introMode ? '1' : '0'}|${statusLine || ''}`;
    if (key === lastMode) return;
    lastMode = key;

    const grad = ctx.createLinearGradient(0, 0, 0, 112);
    grad.addColorStop(0, '#302216');
    grad.addColorStop(0.5, '#1e140d');
    grad.addColorStop(1, '#120b07');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 768, 112);

    ctx.strokeStyle = '#a77e45';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 752, 96);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (introMode) {
      ctx.font = '600 34px Georgia, serif';
      ctx.fillStyle = '#ead7b2';
      ctx.fillText('Press', 248, 57);
      ctx.strokeStyle = '#cfa86b';
      ctx.lineWidth = 3;
      ctx.strokeRect(306, 28, 132, 56);
      ctx.fillStyle = '#fff0cf';
      ctx.fillText('Space', 372, 57);
      ctx.fillStyle = '#ead7b2';
      ctx.fillText('to Skip', 514, 57);
    } else {
      ctx.font = '600 30px Georgia, serif';
      ctx.fillStyle = '#e5cf9f';
      ctx.fillText(statusLine || 'SNOWGLASS CURLING · WINTER CUP', 384, 57);
    }
    tex.needsUpdate = true;
  }

  update(false, 'SNOWGLASS CURLING · WINTER CUP');
  return { canvas, texture: tex, update };
}

function createHourglassGlassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uRimColor: { value: new THREE.Color(0xd7ecff) },
      uWarmColor: { value: new THREE.Color(0xffaf58) },
      uFrostAmount: { value: 0.14 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uRimColor;
      uniform vec3 uWarmColor;
      uniform float uFrostAmount;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(vViewDir);
        float ndotv = abs(dot(N, V));

        // Double-band blown-glass thickness fresnel: crystal clear center, crisp luminous rim.
        float rimSoft = pow(1.0 - ndotv, 2.55);
        float rimCrisp = pow(1.0 - ndotv, 6.2);
        vec3 R = reflect(-V, N);

        // Soft upper-right wintry window reflection arc (matching macro blown-glass study).
        float winArc = pow(max(0.0, dot(R, normalize(vec3(0.66, 0.56, 0.50)))), 18.0);
        float winCore = pow(max(0.0, dot(R, normalize(vec3(0.62, 0.60, 0.51)))), 72.0);
        // Right-side brass lantern warm specular + left hearth rim bounce.
        float lanternSpec = pow(max(0.0, dot(R, normalize(vec3(0.84, -0.14, 0.52)))), 34.0);
        float hearthRim = pow(max(0.0, dot(R, normalize(vec3(-0.82, 0.16, 0.54)))), 24.0);

        float extMask = smoothstep(0.04, 0.12, uFrostAmount);
        vec3 rimTint = mix(uRimColor, uWarmColor, smoothstep(-0.35, 0.75, -vLocalPos.x / 18.0) * 0.36);

        // Gentle lower-bulb glass mist where snow settles against the curve.
        float lowerMist = smoothstep(-10.0, -19.2, vLocalPos.y) * rimSoft * 0.22;

        vec3 col = rimTint * (0.62 * rimSoft + 0.58 * rimCrisp);
        col += vec3(0.92, 0.96, 1.0) * (winArc * 0.38 + winCore * 0.62) * extMask;
        col += vec3(1.0, 0.74, 0.38) * (lanternSpec * 0.44 + hearthRim * 0.32) * extMask;
        col += vec3(0.84, 0.91, 0.98) * lowerMist;

        float specAlpha = (winArc * 0.26 + winCore * 0.48 + lanternSpec * 0.28 + hearthRim * 0.18) * extMask;
        float alpha = clamp(rimSoft * 0.46 + rimCrisp * 0.38 + specAlpha + lowerMist + uFrostAmount * 0.035, 0.014, 0.86);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

class AssetLoaderBridge {
  constructor(config) {
    this.config = config;
    this.textures = {
      granite: createProceduralTexture('granite', 71),
    };

    this.usingCodexAssets = false;
  }

  getExternalAssets() {
    if (typeof window !== 'undefined' && window.SnowHourglassAssets) {
      return window.SnowHourglassAssets;
    }
    return null;
  }

  buildHourglass(scene, snowState) {
    const group = this.getExternalAssets().buildHourglass(scene, snowState);
    scene.add(group);
    return {group,refs:group.userData,external:true};
  }

  buildVillage(scene, levelConfig, snowState) {
    const group=this.getExternalAssets().buildVillage(scene,levelConfig);
    this.usingCodexAssets=true;
    if(group.parent!==scene)scene.add(group);
    group.userData.setSnow(snowState?.snowLevel??1);
    return {group,refs:group.userData,external:true};
  }

  buildCabinInterior(scene) {
    const group = this.getExternalAssets().buildCabinInterior(scene);
    scene.add(group);
    return {group,refs:group.userData,external:true};
  }

  updateSnowVisuals(refs, snowState) {
    const ext = this.getExternalAssets();
    if (ext && typeof ext.updateSnowVisuals === 'function') {
      ext.updateSnowVisuals(refs, snowState);
      return;
    }

    const level = Math.max(0, Math.min(1, snowState.snowLevel ?? 1));
    if (refs.village?.setSnow) refs.village.setSnow(level);
    if (refs.village && refs.village.snowOverlayMat) {

      refs.village.snowOverlayMat.opacity = 0.04 + level * 0.44;
    }
    if (refs.hourglass) {
      const hg = refs.hourglass;
      if (hg.neckStream) {
        const streamActive = level > 0.005 || snowState.handShadowOpacity > 0;
        hg.neckStream.visible = streamActive;
        const radiusScale = snowState.handShadowOpacity > 0 ? 1.12 : 0.35 + level * 0.85;
        hg.neckStream.scale.set(radiusScale, 1, radiusScale);
        if (hg.neckStreamMat) {
          hg.neckStreamMat.opacity = snowState.chimeSurge ? 0.96 : 0.42 + level * 0.45;
        }
      }
      if (hg.lowerSnowMound) {
        const collected = 1.0 - level;
        const sy = 0.34 + collected * 0.72;
        hg.lowerSnowMound.scale.set(1, sy, 1);
        hg.lowerSnowMound.position.y = this.config.HOURGLASS.lowerFloorY + 0.45 + collected * 0.35;
      }
      if (hg.setSnowFlow) {
        hg.setSnowFlow(level, Boolean(snowState.chimeSurge), Boolean(snowState.handShadowOpacity > 0));
      }
      if (hg.handShadowMat) {
        hg.handShadowMat.opacity = snowState.handShadowOpacity || 0;
      }
      if (hg.plaqueRig && snowState.plaqueData) {
        hg.plaqueRig.update(snowState.plaqueData);
      }
      if (hg.subPlaqueRig && snowState.plaqueData) {
        hg.subPlaqueRig.update(Boolean(snowState.plaqueData.introMode), snowState.plaqueData.subCaption);
      }
    }
  }

  createStoneMesh(team) {
    const S = this.config.SHEET;
    this.makeStone ||= window.SnowHourglassAssets.workshops.stone(this.textures.granite);
    const group = this.makeStone(team);

    const sinkRing = new THREE.Mesh(
      new THREE.RingGeometry(S.stoneRadius * 1.05, S.stoneRadius * 1.32, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd97d, transparent: true, opacity: 0.0, depthWrite: false }),
    );
    sinkRing.rotation.x = -Math.PI * 0.5;
    sinkRing.position.y = 0.025;
    group.add(sinkRing);

    group.userData.sinkRing = sinkRing;
    return group;
  }

  createSnowParticleSystem(count = 520) {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * 17.5;
      positions[i * 3] = Math.cos(ang) * rad;
      positions[i * 3 + 1] = Math.random() * 16.0;
      positions[i * 3 + 2] = Math.sin(ang) * rad;
      speeds[i] = 0.9 + Math.random() * 1.6;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xeef6ff,
      size: 0.074,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.userData = { speeds, count };
    return points;
  }
}

if (typeof window !== 'undefined') {
  window.SnowCurling = window.SnowCurling || {};
  window.SnowCurling.AssetLoaderBridge = AssetLoaderBridge;
  window.SnowCurling.createProceduralTexture = createProceduralTexture;
}
