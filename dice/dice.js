// Dirty Santa Dice: shared by the phone page and the TV page.
// window.DICE = { SETS, dieSVG(n), rattle(on), sparkle(el) }
(function(){
// ---------- the ready-made sets: [emoji, action, short how-to]
const SETS={
  dirty:{name:"Dirty Santa",blurb:"The classic: open, steal, swap and pass.",faces:[
    ["🎁","Open a new gift","Pick any wrapped gift from the pile and open it."],
    ["🦹","Steal a gift","Take any opened gift from someone. They get your gift, or open a new one if you don't have one."],
    ["🔁","Swap with anyone","Trade gifts with anyone you choose."],
    ["⬅️","Pass your gift left","Hand your gift to the person on your left."],
    ["➡️","Pass your gift right","Hand your gift to the person on your right."],
    ["🌀","Everyone passes left","Every person hands their gift one seat to the left."],
    ["🌪️","Everyone passes right","Every person hands their gift one seat to the right."],
    ["🔒","Lock it in","Your gift is safe. Nobody can steal it until your next turn."],
    ["🎅","Santa's choice","The person on your right picks any action on this list for you."],
    ["🤝","Swap across the room","Trade gifts with the person sitting farthest from you."],
    ["🙈","Blind steal","Close your eyes and point. Swap gifts with whoever you point at."],
    ["⭐","Wild card","You choose any action on this list."],
  ]},
  kind:{name:"Kind Santa",blurb:"No stealing. Good for kids and gentle crowds.",faces:[
    ["🎁","Open a new gift","Pick any wrapped gift from the pile and open it."],
    ["🎁","Open a new gift","Pick any wrapped gift from the pile and open it."],
    ["🔁","Trade with a friend","Offer a trade to anyone. They can say yes or no."],
    ["⬅️","Pass your gift left","Hand your gift to the person on your left."],
    ["➡️","Pass your gift right","Hand your gift to the person on your right."],
    ["🌀","Everyone passes left","Every person hands their gift one seat to the left."],
    ["🌪️","Everyone passes right","Every person hands their gift one seat to the right."],
    ["🔒","Keep it","Your gift is yours. Nobody can trade with you this round."],
    ["💬","Tell a story","Share a favorite Christmas memory, then keep your gift."],
    ["🎶","Sing a carol line","Sing one line of a Christmas carol. Then roll again."],
    ["😊","Compliment a gift","Say something nice about someone else's gift. Keep yours."],
    ["⭐","Your choice","You choose any action on this list."],
  ]},
  chaos:{name:"Total Chaos",blurb:"Lots of passing. Nothing is safe until the end.",faces:[
    ["🦹","Steal a gift","Take any opened gift from someone. They get yours."],
    ["🦹","Steal a gift","Take any opened gift from someone. They get yours."],
    ["🌀","Everyone passes left","Every person hands their gift one seat to the left."],
    ["🌪️","Everyone passes right","Every person hands their gift one seat to the right."],
    ["🔀","Everyone passes left twice","Every gift moves two seats to the left."],
    ["🎡","Spin it","Everyone passes left, then you roll again."],
    ["🔁","Swap with anyone","Trade gifts with anyone you choose."],
    ["🤲","Give it away","Give your gift to anyone. They give you nothing back. Open a new one if any are left."],
    ["🎯","Steal from the leader","Take the gift everyone seems to want most."],
    ["🙈","Blind steal","Close your eyes and point. Swap gifts with whoever you point at."],
    ["⏪","Undo","Reverse the last move that was made."],
    ["⭐","Wild card","You choose any action on this list."],
  ]},
};

// ---------- drawing the d12 (a dodecahedron seen face-on)
const R=100, r=52;
const pt=(rad,deg)=>[+(rad*Math.cos(deg*Math.PI/180)).toFixed(2),+(rad*Math.sin(deg*Math.PI/180)).toFixed(2)];
const inner=[0,1,2,3,4].map(k=>pt(r,-90+72*k));
const outer=[...Array(10)].map((_,k)=>pt(R,-90+36*k));
function dieSVG(num,neighbors){
  const P=a=>a.map(p=>p.join(",")).join(" ");
  const shades=["#a33a4f","#7d1f31","#8e2638","#6f1a2b","#992f45"];
  let s=`<polygon points="${P(outer)}" fill="#5e1424" stroke="#3d0d17" stroke-width="3" stroke-linejoin="round"/>`;
  for(let k=0;k<5;k++){
    const a=inner[k], b=inner[(k+1)%5], o1=outer[(2*k)%10], o2=outer[(2*k+1)%10], o3=outer[(2*k+2)%10];
    s+=`<polygon points="${P([a,o1,o2,o3,b])}" fill="${shades[k]}" stroke="#e6c36a" stroke-width="2.2" stroke-linejoin="round"/>`;
    const c=[(a[0]+b[0]+o1[0]+o2[0]+o3[0])/5,(a[1]+b[1]+o1[1]+o2[1]+o3[1])/5];
    s+=`<text x="${c[0].toFixed(1)}" y="${(c[1]+6).toFixed(1)}" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-weight="600" font-size="17" fill="#f3dca0" opacity=".75">${neighbors[k]}</text>`;
  }
  s+=`<polygon points="${P(inner)}" fill="#b0425a" stroke="#e6c36a" stroke-width="2.6" stroke-linejoin="round"/>`;
  s+=`<polygon points="${P(inner.map(p=>[p[0]*.86,p[1]*.86]))}" fill="none" stroke="rgba(255,240,200,.35)" stroke-width="1"/>`;
  s+=`<path d="M-30 -36 L-8 -48" stroke="rgba(255,255,255,.35)" stroke-width="5" stroke-linecap="round"/>`;
  s+=`<text x="0" y="${num>9?14:15}" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-weight="600" font-size="${num>9?46:52}" fill="#fff7e3">${num}</text>`;
  if(num===6||num===9) s+=`<path d="M-11 24h22" stroke="#fff7e3" stroke-width="3" stroke-linecap="round"/>`;
  return s;
}
// neighbors on a real d12 aren't needed; pick 5 other numbers so it looks right
const around=n=>{ const o=[]; let x=n; for(let i=0;i<5;i++){ x=(x+4)%12+1; if(x===n) x=x%12+1; o.push(x); } return o; };


// ---------- sound: a short wooden rattle made with Web Audio (no files)
let actx=null;
function rattle(on){
  if(on===false) return;
  try{
    actx=actx||new (window.AudioContext||window.webkitAudioContext)();
    const t0=actx.currentTime;
    for(let i=0;i<9;i++){
      const t=t0+i*0.07+Math.random()*0.03, len=0.04;
      const buf=actx.createBuffer(1,Math.floor(actx.sampleRate*len),actx.sampleRate), d=buf.getChannelData(0);
      for(let j=0;j<d.length;j++) d[j]=(Math.random()*2-1)*Math.pow(1-j/d.length,3);
      const src=actx.createBufferSource(); src.buffer=buf;
      const f=actx.createBiquadFilter(); f.type="bandpass"; f.frequency.value=900+Math.random()*900; f.Q.value=4;
      const g=actx.createGain(); g.gain.value=(i>6?0.25:0.55)*(1-i/12);
      src.connect(f); f.connect(g); g.connect(actx.destination); src.start(t);
    }
  }catch(e){}
}


const reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
// ---------- a few snowflakes and stars for a fresh roll
function sparkle(el){
  if(reduce) return;
  const r=el.getBoundingClientRect(), C=["#e6c36a","#8e2638","#2f4a3a","#b08a3e"];
  for(let i=0;i<14;i++){
    const s=document.createElement("span"); s.className="fx-burst"; const z=10+Math.random()*12;
    s.style.cssText=`left:${r.left+Math.random()*r.width-z/2}px;top:${r.top+r.height*.3-z/2}px;width:${z}px;height:${z}px`;
    s.innerHTML=i%3?`<svg viewBox="0 0 40 40"><g stroke="${C[i%4]}" stroke-width="3" stroke-linecap="round"><path d="M20 4v32M6 12l28 16M6 28l28-16"/></g></svg>`:`<svg viewBox="0 0 40 40"><path d="M20 3l4.6 11.2L36 15l-8.8 7.6L30 35l-10-6.4L10 35l2.8-12.4L4 15l11.4-.8z" fill="${C[i%4]}"/></svg>`;
    document.body.appendChild(s);
    const sx=(Math.random()*2-1)*120, up=-(30+Math.random()*70), fall=160+Math.random()*160;
    s.animate([{transform:"translate(0,0)",opacity:0},{transform:`translate(${sx*.4}px,${up}px)`,opacity:1,offset:.25},{transform:`translate(${sx}px,${fall}px) rotate(${(Math.random()*300-150)|0}deg)`,opacity:0}],{duration:2000+Math.random()*700,easing:"cubic-bezier(.25,.6,.35,1)",fill:"forwards"}).onfinish=()=>s.remove();
  }
}


window.DICE={SETS,dieSVG:n=>dieSVG(n,around(n)),rattle,sparkle,reduce};
})();
