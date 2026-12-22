(() => {
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const scoreEl=document.getElementById('score'),clockEl=document.getElementById('clock'),statusEl=document.getElementById('status'),messageEl=document.getElementById('message');
const W=1000,H=600, pitch={x:38,y:34,w:924,h:532};
let scale=1, last=0, elapsed=0, matchSeconds=180, running=true, messageTimer=0;
const namesA=['Martínez','Hakimi','Saliba','Ramos','Mendes','Raphinha','Modrić','Bellingham','Mbappé','CR7','Ronaldinho'];
const namesB=['Neuer','Dani Alves','Ramos','Van Dijk','Marcelo','Modrić','Kroos','De Bruyne','Messi','R9','Cristiano Ronaldo'];
const teams=[];
const formations={
 timed:[[.05,.5],[.22,.18],[.22,.40],[.22,.60],[.22,.82],[.46,.18],[.46,.50],[.46,.82],[.72,.18],[.76,.50],[.72,.82]],
 zorox:[[.95,.5],[.78,.15],[.78,.39],[.78,.61],[.78,.85],[.56,.35],[.56,.65],[.35,.20],[.35,.80],[.22,.38],[.22,.62]]
};
function makeTeam(name,list,side,color,formation){
 return list.map((player,i)=>({name,player,side,color,homeX:pitch.x+formations[formation][i][0]*pitch.w,homeY:pitch.y+formations[formation][i][1]*pitch.h,x:0,y:0,vx:0,vy:0,r:i===0?15:12,number:i+1,hasBall:false,stamina:100}));
}
teams.push(makeTeam('Timed FC',namesA,0,'#f4c542','timed'));
teams.push(makeTeam('Zorox FC',namesB,1,'#48b9ef','zorox'));
const all=[...teams[0],...teams[1]];
let ball={x:W/2,y:H/2,vx:0,vy:0,r:7,owner:null};
let active=teams[0][9],score=[0,0],keys={},joy={x:0,y:0,active:false},sprint=false;
function resetPositions(){
 all.forEach(p=>{p.x=p.homeX;p.y=p.homeY;p.vx=p.vy=0;p.hasBall=false});
 ball={x:W/2,y:H/2,vx:0,vy:0,r:7,owner:null};active=teams[0][9];
}
function resize(){const rect=canvas.getBoundingClientRect();const dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);scale=Math.min(canvas.width/W,canvas.height/H);ctx.setTransform(scale,0,0,scale,(canvas.width-W*scale)/2,(canvas.height-H*scale)/2)}
window.addEventListener('resize',resize);resize();
function showMessage(t){messageEl.textContent=t;messageEl.classList.add('show');messageTimer=1.5}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function nearestOpponent(p){return teams[1-p.side].reduce((best,o)=>dist(p,o)<dist(p,best)?o:best,teams[1-p.side][0])}
function nearestTeammate(p){return teams[p.side].filter(q=>q!==p).reduce((best,q)=>dist(p,q)<dist(p,best)?q:best,teams[p.side].filter(q=>q!==p)[0])}
function giveBall(p){if(ball.owner)ball.owner.hasBall=false;ball.owner=p;p.hasBall=true;ball.vx=ball.vy=0;active=p.side===0?p:active}
function kickoff(side){resetPositions();giveBall(teams[side][side===0?9:10]);showMessage((side===0?'TIMED FC':'ZOROX FC')+' KICK OFF')}
function moveToward(p,x,y,speed,dt){let dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy)||1;let v=Math.min(speed,d*5);p.vx+=(dx/d*v-p.vx)*Math.min(1,dt*7);p.vy+=(dy/d*v-p.vy)*Math.min(1,dt*7);p.x+=p.vx*dt;p.y+=p.vy*dt;p.x=clamp(p.x,pitch.x+12,pitch.x+pitch.w-12);p.y=clamp(p.y,pitch.y+12,pitch.y+pitch.h-12)}
function userInput(dt){
 if(active.side!==0)return;
 let dx=joy.x+(keys.ArrowRight||keys.d?1:0)-(keys.ArrowLeft||keys.a?1:0);
 let dy=joy.y+(keys.ArrowDown||keys.s?1:0)-(keys.ArrowUp||keys.w?1:0);
 let mag=Math.hypot(dx,dy);if(mag>1){dx/=mag;dy/=mag}
 let speed=(sprint||keys.Shift?245:170);
 active.vx+=(dx*speed-active.vx)*Math.min(1,dt*10);active.vy+=(dy*speed-active.vy)*Math.min(1,dt*10);
 active.x=clamp(active.x+active.vx*dt,pitch.x+12,pitch.x+pitch.w-12);
 active.y=clamp(active.y+active.vy*dt,pitch.y+12,pitch.y+pitch.h-12);
}
function aiUpdate(dt){
 all.forEach(p=>{
  if(p===active&&p.side===0)return;
  if(ball.owner===p){
   const dir=p.side===0?1:-1,targetX=pitch.x+pitch.w*(dir===1?.94:.06);
   moveToward(p,targetX,pitch.y+pitch.h*.5,105,dt);
   if(Math.random()<dt*.55){let mate=nearestTeammate(p);if(dist(p,mate)<260){ball.owner=null;p.hasBall=false;ball.x=p.x;ball.y=p.y;ball.vx=(mate.x-p.x)*2.2;ball.vy=(mate.y-p.y)*2.2}}
  }else if(ball.owner&&ball.owner.side!==p.side){
   let target=ball.owner.x+(p.side===0?24:-24);moveToward(p,target,ball.owner.y, p.side===0?130:120,dt);
  }else if(!ball.owner){
   if(p===nearestToBall(p.side))moveToward(p,ball.x,ball.y,135,dt);
   else moveToward(p,p.homeX+(p.side===0?22:-22),p.homeY,75,dt);
  }else{
   const offset=p.side===0?30:-30;
   moveToward(p,p.homeX+offset,p.homeY,75,dt);
  }
 });
}
function nearestToBall(side){return teams[side].reduce((best,p)=>dist(p,ball)<dist(best,ball)?p:best,teams[side][0])}
function updateBall(dt){
 if(ball.owner){
  const p=ball.owner;let dx=p.vx,dy=p.vy;let len=Math.hypot(dx,dy);if(len<5){dx=p.side===0?1:-1;dy=0;len=1}
  ball.x=p.x+(dx/len)*(p.r+ball.r+3);ball.y=p.y+(dy/len)*(p.r+ball.r+3);
 }else{
  ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;let drag=Math.pow(.985,dt*60);ball.vx*=drag;ball.vy*=drag;
  const inGoalMouth=Math.abs(ball.y-H/2)<78;
  if(!inGoalMouth&&(ball.x<pitch.x+ball.r||ball.x>pitch.x+pitch.w-ball.r)){ball.vx*=-.72;ball.x=clamp(ball.x,pitch.x+ball.r,pitch.x+pitch.w-ball.r)}
  if(ball.y<pitch.y+ball.r||ball.y>pitch.y+pitch.h-ball.r){ball.vy*=-.72;ball.y=clamp(ball.y,pitch.y+ball.r,pitch.y+pitch.h-ball.r)}
  if(Math.hypot(ball.vx,ball.vy)<12){ball.vx=ball.vy=0}
  let closest=all.reduce((best,p)=>dist(p,ball)<dist(best,ball)?p:best,all[0]);
  if(dist(closest,ball)<closest.r+ball.r+5)giveBall(closest);
 }
}
function actions(type){
 if(type==='switch'){let candidates=teams[0].filter(p=>p!==active).sort((a,b)=>dist(a,ball)-dist(b,ball));active=candidates[0];return}
 if(!ball.owner||ball.owner.side!==0)return;
 const p=ball.owner;
 if(type==='pass'){
  const mate=teams[0].filter(q=>q!==p).reduce((best,q)=>{let score=dist(p,q)-Math.max(0,q.x-p.x)*.35;return score<best.s?{q,s:score}:best},{q:teams[0][0],s:Infinity}).q;
  ball.owner=null;p.hasBall=false;ball.x=p.x;ball.y=p.y;let dx=mate.x-p.x,dy=mate.y-p.y,d=Math.hypot(dx,dy)||1;ball.vx=dx/d*390;ball.vy=dy/d*390;return;
 }
 if(type==='shoot'){
  ball.owner=null;p.hasBall=false;ball.x=p.x;ball.y=p.y;
  let goalY=pitch.y+pitch.h/2;let dx=pitch.x+pitch.w-p.x,dy=goalY-p.y;let d=Math.hypot(dx,dy)||1;
  ball.vx=dx/d*650;ball.vy=dy/d*650;return;
 }
}
function checkGoal(){
 if(ball.x>pitch.x+pitch.w-3&&Math.abs(ball.y-H/2)<78){score[0]++;scoreEl.textContent=score[0]+' - '+score[1];kickoff(1)}
 if(ball.x<pitch.x+3&&Math.abs(ball.y-H/2)<78){score[1]++;scoreEl.textContent=score[0]+' - '+score[1];kickoff(0)}
}
function drawPitch(){
 ctx.fillStyle='#187447';ctx.fillRect(0,0,W,H);
 const stripes=14;for(let i=0;i<stripes;i++){ctx.fillStyle=i%2?'#1a7949':'#1c804d';ctx.fillRect(pitch.x+i*pitch.w/stripes,pitch.y,pitch.w/stripes,pitch.h)}
 ctx.strokeStyle='#e8f5e9';ctx.lineWidth=3;ctx.strokeRect(pitch.x,pitch.y,pitch.w,pitch.h);
 ctx.beginPath();ctx.moveTo(W/2,pitch.y);ctx.lineTo(W/2,pitch.y+pitch.h);ctx.stroke();
 ctx.beginPath();ctx.arc(W/2,H/2,72,0,Math.PI*2);ctx.stroke();
 ctx.fillStyle='#e8f5e9';ctx.beginPath();ctx.arc(W/2,H/2,4,0,Math.PI*2);ctx.fill();
 [0,1].forEach(side=>{let x=side===0?pitch.x:pitch.x+pitch.w-130;ctx.strokeRect(x,H/2-120,130,240);ctx.strokeRect(side===0?pitch.x:pitch.x+pitch.w-55,H/2-65,55,130)});
 // Goals
 ctx.fillStyle='#d9e5df';ctx.fillRect(pitch.x-10,H/2-65,10,130);ctx.fillRect(pitch.x+pitch.w,H/2-65,10,130);
}
function drawPlayer(p){
 ctx.save();ctx.translate(p.x,p.y);
 ctx.fillStyle='#0005';ctx.beginPath();ctx.ellipse(2,8,p.r*1.1,p.r*.7,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(0,0,p.r,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
 ctx.fillStyle=p.side===0?'#1d2417':'#082333';ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(p.number),0,1);
 if(p===active){ctx.strokeStyle='#ffe36b';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,p.r+5,0,Math.PI*2);ctx.stroke()}
 if(p.hasBall){ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(0,-p.r-8,3,0,Math.PI*2);ctx.fill()}
 ctx.restore();
}
function draw(){
 ctx.clearRect(0,0,W,H);drawPitch();
 // player names only for selected player to reduce clutter
 all.forEach(drawPlayer);
 ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(ball.x,ball.y,ball.r,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#222';ctx.lineWidth=1;ctx.stroke();
 ctx.fillStyle='#fff';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillText(active.player,active.x,active.y-active.r-13);
}
function tick(t){
 let dt=Math.min((t-last)/1000||0,.04);last=t;
 if(running){
  elapsed+=dt;if(elapsed>=matchSeconds){running=false;showMessage('FULL TIME')}
  userInput(dt);aiUpdate(dt);updateBall(dt);checkGoal();
  if(messageTimer>0){messageTimer-=dt;if(messageTimer<=0)messageEl.classList.remove('show')}
 }
 let mins=Math.floor(elapsed/60),secs=Math.floor(elapsed%60);clockEl.textContent=String(mins).padStart(2,'0')+':'+String(secs).padStart(2,'0');
 statusEl.textContent=ball.owner?(ball.owner.side===0?'Timed FC in possession':'Zorox FC in possession'):'Loose ball';
 draw();requestAnimationFrame(tick);
}
function restart(){score=[0,0];elapsed=0;running=true;scoreEl.textContent='0 - 0';kickoff(0)}
document.getElementById('restartBtn').addEventListener('click',restart);
document.getElementById('passBtn').addEventListener('pointerdown',e=>{e.preventDefault();actions('pass')});
document.getElementById('shootBtn').addEventListener('pointerdown',e=>{e.preventDefault();actions('shoot')});
document.getElementById('switchBtn').addEventListener('pointerdown',e=>{e.preventDefault();actions('switch')});
const sprintBtn=document.getElementById('sprintBtn');sprintBtn.addEventListener('pointerdown',e=>{e.preventDefault();sprint=true});['pointerup','pointercancel','pointerleave'].forEach(ev=>sprintBtn.addEventListener(ev,()=>sprint=false));
const stick=document.getElementById('stick'),knob=document.getElementById('knob');
function setJoy(e){const r=stick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy,max=r.width*.34,d=Math.hypot(dx,dy)||1;if(d>max){dx=dx/d*max;dy=dy/d*max}joy.x=dx/max;joy.y=dy/max;knob.style.transform=`translate(${dx}px,${dy}px)`}
stick.addEventListener('pointerdown',e=>{joy.active=true;stick.setPointerCapture(e.pointerId);setJoy(e)});
stick.addEventListener('pointermove',e=>{if(joy.active)setJoy(e)});
function releaseJoy(){joy.active=false;joy.x=joy.y=0;knob.style.transform='translate(0,0)'}
stick.addEventListener('pointerup',releaseJoy);stick.addEventListener('pointercancel',releaseJoy);
window.addEventListener('keydown',e=>{keys[e.key]=true;if(e.key==='j'||e.key==='J')actions('pass');if(e.key==='k'||e.key==='K')actions('shoot');if(e.key===' ')actions('switch')});
window.addEventListener('keyup',e=>keys[e.key]=false);
kickoff(0);requestAnimationFrame(tick);
})();