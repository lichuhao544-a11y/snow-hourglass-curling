/* Cabinetmaker's shell and hearth. Art follows the game's metre-scale contract.
   The room stays in world space. The globe turns around the game-owned pivot. */
(function(T, art, config){
  'use strict';
  const {parts,paint,repeat,move,seeded,color,cedarAtlas}=art.workshops;
  const H=config.HOURGLASS, S=config.SHEET, PI=Math.PI;
  const floor=H.lowerFloorY, top=H.upperDomeTopY, neck=H.neckY, R=H.baseRadius*1.155;
  const lathe=(pairs,n=64)=>new T.LatheGeometry(pairs.map(([r,y])=>new T.Vector2(r,y)),n);
  function place(parent,name,geo,mat,x=0,y=0,z=0){
    const mesh=new T.Mesh(geo,mat);
    mesh.name=name;mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function starMist(){
    return paint(128,128,ctx=>{
      const g=ctx.createRadialGradient(64,64,0,64,64,63);
      g.addColorStop(0,'white');g.addColorStop(.25,'rgba(255,244,220,.58)');
      g.addColorStop(1,'rgba(255,238,205,0)');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    });
  }

  function cabinet(root){
    const grain=cedarAtlas();
    const walnut=new T.MeshPhongMaterial({color:color(0x65361e),map:grain,shininess:28,specular:0x362721});
    const gilding=new T.MeshPhongMaterial({color:color(0xd49e54),specular:0xf9ba58,shininess:48});
    const bottom=lathe([[0,-3.6],[R*.93,-3.6],[R,-3.43],[R*1.02,-3.06],[R*1.02,-2.95],
      [R*.992,-2.78],[R*.992,-.95],[R*1.034,-.62],[R*1.034,-.37],[R,-.09],[0,-.09]]);
    const crown=lathe([[0,-.08],[R,-.08],[R*1.017,.19],[R*1.017,.49],[R*.98,.78],[R*.98,1.32],
      [R,1.44],[R,1.65],[R*.94,2.02],[R*.84,2.17],[0,2.2]]);
    for(const [g,h] of [[bottom,floor],[crown,top]]){
      const uv=g.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,.018+uv.getX(i)*.45,uv.getY(i));
      place(root,'Turned walnut',g,walnut,0,h);
    }
    const bands=new T.TorusGeometry(R,.113,4,64).rotateX(PI/2);
    repeat(root,'Brass moulding',bands,gilding,[[floor-2.86,1],[floor-.7,1.02],[floor-.25,1.024],[top+.17,1.018],[top+1.406,1]].map(([y,s])=>move(0,y,0,0,s)));
    const locations=[];
    for(let i=0;i<H.pillarCount;i++){
      const a=PI*.25+i*2*PI/H.pillarCount+(i%2===0?.284:-.284);
      locations.push(move(Math.sin(a)*(R-.97),0,Math.cos(a)*(R-.97),a));
    }
    const spindles=[], collars=parts();
    const profile=[[1.1,0],[1.24,.34],[1.24,.57],[.91,.82],[.94,1.21],[.62,1.55],[.67,2.13],[.97,2.47],[.72,2.82],[.51,3.3]];
    spindles.push(...profile.map(([r,y])=>[r,floor+y]));
    for(const [r,y] of [[.39,-4.3],[.54,-3.4],[.78,-2.72],[.68,-2.29],[.98,-1.68],[1.14,-.86],[.94,-.42],
      [.81,0],[.94,.42],[1.14,.86],[.98,1.68],[.68,2.29],[.78,2.72],[.55,3.4],[.385,7],[.39,13]]){
      spindles.push([r,neck+y]);
    }
    spindles.push(...profile.slice().reverse().map(([r,y])=>[r,top-y]));
    const baluster=lathe(spindles,16).scale(.875,1,.875);
    repeat(root,'Spindles',baluster,walnut,locations);
    for(const [radius,y] of [[1.18,floor+.71],[.965,floor+2.48],[.842,neck-2.68],[1.13,neck-.95],
      [1.13,neck+.95],[.842,neck+2.68],[.965,top-2.48],[1.18,top-.71]]){
      collars.add(new T.TorusGeometry(radius,.113,4,12).rotateX(PI/2).translate(0,y,0),0xce9652);
    }
    for(let j=0;j<8;j++){
      const a=j*PI/4;
      collars.add(new T.OctahedronGeometry(.29).scale(.66,2.36,.69).translate(0,neck,1.037).rotateY(a),0xe6b578);
    }
    for(const sign of [-1,1])for(let i=0;i<8;i++){
      const a=i*PI/4;
      const detail=new T.OctahedronGeometry(.25).scale(.57,2.44,.65)
        .translate(0,neck+sign*1.883,.876).rotateY(a);
      collars.add(detail,0xbd803a);
    }
    repeat(root,'Carved spindle collars',collars.build().scale(.875,1,.875),new T.MeshPhongMaterial({vertexColors:true,specular:0x886643}),locations);
    const lozenges=[];
    for(let j=0;j<96;j++){
      const a=j*PI/48;
      lozenges.push(move(Math.sin(a)*R*.985,top+1.071,Math.cos(a)*R*.985,a,.263,PI/4));
    }
    repeat(root,'Crown inlay',new T.BoxGeometry(1,1,.35),gilding,lozenges);
    // Guilloché loops and a compass rose inlaid into the wooden lid.
    const filigree=parts(),gilt=0xe5b269;
    for(const r of [.236,.685,.742,.818]){
      filigree.add(new T.TorusGeometry(R*r,.055,3,64).rotateX(PI/2).translate(0,top+2.221,0),gilt);
    }
    for(let i=0;i<32;i++){
      const a=PI*i/16;
      filigree.add(new T.OctahedronGeometry(1).scale(i%2?.25:.64,.089,i%2?3.44:5.64)
        .translate(0,top+2.213,R*.36).rotateY(a),i%2?0xab7637:gilt);
      filigree.add(new T.BoxGeometry(.135,.067,.905).translate(0,top+2.223,R*.782).rotateY(a),gilt);
    }
    for(let i=0;i<72;i++){
      const a=i*PI/36;
      filigree.add(new T.TorusGeometry(.608,.063,3,9).scale(1.54,.82,1)
        .translate(0,0,R*.996).rotateY(a).translate(0,floor-1.825,0),gilt);
      filigree.add(new T.OctahedronGeometry(.239).scale(.81,1.63,.66)
        .translate(0,floor-1.825,R*.996).rotateY(a),gilt);
    }
    place(root,'Engraved brass • solstice',filigree.build(),
      new T.MeshPhongMaterial({vertexColors:true,shininess:28,specular:0xe1bc72,emissive:0x2d1908}));
  }

  function crystal(root){
    const profile=[];
    for(let j=0;j<=48;j++){
      const t=(j-18)/(j<18?18:30),a=Math.abs(t);
      const y=neck+a*((t<0?floor:top)-neck);
      const max=H.bulbRadius*(t<0?.954:1);
      const slope=t<0?.768:.431;
      const u=Math.min(1,a/slope);
      const s=a<slope?Math.sin(u*PI/2)**1.94:Math.sqrt(1-(t<0?.219:.584)*((a-slope)/(1-slope))**2);
      profile.push([H.neckRadius+(max-H.neckRadius)*s,y]);
    }
    const geo=lathe(profile,56);
    const glass=createHourglassGlassMaterial();
    glass.side=T.FrontSide;
    const shell=place(root,'Hand-blown glass',geo,glass);
    shell.renderOrder=8;
    const inner=glass.clone();inner.side=T.BackSide;inner.uniforms.uFrostAmount.value=.037;
    place(root,'Inner rim',geo,inner).renderOrder=6;
    const rand=seeded(625);
    const flecks=new T.BufferGeometry(), coords=[];
    for(let j=0;j<900;j++){
      const angle=rand()*PI*2,r=Math.sqrt(rand())*S.holeVisualRadius*.75;
      coords.push(r*Math.cos(angle),rand()*floor,r*Math.sin(angle));
    }
    flecks.setAttribute('position',new T.Float32BufferAttribute(coords,3));
    const mat=new T.PointsMaterial({color:0xeaf8ff,size:.134,transparent:true,depthWrite:false,opacity:.8});
    const stream=new T.Points(flecks,mat);stream.name='Running powder';root.add(stream);
    const moundShape=[];
    for(let i=0;i<=16;i++){
      const u=1-i/16;
      moundShape.push([R*.743*u,5.8-9.72*Math.pow(u,.8)]);
    }
    const moundGeo=lathe(moundShape,48);
    const p=moundGeo.attributes.position;
    for(let j=0;j<p.count;j++)p.setY(j,p.getY(j)+.25*Math.sin(p.getX(j)*1.31)*Math.cos(p.getZ(j)*.8));
    moundGeo.computeVertexNormals();
    const mound=place(root,'Lower snowdrift',moundGeo,new T.MeshLambertMaterial({color:0xadc4de,map:createProceduralTexture('snow',76)}));
    mound.userData.surface=(x,z)=>5.8-9.72*Math.pow(Math.hypot(x,z)/(R*.743),.8)+.25*Math.sin(x*1.31)*Math.cos(z*.8);
    const plate=place(root,'Basin',new T.CylinderGeometry(R*.728,R*.739,.53,56),new T.MeshPhongMaterial({color:0x485967}),0,floor+.162);
    plate.receiveShadow=true;
    function animate(t,flipping){
      const phase=(flipping?-1:1)*t*7;
      for(let j=0;j<coords.length;j+=3)puff(j,phase);
      flecks.attributes.position.needsUpdate=true;
    }
    function puff(j,phase){
      const d=coords[j+1]-phase;
      flecks.attributes.position.setY(j/3,((d%floor)+floor)%floor);
    }
    return {glassMesh:shell,glassMat:glass,neckStream:stream,neckStreamMat:mat,lowerSnowMound:mound,animate};
  }

  function buildHourglass(scene){
    const root=new T.Group();root.name='Snowglass | walnut and brass';
    // Hide exterior ornament batches below the crown in playing views.
    const frame=new T.Group();frame.name='Frame';root.add(frame);
    cabinet(frame);
    const setting=parts();
    setting.beam(0,0,0,15.46,4.22,.38,0xb98843,0,0,false);
    setting.beam(0,0,-.63,15.88,4.39,1.24,0x392016);
    for(const x of [-7.59,7.59])for(const y of [-1.97,1.97])setting.round(x,y,.224,.114,.12,0xffdb94,PI/2);
    const escutcheon=place(frame,'Brass score surround',setting.build(),new T.MeshPhongMaterial({vertexColors:true,specular:0xe9be85}),
      0,H.plaqueY+.96,R*1.094-.255);
    escutcheon.rotation.x=-.49;
    const refs=crystal(root);
    const plaqueRig=createPlaqueCanvasRig(config);
    const plaque=new T.MeshBasicMaterial({map:plaqueRig.texture,toneMapped:false});
    const front=place(root,'Score • cabinet',new T.PlaneGeometry(14.96,3.74),plaque,0,H.plaqueY+1.09,R*1.094);
    front.rotation.x=-.49;
    const inner=place(root,'Score • lake',new T.PlaneGeometry(8.6,2.15),plaque,0,1.79,-H.villageRadius*.865);
    const posts=parts();
    for(const x of [-3.68,3.68])posts.beam(x,.85,inner.position.z-.16,.26,1.78,.32,0x59321f);
    posts.beam(0,1.79,inner.position.z-.153,8.88,2.39,.265,0x6c4124);
    const supports=place(root,'Score • supports',posts.build(),new T.MeshLambertMaterial({vertexColors:true}));
    // Move the board above the train's loading gauge and extend just the posts.
    const supportGeo=supports.geometry.attributes.position, rest=supportGeo.array.slice();
    function setVenue(lv){
      const rise=lv.props.hasTrain?2.06:0;
      inner.position.y=1.79+rise;
      for(let i=0;i<supportGeo.count;i++){
        const y=rest[3*i+1];
        supportGeo.setY(i,y+(y>0?rise:0));
      }
      supportGeo.needsUpdate=true;
      supports.geometry.computeBoundingSphere();
    }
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
    const handShadow=place(root,'Turning hand',new T.PlaneGeometry(42,42),handShadowMat,11,neck,R*1.12);
    handShadow.renderOrder=12;
    root.userData={...refs,plaqueRig,handShadow,handShadowMat,setVenue,view(inside,flip){
      frame.visible=front.visible=refs.glassMesh.visible=!inside;
      handShadow.visible=flip;
    }};
    return root;
  }
  art.buildHourglass=buildHourglass;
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
          float x=st.x+sin(time*2.2-9.*y)*(.017+.048*y);
          vec2 p=vec2(x*10.,y*4.-time*3.);
          float f=.7*noise(p)+.21*noise(2.1*p)+.09*noise(5.*p);
          float heat=1.24-1.46*y+.82*(f-.5)-pow(abs(x-.5)*2.,3.);
          float a=smoothstep(.15,.44,heat)*smoothstep(.0,.074,y)*smoothstep(0.,.155,min(st.x,1.-st.x));
          vec3 col=mix(vec3(.94,.108,.016),vec3(1.,.56,.086),smoothstep(.32,.76,heat));
          gl_FragColor=vec4(mix(col,vec3(1.,.934,.59),smoothstep(.78,1.15,heat)),a);
        }`
    });
    place(root,'Fire • tongues',new T.PlaneGeometry(22,15),flame,x,y+8,z);
    const glow=new T.Sprite(new T.SpriteMaterial({map:starMist(),color:0xff6619,opacity:.53,blending:T.AdditiveBlending,depthWrite:false,fog:false}));
    glow.scale.set(48,39,1);glow.position.set(x,y+6,z+2);root.add(glow);
    return t=>{flame.uniforms.time.value=t;glow.material.opacity=.52+.05*Math.sin(t*8.4);};
  }

  function buildCabinInterior(scene){
    const root=new T.Group();root.name='Hearth | winter study';
    const room=parts(), gold=parts(), masonry=parts(), rand=seeded(6438);
    const ambientOcclusion=paint(192,192,c=>{
      const g=c.createRadialGradient(96,96,45,96,96,96);
      g.addColorStop(0,'#0a0604ff');g.addColorStop(.547,'#0a0604c8');g.addColorStop(1,'#0a060400');
      c.fillStyle=g;c.fillRect(0,0,192,192);
    });
    place(root,'Table • contact shadow',new T.PlaneGeometry(R*2.75,R*2.75).rotateX(-PI/2),
      new T.MeshBasicMaterial({map:ambientOcclusion,transparent:true,depthWrite:false}),0,floor-3.582,0);
    const y=floor-3.6, wood=0x543323, dark=0x2b1a18, brass=0xb57731;
    const atlas=cedarAtlas();
    const wall=-65, fx=-44, fz=-42;
    for(let i=0;i<21;i++){
      room.beam(0,y+2.5+i*5.14,wall,240,5.07,2,i%2?0x4e3023:0x593326);
      room.beam(0,y-1.8,-58+i*6,202,3.58,5.965,i%3===0?0x64402a:0x704834);
    }
    for(let i=-4;i<=4;i++)room.beam(i*27,y+34,wall+2,3.3,106,4.4,dark);
    for(const h of [6,44,48])room.beam(0,y+h,wall+3,212,2.2,3.8,wood);
    room.beam(fx,y+20,fz-8,39,55,13,0x281815);
    room.beam(fx,y+10,fz,25,21,2,0x0f0a0b);
    for(let j=0;j<9;j++){
      for(let s of [-1,1])for(let i=0;i<2;i++){
        const shade=[0x80563e,0x96735a,0x654130,0x573f35][Math.floor(rand()*4)];
        masonry.beam(fx+s*(13.6+i*4.48),y+1.65+j*3.2,fz+1,4.36,3.08,6+rand(),shade,0,0,false);
      }
      if(j>5)for(let i=-2;i<=2;i++)masonry.beam(fx+i*4.5,y+1.65+j*3.2,fz+1,4.41,3.08,6.5,0x825e46,0,0,false);
    }
    for(let i=0;i<15;i++){
      const a=(i+.5)*PI/15;
      masonry.beam(fx+11.63*Math.cos(a),y+12+9.1*Math.sin(a),fz+3.5,4.61,2.24,3.18,
        i%2?0x946e4f:0x755039,a,0,false);
    }
    room.beam(fx,y+1.25,fz+3.6,41,2.5,14,0x301f1a);
    room.beam(fx,y+28.6,fz+1,45,2.18,13,0x3b2318);
    room.beam(fx,y+30.1,fz+1,46,1.15,14,0x855334);
    for(let i=0;i<7;i++){
      room.round(fx+(i%3-1)*3.4,y+3.32+.67*Math.floor(i/2),fz+5+rand(),1,10,0x321a13,0,PI*.5+rand()*.5-.25,8);
    }
    for(let j=0;j<9;j++)gold.beam(fx-9.2+j*2.3,y+4,fz+7.5,.25,4.8,.3,0x1c1716);
    gold.beam(fx,y+4,fz+7.5,20,.29,.33,0x28201d);
    const flame=firelight(root,fx,y+2,fz+3.12);
    const hearthLight=new T.PointLight(0xff772d,2.45,64,1.7);
    hearthLight.position.set(fx,y+9,fz+15);root.add(hearthLight);
    // Deep window jambs with moonlit spruce silhouettes behind the slowly falling snow.
    const windowTex=paint(768,512,(ctx,r,w,h)=>{
      const g=ctx.createLinearGradient(0,0,0,h);
      g.addColorStop(0,'#0a1726');g.addColorStop(.84,'#4b6d86');g.addColorStop(1,'#bed7df');
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      for(let i=0;i<52;i++){
        const x=r()*w,l=r()*345+95;
        ctx.strokeStyle=i<22?'#263f56':'#152a3d';
        for(let k=0;k<210;k++){
          const u=r(),a=h-l+l*u;
          ctx.lineWidth=1+r()*4;
          ctx.beginPath();ctx.moveTo(x,a);ctx.lineTo(x+l*(r()-.5)*u*.55,a+3+r()*(6+u*32));ctx.stroke();
        }
      }
    });
    place(root,'Wintry pines',new T.PlaneGeometry(53,38),new T.MeshBasicMaterial({map:windowTex,fog:false}),28,y+26,wall+4.5);
    for(let j=0;j<=4;j++)room.beam(1.5+j*13.25,y+26,wall+6,1.44,39,2.7,dark);
    for(const h of [7,19.7,32.35,45])room.beam(28,y+h,wall+6,54,1.24,2.7,dark);
    room.beam(28,y+6,wall+7,58,1.38,6.6,wood);
    const snow=new T.BufferGeometry(),coords=[];
    for(let i=0;i<462;i++)coords.push(2+rand()*52,rand()*37,wall+4.91);
    snow.setAttribute('position',new T.Float32BufferAttribute(coords,3));
    const flakes=new T.Points(snow,new T.PointsMaterial({size:.38,map:starMist(),transparent:true,depthWrite:false,color:0xe3f1ff}));
    root.add(flakes);
    for(let i=0;i<5;i++){
      const x=33+i*4.96, z=-24+i*.94, h=17+rand()*11;
      const leather=[0x244038,0x5c2720,0x37334b,0x734333,0x254044][i];
      room.beam(x,y+h/2,z,4.87,h,14,leather);
      room.round(x,y+h/2,z+6.93,2.412,h,leather,0,0,12);
      for(const height of [1.25,2,h-2,h-6.8]){
        gold.round(x,y+height,z+6.93,2.469,.245,brass,0,0,12);
      }
      gold.beam(x,y+h-4.38,z+9.342,1.51,1.51,.13,brass,PI/4);
    }
    const embers=parts();
    for(const [x,z,h] of [[-57,-41,6],[-53,-42,9],[-31,-42,7],[29,-15,8],[33,-12,5.3],[36,-12,4.1]]){
      const b=x<0?y+30.7:y;
      room.round(x,b+h*.5,z,1.18,h,0xf0dda0,0,0,16);
      gold.round(x,b+.31,z,1.55,.58,brass);
      embers.round(x,b+h+.96,z,.576,1.84,0xffcc62,0,0,10,.014);
      const candle=new T.Sprite(new T.SpriteMaterial({map:starMist(),transparent:true,color:0xff8920,opacity:.82,blending:T.AdditiveBlending,depthWrite:false}));
      candle.position.set(x,b+h+1,z+.45);candle.scale.setScalar(12);root.add(candle);
    }
    place(root,'Room • joinery',room.build(),new T.MeshLambertMaterial({map:atlas,vertexColors:true})).receiveShadow=true;
    place(root,'Room • sandstone',masonry.build(),new T.MeshLambertMaterial({map:atlas,vertexColors:true}));
    place(root,'Room • metalwork',gold.build(),new T.MeshPhongMaterial({vertexColors:true,specular:0x705124}));
    place(root,'Room • candle flames',embers.build(),new T.MeshBasicMaterial({vertexColors:true,color:new T.Color(3,2,1)}));
    root.userData={hearthLight,animate(t){
      flame(t);
      const p=snow.attributes.position;
      for(let i=0;i<p.count;i++)p.setY(i,y+44-((coords[i*3+1]+t*(2+i%5*.45))%37));
      p.needsUpdate=true;
    }};
    root.userData.animate(0);
    return root;
  }
  art.buildCabinInterior=buildCabinInterior;
})(THREE,window.SnowHourglassAssets,window.SNOW_CONFIG);
