/* Pure logic for the Urban Air Quality Assistant (no DOM access, fully unit-tested). */
(function (root, factory) {
  "use strict";
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.AirLogic = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
/** CPCB AQI bands: [upper limit, label, colour]. */
const BANDS=[[50,"Good","#2f9e44"],[100,"Satisfactory","#66a80f"],[200,"Moderate","#e67700"],[300,"Poor","#e8590c"],[400,"Very poor","#c2255c"],[500,"Severe","#862e9c"]];
/** @param {number} a AQI @returns {Array} matching band */
const band=a=>BANDS.find(b=>a<=b[0])||BANDS[5];
/** Approximate PM2.5 (ug/m3) from an AQI value using US EPA breakpoints. @param {number} a */
function pm25(a){const t=[[0,50,0,12],[51,100,12.1,35.4],[101,150,35.5,55.4],[151,200,55.5,150.4],[201,300,150.5,250.4],[301,500,250.5,500.4]];
 const r=t.find(x=>a<=x[1])||t[5];return r[2]+(a-r[0])*(r[3]-r[2])/(r[1]-r[0]);}
/**
 * Build a personalised plan.
 * @param {{aqi:number,who:string[],commute:string,cooking:string,heat:string,purifier:boolean,busy:boolean}} i
 * @returns {{out:string[],low:string[],home:string[],todo:string[],warn:string[],sens:boolean,cig:number,pm:number,risk:number}}
 */
function buildPlan(i){
 const sens=i.who.length>0,lvl=i.aqi+(sens?100:0),pm=pm25(i.aqi);
 const cig=pm/22; // Berkeley Earth rule of thumb: ~22 ug/m3 PM2.5 for 24h ≈ 1 cigarette
 const risk=Math.max(0,Math.min(100,Math.round(lvl/5)+(i.busy?5:0)+(i.cooking==="biomass"?5:0)+(i.heat==="burn"?5:0)-(i.purifier?8:0)));
 const out=[],low=[],home=[],todo=[],warn=["Cough or wheeze that keeps getting worse","Chest tightness or breathlessness at rest","Dizziness, unusual tiredness or headache that does not ease indoors"];
 // Outdoors
 if(lvl<=100)out.push("Normal outdoor play and exercise are fine today.");
 else if(lvl<=200)out.push("Keep outdoor exercise light and short. Prefer the cleanest hours shown in the chart.");
 else if(lvl<=300)out.push("Shift workouts, PE and play indoors. Keep outings short and essential.");
 else out.push("No outdoor exercise today. Step out only when essential.");
 if(lvl>150){out.push("Wear a snug N95/FFP2 mask outdoors. Cloth and surgical masks filter little PM2.5. Check for gaps at the nose and cheeks.");
  out.push("Avoid early morning and after sunset, when smog is trapped close to the ground.");}
 if(lvl>150&&i.who.includes("children"))out.push("Children: use school-bus or car windows closed; choose indoor games at break time if the school allows.");
 // Routines
 const cm={car:"Carpool or merge errands into one trip, and switch off the engine at waits. Idling adds fine particles right where children stand.",bike:"Keep the PUC certificate valid and tyres inflated for cleaner combustion. Wear an N95 on poor days.",transit:"Metro or bus is the lowest-emission choice per person. Wear a mask in crowded stations on poor days.",walk:"Walk on inner lanes and through parks, a street or two away from main roads where PM2.5 is highest."};
 low.push(cm[i.commute]);
 if(i.cooking==="biomass")low.push("Move toward LPG or induction (check PM Ujjwala or local subsidy options). Meanwhile cook outdoors or near an open window, with children out of the kitchen.");
 if(i.cooking==="lpg")low.push("Run the chimney or exhaust fan during and 10 minutes after cooking. Frying and tadka release the most particles.");
 if(i.cooking==="induction")low.push("Induction is the cleanest option. Still use the exhaust fan when frying.");
 if(i.heat==="burn")low.push("Stop burning wood, coal, leaves or waste for warmth. Use layers, hot water bottles or a thermostat-controlled electric heater instead. Neighbourhood bonfires are a major winter smog source.");
 if(i.heat==="electric")low.push("Use a heater with a thermostat, and warm only the room in use.");
 low.push("Join a building or street pledge: no leaf or garbage burning, no firecrackers, and report open burning to your city helpline.");
 low.push("Switch off lights and appliances you are not using. Less power demand means less coal burnt in the grid.");
 // Indoor
 if(lvl>150){home.push("Keep windows shut in the morning and evening. Seal gaps with draught strips or rolled damp towels.");
  home.push("Air the home for 5–10 minutes at the cleanest hour of the day, then close up again.");}
 else home.push("Open windows for 10–15 minutes in the afternoon for fresh air.");
 home.push("Wet-mop and wipe surfaces. Dry sweeping lifts settled dust back into the air.");
 home.push("Skip incense, mosquito coils, candles and room sprays on bad days.");
 home.push("Keep indoor plants as a bonus, but do not rely on them. They do not clean air meaningfully at home scale.");
 home.push("Wash bedding weekly and clean AC and exhaust fan filters monthly.");
 if(i.purifier){home.push("Run the purifier in the bedroom with doors closed. Use the highest speed for 30 minutes after cooking.");home.push("Replace the filter when the indicator says so, since smog season clogs it faster.");}
 else if(lvl>200)home.push("No purifier? Build a Corsi-Rosenthal box: a box fan with 4 MERV-13 filters taped around it. It costs a fraction of a purifier and cuts indoor PM2.5 noticeably.");
 if(i.busy)home.push("Your home is near a busy road. Use the room facing away from traffic as the family's clean room.");
 if(i.who.includes("asthma"))warn.unshift("Reliever inhaler not helping as usual. Keep it within reach and follow your doctor's action plan.");
 if(i.who.includes("pregnant"))home.push("Pregnant member: stay in the cleanest room on poor days and avoid kitchen fumes.");
 if(i.who.includes("elderly"))out.push("Elderly members: take morning walks indoors or on a covered terrace on poor days.");
 // Checklist
 todo.push("Check today's AQI before leaving home");
 if(lvl>150)todo.push("Keep an N95 mask in each family bag");
 todo.push(lvl>150?"Close windows; air the home once at the cleanest hour":"Air the home for 10–15 min this afternoon");
 todo.push("Wet-mop floors instead of dry sweeping");
 todo.push(i.cooking==="induction"?"Use the exhaust fan while frying":"Run the exhaust fan or chimney while cooking");
 if(i.purifier)todo.push("Run purifier in the bedroom tonight");
 todo.push("No burning of leaves, waste or wood at home");
 if(i.commute==="car")todo.push("Combine errands into one trip");
 return{out,low,home,todo,warn,sens,cig,pm,risk};
}

/**
 * Index of the cleanest 2-hour window in a list of hourly AQI values.
 * @param {number[]} v hourly AQI values
 * @returns {number|null} start index, or null when fewer than 2 values
 */
function bestWindowIndex(v){
  if(!Array.isArray(v)||v.length<2)return null;
  let bi=0,bs=Infinity;
  for(let k=0;k<v.length-1;k++){const s=v[k]+v[k+1];if(s<bs){bs=s;bi=k;}}
  return bi;
}
/** Validate an AQI value typed by a user. @returns {boolean} */
function isValidAqi(a){return typeof a==="number"&&Number.isFinite(a)&&a>=0&&a<=500;}

  return { BANDS, band, pm25, buildPlan, bestWindowIndex, isValidAqi };
});