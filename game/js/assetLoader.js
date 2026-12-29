/**
 * game/js/assetLoader.js — Codex 美术资产桥接层与同名占位微缩场景构建器
 *
 * 接口契约（与 Codex 资产模块严格对齐，签名不可擅改）：
 * - buildVillage(scene, levelConfig, snowState) -> THREE.Group
 * - buildHourglass(scene, snowState) -> THREE.Group
 * - buildCabinInterior(scene) -> THREE.Group
 * - updateSnowVisuals(refs, snowState) -> void
 *
 * 合并机制：
 * - 若 window.SnowHourglassAssets（由 Codex 交付的 assets.js 注册）存在对应构建函数，则直接委托调用 Codex 真资产；
 * - 合并前由本文件内的程序化微缩占位函数同名顶替，保持冷蓝灰雪地 + 暖琥珀灯窗 + 雕花胡桃木沙漏框 + Fresnel 玻璃质感，
 *   全部大批量元素（冷杉、围栏、雪粒、观众）使用 InstancedMesh，确保桌面 Chrome 稳定 60fps 与低 draw calls。
 */

/** 生成程序化木纹/石板/冰面/雪纹 CanvasTexture，杜绝塑料感平涂 */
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
    // 细密冰道磨砂冰粒（pebble）与冰刀划痕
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
    ctx.fillStyle = '#5e656f';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const c = 45 + Math.floor(rand() * 135);
      ctx.fillStyle = `rgb(${c},${c + 2},${c + 5})`;
      ctx.fillRect(x, y, 2.5, 2.5);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
  return tex;
}

/** 创建冰面 House 双环、投壶线、Hog Line 与中央洞口的清晰纹理 */
function createIceSheetCanvasTexture(config, levelConfig) {
  const S = config.SHEET;
  const W = 1024;
  const H = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // 坐标映射到画布（世界 x in [-halfWidth, +halfWidth], z in [-halfLength, +halfLength]）
  const toX = (wx) => ((wx + S.halfWidth) / (S.halfWidth * 2)) * W;
  const toY = (wz) => ((wz + S.halfLength) / (S.halfLength * 2)) * H;
  const scaleR = (wr) => (wr / (S.halfWidth * 2)) * W;

  // 底层冰湖渐变
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, H * 0.56);
  const tintHex = '#' + levelConfig.palette.iceTint.toString(16).padStart(6, '0');
  bg.addColorStop(0, '#d8eefc');
  bg.addColorStop(0.55, tintHex);
  bg.addColorStop(1, '#5d83a4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 细腻冰面纹理
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  for (let i = 0; i < 160; i++) {
    ctx.beginPath();
    const x = (i * 73) % W;
    const y = (i * 197) % H;
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 7) - 3) * 16, y + 70);
    ctx.stroke();
  }

  // 第 2 / 3 关特殊地形区块视觉标识（镜面冰斑 / 深雪堆）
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

  // 第 5 关左右不对称冰道微弱色温提示
  if (levelConfig.physics.asymmetryX) {
    const asym = ctx.createLinearGradient(0, 0, W, 0);
    asym.addColorStop(0, 'rgba(130, 225, 255, 0.24)');
    asym.addColorStop(0.5, 'rgba(255, 255, 255, 0.0)');
    asym.addColorStop(1, 'rgba(235, 240, 248, 0.28)');
    ctx.fillStyle = asym;
    ctx.fillRect(0, 0, W, H);
  }

  // 中心线与两条 Hog Line + 双方发球线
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

  // House 外圈（1 分，深普鲁士蓝）与内圈（2 分，暖绯红），从高空俯视极其清晰锐利
  const cx = W * 0.5;
  const cy = H * 0.5;
  const rOuter = scaleR(S.outerRingRadius);
  const rInner = scaleR(S.innerRingRadius);
  const rHole = scaleR(S.holeVisualRadius);

  // 外环填色 + 描边
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40, 102, 156, 0.34)';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(32, 92, 146, 0.88)';
  ctx.stroke();

  // 中间雪白隔离带
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter * 0.76, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(225, 240, 250, 0.42)';
  ctx.fill();

  // 内环填色 + 描边（2 分）
  ctx.beginPath();
  ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(182, 64, 54, 0.36)';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(176, 56, 48, 0.90)';
  ctx.stroke();

  // 洞口雪流吸附警戒淡环
  ctx.beginPath();
  ctx.arc(cx, cy, scaleR(config.PHYSICS.suctionRadius), 0, Math.PI * 2);
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 214, 138, 0.68)';
  ctx.stroke();
  ctx.setLineDash([]);

  // 清晰数字分值刻印（冰下蚀刻感）
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(25, 58, 92, 0.65)';
  ctx.fillText('1 PT', cx, cy - rOuter + 44);
  ctx.fillText('1 PT', cx, cy + rOuter - 44);
  ctx.fillStyle = 'rgba(145, 36, 30, 0.72)';
  ctx.fillText('2 PTS', cx, cy - rInner + 38);
  ctx.fillText('2 PTS', cx, cy + rInner - 38);

  // 中央沙漏洞口（镂空视觉边缘 + 冰壁高光）
  ctx.beginPath();
  ctx.arc(cx, cy, rHole + 10, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(240, 248, 255, 0.85)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, rHole, 0, Math.PI * 2);
  ctx.fillStyle = '#070f18';
  ctx.fill();

  // 边线木质护栏霜线
  ctx.strokeStyle = 'rgba(235, 245, 255, 0.55)';
  ctx.lineWidth = 14;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
  return tex;
}

/** 创建木底座黄铜铭牌动态画布（实时同步比分、End、Hammer、雪量与克制规模小字） */
function createPlaqueCanvasRig(config) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;

  function update(data) {
    const grad = ctx.createLinearGradient(0, 0, 1024, 256);
    grad.addColorStop(0, '#3a2819');
    grad.addColorStop(0.5, '#593d24');
    grad.addColorStop(1, '#312014');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 256);

    // 雕刻黄铜边框与铆钉
    ctx.strokeStyle = '#d4a862';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, 996, 228);
    ctx.strokeStyle = 'rgba(245, 210, 140, 0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, 972, 204);

    // 顶行：END / HAMMER / 规则标签
    ctx.fillStyle = '#f2d399';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'left';
    const endLabel = `END ${data.currentEnd}/${data.totalEnds}`;
    ctx.fillText(endLabel, 54, 72);

    ctx.textAlign = 'center';
    const hammerLabel = data.hammer === 'player' ? 'HAMMER: BLUE' : 'HAMMER: RED';
    ctx.fillStyle = data.hammer === 'player' ? '#8fd0ff' : '#ff9c87';
    ctx.fillText(hammerLabel, 512, 72);

    ctx.textAlign = 'right';
    const snowPct = Math.round((data.snowLevel ?? 1) * 100);
    ctx.fillStyle = data.lastPairActive ? '#ffcb6b' : '#cfe5f7';
    ctx.fillText(data.lastPairActive ? 'LAST PAIR' : `SNOW ${snowPct}%`, 970, 72);

    // 中行：醒目比分（球内视角与封面均可一眼读懂）
    ctx.textAlign = 'center';
    ctx.font = 'bold 82px Georgia, serif';
    ctx.fillStyle = '#7ec8ff';
    ctx.fillText(`${data.playerScore}`, 320, 166);
    ctx.fillStyle = '#e8cfa0';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText('—', 512, 160);
    ctx.font = 'bold 82px Georgia, serif';
    ctx.fillStyle = '#f48673';
    ctx.fillText(`${data.aiScore}`, 704, 166);

    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillStyle = '#9fc7e8';
    ctx.fillText('BLUE', 180, 158);
    ctx.fillStyle = '#e89d8e';
    ctx.fillText('RED', 844, 158);

    // 底行：克制规模小字（如 V3 要求）
    ctx.font = '600 22px Georgia, serif';
    ctx.fillStyle = 'rgba(232, 207, 160, 0.78)';
    ctx.fillText(data.caption || config.GAME_META.scaleCaption, 512, 222);

    tex.needsUpdate = true;
  }

  update({ currentEnd: 1, totalEnds: 4, hammer: 'player', snowLevel: 1, playerScore: 0, aiScore: 0, lastPairActive: false });
  return { canvas, texture: tex, update };
}

/** 创建 Fresnel 边缘高光沙漏玻璃着色器（避免透明深度排序遮挡内部冰道） */
function createHourglassGlassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uRimColor: { value: new THREE.Color(0xcde6ff) },
      uWarmColor: { value: new THREE.Color(0xffb566) },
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
        float ndotv = abs(dot(normalize(vNormalWorld), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 2.8);
        // 左侧模拟外部木屋壁炉暖反光，右侧保留冷月光高光
        float warmSide = smoothstep(-0.2, 0.8, vLocalPos.x / 18.0);
        vec3 col = mix(uRimColor, uWarmColor, warmSide * 0.42);
        // 极轻边缘白霜与高光弧线，中央保持高度通透不挡冰道
        float specBand = smoothstep(0.92, 0.99, abs(sin(vLocalPos.x * 0.14 + vLocalPos.y * 0.05)));
        float alpha = clamp(fresnel * 0.48 + specBand * 0.10 + uFrostAmount * 0.08, 0.02, 0.56);
        gl_FragColor = vec4(col + specBand * 0.25, alpha);
      }
    `,
  });
}

/** 构造带挂雪的多层针叶冷杉 InstancedMesh 群组（拒绝单圆锥，严格控制 draw calls） */
function buildInstancedFirs(positions, snowMat, woodTex) {
  const group = new THREE.Group();
  group.name = 'PlaceholderInstancedFirs';
  const count = positions.length;
  if (count === 0) return group;

  const trunkGeo = new THREE.CylinderGeometry(0.10, 0.22, 1.9, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x4b3526, roughness: 0.92 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  trunkInst.castShadow = true;

  // 4 层错位针叶枝层 + 每层边缘微雪帽（仅需 5 次 draw call 绘制整片松林）
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x133025, roughness: 0.90, metalness: 0.02 });
  const tierSpecs = [
    { r: 1.65, h: 1.85, y: 1.75 },
    { r: 1.32, h: 1.68, y: 2.85 },
    { r: 0.98, h: 1.48, y: 3.92 },
    { r: 0.62, h: 1.25, y: 4.88 },
  ];
  const tierMeshes = tierSpecs.map((spec) => {
    const geo = new THREE.ConeGeometry(spec.r, spec.h, 9);
    const mesh = new THREE.InstancedMesh(geo, foliageMat, count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return { spec, mesh };
  });

  const snowCapGeo = new THREE.ConeGeometry(0.68, 0.62, 9);
  const snowCapInst = new THREE.InstancedMesh(snowCapGeo, snowMat, count * 2);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const p = positions[i];
    const scale = p.scale || 1.0;

    dummy.position.set(p.x, p.y + 0.95 * scale, p.z);
    dummy.rotation.set(0, p.rot || 0, 0);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    tierMeshes.forEach((t, ti) => {
      dummy.position.set(p.x, p.y + t.spec.y * scale, p.z);
      dummy.rotation.set(0, (p.rot || 0) + ti * 0.55, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      t.mesh.setMatrixAt(i, dummy.matrix);
    });

    // 上两层枝冠自然挂雪帽
    dummy.position.set(p.x, p.y + 5.18 * scale, p.z);
    dummy.rotation.set(0, p.rot || 0, 0);
    dummy.scale.set(scale * 0.86, scale * 0.78, scale * 0.86);
    dummy.updateMatrix();
    snowCapInst.setMatrixAt(i * 2, dummy.matrix);

    dummy.position.set(p.x, p.y + 3.98 * scale, p.z);
    dummy.rotation.set(0, (p.rot || 0) + 0.8, 0);
    dummy.scale.set(scale * 1.42, scale * 0.65, scale * 1.42);
    dummy.updateMatrix();
    snowCapInst.setMatrixAt(i * 2 + 1, dummy.matrix);
  }

  group.add(trunkInst);
  tierMeshes.forEach((t) => group.add(t.mesh));
  group.add(snowCapInst);
  return group;
}

/** 构建单栋占位原木微缩木屋（对齐 Codex 5×4m 尺度：石基、横木墙、45° 叠瓦屋顶、圆窗+暖琥珀灯窗、厚雪唇、烟囱） */
function createPlaceholderCabin(woodTex, shingleTex, snowMat, warmColorHex) {
  const cabin = new THREE.Group();

  const stoneBase = new THREE.Mesh(
    new THREE.BoxGeometry(5.0, 0.45, 4.0),
    new THREE.MeshStandardMaterial({ color: 0x4b535d, roughness: 0.95 }),
  );
  stoneBase.position.y = 0.22;
  stoneBase.receiveShadow = true;
  cabin.add(stoneBase);

  const wallMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0x7a5136, roughness: 0.86 });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(4.75, 2.35, 3.75), wallMat);
  walls.position.y = 1.58;
  walls.castShadow = true;
  walls.receiveShadow = true;
  cabin.add(walls);

  // 三角山墙与 45° 双坡叠瓦屋顶
  const roofMat = new THREE.MeshStandardMaterial({ map: shingleTex, color: 0x454e58, roughness: 0.88 });
  const roofLen = 3.25;
  const roofL = new THREE.Mesh(new THREE.BoxGeometry(roofLen, 0.24, 4.45), roofMat);
  roofL.position.set(-1.18, 3.48, 0);
  roofL.rotation.z = Math.PI * 0.25;
  roofL.castShadow = true;
  cabin.add(roofL);

  const roofR = new THREE.Mesh(new THREE.BoxGeometry(roofLen, 0.24, 4.45), roofMat);
  roofR.position.set(1.18, 3.48, 0);
  roofR.rotation.z = -Math.PI * 0.25;
  roofR.castShadow = true;
  cabin.add(roofR);

  // 屋顶起伏厚雪覆层
  const snowL = new THREE.Mesh(new THREE.BoxGeometry(roofLen * 0.96, 0.26, 4.32), snowMat);
  snowL.position.set(-1.12, 3.68, 0);
  snowL.rotation.z = Math.PI * 0.25;
  cabin.add(snowL);

  const snowR = new THREE.Mesh(new THREE.BoxGeometry(roofLen * 0.96, 0.26, 4.32), snowMat);
  snowR.position.set(1.12, 3.68, 0);
  snowR.rotation.z = -Math.PI * 0.25;
  cabin.add(snowR);

  // 山墙三角形封板
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.38, 0);
  gableShape.lineTo(2.38, 0);
  gableShape.lineTo(0, 2.1);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 3.74, bevelEnabled: false });
  gableGeo.translate(0, 2.68, -1.87);
  const gable = new THREE.Mesh(gableGeo, wallMat);
  cabin.add(gable);

  // 烟囱
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 1.55, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x5c473e, roughness: 0.94 }),
  );
  chimney.position.set(1.35, 4.35, -0.55);
  cabin.add(chimney);

  // 暖琥珀自发光门窗（带精致十字窗棂，模拟微缩模型暖灯透光）
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 64;
  winCanvas.height = 64;
  const wctx = winCanvas.getContext('2d');
  const wgrad = wctx.createRadialGradient(32, 32, 4, 32, 32, 34);
  wgrad.addColorStop(0, '#fff3c4');
  wgrad.addColorStop(0.65, '#ffaa3b');
  wgrad.addColorStop(1, '#c96518');
  wctx.fillStyle = wgrad;
  wctx.fillRect(0, 0, 64, 64);
  wctx.strokeStyle = '#3c2313';
  wctx.lineWidth = 6;
  wctx.strokeRect(3, 3, 58, 58);
  wctx.beginPath();
  wctx.moveTo(32, 0);
  wctx.lineTo(32, 64);
  wctx.moveTo(0, 32);
  wctx.lineTo(64, 32);
  wctx.stroke();
  const winTex = new THREE.CanvasTexture(winCanvas);
  if (THREE.sRGBEncoding) winTex.encoding = THREE.sRGBEncoding;

  const glowMat = new THREE.MeshStandardMaterial({
    map: winTex,
    color: 0xffd28a,
    emissive: warmColorHex,
    emissiveMap: winTex,
    emissiveIntensity: 2.35,
    roughness: 0.25,
  });
  const winPositions = [
    [-1.25, 1.65, 1.89],
    [1.25, 1.65, 1.89],
    [-1.25, 1.65, -1.89],
    [1.25, 1.65, -1.89],
  ];
  winPositions.forEach(([wx, wy, wz]) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.95, 0.08), glowMat);
    win.position.set(wx, wy, wz);
    cabin.add(win);
  });

  // 山墙标志圆窗
  const roundWin = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 16), glowMat);
  roundWin.rotation.x = Math.PI * 0.5;
  roundWin.position.set(0, 3.55, 1.89);
  cabin.add(roundWin);

  // 木门与台阶
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 1.62, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x2a4035, roughness: 0.85 }),
  );
  door.position.set(0, 1.24, 1.88);
  cabin.add(door);

  return cabin;
}

/** 构造微缩星形路灯占位（对齐 Codex 3.6m 尺度） */
function createPlaceholderStarLantern(warmColorHex) {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262d34, roughness: 0.55, metalness: 0.72 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 3.45, 8), ironMat);
  pole.position.y = 1.72;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.08, 0.08), ironMat);
  arm.position.set(0.36, 3.35, 0);
  g.add(arm);

  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffd584,
    emissive: warmColorHex,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), starMat);
  star.position.set(0.70, 2.86, 0);
  g.add(star);

  return g;
}

class AssetLoaderBridge {
  constructor(config) {
    this.config = config;
    this.textures = {
      wood: createProceduralTexture('wood', 11),
      shingle: createProceduralTexture('shingle', 23),
      snow: createProceduralTexture('snow', 37),
      ice: createProceduralTexture('ice', 53),
      granite: createProceduralTexture('granite', 71),
    };
    this.plaqueRig = createPlaqueCanvasRig(config);
    this.usingCodexAssets = false;
  }

  /** 检测外部 Codex 资产注册表 */
  getExternalAssets() {
    if (typeof window !== 'undefined' && window.SnowHourglassAssets) {
      return window.SnowHourglassAssets;
    }
    return null;
  }

  /** 接口 1：构建整只雪沙漏本体（双球玻璃、胡桃木立柱、底座黄铜铭牌、细颈雪流、下球雪丘） */
  buildHourglass(scene, snowState) {
    const ext = this.getExternalAssets();
    if (ext && typeof ext.buildHourglass === 'function') {
      this.usingCodexAssets = true;
      const group = ext.buildHourglass(scene, snowState);
      scene.add(group);
      return { group, refs: group.userData || {}, external: true };
    }

    const H = this.config.HOURGLASS;
    const root = new THREE.Group();
    root.name = 'SnowHourglassAssembly';

    // 1. 双球沙漏玻璃轮廓（LatheGeometry 一次 draw call）
    const profile = [];
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const y = H.lowerFloorY + t * (H.upperDomeTopY - H.lowerFloorY);
      let r;
      if (y >= H.neckY) {
        // 上半球（y: -9.8 -> 16.8），在冰台高度 y=0 处最宽约 19.6m
        const u = (y - H.neckY) / (H.upperDomeTopY - H.neckY);
        r = H.neckRadius + Math.sin(Math.pow(u, 0.72) * Math.PI * 0.92) * (H.bulbRadius - H.neckRadius);
        if (u > 0.92) r = Math.max(11.5, r);
      } else {
        // 下半球（y: -26.2 -> -9.8）
        const u = (H.neckY - y) / (H.neckY - H.lowerFloorY);
        r = H.neckRadius + Math.sin(Math.pow(u, 0.78) * Math.PI * 0.88) * (H.bulbRadius * 0.86 - H.neckRadius);
      }
      profile.push(new THREE.Vector2(Math.max(1.2, r), y));
    }
    const glassGeo = new THREE.LatheGeometry(profile, 48);
    const glassMat = createHourglassGlassMaterial();
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.renderOrder = 10;
    root.add(glassMesh);

    // 2. 上下车旋胡桃木底座与四根雕花立柱
    const walnutMat = new THREE.MeshStandardMaterial({
      map: this.textures.wood,
      color: 0x5c3c24,
      roughness: 0.62,
      metalness: 0.08,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xc99c52,
      roughness: 0.34,
      metalness: 0.78,
    });

    const bottomBase = new THREE.Mesh(new THREE.CylinderGeometry(H.baseRadius, H.baseRadius * 1.07, 3.6, 36), walnutMat);
    bottomBase.position.y = H.lowerFloorY - 1.8;
    bottomBase.receiveShadow = true;
    root.add(bottomBase);

    const bottomTrim = new THREE.Mesh(new THREE.TorusGeometry(H.baseRadius * 0.99, 0.36, 12, 48), brassMat);
    bottomTrim.rotation.x = Math.PI * 0.5;
    bottomTrim.position.y = H.lowerFloorY;
    root.add(bottomTrim);

    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(H.baseRadius * 0.88, H.baseRadius * 0.82, 2.2, 36), walnutMat);
    topCap.position.y = H.upperDomeTopY + 1.0;
    root.add(topCap);

    // 四根胡桃木立柱（放在斜 45° 方位，避免挡住正前方封面与球内投壶视线）
    const pillarH = H.upperDomeTopY - H.lowerFloorY + 2.0;
    const pillarGeo = new THREE.CylinderGeometry(0.62, 0.78, pillarH, 12);
    for (let i = 0; i < H.pillarCount; i++) {
      const ang = Math.PI * 0.25 + (i * Math.PI * 2) / H.pillarCount;
      const px = Math.cos(ang) * H.pillarRadius;
      const pz = Math.sin(ang) * H.pillarRadius;
      const pillar = new THREE.Mesh(pillarGeo, walnutMat);
      pillar.position.set(px, (H.upperDomeTopY + H.lowerFloorY) * 0.5, pz);
      root.add(pillar);

      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.18, 8, 16), brassMat);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.set(px, H.neckY, pz);
      root.add(collar);
    }

    // 3. 木底座黄铜铭牌（前侧面向封面机位，尺寸醒目清晰可读）
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: this.plaqueRig.texture,
      roughness: 0.36,
      metalness: 0.35,
      emissive: 0x3b260f,
      emissiveIntensity: 0.65,
    });
    const plaqueFront = new THREE.Mesh(new THREE.PlaneGeometry(17.8, 4.45), plaqueMat);
    plaqueFront.position.set(0, H.lowerFloorY - 2.0, H.baseRadius * 1.07);
    root.add(plaqueFront);

    // 球内远端巨型铭牌（微缩尺度感：稳稳立在远端松林缺口处，避开顶部 HUD 提示条零遮挡）
    const plaqueInner = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.4), plaqueMat);
    plaqueInner.position.set(0, 1.95, -14.2);
    root.add(plaqueInner);

    // 4. 细颈落雪流柱 + 下半球动态积雪锥丘
    const neckStreamMat = new THREE.MeshStandardMaterial({
      color: 0xf4faff,
      emissive: 0x99cced,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.86,
      roughness: 0.85,
    });
    const neckStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.34, Math.abs(H.lowerFloorY) - 1.2, 16, 1, true),
      neckStreamMat,
    );
    neckStream.position.y = H.lowerFloorY * 0.5;
    root.add(neckStream);

    const lowerSnowMat = new THREE.MeshStandardMaterial({
      map: this.textures.snow,
      color: 0xdce7f3,
      roughness: 0.90,
    });
    const lowerSnowMound = new THREE.Mesh(new THREE.ConeGeometry(13.8, 9.2, 36), lowerSnowMat);
    lowerSnowMound.position.y = H.lowerFloorY + 2.4;
    lowerSnowMound.scale.set(1, 0.45, 1);
    lowerSnowMound.receiveShadow = true;
    root.add(lowerSnowMound);

    // 下半球底座暗冰盘
    const lowerFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(14.8, 15.2, 0.5, 32),
      new THREE.MeshStandardMaterial({ color: 0x263442, roughness: 0.85 }),
    );
    lowerFloor.position.y = H.lowerFloorY + 0.1;
    root.add(lowerFloor);

    // 翻转手影（默认隐藏，翻转镜头淡入制造巨人翻转沙漏氛围）
    const handShadowMat = new THREE.MeshBasicMaterial({
      color: 0x090b10,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const handShadow = new THREE.Mesh(new THREE.PlaneGeometry(36, 48), handShadowMat);
    handShadow.position.set(14, -4, 19);
    handShadow.rotation.y = -0.35;
    root.add(handShadow);

    scene.add(root);
    return {
      group: root,
      external: false,
      refs: {
        glassMesh,
        glassMat,
        neckStream,
        neckStreamMat,
        lowerSnowMound,
        handShadow,
        handShadowMat,
        plaqueRig: this.plaqueRig,
      },
    };
  }

  /** 接口 2：构建当前关卡的微缩村庄与中央村中冰湖冰台（全 InstancedMesh 优化） */
  buildVillage(scene, levelConfig, snowState) {
    const ext = this.getExternalAssets();
    if (ext && typeof ext.buildVillage === 'function') {
      this.usingCodexAssets = true;
      const group = ext.buildVillage(scene, levelConfig, snowState);
      scene.add(group);
      return { group, refs: group.userData || {}, external: true };
    }

    const S = this.config.SHEET;
    const H = this.config.HOURGLASS;
    const root = new THREE.Group();
    root.name = `Village_${levelConfig.id}`;

    const snowMat = new THREE.MeshStandardMaterial({
      map: this.textures.snow,
      color: levelConfig.palette.snowTint,
      roughness: 0.92,
      metalness: 0.02,
    });

    // 1. 村落外围起伏积雪地形环（中央留出自然融合的村中冰湖缺口）
    const terrainGeo = new THREE.RingGeometry(0.7, H.villageRadius + 1.2, 48, 6);
    terrainGeo.rotateX(-Math.PI * 0.5);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      // 冰台范围内微低让冰湖自然露出，外围温柔隆起形成村落雪坡
      const inSheetX = Math.abs(x) / (S.halfWidth + 0.65);
      const inSheetZ = Math.abs(z) / (S.halfLength + 0.65);
      const edgeDist = Math.max(inSheetX, inSheetZ);
      let y = -0.14;
      if (edgeDist > 0.95) {
        const rise = Math.min(1, (edgeDist - 0.95) * 1.45);
        const undulate = Math.sin(x * 0.35 + z * 0.28) * 0.32 + Math.cos(x * 0.18 - z * 0.42) * 0.22;
        y = 0.08 + rise * 0.72 + undulate * rise;
      }
      posAttr.setY(i, y);
    }
    terrainGeo.computeVertexNormals();
    const terrainMesh = new THREE.Mesh(terrainGeo, snowMat);
    terrainMesh.receiveShadow = true;
    root.add(terrainMesh);

    // 冰台下方的锥形冰壳托漏斗（封住底面并顺势收束到沙漏细颈，翻转镜头下结构完整自洽）
    const deckUnder = new THREE.Mesh(
      new THREE.CylinderGeometry(H.villageRadius + 0.95, H.neckRadius * 1.15, Math.abs(H.neckY) - 0.1, 36, 1, false),
      new THREE.MeshStandardMaterial({
        color: 0x2a3f54,
        roughness: 0.78,
        metalness: 0.08,
        transparent: true,
        opacity: 0.82,
      }),
    );
    deckUnder.position.y = H.neckY * 0.5 - 0.15;
    root.add(deckUnder);

    // 2. 中央冰湖比赛面（严格对齐 SHEET_CONFIG 尺寸，原点 (0,0) 为洞口）
    const iceTex = createIceSheetCanvasTexture(this.config, levelConfig);
    const iceMat = new THREE.MeshStandardMaterial({
      map: iceTex,
      roughness: 0.18,
      metalness: 0.06,
      transparent: true,
      opacity: 0.96,
    });
    const icePlane = new THREE.Mesh(new THREE.PlaneGeometry(S.halfWidth * 2, S.halfLength * 2), iceMat);
    icePlane.rotation.x = -Math.PI * 0.5;
    icePlane.position.y = 0.0;
    icePlane.receiveShadow = true;
    root.add(icePlane);

    // 3. 冰面可变薄覆雪层（随 snowLevel 从 1->0 肉眼变薄、逐渐透出清晰冰面和 House 圆环）
    const snowOverlayMat = new THREE.MeshStandardMaterial({
      map: this.textures.snow,
      color: 0xeef5fc,
      transparent: true,
      opacity: 0.46,
      roughness: 0.95,
      depthWrite: false,
    });
    const snowOverlay = new THREE.Mesh(new THREE.PlaneGeometry(S.halfWidth * 1.98, S.halfLength * 1.98), snowOverlayMat);
    snowOverlay.rotation.x = -Math.PI * 0.5;
    snowOverlay.position.y = 0.014;
    root.add(snowOverlay);

    // 洞口立体漏斗内壁（冰台中心向下延伸，强化“洞口正对沙漏细颈”的空间自洽）
    const funnelGeo = new THREE.CylinderGeometry(S.holeVisualRadius, S.holeVisualRadius * 0.72, 2.2, 24, 1, true);
    const funnelMat = new THREE.MeshStandardMaterial({
      color: 0x0d1b2a,
      emissive: 0x1e3c58,
      emissiveIntensity: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.3,
    });
    const funnel = new THREE.Mesh(funnelGeo, funnelMat);
    funnel.position.y = -1.08;
    root.add(funnel);

    // 洞口微光冰沿圈
    const holeRim = new THREE.Mesh(
      new THREE.TorusGeometry(S.holeVisualRadius + 0.04, 0.055, 10, 32),
      new THREE.MeshStandardMaterial({ color: 0xdfeefb, emissive: 0x6ea8d6, emissiveIntensity: 0.35, roughness: 0.25 }),
    );
    holeRim.rotation.x = Math.PI * 0.5;
    holeRim.position.y = 0.02;
    root.add(holeRim);

    // 冰湖外缘矮木围栏（InstancedMesh 一次 draw call，自然包住冰场）
    const fencePosts = [];
    for (let z = -S.halfLength; z <= S.halfLength; z += 1.6) {
      fencePosts.push({ x: -S.halfWidth - 0.55, z });
      fencePosts.push({ x: S.halfWidth + 0.55, z });
    }
    const postGeo = new THREE.BoxGeometry(0.14, 0.65, 0.14);
    const postMat = new THREE.MeshStandardMaterial({ map: this.textures.wood, color: 0x5c402c, roughness: 0.9 });
    const postInst = new THREE.InstancedMesh(postGeo, postMat, fencePosts.length);
    const dummy = new THREE.Object3D();
    fencePosts.forEach((p, idx) => {
      dummy.position.set(p.x, 0.34, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);
    });
    root.add(postInst);

    // 4. 环绕冰湖的占位原木木屋 + 暖琥珀点光源（冷暖同框灵魂）
    const warmColor = levelConfig.palette.warmLightColor;
    const cabinSlots = [
      { x: -10.2, z: -5.2, rot: 1.05 },
      { x: 10.4, z: -4.4, rot: -1.15 },
      { x: -10.4, z: 4.8, rot: 1.85 },
      { x: 10.2, z: 5.0, rot: -1.92 },
      { x: 0.0, z: -13.6, rot: 0.0 },
    ];
    const cabinCount = Math.min(levelConfig.props.cabinCount || 4, cabinSlots.length);
    const warmLights = [];
    for (let i = 0; i < cabinCount; i++) {
      const slot = cabinSlots[i];
      const cabin = createPlaceholderCabin(this.textures.wood, this.textures.shingle, snowMat, warmColor);
      cabin.position.set(slot.x, 0.25, slot.z);
      cabin.rotation.y = slot.rot;
      root.add(cabin);
    }

    // 4 盏暖琥珀点光源照亮木屋前雪地（限制数量避免着性能开销）
    [
      [-7.8, 2.6, -4.5],
      [7.8, 2.6, -4.0],
      [-7.8, 2.6, 4.5],
      [7.8, 2.6, 4.5],
    ].forEach(([lx, ly, lz]) => {
      const pt = new THREE.PointLight(warmColor, levelConfig.palette.warmLightIntensity, 16, 1.8);
      pt.position.set(lx, ly, lz);
      root.add(pt);
      warmLights.push(pt);
    });

    // 5. 星形路灯占位沿冰湖两侧排列
    const lanternSlots = [
      [-5.6, -6.2, 0.2],
      [5.6, -6.2, Math.PI - 0.2],
      [-5.6, 0.0, 0.0],
      [5.6, 0.0, Math.PI],
      [-5.6, 6.2, -0.2],
      [5.6, 6.2, Math.PI + 0.2],
    ];
    for (let i = 0; i < Math.min(lanternSlots.length, levelConfig.props.lanternCount || 6); i++) {
      const [lx, lz, rot] = lanternSlots[i];
      const lantern = createPlaceholderStarLantern(warmColor);
      lantern.position.set(lx, 0.25, lz);
      lantern.rotation.y = rot;
      root.add(lantern);
    }

    // 6. 环绕外圈的多层挂雪冷杉林（InstancedMesh）
    const firPositions = [];
    const firCount = levelConfig.props.firCount || 28;
    for (let i = 0; i < firCount; i++) {
      const ang = (i / firCount) * Math.PI * 2 + 0.14;
      const rad = 11.4 + (i % 3) * 1.95;
      const fx = Math.cos(ang) * rad;
      const fz = Math.sin(ang) * rad;
      // 避开冰台、木屋与正前方主视角通道
      if (Math.abs(fx) < S.halfWidth + 2.2 && Math.abs(fz) < S.halfLength + 1.8) continue;
      if (fz > 9.5 && Math.abs(fx) < 4.5) continue;
      const tooCloseToCabin = cabinSlots.slice(0, cabinCount).some((c) => Math.hypot(c.x - fx, c.z - fz) < 3.6);
      if (tooCloseToCabin) continue;
      firPositions.push({
        x: fx,
        y: 0.28,
        z: fz,
        scale: 0.72 + ((i * 37) % 10) * 0.045,
        rot: i * 1.37,
      });
    }
    root.add(buildInstancedFirs(firPositions, snowMat, this.textures.wood));

    // 7. 活物微缩观众 NPC（InstancedMesh，动态挥臂/微晃，有人世界不空模型）
    const specCount = levelConfig.props.spectatorCount || 12;
    const npcBodyGeo = new THREE.CylinderGeometry(0.18, 0.24, 0.92, 8);
    const npcMat = new THREE.MeshStandardMaterial({ color: 0x9b5a44, roughness: 0.85 });
    const npcInst = new THREE.InstancedMesh(npcBodyGeo, npcMat, specCount);
    const npcData = [];
    for (let i = 0; i < specCount; i++) {
      const sideX = i % 2 === 0 ? -1 : 1;
      const nx = sideX * (S.halfWidth + 1.35 + (i % 3) * 0.45);
      const nz = -7.0 + (i / Math.max(1, specCount - 1)) * 14.0;
      npcData.push({ x: nx, z: nz, phase: i * 1.1 });
      dummy.position.set(nx, 0.72, nz);
      dummy.rotation.set(0, sideX > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      npcInst.setMatrixAt(i, dummy.matrix);
    }
    root.add(npcInst);

    // 8. 关卡专属动态特征物体（摩天轮 / 灯塔光束 / 绕村小火车 / 极光幕 / 老城钟楼 / 冰宫尖塔）
    const animators = [];
    if (levelConfig.props.hasFerris) {
      const wheel = new THREE.Group();
      wheel.position.set(-11.5, 5.4, -10.0);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(3.6, 0.14, 8, 28),
        new THREE.MeshStandardMaterial({ color: 0xd9a85c, emissive: 0xffa63d, emissiveIntensity: 0.55 }),
      );
      wheel.add(ring);
      root.add(wheel);
      animators.push((t) => { wheel.rotation.z = t * 0.45; });
    }
    if (levelConfig.props.hasLighthouseBeam) {
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 1.25, 7.6, 12),
        new THREE.MeshStandardMaterial({ color: 0xcfd7e0, roughness: 0.75 }),
      );
      tower.position.set(-12.5, 3.9, -9.8);
      root.add(tower);
      const beamPivot = new THREE.Group();
      beamPivot.position.set(-12.5, 7.2, -9.8);
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(2.8, 22, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
      );
      beam.rotation.z = Math.PI * 0.5;
      beam.position.x = 11;
      beamPivot.add(beam);
      root.add(beamPivot);
      animators.push((t) => { beamPivot.rotation.y = t * 0.65; });
    }
    if (levelConfig.props.hasTrain) {
      const train = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 1.0, 3.6),
        new THREE.MeshStandardMaterial({ color: 0x7b2d2b, roughness: 0.6 }),
      );
      root.add(train);
      animators.push((t) => {
        const a = t * 0.35;
        train.position.set(Math.cos(a) * 14.5, 0.9, Math.sin(a) * 14.5);
        train.rotation.y = -a;
      });
    }
    if (levelConfig.props.hasAurora) {
      const aurora = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 6.5, 16, 4),
        new THREE.MeshBasicMaterial({ color: 0x55e8c2, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
      );
      aurora.position.set(0, 10.5, -13.5);
      root.add(aurora);
      animators.push((t) => { aurora.position.x = Math.sin(t * 0.4) * 2.2; });
    }
    if (levelConfig.props.hasClocktower) {
      const ct = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 9.2, 2.8),
        new THREE.MeshStandardMaterial({ color: 0x535763, roughness: 0.85 }),
      );
      ct.position.set(0, 4.6, -13.6);
      root.add(ct);
      const dial = new THREE.Mesh(
        new THREE.CylinderGeometry(1.0, 1.0, 0.12, 20),
        new THREE.MeshStandardMaterial({ color: 0xffd58a, emissive: 0xffb84d, emissiveIntensity: 1.4 }),
      );
      dial.rotation.x = Math.PI * 0.5;
      dial.position.set(0, 7.6, -12.15);
      root.add(dial);
    }
    if (levelConfig.props.hasIceSpires) {
      const spireMat = new THREE.MeshStandardMaterial({
        color: 0xb9e0ff,
        emissive: 0x4b87b8,
        emissiveIntensity: 0.35,
        roughness: 0.16,
        metalness: 0.15,
      });
      [[-10.5, -10.5, 7.2], [10.5, -10.5, 7.2], [0, -14.2, 9.5]].forEach(([sx, sz, sh]) => {
        const spire = new THREE.Mesh(new THREE.ConeGeometry(1.4, sh, 6), spireMat);
        spire.position.set(sx, sh * 0.5, sz);
        root.add(spire);
      });
    }

    scene.add(root);
    return {
      group: root,
      external: false,
      refs: {
        snowOverlay,
        snowOverlayMat,
        warmLights,
        npcInst,
        npcData,
        animators,
      },
    };
  }

  /** 接口 3：构建入场动画外部巨人尺度木屋（壁炉、暖桌、书脊、台灯光晕） */
  buildCabinInterior(scene) {
    const ext = this.getExternalAssets();
    if (ext && typeof ext.buildCabinInterior === 'function') {
      this.usingCodexAssets = true;
      const group = ext.buildCabinInterior(scene);
      scene.add(group);
      return { group, refs: group.userData || {}, external: true };
    }

    const H = this.config.HOURGLASS;
    const root = new THREE.Group();
    root.name = 'GiantCabinInterior';

    // 厚重实木桌面（沙漏放置其上）
    const tableMat = new THREE.MeshStandardMaterial({
      map: this.textures.wood,
      color: 0x3b2517,
      roughness: 0.72,
    });
    const table = new THREE.Mesh(new THREE.BoxGeometry(220, 4, 160), tableMat);
    table.position.set(0, H.lowerFloorY - 5.6, 0);
    table.receiveShadow = true;
    root.add(table);

    // 远景巨型壁炉与摇曳暖火光（穿玻璃后变成球外温暖散景光晕）
    const fireplace = new THREE.Mesh(
      new THREE.BoxGeometry(46, 44, 18),
      new THREE.MeshStandardMaterial({ color: 0x2d2420, roughness: 0.95 }),
    );
    fireplace.position.set(-48, H.lowerFloorY + 18, -58);
    root.add(fireplace);

    const hearthFireMat = new THREE.MeshBasicMaterial({ color: 0xff8b2b });
    const hearthFire = new THREE.Mesh(new THREE.SphereGeometry(9.5, 16, 12), hearthFireMat);
    hearthFire.position.set(-48, H.lowerFloorY + 8, -48);
    root.add(hearthFire);

    const hearthLight = new THREE.PointLight(0xff8c33, 2.6, 190, 1.5);
    hearthLight.position.set(-42, H.lowerFloorY + 14, -40);
    root.add(hearthLight);

    // 右侧远景书脊与台灯光斑（微缩尺度参照物）
    const bookColors = [0x3d2420, 0x223630, 0x3e3222, 0x282d3d];
    bookColors.forEach((col, i) => {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 28 + (i % 2) * 5, 18),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }),
      );
      book.position.set(44 + i * 6.2, H.lowerFloorY + 11, -38);
      book.rotation.y = -0.25;
      root.add(book);
    });

    const lampGlow = new THREE.Mesh(
      new THREE.SphereGeometry(6.5, 14, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd088, transparent: true, opacity: 0.45 }),
    );
    lampGlow.position.set(56, 14, -48);
    root.add(lampGlow);

    scene.add(root);
    return {
      group: root,
      external: false,
      refs: { hearthFire, hearthLight, lampGlow },
    };
  }

  /** 接口 4：随雪层厚度（0~1）同步更新覆雪层、细颈雪流、下球雪堆与铭牌 */
  updateSnowVisuals(refs, snowState) {
    const ext = this.getExternalAssets();
    if (ext && typeof ext.updateSnowVisuals === 'function') {
      ext.updateSnowVisuals(refs, snowState);
      return;
    }

    const level = Math.max(0, Math.min(1, snowState.snowLevel ?? 1));
    if (refs.village && refs.village.snowOverlayMat) {
      // 雪层随消耗从不透明雪霜逐渐变薄至 0，完整露出清晰冰面与 House 圆环
      refs.village.snowOverlayMat.opacity = 0.04 + level * 0.44;
    }
    if (refs.hourglass) {
      const hg = refs.hourglass;
      if (hg.neckStream) {
        const streamActive = level > 0.005;
        hg.neckStream.visible = streamActive;
        const radiusScale = 0.35 + level * 0.85;
        hg.neckStream.scale.set(radiusScale, 1, radiusScale);
        if (hg.neckStreamMat) {
          hg.neckStreamMat.opacity = snowState.chimeSurge ? 0.96 : 0.42 + level * 0.45;
        }
      }
      if (hg.lowerSnowMound) {
        const collected = 1.0 - level;
        const sy = 0.28 + collected * 0.78;
        hg.lowerSnowMound.scale.set(1, sy, 1);
        hg.lowerSnowMound.position.y = this.config.HOURGLASS.lowerFloorY + 1.4 + collected * 2.8;
      }
      if (hg.handShadowMat) {
        hg.handShadowMat.opacity = snowState.handShadowOpacity || 0;
      }
      if (hg.plaqueRig && snowState.plaqueData) {
        hg.plaqueRig.update(snowState.plaqueData);
      }
    }
  }

  /** 构建高识别度花岗岩冰壶 3D 网格（抛光石体 + 团队釉环 + 鹅颈手柄 + 入洞读秒光环） */
  createStoneMesh(team) {
    const S = this.config.SHEET;
    const teamCfg = this.config.TEAMS[team];
    const group = new THREE.Group();

    const graniteMat = new THREE.MeshStandardMaterial({
      map: this.textures.granite,
      color: 0x7c858e,
      roughness: 0.34,
      metalness: 0.14,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(teamCfg.colorHex),
      emissive: new THREE.Color(teamCfg.colorHex),
      emissiveIntensity: 0.18,
      roughness: 0.28,
      metalness: 0.22,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(teamCfg.trimHex),
      roughness: 0.3,
      metalness: 0.65,
    });

    // 底部与腰部花岗岩主体
    const lowerBody = new THREE.Mesh(
      new THREE.CylinderGeometry(S.stoneRadius * 0.96, S.stoneRadius * 0.84, S.stoneHeight * 0.48, 24),
      graniteMat,
    );
    lowerBody.position.y = S.stoneHeight * 0.24;
    lowerBody.castShadow = true;
    lowerBody.receiveShadow = true;
    group.add(lowerBody);

    // 醒目阵营釉色腰环（俯视与外部封面下蓝/红双方一眼区分）
    const colorBand = new THREE.Mesh(
      new THREE.CylinderGeometry(S.stoneRadius * 0.94, S.stoneRadius * 0.98, S.stoneHeight * 0.42, 24),
      bandMat,
    );
    colorBand.position.y = S.stoneHeight * 0.64;
    colorBand.castShadow = true;
    group.add(colorBand);

    // 顶盖黄铜饰环与鹅颈把手
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(S.stoneRadius * 0.56, S.stoneRadius * 0.72, 0.05, 20), trimMat);
    cap.position.y = S.stoneHeight * 0.88;
    group.add(cap);

    const handleStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.12, 8), bandMat);
    handleStem.position.set(0, S.stoneHeight + 0.04, 0.08);
    group.add(handleStem);

    const handleGrip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, 0.28), bandMat);
    handleGrip.position.set(0, S.stoneHeight + 0.09, -0.02);
    group.add(handleGrip);

    // 接触阴影底环（无需昂贵动态阴影即可获得真实落地重量感）
    const contactShadow = new THREE.Mesh(
      new THREE.RingGeometry(S.stoneRadius * 0.72, S.stoneRadius * 1.15, 24),
      new THREE.MeshBasicMaterial({ color: 0x09131d, transparent: true, opacity: 0.34, depthWrite: false }),
    );
    contactShadow.rotation.x = -Math.PI * 0.5;
    contactShadow.position.y = 0.008;
    group.add(contactShadow);

    // 入洞蓄力提示光环（仅当满足 sinkRadius + sinkMaxSpeed 计时时点亮）
    const sinkRing = new THREE.Mesh(
      new THREE.RingGeometry(S.stoneRadius * 1.05, S.stoneRadius * 1.32, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd97d, transparent: true, opacity: 0.0, depthWrite: false }),
    );
    sinkRing.rotation.x = -Math.PI * 0.5;
    sinkRing.position.y = 0.025;
    group.add(sinkRing);

    group.userData = { sinkRing };
    return group;
  }

  /** 创建雪花粒子系统（相机周围飘雪，营造“在沙漏里面”的沉浸感） */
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
      size: 0.22,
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
