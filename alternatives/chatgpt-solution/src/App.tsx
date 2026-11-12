import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, ArrowUp, Crosshair, Crown, Heart, LogIn, Pause, Play, Shield, Skull, Sparkles, Trophy, UserPlus, Zap } from 'lucide-react';
import { addXp, applyUpgrade, chooseUpgrades, createSeededRng, makeInitialRun, scoreFor, UPGRADE_DEFS, xpThreshold, type RunState } from './game/rules';

type User = { id:number; username:string; role:string };
type Enemy = { x:number;y:number;hp:number;maxHp:number;speed:number;r:number };
type Gem = { x:number;y:number };
const API='/api';
function App(){
  const canvas=useRef<HTMLCanvasElement>(null), frame=useRef(0), keys=useRef<Record<string,boolean>>({});
  const world=useRef({ player:{x:0,y:0,r:13}, enemies:[] as Enemy[], gems:[] as Gem[], bullets:[] as {x:number;y:number;vx:number;vy:number;life:number}[], lastShot:0, spawn:0, invuln:0, rng:createSeededRng(Date.now()%999999) });
  const [user,setUser]=useState<User|null>(null),[token,setToken]=useState(localStorage.getItem('ns-token')||'');
  const [run,setRun]=useState<RunState>(makeInitialRun()),[screen,setScreen]=useState<'menu'|'playing'|'paused'|'levelup'|'over'>('menu');
  const [offers,setOffers]=useState<any[]>([]),[leaderboard,setLeaderboard]=useState<any[]>([]),[personalBest,setPersonalBest]=useState(0);
  const [modal,setModal]=useState<'login'|'register'|null>(null),[username,setUsername]=useState(''),[password,setPassword]=useState(''),[message,setMessage]=useState('');
  const [saved,setSaved]=useState(false),[submitted,setSubmitted]=useState(false);
  const runRef=useRef(run); runRef.current=run;
  const authHeaders=()=>({ 'Content-Type':'application/json', ...(token?{Authorization:`Bearer ${token}`}:{}) });
  const refresh=useCallback(async()=>{try{const r=await fetch(`${API}/leaderboard`);setLeaderboard(await r.json());}catch{}},[]);
  useEffect(()=>{refresh();},[refresh]);
  useEffect(()=>{if(!token)return; fetch(`${API}/me`,{headers:authHeaders()}).then(r=>r.ok?r.json():null).then(d=>{if(d){setUser(d.user);setPersonalBest(d.personalBest||0);fetch(`${API}/run`,{headers:authHeaders()}).then(x=>x.json()).then(v=>setSaved(!!v.run));}else{setToken('');localStorage.removeItem('ns-token');}}).catch(()=>{});},[token]);
  const persist=useCallback(async(s:RunState)=>{if(!token)return;try{await fetch(`${API}/run`,{method:'PUT',headers:authHeaders(),body:JSON.stringify({run:s})});setSaved(true);}catch{}},[token]);
  const start=async(resume=false)=>{let initial=makeInitialRun();if(resume&&token){try{const r=await fetch(`${API}/run`,{headers:authHeaders()});const d=await r.json();if(d.run)initial=d.run;}catch{}}
    setRun(initial);world.current={...world.current,player:{x:innerWidth/2,y:innerHeight/2,r:13},enemies:[],gems:[],bullets:[],lastShot:0,spawn:0,invuln:resume?3:0,rng:createSeededRng(Date.now()%999999)};
    setSubmitted(false);setScreen('playing');
  };
  const finish=useCallback(async(finalRun:RunState)=>{setScreen('over');if(token&&!submitted){setSubmitted(true);const score=scoreFor(finalRun.kills,finalRun.elapsed);try{await fetch(`${API}/scores`,{method:'POST',headers:authHeaders(),body:JSON.stringify({score,kills:finalRun.kills,duration:Math.floor(finalRun.elapsed)})});const m=await fetch(`${API}/me`,{headers:authHeaders()});if(m.ok){const d=await m.json();setPersonalBest(d.personalBest||0);}await fetch(`${API}/run`,{method:'DELETE',headers:authHeaders()});setSaved(false);refresh();}catch{}}},[token,submitted,refresh]);
  const levelUp=(s:RunState)=>{const picks=chooseUpgrades(s.upgrades,world.current.rng);setOffers(picks.length?picks:[{id:'heal',name:'Soul Renewal',description:'Restore 30% of max HP',color:'#34d399'}]);setScreen('levelup');};
  const selectUpgrade=(id:string)=>{setRun(s=>applyUpgrade(s,id));setScreen('playing');};
  useEffect(()=>{
    const down=(e:KeyboardEvent)=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys.current[e.key.toLowerCase()]=true;if(e.key==='Escape')setScreen(s=>s==='playing'?'paused':s==='paused'?'playing':s);};
    const up=(e:KeyboardEvent)=>{keys.current[e.key.toLowerCase()]=false;};window.addEventListener('keydown',down);window.addEventListener('keyup',up);
    const hidden=()=>{if(document.hidden)setScreen(s=>s==='playing'?'paused':s);};document.addEventListener('visibilitychange',hidden);
    return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);document.removeEventListener('visibilitychange',hidden);};
  },[]);
  useEffect(()=>{
    if(screen!=='playing')return;
    const ctx=canvas.current?.getContext('2d');if(!ctx)return;
    let last=performance.now(),acc=0,saveTimer=0,alive=true;const step=1/60;
    const loop=(now:number)=>{if(!alive)return;acc+=Math.min(.1,(now-last)/1000);last=now;
      while(acc>=step){acc-=step;const w=world.current,s=runRef.current,p=w.player,st=s.stats;
        const dx=(keys.current.d||keys.current.arrowright?1:0)-(keys.current.a||keys.current.arrowleft?1:0),dy=(keys.current.s||keys.current.arrowdown?1:0)-(keys.current.w||keys.current.arrowup?1:0),len=Math.hypot(dx,dy)||1;
        p.x=Math.max(18,Math.min(innerWidth-18,p.x+dx/len*st.speed*step));p.y=Math.max(18,Math.min(innerHeight-18,p.y+dy/len*st.speed*step));
        s.elapsed+=step;w.invuln=Math.max(0,w.invuln-step);w.spawn+=step;w.lastShot+=step;
        const spawnEvery=Math.max(.2,1/(1+Math.floor(s.elapsed/30)*.1));
        if(w.spawn>=spawnEvery){w.spawn=0;const a=w.rng()*Math.PI*2,dist=Math.max(innerWidth,innerHeight)*.62;w.enemies.push({x:p.x+Math.cos(a)*dist,y:p.y+Math.sin(a)*dist,hp:36+s.elapsed*.25,maxHp:36+s.elapsed*.25,speed:45+Math.min(65,s.elapsed*.12),r:11+w.rng()*4});}
        if(w.lastShot>=1/st.fireRate&&w.enemies.length){w.lastShot=0;let target=w.enemies.reduce((best,e)=>Math.hypot(e.x-p.x,e.y-p.y)<Math.hypot(best.x-p.x,best.y-p.y)?e:best,w.enemies[0]);if(Math.hypot(target.x-p.x,target.y-p.y)<=st.range){const l=Math.hypot(target.x-p.x,target.y-p.y)||1;w.bullets.push({x:p.x,y:p.y,vx:(target.x-p.x)/l*480,vy:(target.y-p.y)/l*480,life:1.2});}}
        w.enemies.forEach(e=>{const l=Math.hypot(p.x-e.x,p.y-e.y)||1;e.x+=((p.x-e.x)/l)*e.speed*step;e.y+=((p.y-e.y)/l)*e.speed*step;if(l<e.r+p.r&&w.invuln<=0){setRun(old=>{const n={...old,stats:{...old.stats,hp:Math.max(0,old.stats.hp-22*step)}};return n;});}});
        w.bullets.forEach(b=>{b.x+=b.vx*step;b.y+=b.vy*step;b.life-=step;for(const e of w.enemies){if(Math.hypot(e.x-b.x,e.y-b.y)<e.r+4){e.hp-=st.damage;b.life=0;break;}}});w.bullets=w.bullets.filter(b=>b.life>0);
        const dead=w.enemies.filter(e=>e.hp<=0);if(dead.length){dead.forEach(e=>w.gems.push({x:e.x,y:e.y}));w.enemies=w.enemies.filter(e=>e.hp>0);setRun(old=>({...old,kills:old.kills+dead.length}));}
        w.gems.forEach(g=>{const l=Math.hypot(g.x-p.x,g.y-p.y);if(l<st.magnet){g.x+=(p.x-g.x)*.08;g.y+=(p.y-g.y)*.08;}});const collected=w.gems.filter(g=>Math.hypot(g.x-p.x,g.y-p.y)<p.r+8).length; if(collected){w.gems=w.gems.filter(g=>Math.hypot(g.x-p.x,g.y-p.y)>=p.r+8);setRun(old=>{const result=addXp(old,collected);if(result.levels>0)setTimeout(()=>levelUp(result.state),0);return result.state;});}
        saveTimer+=step;if(saveTimer>=15){saveTimer=0;persist(s);}
      }
      const w=world.current,p=w.player;ctx.clearRect(0,0,innerWidth,innerHeight);ctx.fillStyle='#0b0e18';ctx.fillRect(0,0,innerWidth,innerHeight);
      ctx.strokeStyle='rgba(148,163,184,.07)';ctx.lineWidth=1;for(let x=0;x<innerWidth;x+=44){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,innerHeight);ctx.stroke();}for(let y=0;y<innerHeight;y+=44){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(innerWidth,y);ctx.stroke();}
      w.gems.forEach(g=>{ctx.fillStyle='#67e8f9';ctx.shadowColor='#22d3ee';ctx.shadowBlur=12;ctx.beginPath();ctx.arc(g.x,g.y,5,0,Math.PI*2);ctx.fill();});ctx.shadowBlur=0;
      w.enemies.forEach(e=>{ctx.fillStyle='#f43f5e';ctx.shadowColor='#fb7185';ctx.shadowBlur=14;ctx.beginPath();ctx.arc(e.x,e.y,e.r,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#43111d';ctx.fillRect(e.x-e.r,e.y-e.r-7,e.r*2,3);ctx.fillStyle='#fb7185';ctx.fillRect(e.x-e.r,e.y-e.r-7,e.r*2*Math.max(0,e.hp/e.maxHp),3);});
      ctx.fillStyle='#c4b5fd';w.bullets.forEach(b=>{ctx.beginPath();ctx.arc(b.x,b.y,4,0,Math.PI*2);ctx.fill();});
      ctx.fillStyle=w.invuln>0?'#fff':'#8b5cf6';ctx.shadowColor='#a78bfa';ctx.shadowBlur=22;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='#ddd6fe';ctx.lineWidth=2;ctx.beginPath();ctx.arc(p.x,p.y,p.r+5,0,Math.PI*2);ctx.stroke();
      if(runRef.current.stats.hp<=0){finish(runRef.current);return;}
      frame.current=requestAnimationFrame(loop);
    };
    frame.current=requestAnimationFrame(loop);return()=>{alive=false;cancelAnimationFrame(frame.current);persist(runRef.current);};
  },[screen,finish,persist]);
  useEffect(()=>{const resize=()=>{if(canvas.current){canvas.current.width=innerWidth*devicePixelRatio;canvas.current.height=innerHeight*devicePixelRatio;canvas.current.style.width=innerWidth+'px';canvas.current.style.height=innerHeight+'px';canvas.current.getContext('2d')?.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0);}};resize();window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize);},[]);
  const auth=async()=>{setMessage('');try{const r=await fetch(`${API}/${modal}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Something went wrong');localStorage.setItem('ns-token',d.token);setToken(d.token);setUser(d.user);setModal(null);setPassword('');}catch(e:any){setMessage(e.message);}};
  const time=(n:number)=>`${Math.floor(n/60).toString().padStart(2,'0')}:${Math.floor(n%60).toString().padStart(2,'0')}`;
  return <><canvas ref={canvas} className={screen==='playing'?'game-canvas':'game-canvas hidden'}/>
    <div className="ambient"/><header><div className="brand"><span className="brand-mark"><Zap size={19}/></span><span>NIGHT<span className="accent">SWARM</span></span></div><div className="header-right">{user?<><span className="user-chip"><Shield size={14}/>{user.username}</span><button className="ghost small" onClick={()=>{setUser(null);setToken('');localStorage.removeItem('ns-token');}}>Log out</button></>:<><button className="ghost small" onClick={()=>setModal('login')}><LogIn size={14}/> Log in</button><button className="outline small" onClick={()=>setModal('register')}><UserPlus size={14}/> Sign up</button></>}</div></header>
    {screen==='playing'?<><div className="hud"><div className="hud-box"><Heart size={16}/><div className="bar"><i style={{width:`${Math.max(0,run.stats.hp/run.stats.maxHp*100)}%`}}/></div><b>{Math.ceil(run.stats.hp)}</b></div><div className="hud-box"><Sparkles size={16}/><b>LVL {run.level}</b><div className="xpbar"><i style={{width:`${run.xp/xpThreshold(run.level)*100}%`}}/></div><small>{run.xp}/{xpThreshold(run.level)} XP</small></div><div className="hud-box"><Skull size={16}/><b>{run.kills}</b></div><div className="hud-box"><Activity size={16}/><b>{time(run.elapsed)}</b></div><button className="pause-btn" onClick={()=>setScreen('paused')}><Pause size={16}/></button></div><div className="controls-hint">WASD / ARROWS TO MOVE <span>•</span> ESC TO PAUSE</div></>:null}
    {screen!=='playing'&&<main className="main-shell">
      {screen==='menu'&&<><section className="hero"><div className="eyebrow"><span/> SURVIVE THE ENDLESS NIGHT</div><h1>THE NIGHT<br/><em>IS HUNGRY.</em></h1><p className="intro">A lone signal in an ocean of darkness. Keep moving, collect the light, and evolve before the swarm consumes you.</p><div className="hero-actions"><button className="primary" onClick={()=>start(false)}><Play size={17} fill="currentColor"/> START RUN</button>{user&&saved&&<button className="outline" onClick={()=>start(true)}>CONTINUE RUN</button>}</div><div className="microcopy">{user?'Your progress is saved automatically.':'Log in to save your score and continue a run.'}</div></section>
        <section className="info-grid"><article className="info-card"><Crosshair/><h3>AUTO FIRE</h3><p>Your weapon locks onto the nearest threat. Focus on survival.</p></article><article className="info-card"><Sparkles/><h3>EVOLVE</h3><p>Collect XP and choose upgrades to shape your build.</p></article><article className="info-card"><Trophy/><h3>CLIMB THE RANKS</h3><p>Outlast the swarm and claim your place among survivors.</p></article></section>
        <section className="leaderboard"><div className="section-heading"><div><div className="eyebrow">THE HALL OF SURVIVORS</div><h2><Trophy size={22}/> GLOBAL LEADERBOARD</h2></div><span className="live-dot">ALL TIME</span></div>{leaderboard.length===0?<div className="empty">No scores yet. Be the first survivor.</div>:<div className="scores">{leaderboard.map((r,i)=><div className="score-row" key={r.id}><span className="rank">{String(i+1).padStart(2,'0')}</span><b>{r.username}</b><span>{r.kills} kills</span><strong>{r.score.toLocaleString()}</strong>{user?.role==='admin'&&<button className="delete" onClick={async()=>{await fetch(`${API}/scores/${r.id}`,{method:'DELETE',headers:authHeaders()});refresh();}}>×</button>}</div>)}</div>}</section>
      </>}
      {screen==='paused'&&<section className="overlay-card"><div className="eyebrow">TAKE A BREATH</div><h2>RUN PAUSED</h2><p>The swarm is waiting.</p><button className="primary" onClick={()=>setScreen('playing')}><Play size={17}/> RESUME</button><button className="ghost" onClick={()=>{persist(run);setScreen('menu');}}>SAVE & EXIT</button></section>}
      {screen==='levelup'&&<section className="level-panel"><div className="eyebrow">EVOLUTION DETECTED</div><h2>CHOOSE YOUR <em>POWER.</em></h2><p>Level {run.level} reached. Select one upgrade.</p><div className="upgrade-grid">{offers.map((o,i)=><button className="upgrade-card" key={o.id} onClick={()=>selectUpgrade(o.id)}><span className="upgrade-icon" style={{color:o.color}}>{i===0?<Zap/>:i===1?<ArrowUp/>:<Shield/>}</span><small>EVOLUTION {run.upgrades[o.id]||0} → {(run.upgrades[o.id]||0)+1}</small><h3>{o.name}</h3><p>{o.description}</p><span className="select-label">SELECT UPGRADE ↗</span></button>)}</div></section>}
      {screen==='over'&&<section className="overlay-card"><div className="eyebrow">SIGNAL LOST</div><h2>YOU WERE <em>CONSUMED.</em></h2><div className="result-grid"><div><small>SCORE</small><b>{scoreFor(run.kills,run.elapsed).toLocaleString()}</b></div><div><small>KILLS</small><b>{run.kills}</b></div><div><small>SURVIVED</small><b>{time(run.elapsed)}</b></div></div>{user?<p>Score submitted · Personal best {personalBest.toLocaleString()}</p>:<p>Log in to save your score. Guest runs are not submitted.</p>}<button className="primary" onClick={()=>start(false)}><Play size={17}/> TRY AGAIN</button><button className="ghost" onClick={()=>setScreen('menu')}>MAIN MENU</button></section>}
    </main>}
    {modal&&<div className="modal-backdrop"><form className="auth-modal" onSubmit={e=>{e.preventDefault();auth();}}><button type="button" className="modal-close" onClick={()=>setModal(null)}>×</button><div className="eyebrow">JOIN THE SURVIVORS</div><h2>{modal==='login'?'WELCOME BACK':'CREATE ACCOUNT'}</h2><label>USERNAME</label><input value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9_]+" required/><label>PASSWORD</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} required/><p className="error">{message}</p><button className="primary" type="submit">{modal==='login'?'LOG IN':'CREATE ACCOUNT'}</button><button className="ghost" type="button" onClick={()=>{setModal(modal==='login'?'register':'login');setMessage('');}}>{modal==='login'?'Need an account? Sign up':'Already registered? Log in'}</button></form></div>}
  </>;
}
export default App;