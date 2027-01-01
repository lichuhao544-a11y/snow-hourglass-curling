/* Antique wrought-bronze hourglass, snow-draped cap, center-hole powder cascade and macro winter study.
   Art strictly obeys SnowCurling.CONFIG metre-scale bounds; zero render geometry participates in physics. */
(function(T, art, config){
  'use strict';
  const {parts,paint,repeat,move,seeded,color,cedarAtlas}=art.workshops;
  const H=config.HOURGLASS, S=config.SHEET, PI=Math.PI, TAU=PI*2;
  const floor=H.lowerFloorY, top=H.upperDomeTopY, neck=H.neckY, R=H.baseRadius*1.155;
  const lathe=(pairs,n=64)=>new T.LatheGeometry(pairs.map(([r,y])=>new T.Vector2(r,y)),n);

  // The rink camera sits inside the physical bell. Project a cutaway vessel at
  // its near plane showing the upper bell, constricted neck, snow stream, lower
  // collector bulb, mound and actually sunk stones. Cache static glass/wood.
  function makeCutaway(stream,mound,peak,surface){
    const layer=document.createElement('div');
    layer.style.cssText='position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:6';
    layer.setAttribute('aria-hidden','true');
    const rim=document.createElement('canvas'), chute=document.createElement('canvas');
    rim.width=1600;rim.height=1000;chute.width=1280;chute.height=300;
    rim.style.cssText='position:absolute;inset:0;width:100%;height:100%';
    chute.style.cssText='position:absolute;left:10%;width:80%;height:30%;bottom:0';
    layer.append(chute,rim);
    document.getElementById('game-canvas').after(layer);
    const c=rim.getContext('2d'),d=chute.getContext('2d');
    const rand=seeded(912);
    function gradient(x,y,w,h,colors){
      const g=c.createLinearGradient(x,y,x+w,y+h);
      colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
      return g;
    }
    // Compact hourglass waist (y=792..824) that keeps dark outer margin <= 13%
    // while giving the upper rink maximum weight and framing the full lower snow mound.
    function curve(offset){
      const a=new Path2D();
      a.moveTo(118+offset,-25);
      a.bezierCurveTo(10+offset,195,12+offset,520,148+offset,664);
      a.bezierCurveTo(298+offset,790-offset*.6,734+offset,758-offset*.6,734+offset,804);
      a.bezierCurveTo(734+offset,848+offset*.6,386+offset,836+offset*.6,246+offset,942);
      a.bezierCurveTo(192+offset,984+offset*.4,166+offset,1006,148+offset,1022);
      return a;
    }
    function stroke(p,col,width){
      c.strokeStyle=col;c.lineWidth=width;c.stroke(p);
    }
    for(let side=0;side<2;side++){
      c.save();
      if(side){c.translate(1600,0);c.scale(-1,1);}
      const mask=curve(0);
      mask.lineTo(-10,1022);mask.lineTo(-10,-25);mask.closePath();
      c.fillStyle=gradient(0,0,0,1000,['#14131a','#2d1c16','#161116','#2a1a14','#130e10']);
      c.fill(mask);
      c.save();c.clip(mask);
      for(const [x,y,r] of [[186,742,140],[345,786,78],[122,612,68],[492,764,46],[264,895,66],[78,196,96]]){
        const g=c.createRadialGradient(x,y,1,x,y,r);
        g.addColorStop(0,'#ffd6ad34');g.addColorStop(.55,'#e0893d18');g.addColorStop(1,'#fc8e3500');
        c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
      }
      c.restore();
      // Schlick approximation across the inner blown-glass wall.
      for(let i=0;i<38;i++){
        const f=.04+.96*Math.pow(1-Math.sqrt(i/38),4.8);
        stroke(curve(i*1.7),'rgba(208,234,255,'+f*.48+')',3.4);
      }
      stroke(curve(0),'#ffe4c4b4',5.5);
      stroke(curve(4),'#522f2078',3.8);
      stroke(curve(9),'#fff6e299',2.2);
      stroke(curve(17),'#e2f2ff48',1.6);
      c.shadowColor='#ffb362';c.shadowBlur=11;
      stroke(curve(1),gradient(0,0,0,1000,['#ffffff14','#ffeaad','#ffffff00','#ffefd9','#ffdba655','#fff8e6']),2.8);
      const flash=curve(24);
      c.setLineDash([76,24,14,360,128,24,36,240,98,180]);c.lineDashOffset=side?30:61;
      stroke(flash,'#ffefcc82',6.5);
      c.setLineDash([]);c.shadowBlur=0;
      for(let i=0;i<1500;i++){
        const x=rand()*800,y=rand()*1020;
        if(c.isPointInStroke(flash,side?1600-x:x,y))continue;
        c.fillStyle='rgba(255,246,216,'+(.10+rand()*.50)+')';
        if(c.isPointInPath(mask,side?1600-x:x,y))continue;
        if(x<136 || y>708)c.fillRect(x,y,rand()*2,rand()*2.8);
      }
      // Slender turned walnut & antique bronze side column framing the vessel.
      c.translate(18,0);
      const wood=['#120b08','#875139','#412418','#271713','#160f10','#38211b','#ac6a3b'];
      const gold=['#432715','#ffe49f','#b67c48','#61341a','#372215','#7c4e2c','#ffd59a','#543422'];
      function bead(y,w,h,cols){
        c.beginPath();c.roundRect(-w/2,y,w,h,Math.min(7,h/2));
        c.fillStyle=gradient(-w/2,0,w,0,cols);c.fill();
        c.strokeStyle='#180d09';c.lineWidth=1.4;c.stroke();
        c.fillStyle='#ffe9af66';c.fillRect(-w/2+2,y+1,w-4,1.3);
      }
      bead(-10,30,1030,wood);
      for(let j=0;j<420;j++){
        c.fillStyle=rand()<.47?'#0c060634':'#d39c5e27';
        c.fillRect(rand()*26-13,rand()*1000,rand()*1.5,rand()*22);
      }
      for(const y of [150,625,840]){
        bead(y-11,38,8,gold);bead(y,44,15,gold);bead(y+14,39,26,wood);
        bead(y+39,44,13,gold);bead(y+53,36,7,gold);
      }
      c.restore();
    }
    // Preserve the upper glass and compress the lower 30% into 21% of the viewport.
    const source=document.createElement('canvas');
    source.width=1600;source.height=1000;
    source.getContext('2d').drawImage(rim,0,0);
    c.clearRect(0,0,1600,1000);
    c.drawImage(source,0,0,1600,700,0,0,1600,790);
    c.drawImage(source,0,700,1600,300,0,790,1600,210);
    chute.style.height='21%';
    const bg=d.createLinearGradient(0,0,0,300);
    ['#1d2a38','#161f2b','#141620','#221c1d'].forEach((ink,i)=>bg.addColorStop(i/3,ink));
    const snowGrad=d.createLinearGradient(140,125,1140,298);
    ['#86a2be','#c7dff0','#f7fbff','#e6eff8','#a8bdd4'].forEach((ink,i)=>snowGrad.addColorStop(i/4,ink));
    function drawLowerStone(ctx2,cx,cy,team,tilt,scale){
      ctx2.save();
      ctx2.translate(cx,cy);
      ctx2.rotate(tilt);
      ctx2.scale(scale,scale);
      // Soft snow depression shadow under the resting stone.
      ctx2.fillStyle='rgba(15,28,45,0.42)';
      ctx2.beginPath();ctx2.ellipse(0,9,22,8.5,0,0,TAU);ctx2.fill();
      // Granite lower body.
      const bodyG=ctx2.createLinearGradient(-19,-7,19,8);
      bodyG.addColorStop(0,'#4f545e');bodyG.addColorStop(0.42,'#8d95a2');bodyG.addColorStop(0.75,'#5e646e');bodyG.addColorStop(1,'#3a3f48');
      ctx2.fillStyle=bodyG;
      ctx2.beginPath();ctx2.ellipse(0,2,19.5,9.5,0,0,TAU);ctx2.fill();
      ctx2.strokeStyle='rgba(20,26,34,0.65)';ctx2.lineWidth=1.2;ctx2.stroke();
      // Team enamel crown & handle.
      const isBlue=team==='player';
      const capG=ctx2.createRadialGradient(-4,-5,2,0,-3,15);
      capG.addColorStop(0,isBlue?'#6bc8ff':'#ff7d6b');
      capG.addColorStop(0.65,isBlue?'#1c75ba':'#c8342b');
      capG.addColorStop(1,isBlue?'#124a78':'#7e1d18');
      ctx2.fillStyle=capG;
      ctx2.beginPath();ctx2.ellipse(0,-3.5,14.5,6.6,0,0,TAU);ctx2.fill();
      ctx2.strokeStyle=isBlue?'#bfe8ff':'#ffc4b8';ctx2.lineWidth=2.4;ctx2.lineCap='round';
      ctx2.beginPath();ctx2.moveTo(-5,-5.5);ctx2.quadraticCurveTo(0,-12,7,-6.5);ctx2.stroke();
      // Light snow dusting along bottom lip.
      ctx2.fillStyle='rgba(244,250,255,0.72)';
      ctx2.beginPath();ctx2.ellipse(0,9.5,16,3.4,0,0,TAU);ctx2.fill();
      ctx2.restore();
    }
    return function showCutaway(visible,sliding,stones,aiming){
      if(layer.hidden===visible)layer.hidden=!visible;
      if(!visible)return;
      layer.style.bottom=aiming?'clamp(101px,15vh,130px)':'0';
      d.clearRect(0,0,1280,300);

      // Lower collector glass interior backing aligned with the compact raised waist.
      d.save();
      d.beginPath();
      d.moveTo(574,64);d.lineTo(706,64);
      d.bezierCurveTo(706,138,1010,132,1152,240);
      d.lineTo(1224,300);d.lineTo(56,300);
      d.lineTo(128,240);
      d.bezierCurveTo(270,132,574,138,574,64);
      d.closePath();
      d.fillStyle=bg;
      d.fill();
      d.clip();
      // Subtle warm interior hearth bounce inside the lower glass bulb.
      const bounceL=d.createRadialGradient(320,235,10,320,235,240);
      bounceL.addColorStop(0,'rgba(255,176,94,0.22)');bounceL.addColorStop(1,'rgba(255,176,94,0)');
      d.fillStyle=bounceL;d.fillRect(60,90,520,210);
      const bounceR=d.createRadialGradient(960,235,10,960,235,240);
      bounceR.addColorStop(0,'rgba(168,216,255,0.18)');bounceR.addColorStop(1,'rgba(168,216,255,0)');
      d.fillStyle=bounceR;d.fillRect(700,90,520,210);

      // Snow mound projected from the actual 3D lower snowdrift height.
      const mapY=y=>44+(H.upperDeckY-y)*9.25;
      const closeReplay=document.body.classList.contains('neck-view');
      const lift=closeReplay?18:0;
      const peakY=Math.max(154,Math.min(222,mapY(mound.position.y+mound.scale.y*peak)-12))-lift;
      d.beginPath();
      d.moveTo(56,300);
      for(let px=-580;px<=580;px+=6){
        const wx=px/34;
        const surfY=mound.position.y+mound.scale.y*surface(wx,0);
        const sy=Math.max(peakY,Math.min(296,mapY(surfY)-12-lift+1.6*Math.sin(px*.11)));
        d.lineTo(640+px,sy);
      }
      d.lineTo(1224,300);
      d.closePath();
      d.fillStyle=snowGrad;
      d.fill();
      // Crisp lit snow crest & subtle shadow side for 3D conical volume.
      const shadeG=d.createLinearGradient(640,peakY,1120,290);
      shadeG.addColorStop(0,'rgba(255,255,255,0.28)');
      shadeG.addColorStop(0.5,'rgba(128,162,196,0.10)');
      shadeG.addColorStop(1,'rgba(44,68,98,0.34)');
      d.fillStyle=shadeG;
      d.fill();
      d.strokeStyle='rgba(255,255,255,0.72)';d.lineWidth=2.2;
      d.beginPath();
      for(let px=-520;px<=520;px+=8){
        const wx=px/34;
        const sy=Math.max(peakY,Math.min(296,mapY(mound.position.y+mound.scale.y*surface(wx,0))-12-lift));
        if(px===-520)d.moveTo(640+px,sy);else d.lineTo(640+px,sy);
      }
      d.stroke();

      // Render actually sunk & sinking stones from physics.world.stones on the lower mound.
      if(Array.isArray(stones)){
        const sunkList=stones.filter(st=>st.state==='sunk'||(st.state==='sinking'&&st.sinkAnimProgress>.28));
        sunkList.forEach((st,idx)=>{
          if(st.state==='sinking'){
            const p=st.sinkAnimProgress;
            const sy=60+p*(peakY-26);
            const sx=640+(st.sinkLandX||0)*14*Math.max(0,p-.45);
            drawLowerStone(d,sx,sy,st.team,p*1.4,0.92);
          }else{
            const rawX=st.sinkLandX??((idx%2===0?-1:1)*(3.2+idx*1.8));
            const clampedX=Math.max(-12.2,Math.min(12.2,rawX*1.38+(Math.abs(rawX)<2.4?(idx%2===0?-4.0:4.0):0)));
            const sx=640+clampedX*28;
            const baseY=Math.max(peakY+10,Math.min(274,mapY(mound.position.y+mound.scale.y*surface(clampedX*.74,st.sinkLandZ||0))-10));
            const slopeTilt=clampedX>0?.24:-.24;
            drawLowerStone(d,sx,baseY,st.team,slopeTilt,1.20);
          }
        });
      }

      // Thick, granular snow cascade pouring cleanly through the waist (legible as falling snow at 768px width).
      if(stream.visible){
        d.save();
        if(closeReplay){
          d.translate(640,0);d.scale(1.39,1);d.translate(-640,0);
        }
        const outerMist=d.createLinearGradient(640,42,640,peakY+30);
        outerMist.addColorStop(0,'rgba(224,242,255,0.48)');
        outerMist.addColorStop(0.55,'rgba(244,250,255,0.62)');
        outerMist.addColorStop(1,'rgba(230,244,255,0.14)');
        d.fillStyle=outerMist;
        d.beginPath();
        d.moveTo(604,42);d.lineTo(676,42);
        d.quadraticCurveTo(664,116,690,peakY+22);
        d.lineTo(590,peakY+22);
        d.quadraticCurveTo(616,116,604,42);
        d.closePath();
        d.fill();

        const streamCore=d.createLinearGradient(640,42,640,peakY+24);
        streamCore.addColorStop(0,'rgba(248,252,255,0.88)');
        streamCore.addColorStop(0.55,'rgba(255,255,255,0.96)');
        streamCore.addColorStop(1,'rgba(242,250,255,0.28)');
        d.fillStyle=streamCore;
        d.beginPath();
        d.moveTo(617,42);d.lineTo(663,42);
        d.quadraticCurveTo(654,112,670,peakY+18);
        d.lineTo(610,peakY+18);
        d.quadraticCurveTo(626,112,617,42);
        d.closePath();
        d.fill();

        // Dense granular falling snow flakes projected from the real 3D stream particles.
        const pos=stream.geometry.attributes.position.array;
        const drawCount=Math.min(stream.geometry.drawRange.count,pos.length/3);
        d.fillStyle='#ffffff';
        for(let i=0;i<drawCount*3;i+=3){
          const spread=1.0+Math.max(0,(mapY(pos[i+1])-88)/110)*0.75;
          const px=640+pos[i]*44*spread;
          const py=Math.max(44,Math.min(peakY+28,mapY(pos[i+1])+4));
          const sz=2.1+(i%7)*0.55;
          d.globalAlpha=.46+(i%5)*.13;
          d.beginPath();
          d.arc(px,py,sz*0.56,0,TAU);
          d.fill();
        }
        d.globalAlpha=1;
        // Soft powder splash cloud where the falling snow impacts the lower cone.
        const splash=d.createRadialGradient(640,peakY+4,4,640,peakY+8,76);
        splash.addColorStop(0,'rgba(255,255,255,0.86)');
        splash.addColorStop(0.45,'rgba(235,246,255,0.38)');
        splash.addColorStop(1,'rgba(235,246,255,0)');
        d.fillStyle=splash;
        d.fillRect(560,peakY-42,160,104);
        d.restore();
      }
      d.restore();
    };
  }

  function place(parent,name,geo,mat,x=0,y=0,z=0){
    const mesh=new T.Mesh(geo,mat);
    mesh.name=name;mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }

  function softSprite(){
    return paint(128,128,ctx=>{
      const g=ctx.createRadialGradient(64,64,0,64,64,63);
      g.addColorStop(0,'rgba(255,255,255,1)');
      g.addColorStop(.32,'rgba(255,250,242,.72)');
      g.addColorStop(.72,'rgba(235,244,255,.18)');
      g.addColorStop(1,'rgba(235,244,255,0)');
      ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    });
  }

  function warmGlowSprite(){
    return paint(128,128,ctx=>{
      const g=ctx.createRadialGradient(64,64,0,64,64,63);
      g.addColorStop(0,'rgba(255,252,232,1)');
      g.addColorStop(.26,'rgba(255,204,116,.66)');
      g.addColorStop(.62,'rgba(255,142,48,.18)');
      g.addColorStop(1,'rgba(255,120,30,0)');
      ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    });
  }

  /* Fine, seeded crystals break up the broad snow surfaces. */
  function crystalSnowTex(){
    const tex=paint(512,512,(ctx,r,w,h)=>{
      ctx.fillStyle='#dfe9f5';ctx.fillRect(0,0,w,h);
      for(let i=0;i<24000;i++){
        const x=r()*w,y=r()*h,s=.7+r()*2.4;
        const k=r();
        ctx.fillStyle=k<.45?'rgba(255,255,255,.55)':k<.82?'rgba(148,173,204,.22)':'rgba(255,252,240,.82)';
        ctx.fillRect(x,y,s,s);
      }
    });
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.repeat.set(3,3);
    return tex;
  }

  // Two turnings on each side share the same profile. The back pair sits
  // close to the front pair so there are no posts behind the falling snow.
  function castMetal(light=false){
    return new T.ShaderMaterial({
      uniforms:{gold:{value:light?1:.0}},
      vertexShader:`
        varying vec3 N, V, local;
        void main(){
          vec4 p=vec4(position,1.);
          vec3 n=normal;
          #ifdef USE_INSTANCING
          p=instanceMatrix*p;
          n=mat3(instanceMatrix)*n;
          #endif
          local=p.xyz;
          N=normalize(mat3(modelMatrix)*n);
          vec4 w=modelMatrix*p;
          V=cameraPosition-w.xyz;
          gl_Position=projectionMatrix*viewMatrix*w;
        }`,
      fragmentShader:`
        varying vec3 N,V,local;
        uniform float gold;
        float hash(vec3 p){
          p=fract(p*.1031);
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z);
        }
        float noise(vec3 p){
          vec3 a=floor(p),u=fract(p);u=u*u*(3.-2.*u);
          vec3 d=vec3(1,0,0);
          return mix(mix(mix(hash(a),hash(a+d),u.x),mix(hash(a+d.yxy),hash(a+d+d.yxy),u.x),u.y),
            mix(mix(hash(a+d.yyx),hash(a+d+d.yyx),u.x),mix(hash(a+d.yxy+d.yyx),hash(a+1.),u.x),u.y),u.z);
        }
        void main(){
          vec3 n=normalize(N),v=normalize(V);
          float g=noise(local*5.8),p=noise(local*1.29);
          float grit=.67*noise(local*4.8)+.33*hash(floor(local*11.));
          float wear=smoothstep(.47,.87,g*.62+grit*.24+p*.27);
          n=normalize(n+vec3(.063*(g-.5),.072*(grit-.5),.021*(p-.5)));
          vec3 r=reflect(-v,n);
          float burnish=abs(n.y);
          float edge=pow(1.-max(0.,dot(n,v)),2.);
          float side=pow(abs(n.x),4.);
          float soft=.61+.29*p+.29*n.y+.16*n.x;
          float strip=pow(max(0.,dot(r,normalize(vec3(-.84,.31,-.28)))),14.)
            +.87*pow(max(0.,dot(r,normalize(vec3(.94,.12,-.35)))),17.);
          float key=pow(max(0.,dot(r,normalize(vec3(.67,.48,.41)))),6.);
          float band=smoothstep(.29,.59,burnish)*(1.-smoothstep(.65,.97,burnish));
          float lathe=.013*sin(local.y*26.+.38*g);
          vec3 base=mix(vec3(.129,.082,.062),vec3(.483,.299,.169),gold);
          vec3 c=base*(soft+lathe+.19*(grit-.5)) + vec3(.97,.622,.30)*
             ((.057+gold*.12)*side+.11*band+.068*edge+wear*(.08+.21*side)+.255*strip);
          c+=vec3(.35,.30,.253)*key+vec3(.145,.124,.102)*max(n.y,0.);
          c+=vec3(.97,.72,.45)*pow(grit,13.)*wear*.52;
          gl_FragColor=vec4(c,1.);
        }`
    });
  }

  function cabinet(root,snowMat){
    const metal=castMetal(),gilt=castMetal(true);
    const bottom=lathe([[0,-3.598],[R*1.084,-3.598],[R*1.12,-3.37],[R*1.12,-2.1],
      [R*1.108,-1.94],[R*1.057,-1.78],[R*1.025,-1.47],[R*.998,.24],[R*.988,.41],[0,.41]],80);
    const crown=lathe([[0,-.18],[R*.956,-.18],[R*.994,-.01],[R*1.011,.18],
      [R*1.011,1.27],[R*.996,1.45],[R*.961,1.56],[R*.92,1.68],[0,1.68]],80);
    place(root,'Cast bronze plinth',bottom,metal,0,floor);
    place(root,'Cast bronze crown',crown,metal,0,top);
    repeat(root,'Rubbed brass mouldings',new T.TorusGeometry(R,.096,4,80).rotateX(PI/2),gilt,
      [[floor-1.98,1.11],[floor+.29,1.001],[top+.157,1.012],[top+1.275,1.011],[top+1.598,.965]].map(([y,s])=>move(0,y,0,0,s)));
    const spots=[];
    for(const x of [-1,1])for(const z of [-1,1])spots.push(move(x*R*.908,0,z*R*.059));
    const shaft=lathe([[1.99,floor+.18],[1.98,floor+.79],[1.68,floor+2.51],[1.46,floor+2.83],
      [1.22,floor+3.23],[1.05,floor+4.91],[.984,neck-6],[1.03,neck-4.91],[1.12,neck-4.32],
      [1.12,neck-3.21],[.99,neck-2.96],[.955,top-8.63],[1.05,top-7.9],[1.21,top-7.51],
      [1.21,top-6.26],[.88,top-5.84],[.93,top-3.33],[1.24,top-2.8],[1.41,top-1.19],
      [1.82,top-.84],[1.85,top+.08]],24);
    repeat(root,'Turned bronze pillars',shaft,metal,spots);
    const trim=parts();
    for(const [r,y] of [[1.64,floor+2.89],[1.26,floor+3.65],[1.24,neck-4.66],[1.255,neck-3.42],
      [1.25,top-7.68],[1.284,top-6.91],[1.28,top-6.27],[1.232,top-3.03],[1.814,top-.85]]){
      trim.add(lathe([[r*.71,-.34],[r,-.173],[r+.023,.115],[r*.9,.25],[r*.7,.36]],16).translate(0,y,0),0xffffff);
    }
    repeat(root,'Turned collars',trim.build(),gilt,spots);
    repeat(root,'Finials',new T.SphereGeometry(.89,14,9),metal,spots.map(m=>m.clone().setPosition(m.elements[12],top+2.341,m.elements[14])));
    const rand=seeded(105);
    const facets=[];
    function blanket(name,base,inner,outer,thick){
      const pts=[],idx=[],n=94,rows=7;
      for(let i=0;i<=rows;i++)for(let j=0;j<n;j++){
        const u=i/rows,a=TAU*j/n;
        const r=(inner+(outer-inner)*u)*(1+.012*Math.sin(9*a)+.007*Math.cos(17*a)+.008*rand());
        const f=inner?Math.sin(u*PI):Math.sqrt(1-u*u);
        const h=f*thick*(.79+.127*Math.sin(5*a+2*u)+.188*Math.sin(9*a-6*u)+rand()*.219)+.26*rand()-.24;
        const x=r*Math.cos(a),z=r*Math.sin(a);
        pts.push(x,h,z);
        if(i){
          const k=i*n+j,b=i*n+(j+1)%n;
          idx.push(k-n,b,k,k-n,b-n,b);
        }
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(pts.filter((_,i)=>i%3!==1).map(x=>x/14),2));
      const shades=[];
      for(let i=0;i<pts.length;i+=3){
        const x=pts[i],z=pts[i+2];
        const k=.67+pts[i+1]*.149+.123*rand()+Math.sin(2.74*x+z)*.052
            -(inner?.39*Math.exp(-Math.abs(Math.hypot(x,z)-R*.795)):0);
        shades.push(k,k,k);
      }
      geo.setAttribute('color',new T.Float32BufferAttribute(shades,3));
      geo.setIndex(idx);geo.computeVertexNormals();
      place(root,name,geo,snowMat,0,base);
      for(let i=0;i<1800;i++){
        const k=Math.floor(rand()*(pts.length/3))*3;
        facets.push(pts[k]+rand()*.61-.3,base+pts[k+1]+rand()*.18,pts[k+2]+rand()*.63-.31);
      }
    }
    blanket('Crown snow cap',top+1.67,0,R*.968,2.13);
    blanket('Base snow skirt',floor+.48,R*.712,R*.986,1.04);
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(facets,3));
    const frost=new T.Points(geo,new T.PointsMaterial({map:softSprite(),color:0xf4f6ff,size:.59,opacity:.75,transparent:true,depthWrite:false}));
    root.add(frost);
  }

  function crystal(root,snowMat){
    // Cubic meridians meet with a vertical tangent at the waist and the
    // widest parts of each bell. The rink is fully inside the upper wall.
    const waist=H.neckRadius*.78,wide=H.bulbRadius*.898;
    const profile=[[wide*.924,floor+.08]];
    function arc(b,c,d,n){
      const a=profile.at(-1);
      for(let i=1;i<=n;i++){
        const t=i/n,u=1-t;
        profile.push([0,1].map(k=>a[k]*u*u*u+3*b[k]*u*u*t+3*c[k]*u*t*t+d[k]*t*t*t));
      }
    }
    arc([wide*.953,floor+1.2],[wide,floor+3.5],[wide,floor+6.2],6);
    arc([wide,neck-3.28],[waist,neck-2.72],[waist,neck],17);
    arc([waist,neck+1.67],[H.villageRadius-.06,-3.86],[wide,.57],15);
    arc([wide+.46,2.03],[wide+.53,3.01],[wide+.53,4.11],4);
    arc([wide+.27,9.22],[wide-1.83,13.68],[wide-5.86,top+.05],11);
    const geo=lathe(profile,64);
    const glass=createHourglassGlassMaterial(neck);
    glass.side=T.FrontSide;
    const shell=place(root,'Hand-blown glass',geo,glass);
    shell.renderOrder=9;
    const inner=glass.clone();inner.side=T.BackSide;
    inner.uniforms.uFrostAmount.value=.03;
    const back=place(root,'Inner glass rim',geo,inner);back.renderOrder=5;

    // A permanent bed of packed powder receives the snow from this end.
    // Geometry, stone landings and the particle collision all use this surface.
    const moundMaxR=wide*.934,moundPeak=12.06;
    const moundSurface=(x,z)=>{
      const u=Math.min(1,Math.hypot(x,z)/moundMaxR);
      const crest=Math.sqrt(u*u+.0016)-.04;
      const rough=(.23*Math.sin(x*.91+z*.56)*Math.cos(z*1.26)+.105*Math.sin(x*2.71-z*1.717)
        +.118*Math.cos(z*2.32+x*1.88))*Math.min(1,u*12);
      return Math.max(0,moundPeak*Math.pow(Math.max(0,1-crest*1.036),1.134)+rough*(1-u));
    };
    const moundGeo=new T.PlaneGeometry(2,2,44,44).rotateX(-PI/2);
    const mp=moundGeo.attributes.position;
    for(let i=0;i<mp.count;i++){
      const a=mp.getX(i),b=mp.getZ(i);
      const x=moundMaxR*a*Math.sqrt(1-.5*b*b),z=moundMaxR*b*Math.sqrt(1-.5*a*a);
      mp.setXYZ(i,x,moundSurface(x,z),z);
    }
    moundGeo.computeVertexNormals();
    const mound=place(root,'Lower snowdrift',moundGeo,new T.ShaderMaterial({
      vertexShader:`varying vec3 p,n;
        void main(){p=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 p,n;
        float grain(vec3 q){q=fract(q*.1031);q+=dot(q,q.zyx+33.33);return fract((q.x+q.y)*q.z);}
        void main(){
          vec3 N=normalize(n);
          float g=grain(floor(p*7.6)),f=grain(floor(p*3.67));
          float dust=pow(g,21.)*.174+pow(f,8.)*.079;
          float key=dot(N,normalize(vec3(-.62,.72,.32)));
          float v=.39+.26*key+.16*smoothstep(0.,12.,p.y)+.069*g+.046*(f-.5);
          vec3 c=mix(vec3(.69,.733,.876),vec3(1.,.95,.916),smoothstep(.2,1.,key))*v;
          c+=vec3(.18,.105,.054)*pow(abs(p.x)/16.,2.)+vec3(dust);
          gl_FragColor=vec4(c,1.);
        }`
    }),0,floor+.54,0);
    mound.userData.surface=moundSurface;
    const rand=seeded(812),spray=[];
    for(let i=0;i<4200;i++){
      const a=rand()*TAU,r=moundMaxR*Math.pow(rand(),.72),x=r*Math.cos(a),z=r*Math.sin(a);
      spray.push(x,moundSurface(x,z)+rand()*.18,z);
    }
    const grains=new T.BufferGeometry();
    grains.setAttribute('position',new T.Float32BufferAttribute(spray,3));
    mound.add(new T.Points(grains,new T.PointsMaterial({color:0xfaeff3,map:softSprite(),size:.394,opacity:.314,transparent:true,depthWrite:false})));

    // One continuous path from the central aperture through the waist.
    // Each grain starts inside the brass lip, accelerates, then settles at
    // its own local surface height. There are no emitters under the deck.
    const rim=S.holeVisualRadius, count=2100;
    const cloud=new T.BufferGeometry(), xyz=new Float32Array(count*3);
    const data=Array.from({length:count},()=>[rand(),rand()*TAU,rand(),rand()]);
    cloud.setAttribute('position',new T.BufferAttribute(xyz,3));
    const fallMat=new T.PointsMaterial({size:.96,map:softSprite(),transparent:true,depthWrite:false,
      color:0xffffff,opacity:.98});
    // Keep aperture-lip snowflakes legible at 768px width while thickening down the waist.
    fallMat.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <logdepthbuf_vertex>',
        'gl_PointSize*=mix(.92,2.05,smoothstep(-.06,7.2,-position.y));\n#include <logdepthbuf_vertex>');
    };
    const stream=new T.Points(cloud,fallMat);
    stream.name='Center hole snow cascade';stream.renderOrder=7;stream.frustumCulled=false;root.add(stream);
    let scale=1,rate=1,time=0,last,clockRate=1;
    function setSnowFlow(level,surge,flip){
      scale=.78+.34*level;
      rate=surge?clockRate:1;
      stream.visible=level>0 || flip;
      cloud.setDrawRange(0,Math.floor(count*(surge||flip?1:.72+.28*level)));
      mound.scale.y=.781+.219*(1-level);
    }
    function animate(t,flip){
      if(last==null)time=t;
      time+=Math.max(0,Math.min(.068,t-(last??t)))*rate*(flip?-1:1);
      last=t;
      if(!stream.visible)return;
      const yTop=H.upperDeckY,yPeak=mound.position.y+mound.scale.y*moundPeak;
      const pinch=(yTop-neck)/(yTop-yPeak);
      for(let i=0;i<count;i++){
        const [p,a,b,d]=data[i],u=(p+time*(.58+d*.20))%1;
        const phase=u<0?1+u:u;
        const entry=.165;
        const travel=Math.max(0,(phase-entry)/(1-entry));
        const f=travel*.54+travel*travel*.46;
        // As grains approach the neck they converge into a readable white column, then fan onto the lower mound.
        const below=Math.max(0,(f-pinch)/(1-pinch));
        const width=rim*(.76+.36*Math.max(0,1-f/pinch)+below*below*(b>.80?2.45:.68));
        const r=width*scale*Math.pow(b,1.12);
        if(phase<entry){
          const v=phase/entry;
          const feed=rim*(1.62+d*.36)*(1-v)+r*v;
          const angle=a-.58*(1-v);
          xyz[i*3]=feed*Math.cos(angle);
          xyz[i*3+1]=yTop+.072*(1-v)+.075*Math.sin(PI*v)-.18*v*v;
          xyz[i*3+2]=feed*Math.sin(angle);
          continue;
        }
        const x=r*Math.cos(a+f),z=r*Math.sin(a+f);
        const landing=mound.position.y+mound.scale.y*moundSurface(x,z);
        xyz[i*3]=x;xyz[i*3+1]=yTop+(landing-yTop)*f;xyz[i*3+2]=z;
      }
      cloud.attributes.position.needsUpdate=true;
    }
    setSnowFlow(1,false,false);animate(0,false);
    return {showCutaway:makeCutaway(stream,mound,moundPeak,moundSurface),glassMesh:shell,glassBack:back,glassMat:glass,neckStream:stream,neckStreamMat:fallMat,lowerSnowMound:mound,setSnowFlow,animate,setClockRate(n){clockRate=n;}};
  }

  function buildHourglass(scene){
    const root=new T.Group();
    root.name='Snowglass | wrought bronze and blown crystal';
    const frame=new T.Group();
    frame.name='Frame';
    root.add(frame);

    const snowTex=crystalSnowTex();
    const snowMat=new T.MeshPhongMaterial({
      vertexColors:true,color:0xf0f6fd,map:snowTex,shininess:14,specular:0x7e9ec2
    });

    cabinet(frame, snowMat);

    // Ornate double-tier front escutcheon raised cleanly on the stepped bronze plinth so both plaques sit comfortably in frame.
    const plaqueGroup=new T.Group();
    plaqueGroup.name='Front Plaque Assembly';
    plaqueGroup.position.set(0, H.plaqueY, R*1.098);
    plaqueGroup.rotation.x=-.22;
    plaqueGroup.scale.set(1.35,1.38,1);
    frame.add(plaqueGroup);

    const setting=parts();
    // Clip each brass corner and its insert to the same octagonal outline.
    function plateFace(w,h,cut,depth=0){
      const path=new T.Shape(),x=w/2,y=h/2;
      path.moveTo(-x+cut,-y);path.lineTo(x-cut,-y);path.lineTo(x,-y+cut);
      path.lineTo(x,y-cut);path.lineTo(x-cut,y);path.lineTo(-x+cut,y);
      path.lineTo(-x,y-cut);path.lineTo(-x,-y+cut);path.closePath();
      if(depth)return new T.ExtrudeGeometry(path,{depth,bevelEnabled:true,bevelSegments:2,bevelSize:.068,bevelThickness:.067});
      const geo=new T.ShapeGeometry(path),pos=geo.attributes.position,uv=geo.attributes.uv;
      for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/w+.5,pos.getY(i)/h+.5);
      return geo;
    }
    for(const [w,h,y,cut] of [[16,4.24,0,.671],[11.2,1.28,-3.02,.39]]){
      setting.add(plateFace(w+.55,h+.49,cut+.159,.826).translate(0,y,-.88),0x301b12);
      setting.add(plateFace(w+.228,h+.183,cut+.066,.216).translate(0,y,-.05),0xc48b46);
    }
    place(plaqueGroup,'Bronze score surround',setting.build(),
      new T.MeshPhongMaterial({vertexColors:true,shininess:46,specular:0xcc956a}));
    const refs=crystal(root, snowMat);

    const plaqueRig=createPlaqueCanvasRig(config);
    const subPlaqueRig=createSubPlaqueRig();
    const plaqueMat=new T.MeshBasicMaterial({map:plaqueRig.texture,toneMapped:false});
    const subMat=new T.MeshBasicMaterial({map:subPlaqueRig.texture,toneMapped:false});

    const front=place(plaqueGroup,'Score • cabinet',plateFace(16,4.24,.671),plaqueMat,0,0,.26);
    const subFront=place(plaqueGroup,'Subplaque • cabinet',plateFace(11.2,1.28,.39),subMat,0,-3.02,.26);

    // Inside-the-globe rink scoreboard mounted behind the north end of the frozen lake.
    const signMat=plaqueMat.clone();
    signMat.color.setRGB(.54,.49,.41);
    const inner=place(root,'Score • lake',new T.PlaneGeometry(8.6,2.24),signMat,0,1.84,-H.villageRadius*.865);
    const posts=parts();
    for(const x of [-3.68,3.68])posts.beam(x,.88,inner.position.z-.16,.28,1.84,.34,0x493221);
    posts.beam(0,1.84,inner.position.z-.153,9.0,2.52,.28,0x5a3e28);
    const supports=place(root,'Score • supports',posts.build(),new T.MeshLambertMaterial({vertexColors:true}));
    const supportGeo=supports.geometry.attributes.position, rest=supportGeo.array.slice();
    function setVenue(lv){
      refs.setClockRate(lv.physics.chimeDrainMult);
      const rise=lv.props.hasTrain?2.06:0;
      inner.position.y=1.84+rise;
      for(let i=0;i<supportGeo.count;i++){
        const y=rest[3*i+1];
        supportGeo.setY(i,y+(y>0?rise:0));
      }
      supportGeo.needsUpdate=true;
      supports.geometry.computeBoundingSphere();
    }

    // Soft turning-hand silhouette overlay during hourglass flips.
    const shadow=paint(256,256,ctx=>{
      ctx.filter='blur(12px)';ctx.fillStyle='#080409';
      ctx.beginPath();ctx.ellipse(189,113,63,76,-.53,0,PI*2);ctx.fill();
      ctx.lineWidth=25;ctx.lineCap='round';ctx.strokeStyle='#080409';
      for(let i=0;i<4;i++){
        ctx.beginPath();ctx.moveTo(206,70+i*28);ctx.quadraticCurveTo(86,57+i*21,48+Math.abs(i-1)*15,36+i*33);ctx.stroke();
      }
      ctx.beginPath();ctx.moveTo(163,128);ctx.lineTo(128,201);ctx.stroke();
    });
    const handShadowMat=new T.MeshBasicMaterial({map:shadow,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide});
    const handShadow=place(root,'Turning hand',new T.PlaneGeometry(42,42),handShadowMat,11,neck,R*1.14);
    handShadow.renderOrder=12;

    root.userData={
      ...refs,
      plaqueRig,
      subPlaqueRig,
      handShadow,
      handShadowMat,
      setVenue,
      view(inside,flip){
        frame.visible=front.visible=subFront.visible=refs.glassMesh.visible=!inside;
        refs.glassBack.visible=!inside;
        handShadow.visible=flip;
      }
    };
    return root;
  }
  art.buildHourglass=buildHourglass;

  /* Soft distant fireplace flames for the blurred macro hearth background. */
  function firelight(root,x,y,z){
    const flame=new T.ShaderMaterial({
      uniforms:{time:{value:1.5}},transparent:true,side:T.DoubleSide,depthWrite:false,
      vertexShader:`
        varying vec2 st;
        void main(){ st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader:`
        uniform float time;
        varying vec2 st;
        float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}
        float noise(vec2 p){
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        void main(){
          float y=st.y;
          float x=st.x+sin(time*2.2-9.*y)*(.018+.05*y);
          vec2 p=vec2(x*9.,y*4.-time*2.8);
          float f=.7*noise(p)+.21*noise(2.1*p)+.09*noise(5.*p);
          float heat=1.22-1.46*y+.80*(f-.5)-pow(abs(x-.5)*2.,2.8);
          float a=smoothstep(.16,.46,heat)*smoothstep(.0,.08,y)*smoothstep(0.,.18,min(st.x,1.-st.x));
          vec3 col=mix(vec3(.88,.14,.02),vec3(1.,.54,.10),smoothstep(.32,.76,heat));
          gl_FragColor=vec4(mix(col,vec3(1.,.90,.55),smoothstep(.78,1.15,heat)),a*.88);
        }`
    });
    place(root,'Fire • tongues',new T.PlaneGeometry(21,15),flame,x,y+8,z);
    const glow=new T.Sprite(new T.SpriteMaterial({
      map:warmGlowSprite(),color:0xff6d1c,opacity:.48,blending:T.AdditiveBlending,depthWrite:false,fog:false
    }));
    glow.scale.set(52,42,1);glow.position.set(x,y+6,z+2);root.add(glow);
    return t=>{flame.uniforms.time.value=t;glow.material.opacity=.46+.06*Math.sin(t*7.8);};
  }

  /* Vintage wrought-iron table lantern on the right side (matching the warm macro reference foreground). */
  function buildTableLantern(root, x, y, z){
    const iron=parts(), glow=parts();
    const metal=0x33251a, brass=0x9e743c;
    // Footed octagonal lantern base & roof cap.
    iron.round(0,.55,0,5.2,1.1,metal,0,0,8,4.6);
    iron.round(0,11.6,0,4.9,1.2,metal,0,0,8,3.6);
    iron.round(0,13.1,0,3.6,1.8,metal,0,0,8,1.4);
    iron.round(0,14.5,0,1.2,1.1,brass,0,0,8,.7);
    iron.add(new T.TorusGeometry(1.45,.26,8,20).translate(0,16.1,0),brass);
    // Corner posts and diamond lattice bars.
    for(let i=0;i<4;i++){
      const a=PI*.25+i*PI*.5;
      const cx=Math.cos(a)*4.2, cz=Math.sin(a)*4.2;
      iron.round(cx,6.2,cz,.38,10.8,metal,0,0,6);
      const sideA=i*PI*.5;
      for(const sign of [-1,1]) {
        iron.add(new T.BoxGeometry(.155,11.37,.18).rotateZ(sign*.548)
          .translate(0,6.06,3.153).rotateY(sideA),metal);
      }
      glow.add(new T.BoxGeometry(5.75,10.12,.11).translate(0,6.08,2.97).rotateY(sideA),0xffb253);
    }
    const g=new T.Group();
    const vellum=paint(160,256,(c,r)=>{
      const k=c.createRadialGradient(80,139,6,80,139,155);
      k.addColorStop(0,'#fffdda');k.addColorStop(.27,'#ffe495');k.addColorStop(.80,'#be742e');k.addColorStop(1,'#57341c');
      c.fillStyle=k;c.fillRect(0,0,160,256);
      for(let i=0;i<3800;i++){c.fillStyle='rgba(255,240,200,.13)';c.fillRect(r()*160,r()*256,1,2);}
    });
    const paneMat=new T.MeshBasicMaterial({map:vellum,toneMapped:false});
    for(let i=0;i<4;i++){
      const pane=new T.PlaneGeometry(5.91,10.1).translate(0,6.08,3.057).rotateY(PI*i/2);
      place(g,'Lantern • frosted panel',pane,paneMat);
    }
    g.name='Vintage wrought-iron lantern';
    g.position.set(x,y,z);
    g.rotation.y=.19;
    g.scale.setScalar(1.485);
    place(g,'Lantern • ironwork',iron.build(),new T.MeshPhongMaterial({
      vertexColors:true,shininess:38,specular:0x8a6d45
    }));
    place(g,'Lantern • amber glass',glow.build(),new T.MeshBasicMaterial({
      vertexColors:true,color:new T.Color(1.45,1.08,.74),transparent:true,opacity:.88
    }));
    // Soft glowing candle flame & halo inside the lantern.
    const halo=new T.Sprite(new T.SpriteMaterial({
      map:warmGlowSprite(),color:0xffaa38,opacity:.92,blending:T.AdditiveBlending,depthWrite:false,fog:false
    }));
    halo.scale.set(22,24,1);halo.position.set(0,6.2,4.1);g.add(halo);
    const lampLight=new T.PointLight(0xff9c38,2.2,62,1.65);
    lampLight.position.set(x-3,y+7.5,z+4);
    root.add(g,lampLight);
    return t=>{
      const flicker=.88+.10*Math.sin(t*11.2)+.05*Math.cos(t*17.5);
      halo.material.opacity=flicker*.42;
      lampLight.intensity=2.15*flicker;
    };
  }

  /* Macro foreground snow-dusted pine sprig and sculpted pinecone on the front-left tabletop. */
  function buildForegroundSprig(root, x, y, z){
    const g=new T.Group();
    g.name='Macro pine sprig and pinecone';g.scale.setScalar(1.41);g.rotation.y=PI;
    g.position.set(x,y,z);
    const body=parts();
    // Layered pinecone scales.
    for(let row=0;row<6;row++){
      const u=row/5;
      const rad=1.85*Math.sin((.18+u*.78)*PI);
      const count=7+(row%2);
      for(let i=0;i<count;i++){
        const a=(i/count)*TAU+row*.42;
        const scale=new T.ConeGeometry(.55,1.35,5).rotateZ(.95-u*.35).rotateY(a)
          .translate(Math.cos(a)*rad*.55, .9+row*.72, Math.sin(a)*rad*.55);
        body.add(scale,row%2?0x4d3221:0x3c2517);
      }
    }
    // Evergreen needle twigs fanned beside the pinecone with tiny frost dots.
    for(let b=0;b<4;b++){
      const ba=-.5+b*.38;
      for(let k=0;k<16;k++){
        const dist=1.8+k*.68;
        const s=k%2?1:-1;
        body.beam(
          Math.cos(ba)*dist - Math.sin(ba)*s*.55,
          .45+Math.sin(k*.6)*.22,
          Math.sin(ba)*dist + Math.cos(ba)*s*.55,
          1.4,.14,.22, k%3===0?0x274c3b:0x1a382b, 0, ba+s*.72, false
        );
        if(k%4===0){
          body.add(new T.SphereGeometry(.26,6,5).translate(
            Math.cos(ba)*dist, .64, Math.sin(ba)*dist
          ), 0xe6f0fa);
        }
      }
    }
    place(g,'Foreground pinecone & bough',body.build(),new T.MeshLambertMaterial({vertexColors:true}));
    root.add(g);
  }

  /* Dark oak winter study table, soft hearth, snow-dusted stacked books, vintage lantern and night window. */
  function buildCabinInterior(scene){
    const root=new T.Group();
    root.name='Hearth | macro winter study';
    const room=parts(), gold=parts(), masonry=parts(), snowDust=parts(), rand=seeded(6438);
    const y=floor-3.6;

    // Deep tabletop contact shadow directly under the bronze plinth.
    const aoTex=paint(192,192,c=>{
      const g=c.createRadialGradient(96,96,38,96,96,96);
      g.addColorStop(0,'rgba(4,2,1,0.96)');g.addColorStop(.55,'rgba(6,3,2,0.72)');g.addColorStop(1,'rgba(6,3,2,0)');
      c.fillStyle=g;c.fillRect(0,0,192,192);
    });
    place(root,'Table • contact shadow',new T.PlaneGeometry(R*3.1,R*3.1).rotateX(-PI/2),
      new T.MeshBasicMaterial({map:aoTex,transparent:true,depthWrite:false}),0,y+.02,0);

    const atlas=cedarAtlas();
    const darkWood=0x2c1b12, trimWood=0x3c2518, brass=0xa87a3c;
    const table=paint(1536,768,(c,r,w,h)=>{
      c.fillStyle='#37221b';c.fillRect(0,0,w,h);
      for(let j=0;j<19000;j++){
        const xx=r()*w,yy=r()*h;
        c.strokeStyle=r()>.44?'rgba(202,142,90,.16)':'rgba(18,9,7,.31)';
        c.beginPath();c.moveTo(xx,yy);c.quadraticCurveTo(xx+44,yy+6*r()-3,xx+r()*220,yy+2*r());c.stroke();
      }
      c.globalCompositeOperation='lighter';
      for(const side of [-1,1]){
        c.save();c.translate(w*(.5+side*.287),h*.61);c.scale(.68,1.7);
        const g=c.createRadialGradient(0,0,0,0,0,233);
        g.addColorStop(0,'#dd8937');g.addColorStop(.38,'#672d0f');g.addColorStop(1,'#08030000');
        c.fillStyle=g;c.fillRect(-250,-250,500,500);c.restore();
      }
      c.globalCompositeOperation='source-over';
      for(let i=0;i<18000;i++){
        c.fillStyle='rgba(29,14,6,'+(r()*.47)+')';c.fillRect(r()*w,r()*h,32*r(),1.6);
      }
    });
    place(root,'Waxed walnut',new T.PlaneGeometry(140,88).rotateX(-PI/2),
      new T.MeshBasicMaterial({map:table,toneMapped:false}),0,y+.009,0);
    const wall=-68, fx=-61, fz=-45;

    // Rich dark antique oak planks for the study tabletop & dim background wainscoting.
    for(let i=0;i<24;i++){
      room.beam(0,y+2.5+i*5.14,wall,260,5.08,2,i%2?0x221510:0x271812);
      room.beam(0,y-1.8,-62+i*6.2,240,3.6,6.14,i%3===0?0x3a2417:0x42291a);
    }
    for(let i=-4;i<=4;i++) room.beam(i*28,y+34,wall+2,3.4,108,4.4,0x1a100c);
    for(const h of [6,44,48]) room.beam(0,y+h,wall+3,230,2.2,3.8,darkWood);

    // Subdued distant stone hearth on the left (soft contrast so the hourglass stays hero).
    room.beam(fx,y+20,fz-8,40,56,13,0x1a110e);
    room.beam(fx,y+10,fz,24,21,2,0x090607);
    for(let j=0;j<9;j++){
      for(const s of [-1,1])for(let i=0;i<2;i++){
        const shade=[0x463226,0x523c2e,0x3a281f,0x32241e][Math.floor(rand()*4)];
        masonry.beam(fx+s*(13.4+i*4.4),y+1.65+j*3.2,fz+1,4.3,3.05,5.8+rand(),shade,0,0,false);
      }
      if(j>5)for(let i=-2;i<=2;i++)masonry.beam(fx+i*4.45,y+1.65+j*3.2,fz+1,4.35,3.05,6.1,0x493529,0,0,false);
    }
    room.beam(fx,y+1.25,fz+3.6,41,2.5,14,0x211510);
    room.beam(fx,y+28.8,fz+1,45,2.2,13,0x271811);
    room.beam(fx,y+30.3,fz+1,46,1.15,14,0x4a2f1f);
    for(let i=0;i<6;i++){
      room.round(fx+(i%3-1)*3.3,y+3.3+.62*Math.floor(i/2),fz+5+rand(),1,9.5,0x24130d,0,PI*.5+rand()*.4-.2,8);
    }
    const flame=firelight(root,fx,y+2,fz+3.12);
    const hearthLight=new T.PointLight(0xff7426,2.15,72,1.65);
    hearthLight.position.set(fx+4,y+10,fz+16);
    root.add(hearthLight);

    // Two flat-stacked leather antique books on the left tabletop dusted with snow (matching reference).
    const bookBaseX=-45, bookBaseZ=-6;
    // Bottom large leather tome.
    room.beam(bookBaseX,y+2.2,bookBaseZ,18.5,4.2,13.2,0x3a2318,0,.18);
    room.beam(bookBaseX+.4,y+2.2,bookBaseZ+.3,17.4,3.5,12.2,0xd8c6a3,0,.18,false);
    gold.beam(bookBaseX-8.8,y+2.2,bookBaseZ+1.6,.5,4.1,13.2,brass,0,.18,false);
    // Top slightly rotated tome.
    room.beam(bookBaseX-1.5,y+6.1,bookBaseZ-1.2,16.2,3.6,11.6,0x29382e,0,.34);
    room.beam(bookBaseX-1.1,y+6.1,bookBaseZ-.9,15.2,3.0,10.7,0xd9c9a8,0,.34,false);
    // Soft feathered powder-snow dusting across the top antique book cover (no jagged polygon edge).
    const bookDustTex=paint(256,256,(ctx,r)=>{
      const g=ctx.createRadialGradient(128,128,14,128,128,118);
      g.addColorStop(0,'rgba(235,244,252,0.88)');
      g.addColorStop(0.55,'rgba(220,234,248,0.52)');
      g.addColorStop(1,'rgba(210,226,244,0)');
      ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
      for(let i=0;i<1600;i++){
        const a=r()*TAU, d=Math.pow(r(),.65)*112;
        ctx.fillStyle='rgba(255,255,255,'+(.15+r()*.38)+')';
        ctx.fillRect(128+Math.cos(a)*d,128+Math.sin(a)*d,1.5+r()*2.5,1.5+r()*2.5);
      }
    });
    const bookSnow=place(root,'Book snow dusting',new T.PlaneGeometry(15.2,10.6).rotateX(-PI/2),
      new T.MeshBasicMaterial({map:bookDustTex,transparent:true,depthWrite:false}),
      bookBaseX-1.4,y+7.96,bookBaseZ-1.1);
    bookSnow.rotation.y=.34;

    // Distant dim wintry mullioned window on the upper right.
    const windowTex=paint(512,512,(ctx,r,w,h)=>{
      const g=ctx.createLinearGradient(0,0,0,h);
      g.addColorStop(0,'#070f1a');g.addColorStop(.78,'#213649');g.addColorStop(1,'#4c687d');
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      for(let i=0;i<42;i++){
        const x=r()*w,l=r()*260+80;
        ctx.strokeStyle=i<18?'#162838':'#0c1a27';
        for(let k=0;k<120;k++){
          const u=r(),a=h-l+l*u;
          ctx.lineWidth=1+r()*3.2;
          ctx.beginPath();ctx.moveTo(x,a);ctx.lineTo(x+l*(r()-.5)*u*.5,a+3+r()*(6+u*24));ctx.stroke();
        }
      }
    });
    place(root,'Wintry night window',new T.PlaneGeometry(54,42),
      new T.MeshBasicMaterial({map:windowTex,fog:false}),59,y+33,wall+4.5);
    for(let j=0;j<=3;j++) room.beam(33+j*17.5,y+33,wall+6,1.8,43,3.0,0x160f0c);
    for(const h of [7,21,35,49]) room.beam(59,y+h+5,wall+6,56,1.6,3.0,0x160f0c);
    room.beam(59,y+11,wall+7,60,1.6,6.8,trimWood);

    // Outdoor snow softly falling beyond the window panes.
    const winSnow=new T.BufferGeometry(), wCoords=[];
    for(let i=0;i<320;i++) wCoords.push(34+rand()*50,rand()*40,wall+5.1);
    winSnow.setAttribute('position',new T.Float32BufferAttribute(wCoords,3));
    const flakes=new T.Points(winSnow,new T.PointsMaterial({
      size:.42,map:softSprite(),transparent:true,depthWrite:false,color:0xd8e8f8,opacity:.72
    }));
    root.add(flakes);

    // Right foreground vintage glowing wrought-iron lantern + left macro pine sprig & pinecone.
    const animateLantern=buildTableLantern(root, 42.7, y+.02, -3.3);
    buildForegroundSprig(root, -35.8, y+.15, 11.6);

    place(root,'Room • oak joinery',room.build(),new T.MeshLambertMaterial({map:atlas,vertexColors:true})).receiveShadow=true;
    place(root,'Room • stone hearth',masonry.build(),new T.MeshLambertMaterial({map:atlas,vertexColors:true}));
    place(root,'Room • aged brass',gold.build(),new T.MeshPhongMaterial({vertexColors:true,shininess:40,specular:0x8a6b3e}));
    void snowDust;

    root.userData={
      hearthLight,
      animate(t){
        flame(t);
        animateLantern(t);
        const p=winSnow.attributes.position;
        for(let i=0;i<p.count;i++) p.setY(i,y+53-((wCoords[i*3+1]+t*(1.8+i%5*.42))%40));
        p.needsUpdate=true;
      }
    };
    root.userData.animate(0);
    return root;
  }
  art.buildCabinInterior=buildCabinInterior;
})(THREE,window.SnowHourglassAssets,window.SNOW_CONFIG);
