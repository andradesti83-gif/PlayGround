(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = (s) => document.querySelector(s);
  const bikes = [
    { name: 'Vario', type: 'MATIC HARIAN', icon: '🛵', color: '#f16b38', speed: 1, handling: 3 },
    { name: 'Honda Beat', type: 'SI KECIL LINCah'.toUpperCase(), icon: '🛵', color: '#d8ef69', speed: 1, handling: 4 },
    { name: 'Ducati', type: 'RACE MODE', icon: '🏍️', color: '#e64038', speed: 4, handling: 2 },
    { name: 'Supa Bapak', type: 'LEGENDA KOMPLEK', icon: '🛵', color: '#65c9b2', speed: 2, handling: 5 }
  ];
  let selected = 0, running = false, gameOver = false, lane = 1, laneVisual = 1;
  let score = 0, passes = 0, elapsed = 0, spawnTimer = 0, roadScroll = 0, lastTime = 0;
  let traffic = [], particles = [], toastTimer = 0, sound = true, width = 0, height = 0, dpr = 1;
  const laneCount = 4;
  const bikeList = $('#bikeList');

  function buildPicker() {
    bikeList.innerHTML = '';
    bikes.forEach((bike, i) => {
      const button = document.createElement('button');
      button.className = 'bike-option' + (i === selected ? ' selected' : '');
      button.innerHTML = `<span class="bike-art" style="color:${bike.color}">${bike.icon}</span><span class="bike-meta"><strong>${bike.name}</strong><small>${bike.type}</small></span><span class="bike-stats"><span class="bike-stat">GAS<b>${'●'.repeat(bike.speed)}${'○'.repeat(5-bike.speed)}</b></span><span class="bike-stat">LINCah<b>${'●'.repeat(bike.handling)}${'○'.repeat(5-bike.handling)}</b></span></span>`;
      button.addEventListener('click', () => { selected = i; buildPicker(); });
      bikeList.appendChild(button);
    });
    $('.picker-count').innerHTML = `${String(selected + 1).padStart(2, '0')} <i>/ 04</i>`;
  }
  buildPicker();

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = rect.width; height = rect.height; dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize); resize();
  const horizon = () => height * .32;
  const centerRoad = (z = 0) => width * (.5 + Math.sin(elapsed * .17 + z * 1.1) * .014);
  const roadWidth = (z) => width * (.16 + .68 * Math.pow(z, .92));
  const laneX = (which, z) => centerRoad(z) - roadWidth(z) / 2 + roadWidth(z) * (which + .5) / laneCount;
  const projectY = (z) => horizon() + (height - horizon()) * Math.pow(z, 1.48);
  const projectScale = (z) => .18 + Math.pow(z, 1.15) * 1.16;

  function polygon(points, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath(); ctx.fill();
  }
  function drawBackground() {
    const h = horizon();
    const sky = ctx.createLinearGradient(0, 0, 0, h + 40);
    sky.addColorStop(0, '#9cb9ae'); sky.addColorStop(.52, '#c6c7ad'); sky.addColorStop(1, '#e3b889');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
    const sun = ctx.createRadialGradient(width*.77, h*.48, 1, width*.77, h*.48, Math.min(width,height)*.16);
    sun.addColorStop(0, '#ffe2ac88'); sun.addColorStop(1, '#ffe2ac00'); ctx.fillStyle = sun; ctx.fillRect(0,0,width,h*1.3);
    // Jakarta skyline silhouette
    const skyline = ['#738d7b','#829685','#667f70','#789080','#657c6e'];
    let x = -12, idx = 0;
    while (x < width + 15) {
      const bw = 24 + ((idx * 29) % 46), bh = 35 + ((idx * 41) % 88);
      ctx.fillStyle = skyline[idx % skyline.length]; ctx.globalAlpha = .52;
      ctx.fillRect(x, h - bh*.56, bw, bh*.56);
      ctx.fillStyle = '#d7d0ac'; ctx.globalAlpha = .27;
      for (let wx = x + 5; wx < x + bw - 3; wx += 10) for (let wy = h-bh*.49; wy < h-5; wy += 11) ctx.fillRect(wx,wy,3,4);
      ctx.globalAlpha = 1; x += bw - 2; idx++;
    }
    // Green verge beyond the edges of the highway.
    polygon([[0,h],[centerRoad(0)-roadWidth(0)/2,h],[centerRoad(1)-roadWidth(1)/2,height],[0,height]], '#71896b');
    polygon([[centerRoad(0)+roadWidth(0)/2,h],[width,h],[width,height],[centerRoad(1)+roadWidth(1)/2,height]], '#71896b');
    drawBuildings();
  }
  function drawBuildings() {
    // Deep-side buildings move slowly to suggest forward travel.
    for (let side of [-1,1]) {
      for (let i=0;i<5;i++) {
        let z = ((i*.23 + roadScroll*.07) % 1);
        const sc = .12 + z*.43, y = horizon() + z*height*.42;
        let x = centerRoad(z) + side*(roadWidth(z)*.67 + 30 + z*95);
        const bw = (25 + (i%3)*9)*sc*2.7, bh = (72 + (i%4)*19)*sc*2.3;
        if(x < -bw || x > width+bw) continue;
        ctx.fillStyle = ['#758879','#879281','#647c70','#a18f77'][i%4]; ctx.globalAlpha = .8;
        ctx.fillRect(x-bw/2,y-bh,bw,bh);
        ctx.fillStyle = '#ddcfa6'; ctx.globalAlpha=.48;
        for(let wy=y-bh+6*sc;wy<y-3;wy+=11*sc) for(let wx=x-bw/2+5*sc;wx<x+bw/2-2;wx+=10*sc) ctx.fillRect(wx,wy,3*sc,4*sc);
        ctx.globalAlpha=1;
      }
    }
  }
  function drawRoad() {
    const h = horizon();
    polygon([[centerRoad(0)-roadWidth(0)/2,h],[centerRoad(0)+roadWidth(0)/2,h],[centerRoad(1)+roadWidth(1)/2,height],[centerRoad(1)-roadWidth(1)/2,height]], '#424943');
    // Shoulder edge lines
    for (let side of [-1,1]) {
      const x1=centerRoad(.02)+side*roadWidth(.02)*.5, x2=centerRoad(1)+side*roadWidth(1)*.5;
      ctx.strokeStyle='#e7d8a8'; ctx.lineWidth=2; ctx.beginPath();ctx.moveTo(x1,h);ctx.lineTo(x2,height);ctx.stroke();
      // alternating roadside reflectors
      for(let j=0;j<9;j++){
        let z=((j/9+roadScroll*.3)%1); let y=projectY(z), x=centerRoad(z)+side*(roadWidth(z)*.56+4+z*2), s=2+z*3;
        ctx.fillStyle=j%2?'#d8c87e':'#d7e5d6';ctx.fillRect(x-s/2,y-s,s,s*1.4);
      }
    }
    // dashed lane dividers
    for(let i=1;i<laneCount;i++){
      for(let j=0;j<13;j++){
        const z=((j/13+roadScroll*.52)%1);
        const y=projectY(z), x=centerRoad(z)-roadWidth(z)/2+roadWidth(z)*i/laneCount;
        const dashH=2+z*21, dashW=1+z*2.4;
        ctx.fillStyle='#ded9bd';ctx.globalAlpha=.46+z*.4;ctx.fillRect(x-dashW/2,y-dashH/2,dashW,dashH);
      }
    }
    ctx.globalAlpha=1;
    // traffic arrows and painted road text texture
    for(let j=0;j<3;j++){
      const z=((j/3+roadScroll*.21)%1); if(z<.26)continue;
      ctx.save();ctx.globalAlpha=.15+z*.18;ctx.fillStyle='#ebe3ca';ctx.font=`${7+z*9}px DM Mono`;ctx.textAlign='center';ctx.fillText('JAKARTA',centerRoad(z),projectY(z));ctx.restore();
    }
  }
  function drawTree(x,y,s) {
    ctx.fillStyle='#544d3c';ctx.fillRect(x-2*s,y-15*s,4*s,17*s);
    ctx.fillStyle='#3f6650';ctx.beginPath();ctx.arc(x,y-20*s,10*s,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#54775a';ctx.beginPath();ctx.arc(x-5*s,y-24*s,7*s,0,Math.PI*2);ctx.fill();
  }
  function drawScenery() {
    for(let side of [-1,1]) for(let i=0;i<8;i++){
      let z=((i/8+roadScroll*.32)%1); if(z<.12)continue;
      let x=centerRoad(z)+side*(roadWidth(z)*.58+12+z*10), y=projectY(z), s=projectScale(z)*.54;
      drawTree(x,y,s);
    }
  }
  function drawCar(car) {
    const z=car.z, x=laneX(car.lane,z), y=projectY(z), s=projectScale(z), w=17*s, h=30*s;
    ctx.save();ctx.translate(x,y);ctx.rotate(car.tilt||0);
    // ground shadow
    ctx.fillStyle='#10161266';ctx.beginPath();ctx.ellipse(0,2*s,w*.8,h*.38,0,0,Math.PI*2);ctx.fill();
    // wheels
    ctx.fillStyle='#171c19';ctx.fillRect(-w*.57,-h*.23,w*.17,h*.32);ctx.fillRect(w*.4,-h*.23,w*.17,h*.32);
    ctx.fillRect(-w*.57,h*.26,w*.17,h*.28);ctx.fillRect(w*.4,h*.26,w*.17,h*.28);
    // body
    ctx.fillStyle=car.color;ctx.beginPath();ctx.moveTo(-w*.46,h*.36);ctx.lineTo(-w*.5,-h*.25);ctx.quadraticCurveTo(-w*.42,-h*.42,-w*.22,-h*.48);ctx.lineTo(w*.22,-h*.48);ctx.quadraticCurveTo(w*.42,-h*.42,w*.5,-h*.25);ctx.lineTo(w*.46,h*.36);ctx.quadraticCurveTo(0,h*.47,-w*.46,h*.36);ctx.fill();
    // windows
    ctx.fillStyle='#243b3b';ctx.beginPath();ctx.moveTo(-w*.35,-h*.22);ctx.lineTo(-w*.23,-h*.4);ctx.lineTo(w*.23,-h*.4);ctx.lineTo(w*.35,-h*.22);ctx.closePath();ctx.fill();
    ctx.fillStyle='#46605b';ctx.fillRect(-w*.32,-h*.15,w*.64,h*.13);
    ctx.fillStyle='#fff1bc';ctx.fillRect(-w*.38,h*.25,w*.19,h*.08);ctx.fillRect(w*.19,h*.25,w*.19,h*.08);
    ctx.fillStyle='#e64e39';ctx.fillRect(-w*.38,-h*.38,w*.16,h*.07);ctx.fillRect(w*.22,-h*.38,w*.16,h*.07);
    ctx.restore();
  }
  function drawBike() {
    const x=laneX(laneVisual,.87), y=height*.83, s=Math.min(width,height)/430, bike=bikes[selected];
    ctx.save();ctx.translate(x,y);ctx.rotate((lane-laneVisual)*-.1);
    ctx.fillStyle='#10171266';ctx.beginPath();ctx.ellipse(0,14*s,31*s,10*s,0,0,Math.PI*2);ctx.fill();
    // tires
    ctx.fillStyle='#151a18';ctx.strokeStyle='#9da69a';ctx.lineWidth=2*s;
    for(const wy of [-13,15]){ctx.beginPath();ctx.ellipse(0,wy*s,5*s,9*s,0,0,Math.PI*2);ctx.fill();ctx.stroke();}
    // frame, fork, handlebar
    ctx.strokeStyle='#b9c3b3';ctx.lineWidth=2.2*s;ctx.beginPath();ctx.moveTo(0,-14*s);ctx.lineTo(-9*s,5*s);ctx.lineTo(0,13*s);ctx.lineTo(8*s,-1*s);ctx.lineTo(0,-14*s);ctx.stroke();
    ctx.beginPath();ctx.moveTo(0,-14*s);ctx.lineTo(8*s,-21*s);ctx.moveTo(3*s,-22*s);ctx.lineTo(13*s,-22*s);ctx.stroke();
    // bodywork
    ctx.fillStyle=bike.color;ctx.beginPath();ctx.moveTo(-8*s,9*s);ctx.quadraticCurveTo(-13*s,-2*s,-5*s,-12*s);ctx.lineTo(5*s,-17*s);ctx.quadraticCurveTo(13*s,-10*s,7*s,1*s);ctx.lineTo(1*s,10*s);ctx.closePath();ctx.fill();
    // rider legs and torso
    ctx.strokeStyle='#202a26';ctx.lineWidth=4*s;ctx.beginPath();ctx.moveTo(-2*s,-3*s);ctx.lineTo(-8*s,5*s);ctx.lineTo(5*s,8*s);ctx.stroke();
    ctx.fillStyle='#202923';ctx.beginPath();ctx.ellipse(0,-14*s,7*s,11*s,-.22,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#f0bd83';ctx.beginPath();ctx.arc(0,-27*s,5.7*s,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=bike.color;ctx.beginPath();ctx.arc(0,-29*s,6.8*s,Math.PI,Math.PI*2);ctx.lineTo(6*s,-26*s);ctx.lineTo(-6*s,-26*s);ctx.fill();
    ctx.fillStyle='#fff3c9';ctx.beginPath();ctx.arc(0,-10*s,2*s,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  function draw() {
    ctx.clearRect(0,0,width,height); drawBackground(); drawRoad(); drawScenery();
    traffic.slice().sort((a,b)=>a.z-b.z).forEach(drawCar); drawBike();
    particles.forEach(p=>{ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,Math.PI*2);ctx.fill();});ctx.globalAlpha=1;
    // subtle lower speed lines
    if(running){ctx.strokeStyle='#ffffff12';for(let i=0;i<6;i++){let x=(i*width/6+Math.sin(elapsed*3+i)*8);ctx.beginPath();ctx.moveTo(x,height);ctx.lineTo(x+Math.sin(elapsed*2+i)*8,height-25-(i%3)*12);ctx.stroke();}}
  }
  function spawnCar() {
    let candidates=[0,1,2,3].filter(l=>!traffic.some(c=>c.lane===l && c.z<.22));
    if(!candidates.length)return;
    const chosen=candidates[Math.floor(Math.random()*candidates.length)];
    const colors=['#d8d1bb','#94a6aa','#c9503d','#d5aa55','#536d78','#e6e2d4','#589074'];
    traffic.push({lane:chosen,z:-.015,color:colors[Math.floor(Math.random()*colors.length)],speed:.22+Math.random()*.16,tilt:(Math.random()-.5)*.03,passed:false});
  }
  function showToast(text) {const t=$('#toast');t.innerHTML=text;t.classList.add('show');toastTimer=1.1;}
  function burst(x,y,color) {for(let i=0;i<18;i++)particles.push({x,y,vx:(Math.random()-.5)*180,vy:(Math.random()-.7)*180,life:.8,size:2+Math.random()*4,color});}
  function update(dt) {
    elapsed+=dt;roadScroll+=dt*(.25+(running?.8:0));laneVisual+=(lane-laneVisual)*Math.min(1,dt*9);
    if(!running)return;
    const bike=bikes[selected], baseSpeed=40+bike.speed*5+Math.min(elapsed*1.5,22);
    $('#speed').textContent=String(Math.round(baseSpeed+Math.sin(elapsed*4)*2));
    spawnTimer-=dt;
    if(spawnTimer<=0){spawnCar();spawnTimer=Math.max(.56,1.08-elapsed*.009)+(Math.random()*.36);}
    const trafficFactor=.36+baseSpeed/160;
    for(let i=traffic.length-1;i>=0;i--){
      const car=traffic[i];car.z+=dt*car.speed*trafficFactor;
      if(!car.passed && car.z>.78 && car.lane===lane){
        gameOverNow();break;
      }
      if(!car.passed && car.z>.92){
        car.passed=true;passes++;score+=100;$('#passes').textContent=String(passes).padStart(2,'0');$('#score').textContent=String(score).padStart(3,'0');
        const near=Math.abs(car.lane-lane)===1;
        if(near){score+=50;$('#score').textContent=String(score).padStart(3,'0');showToast('+150 <span>NYELIP TIPIS!</span>');}else showToast('+100 <span>NYELIP MANTAP!</span>');
        const px=laneX(car.lane,1),py=projectY(.92);burst(px,py,'#d8f36a');
      }
      if(car.z>1.12)traffic.splice(i,1);
    }
    if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('#toast').classList.remove('show');}
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt*1.4;if(p.life<=0)particles.splice(i,1);}
  }
  function loop(now) {const dt=Math.min(.04,(now-lastTime)/1000||0);lastTime=now;update(dt);draw();requestAnimationFrame(loop);}
  requestAnimationFrame(loop);
  function setLane(n){if(!running)return;lane=Math.max(0,Math.min(laneCount-1,lane+n));updateLaneIndicator();}
  function updateLaneIndicator(){document.querySelectorAll('#laneIndicator span').forEach((el,i)=>el.classList.toggle('active',i===lane));}
  function startGame(){
    score=0;passes=0;elapsed=0;spawnTimer=.6;traffic=[];particles=[];lane=1;laneVisual=1;gameOver=false;running=true;
    $('#score').textContent='000';$('#passes').textContent='00';$('#speed').textContent='42';
    $('#startScreen').classList.add('hidden');$('#gameOver').classList.add('hidden');$('#hud').classList.add('active');$('#bottomHint').classList.add('active');$('#mobileControls').style.display='flex';updateLaneIndicator();
  }
  function gameOverNow(){if(!running)return;running=false;gameOver=true;$('#finalScore').textContent=String(score).padStart(3,'0');$('#finalPasses').textContent=String(passes).padStart(2,'0');$('#gameOver').classList.remove('hidden');$('#bottomHint').classList.remove('active');burst(laneX(lane,.87),height*.82,'#ff6b35');}
  $('#startBtn').addEventListener('click',startGame);
  $('#retryBtn').addEventListener('click',startGame);
  $('#changeBikeBtn').addEventListener('click',()=>{$('#gameOver').classList.add('hidden');$('#startScreen').classList.remove('hidden');$('#hud').classList.remove('active');});
  $('#leftBtn').addEventListener('pointerdown',e=>{e.preventDefault();setLane(-1)});
  $('#rightBtn').addEventListener('pointerdown',e=>{e.preventDefault();setLane(1)});
  $('#soundBtn').addEventListener('click',()=>{sound=!sound;$('#soundIcon').textContent=sound?'♫':'♪';$('.sound-label').textContent=sound?'SOUND ON':'SOUND OFF';});
  window.addEventListener('keydown',e=>{
    if(['ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();
    if(e.key==='ArrowLeft'||e.key.toLowerCase()==='a')setLane(-1);
    if(e.key==='ArrowRight'||e.key.toLowerCase()==='d')setLane(1);
    if((e.key==='Enter'||e.key===' ')&&!running){if(!gameOver||!$('#startScreen').classList.contains('hidden'))startGame();else startGame();}
  });
  updateLaneIndicator();
})();
