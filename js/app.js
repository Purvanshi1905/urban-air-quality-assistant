/* UI layer: reads the form, calls AirLogic, renders results, loads live data. */
"use strict";
const {band,pm25,buildPlan,isValidAqi}=AirLogic;
const $=id=>document.getElementById(id);
let hourly=null;

function setGauge(a){const b=band(a);$("gv").textContent=a;$("gb").textContent=b[1];$("gb").style.background=b[2];
 const arc=$("arc");arc.style.stroke=b[2];arc.style.strokeDashoffset=251*(1-Math.min(a,500)/500);}

function el(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;}
function list(title,items,cls){const f=document.createDocumentFragment();f.append(el("h3","",title));const u=el("ul",cls);items.forEach(t=>u.append(el("li","",t)));f.append(u);return f;}

function bestWindow(){return hourly?AirLogic.bestWindowIndex(hourly.v):null;}
const fmt=h=>{const d=new Date(h);return d.toLocaleTimeString([], {hour:"numeric"});};

function render(p,i){
 const r=$("result");r.replaceChildren();r.hidden=false;
 const s=el("section","card");s.style.marginBottom="1rem";
 s.append(el("h2","","Today's snapshot"));
 const st=el("div","stat");
 [[Math.max(0,p.risk)+"/100","Household risk score"],[p.cig.toFixed(1),"Cigarette equivalent of today's air (24 h)"],[p.sens?"Strict":"Standard","Advice level"]].forEach(([a,b])=>{const d=el("div");d.append(el("b","",a),el("span","",b));st.append(d);});
 s.append(st);
 if(hourly){const bi=bestWindow();s.append(el("h3","","Cleanest hours in the next 24 h"));
  const ch=el("div","chart");const mx=Math.max(...hourly.v,50);
  hourly.v.forEach((v,k)=>{const b=el("i",k===bi||k===bi+1?"best":"");b.style.height=(v/mx*100)+"%";b.style.background=band(v)[2];b.title=fmt(hourly.t[k])+": AQI "+v;ch.append(b);});
  s.append(ch);const ax=el("div","axis");ax.append(el("span","",fmt(hourly.t[0])),el("span","",fmt(hourly.t[12])),el("span","",fmt(hourly.t[23])));s.append(ax);
  s.append(el("p","","Best window for a walk or airing the home: "+fmt(hourly.t[bi])+" to "+fmt(hourly.t[bi+1])+" (outlined bars). Bar colours follow the AQI band."));}
 r.append(s);

 const c=el("section","card");c.style.marginBottom="1rem";
 c.append(el("h2","","Today's checklist"));
 const bar=el("div","bar");const fill=el("b");bar.append(fill);const cnt=el("p","ui","");c.append(bar,cnt);
 const key="aqa-"+new Date().toDateString();let saved=[];try{saved=JSON.parse(localStorage.getItem(key)||"[]");}catch(e){}
 const u=el("ul","todo");
 p.todo.forEach((t,k)=>{const li=el("li");const cb=document.createElement("input");cb.type="checkbox";cb.id="t"+k;cb.checked=saved.includes(t);
  const lb=el("label","",t);lb.htmlFor=cb.id;lb.style.fontWeight="400";li.append(cb,lb);u.append(li);
  cb.addEventListener("change",upd);});
 function upd(){const done=p.todo.filter((t,k)=>$("t"+k).checked);fill.style.width=(done.length/p.todo.length*100)+"%";
  cnt.textContent=done.length+" of "+p.todo.length+" done"+(done.length===p.todo.length?". Well done, your family breathed easier today.":"");
  try{localStorage.setItem(key,JSON.stringify(done));}catch(e){}}
 c.append(u);r.append(c);upd();

 const d=el("section","card");
 d.append(list("🚶 Going outside",p.out),list("🌱 Low-emission routines",p.low),list("🏠 Indoor air hacks",p.home));
 const w=el("div","warn");w.append(list("See a doctor if you notice",p.warn));d.append(w);
 const act=el("div","row noprint");act.style.marginTop="1rem";
 const sh=el("button","","Share on WhatsApp"),pr=el("button","","Print plan");
 const band_=band(i.aqi)[1];
 sh.type=pr.type="button";
 sh.onclick=()=>{const msg="Air today: AQI "+i.aqi+" ("+band_+"). "+p.out[0]+" Keep windows closed at peak hours, wear N95 outdoors, no burning. Plan: urban air quality assistant.";window.open("https://wa.me/?text="+encodeURIComponent(msg),"_blank","noopener");};
 pr.onclick=()=>window.print();
 act.append(sh,pr);d.append(act);r.append(d);
 r.scrollIntoView({behavior:"smooth",block:"nearest"});
}

$("aqi").addEventListener("input",e=>{const a=Number(e.target.value);if(a>=0&&a<=500&&e.target.value!=="")setGauge(a);});

$("form").addEventListener("submit",e=>{e.preventDefault();
 const aqi=Number($("aqi").value);if(!isValidAqi(aqi))return;
 const i={aqi,who:[...document.querySelectorAll('input[name=who]:checked')].map(c=>c.value),commute:$("commute").value,cooking:$("cooking").value,heat:$("heat").value,purifier:$("purifier").checked,busy:$("busy").checked};
 setGauge(aqi);render(buildPlan(i),i);});

async function loadAir(lat,lon,label){
 const st=$("status");st.textContent="Loading live air quality…";
 try{const r=await fetch("https://air-quality-api.open-meteo.com/v1/air-quality?latitude="+lat+"&longitude="+lon+"&current=us_aqi&hourly=us_aqi&forecast_days=2&timezone=auto");
  if(!r.ok)throw 0;const d=await r.json();const cur=Math.round(d.current.us_aqi);
  const now=d.current.time;let k=d.hourly.time.findIndex(t=>t>=now);if(k<0)k=0;
  hourly={t:d.hourly.time.slice(k,k+24),v:d.hourly.us_aqi.slice(k,k+24).map(x=>Math.round(x||0))};
  $("aqi").value=cur;setGauge(cur);
  st.textContent="Live US AQI for "+label+" loaded. Edit it if your local monitor differs.";
 }catch(e){hourly=null;st.textContent="Could not load live data. Type the AQI manually.";}}

$("cityBtn").onclick=async()=>{const q=$("city").value.trim();const st=$("status");if(!q){st.textContent="Type a city name first.";return;}
 try{const g=await(await fetch("https://geocoding-api.open-meteo.com/v1/search?count=1&name="+encodeURIComponent(q))).json();
  if(!g.results)throw 0;const x=g.results[0];loadAir(x.latitude,x.longitude,x.name);}catch(e){st.textContent="City not found. Check the spelling or type the AQI.";}};
$("geo").onclick=()=>{const st=$("status");if(!navigator.geolocation){st.textContent="Location is not available. Search your city instead.";return;}
 st.textContent="Finding your location…";
 navigator.geolocation.getCurrentPosition(p=>loadAir(p.coords.latitude,p.coords.longitude,"your location"),()=>{st.textContent="Location blocked. Search your city instead.";});};


const ROOMS=[
 ["Run the chimney or exhaust fan while cooking and for 10 minutes after.","Cook with lids on and avoid deep frying on the worst days.","Move off wood, coal and cow-dung fuel as soon as possible. Until then, cook outdoors or by an open window with children away.","Wet-wipe counters and shelves, since cooking dust and soot settle there."],
 ["Choose the room facing away from the road as the family's clean room.","Seal door and window gaps with draught strips. Close the door when a purifier or DIY box fan is running.","Wash bedding weekly and skip incense and mosquito coils.","Keep a small N95 stock by the door for anyone heading out."],
 ["Check the cleanest hour before leaving and shift non-urgent trips to it.","Combine errands, carpool and switch off the engine when waiting.","Walk or cycle on inner lanes, away from main roads.","In a car, keep windows shut and use recirculation mode in heavy traffic."],
 ["Say no to burning leaves, garbage and wood. Offer blankets or a shared community heater instead.","Report open burning and construction dust to your city helpline.","Plant trees and keep roadside dust down with water sprinkling in your society.","Start a building group chat that shares the morning AQI and one tip."]];
const tp=document.getElementById("tabpanel");
function showTab(i){tp.replaceChildren();const u=document.createElement("ul");ROOMS[i].forEach(t=>{const l=document.createElement("li");l.textContent=t;u.append(l);});tp.append(u);
 document.querySelectorAll(".tabs button").forEach((b,k)=>b.setAttribute("aria-selected",k===i));}
document.querySelectorAll(".tabs button").forEach(b=>b.onclick=()=>showTab(+b.dataset.t));
showTab(0);