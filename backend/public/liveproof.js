/* LiveProof: live camera + GPS field evidence (volunteer + admin screens). Loaded after app.js. */
let FOCUS=null,LP_REPORT=null,LPA_REPORT=null;
const LPS={SUBMITTED:["Submitted","wait"],UNDER_REVIEW:["Under review","wait"],VERIFIED:["Verified","ok"],REJECTED:["Rejected","bad"]};
const pill=s=>`<span class="chip ${LPS[s][1]}">${LPS[s][0]}</span>`,fmt=d=>new Date(d).toLocaleString();
// Collects GPS readings and keeps the most accurate one (stops early when accuracy <= good metres).
function bestFix(ms=9000,good=500){return new Promise(res=>{bestFix.err=0;if(!navigator.geolocation){bestFix.err=2;return res(null)}let best=null,done=false,id;
 const fin=()=>{if(done)return;done=true;navigator.geolocation.clearWatch(id);clearTimeout(t);res(best)},t=setTimeout(fin,ms);
 id=navigator.geolocation.watchPosition(p=>{const c=p.coords;if(!best||c.accuracy<best.acc)best={lat:c.latitude,lng:c.longitude,acc:c.accuracy,ts:Date.now()};if(best.acc<=good)fin()},er=>{bestFix.err=er.code;fin()},{enableHighAccuracy:true,maximumAge:0,timeout:ms})})}
function lpMap(el,lat,lng,acc){const m=L.map(el).setView([lat,lng],17);L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"Ã‚&copy; OpenStreetMap",maxZoom:19}).addTo(m);
 L.circle([lat,lng],{radius:Math.max(acc||10,8),color:"#dc2626",weight:2,fillColor:"#dc2626",fillOpacity:.15}).addTo(m);L.circleMarker([lat,lng],{radius:9,color:"#fff",weight:2,fillColor:"#dc2626",fillOpacity:1}).addTo(m);return m}
function lpDetail(x,admin){const id="m"+Math.random().toString(36).slice(2,8),img=k=>`/api/liveproof/${x.id}/image/${k}`;
 const h=`<div class="c"><h2>${esc(x.ref)} ${pill(x.status)}</h2>
 <div class="imgs"><figure><img src="${img("evidence")}" alt="Evidence photo"><figcaption>Evidence image (client-generated overlay)</figcaption></figure><figure><img src="${img("original")}" alt="Original photo"><figcaption>Original captured image</figcaption></figure></div>
 <dl class="kv"><dt>Volunteer</dt><dd>${esc(x.volunteer?.name||"")}</dd><dt>Category</dt><dd>${CATS[x.activityType]||x.activityType}</dd><dt>Latitude</dt><dd>${x.latitude.toFixed(6)}</dd><dt>Longitude</dt><dd>${x.longitude.toFixed(6)}</dd><dt>GPS accuracy</dt><dd>Ã‚+/-${Math.round(x.gpsAccuracy)} m</dd>
 <dt>Captured (device)</dt><dd>${fmt(x.captureTimestamp)}</dd><dt>Received (server)</dt><dd>${fmt(x.serverTimestamp)}</dd>${x.description?`<dt>Description</dt><dd>${esc(x.description)}</dd>`:""}
 ${x.report?`<dt>Pollution report</dt><dd>${CATS[x.report.category]} Ã‚ |  ${x.report.status.replace(/_/g," ")}${x.report.address?" Ã‚ |  "+esc(x.report.address):""}</dd>`:""}
 ${x.verifiedAt?`<dt>Decision</dt><dd>${esc(x.verifiedBy||"")} Ã‚ |  ${fmt(x.verifiedAt)}</dd>`:""}${x.adminRemarks?`<dt>Remarks</dt><dd>${esc(x.adminRemarks)}</dd>`:""}</dl>
 <small>Location comes from the device GPS and is recorded as evidence for review. It is not independent proof of physical presence.</small>
 <div id="${id}" style="height:300px;margin-top:12px;border-radius:12px;border:1px solid var(--line)"></div>${admin?`<h3>Review</h3><textarea id="rm" rows="2" placeholder="Verification remarks (required to reject)">${esc(x.adminRemarks||"")}</textarea><div class="bar"><button class="a" data-s="UNDER_REVIEW">Mark under review</button><button data-s="VERIFIED">Ã¢Å“â€ Verify</button><button class="dng" data-s="REJECTED">Ã¢Å“â€¢ Reject</button></div>`:""}</div>`;
 return{h,init:()=>setTimeout(()=>{const m=lpMap(id,x.latitude,x.longitude,x.gpsAccuracy);setTimeout(()=>m.invalidateSize(),200)})}}
routes.liveproof=async()=>{const{items}=await api("/liveproof/mine");let tab="ALL";
 const T=[["ALL","All",()=>1],["P","Pending",x=>["SUBMITTED","UNDER_REVIEW"].includes(x.status)],["VERIFIED","Verified",x=>x.status==="VERIFIED"],["REJECTED","Rejected",x=>x.status==="REJECTED"]];
 const w=H(`<div><div class="c"><h2>My evidence</h2><p class="sub">Review reports you submitted and their verification status.</p><button class="big" id="st">Ã°Å¸â€œÂ¸ Submit a live report</button></div><div class="c"><h3 style="margin-top:0">Submitted reports</h3><div class="steps" id="tb"></div><div id="ls"></div></div><div id="dt"></div></div>`,{"#st":()=>{LP_REPORT=null;go("lpnew")}});
 const draw=()=>{w.querySelector("#tb").innerHTML=T.map(([k,l,f])=>`<button class="sm ${tab===k?"":"a"}" data-k="${k}">${l} (${items.filter(f).length})</button>`).join("");
  w.querySelectorAll("#tb button").forEach(b=>b.onclick=()=>{tab=b.dataset.k;draw()});const f=T.find(t=>t[0]===tab)[2],l=items.filter(f);
  w.querySelector("#ls").innerHTML=l.map(x=>`<div class="r"><span><b>${esc(x.ref)}</b> ${pill(x.status)}<br><small>${CATS[x.activityType]} Ã‚ |  ${fmt(x.serverTimestamp)} Ã‚ |  Ã‚+/-${Math.round(x.gpsAccuracy)} m</small></span><button class="a sm" data-i="${x.id}">Details</button></div>`).join("")||"<small>No evidence here yet.</small>";
  w.querySelectorAll("#ls button").forEach(b=>b.onclick=()=>run(async()=>{const x=(await api("/liveproof/"+b.dataset.i)).evidence,d=lpDetail(x,false),s=w.querySelector("#dt");s.innerHTML=d.h;d.init();s.scrollIntoView({behavior:"smooth"})}))};
 draw();return w};
routes.lpnew=async()=>{
 const cfg=await api("/liveproof/config"),MAXA=cfg.maxAccuracyM,name=U.profile?.fullName||"Volunteer";
 let stream=null,facing="environment",live=null,fix=null,locked=false,orig=null,origBlob=null,evBlob=null,evUrl=null,capAt=null,wid=null,map,mk,circ,busy=false,key=crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2);
 const stopStream=()=>{stream?.getTracks().forEach(t=>t.stop());stream=null},stopGPS=()=>{if(wid!=null){navigator.geolocation?.clearWatch(wid);wid=null}},stopAll=()=>{stopStream();stopGPS()};
 addEventListener("hashchange",stopAll,{once:true});addEventListener("pagehide",stopAll,{once:true});
 const e=H(`<div><div class="c"><h2>Submit a live report</h2><p class="sub">Use the camera and your live GPS location to report pollution.</p><div class="steps" id="sp">${["Capture","Locate","Submit"].map((s,i)=>`<div class="stp">0${i+1} ${s}</div>`).join("")}</div>
  <dl class="kv"><dt>Volunteer</dt><dd>${esc(name)}</dd><dt>Volunteer ID</dt><dd>${esc(String(U.id).slice(0,8).toUpperCase())}</dd></dl>
  <label>What did you find?<select id="cat">${Object.entries(CATS).map(([k,v])=>`<option value="${k}">${v}</option>`).join("")}</select></label>
  <label>Description (optional)<textarea id="desc" rows="2" maxlength="1000"></textarea></label></div>
 <div class="c"><h3 style="margin-top:0">Live camera</h3>${isSecureContext?"":`<div class="err">Camera and GPS need HTTPS (or localhost). Open this site over HTTPS.</div>`}
  <div class="cam"><video id="vid" playsinline muted autoplay hidden></video><img id="shot" alt="Captured evidence" hidden><span class="live" id="live" hidden>LIVE</span><div class="ph" id="ph"><span class="ic">Ã°Å¸â€œ | </span><p>Open the live camera. Gallery photos are not accepted for LiveProof.</p></div></div>
  <div class="err" id="ce" hidden></div>
  <div class="bar" id="b0"><button id="open">Ã°Å¸â€œ |  Open live camera</button></div>
  <div class="bar" id="b1" hidden><button class="a" id="flip">Ã°Å¸â€â€ž Switch camera</button><button class="shutter" id="snap" aria-label="Capture photo"></button><button class="a" id="shut">Ã¢Å“â€¢ Close</button></div>
  <div class="bar" id="b2" hidden><button class="a" id="retake">Ã¢â€ Âº Retake</button></div></div>
 <div class="c"><div class="gps"><h4>LIVE LOCATION</h4><div id="gst" class="chip wait">Acquiring GPSÃ¢â‚¬Â¦</div><dl class="kv"><dt>Latitude</dt><dd id="la">WaitingÃ¢â‚¬Â¦</dd><dt>Longitude</dt><dd id="lo">WaitingÃ¢â‚¬Â¦</dd><dt>Accuracy</dt><dd id="ac">WaitingÃ¢â‚¬Â¦</dd><dt>Acquired</dt><dd id="tt">WaitingÃ¢â‚¬Â¦</dd><dt>Status</dt><dd id="vs">Waiting for GPS</dd></dl><button class="a sm" id="rl" style="background:#fff">Ã¢â€ Â» Retry location</button></div>
  <div id="map" style="height:280px"></div><small>Allowed accuracy: Ã‚+/-${MAXA} m. Browser GPS is recorded as evidence; it is not independent proof of presence.</small></div>
 <div class="c" id="ev" hidden><h3 style="margin-top:0">Report preview</h3><img id="evi" alt="Report evidence" style="width:100%;border-radius:12px"><button class="big" id="sub" disabled>Submit live report</button><small id="why"></small></div><div id="mo"></div></div>`,{
  "#open":()=>openCam(),"#flip":async()=>{facing=facing==="environment"?"user":"environment";await openCam()},"#shut":()=>closeCam(),"#snap":()=>snap(),"#retake":async()=>{reset();await openCam()},
  "#rl":()=>retryLoc(),"#sub":()=>confirmSubmit()});
 const q=s=>e.querySelector(s),show=(s,v)=>q(s).hidden=!v;
 const cur=()=>locked?fix:live,okAcc=f=>f&&f.acc<=MAXA;
 function ui(){const f=cur(),photo=!!evBlob;
  [photo,!!f,photo&&okAcc(f)].forEach((v,i)=>{const s=q("#sp").children[i];s.className="stp"+(v?" on":"")});
  const g=q("#gst");if(f){g.className="chip "+(okAcc(f)?"ok":"wait");g.textContent=okAcc(f)?"GPS Connected":"Low accuracy";q("#la").textContent=f.lat.toFixed(6);q("#lo").textContent=f.lng.toFixed(6);q("#ac").textContent="Ã‚+/-"+Math.round(f.acc)+" m";q("#tt").textContent=fmt(f.ts);
   q("#vs").textContent=okAcc(f)?"Location acquired":`Accuracy is worse than Ã‚+/-${MAXA} m. Move to open sky and tap Retry location.`;
   if(map){mk?mk.setLatLng([f.lat,f.lng]):(mk=L.circleMarker([f.lat,f.lng],{radius:9,color:"#fff",weight:2,fillColor:"#dc2626",fillOpacity:1}).addTo(map));circ&&map.removeLayer(circ);circ=L.circle([f.lat,f.lng],{radius:Math.max(f.acc,8),color:"#dc2626",weight:2,fillColor:"#dc2626",fillOpacity:.15}).addTo(map);if(!map._z||locked){map.setView([f.lat,f.lng],17);map._z=1}}}
  const b=q("#sub"),why=!photo?"Capture a live photo first.":!f?"Waiting for GPS location.":!okAcc(f)?`GPS accuracy Ã‚+/-${Math.round(f.acc)} m is above the Ã‚+/-${MAXA} m limit.`:"";b.disabled=!!why||busy;q("#why").textContent=why}
 function startWatch(){if(!navigator.geolocation){q("#gst").className="chip bad";q("#gst").textContent="GPS unavailable";q("#vs").textContent="This device does not support location.";return}if(wid!=null)return;
  wid=navigator.geolocation.watchPosition(p=>{live={lat:p.coords.latitude,lng:p.coords.longitude,acc:p.coords.accuracy,ts:Date.now()};ui()},er=>{live=null;const g=q("#gst");g.className="chip bad";g.textContent=er.code===1?"Permission denied":"GPS unavailable";q("#vs").textContent=er.code===1?"Allow precise location for this site in browser settings, then tap Retry location.":"Could not read GPS. Go outdoors and tap Retry location.";ui()},{enableHighAccuracy:true,maximumAge:0,timeout:20000})}
 async function retryLoc(){stopGPS();q("#gst").className="chip wait";q("#gst").textContent="Acquiring GPSÃ¢â‚¬Â¦";const f=await bestFix(10000,MAXA);if(f){if(locked){fix=f;await stamp()}else live=f;startWatch()}else{const g=q("#gst");g.className="chip bad";g.textContent=bestFix.err===1?"Permission denied":"GPS unavailable";q("#vs").textContent=bestFix.err===1?"Allow precise location for this site in browser settings.":"Could not get a GPS fix. Try outdoors."}ui()}
 async function openCam(){q("#ce").hidden=true;if(!navigator.mediaDevices?.getUserMedia){q("#ce").hidden=false;q("#ce").textContent="Live camera is not available here. Use HTTPS or localhost in a browser with camera support.";return}
  stopStream();try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing},width:{ideal:1280},height:{ideal:960}},audio:false})}catch(x){const c=q("#ce");c.hidden=false;c.textContent=x.name==="NotAllowedError"?"Camera permission denied. Tap the lock icon in the address bar, allow Camera, then press Open live camera.":x.name==="NotFoundError"?"No camera was found on this device.":"The camera could not be started. Close other apps using it and try again.";return}
  const v=q("#vid");v.srcObject=stream;await v.play().catch(()=>{});v.style.transform=facing==="user"?"scaleX(-1)":"";["#vid","#live"].forEach(s=>show(s,1));["#shot","#ph","#b0","#b2"].forEach(s=>show(s,0));show("#b1",1);startWatch()}
 function closeCam(){stopStream();["#vid","#live","#b1"].forEach(s=>show(s,0));show("#b0",!evBlob);show("#ph",!evBlob);show("#shot",!!evBlob);show("#b2",!!evBlob)}
 function reset(){stopStream();orig=origBlob=evBlob=null;locked=false;fix=null;capAt=null;key=crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2);show("#ev",0);show("#shot",0);startWatch();ui()}
 const stamp=()=>new Promise(r=>{const w=orig.width,h=orig.height,c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d");x.drawImage(orig,0,0);
  const d=capAt,Ls=["THAMIRABARANI GUARDIAN","LIVE FIELD EVIDENCE","Volunteer: "+name,"Date: "+d.toLocaleDateString(),"Time: "+d.toLocaleTimeString(),"Latitude: "+(fix?fix.lat.toFixed(6):"unavailable"),"Longitude: "+(fix?fix.lng.toFixed(6):"unavailable"),"GPS Accuracy: "+(fix?Math.round(fix.acc)+" meters":"unavailable")];
  const fs=Math.max(12,Math.round(w/52)),lh=fs*1.45,pw=Math.min(w,fs*19),ph=lh*Ls.length+fs;x.fillStyle="rgba(16,61,48,.8)";x.fillRect(0,h-ph,pw,ph);x.fillStyle="#D5AC60";x.fillRect(0,h-ph,fs*.3,ph);x.textBaseline="top";
  Ls.forEach((t,i)=>{x.fillStyle=i<2?"#D5AC60":"#fff";x.font=`${i<2?700:500} ${fs}px sans-serif`;x.fillText(t,fs*.8,h-ph+fs*.5+i*lh,pw-fs)});
  c.toBlob(b=>{evBlob=b;if(evUrl)URL.revokeObjectURL(evUrl);evUrl=URL.createObjectURL(b);q("#shot").src=evUrl;q("#evi").src=evUrl;show("#ev",1);r()},"image/jpeg",.88)});
 async function snap(){const v=q("#vid");if(!v.videoWidth)throw new Error("Camera is not ready yet");const sb=q("#snap");sb.disabled=true;try{
  const sc=Math.min(1,1280/v.videoWidth),c=document.createElement("canvas");c.width=Math.round(v.videoWidth*sc);c.height=Math.round(v.videoHeight*sc);c.getContext("2d").drawImage(v,0,0,c.width,c.height);orig=c;capAt=new Date();
  origBlob=await new Promise(r=>c.toBlob(r,"image/jpeg",.92));if(!origBlob)throw new Error("Could not capture the photo");
  q("#gst").className="chip wait";q("#gst").textContent="Locking precise GPSÃ¢â‚¬Â¦";const f=await bestFix(9000,MAXA)||(live&&Date.now()-live.ts<30000?live:null);fix=f;locked=!!f;
  await stamp();closeCam();show("#ph",0);show("#shot",1);show("#b2",1);ui();if(!f)toast("Photo captured, but GPS is missing. Tap Retry location.");else if(!okAcc(f))toast(`GPS accuracy Ã‚+/-${Math.round(f.acc)} m is too low. Move to open sky and tap Retry location.`);else toast("Live photo captured and location locked");e.scrollIntoView?.()}finally{sb.disabled=false}}
 function confirmSubmit(){const f=fix,m=q("#mo");if(!evBlob||!origBlob||!f||!okAcc(f)){toast("Capture a live photo and acquire valid GPS before submitting");return}m.innerHTML=`<div class="modal"><div><h3 style="margin-top:0">Confirm live report</h3><img src="${evUrl}" alt="" style="width:100%;border-radius:12px"><dl class="kv"><dt>Volunteer</dt><dd>${esc(name)}</dd><dt>Category</dt><dd>${CATS[q("#cat").value]}</dd><dt>Captured</dt><dd>${fmt(capAt)}</dd><dt>Latitude</dt><dd>${f.lat.toFixed(6)}</dd><dt>Longitude</dt><dd>${f.lng.toFixed(6)}</dd><dt>Accuracy</dt><dd>Ã‚+/-${Math.round(f.acc)} m</dd></dl><div class="bar"><button type="button" class="a" id="no">Cancel</button><button type="button" id="yes">Confirm &amp; submit</button></div></div></div>`;
  m.querySelector("#no").onclick=()=>m.innerHTML="";
  m.querySelector("#yes").onclick=async()=>{
   const yes=m.querySelector("#yes"),no=m.querySelector("#no");yes.disabled=true;no.disabled=true;yes.textContent="Submitting...";
   try{await submit();m.innerHTML=""}
   catch(x){
    const message=x.message+(x.data?.fields?": "+Object.values(x.data.fields).flat().join(", "):"");
    let err=m.querySelector("#submitError");if(!err){err=document.createElement("p");err.id="submitError";err.className="err";m.querySelector(".modal > div").insertBefore(err,m.querySelector(".bar"))}
    err.textContent=message;yes.disabled=false;no.disabled=false;yes.textContent="Retry submission";
   }
  }}
 async function submit(){if(busy)return;if(!evBlob||!origBlob)throw new Error("Capture a live photo first");if(!fix||!okAcc(fix))throw new Error("A valid GPS location within the accuracy limit is required");if(!navigator.onLine)throw new Error("You are offline. Reconnect and submit again. Your capture is kept.");
  busy=true;ui();const fd=new FormData();fd.append("original",origBlob,"original.jpg");fd.append("evidence",evBlob,"evidence.jpg");fd.append("latitude",fix.lat);fd.append("longitude",fix.lng);fd.append("accuracy",fix.acc);fd.append("capturedAt",capAt.toISOString());fd.append("activityType",q("#cat").value);fd.append("clientKey",key);
  if(q("#desc").value.trim())fd.append("description",q("#desc").value.trim());
  try{const r=await api("/liveproof",{body:fd});stopAll();LP_REPORT=null;const x=r.evidence;
   e.replaceChildren(H(`<div class="c" style="text-align:center"><div style="font-size:54px">Ã¢Å“â€¦</div><h2>Evidence submitted</h2><p class="sub">Your evidence is now awaiting administrator verification.</p><div class="chip ok" style="font-size:16px">Reference ${esc(x.ref)}</div><p><small>Received by server: ${fmt(x.serverTimestamp)}</small></p><div class="bar"><button id="vw">View details</button><button class="a" id="an">Start another</button><button class="a" id="my">My evidence</button></div></div>`,{"#vw":()=>{go("liveproof")},"#an":()=>{go("liveproof");setTimeout(()=>go("lpnew"))},"#my":()=>go("liveproof")}))}
  catch(x){if(x instanceof TypeError)throw new Error("Network error. Your capture is kept. Check the connection and submit again.");throw x}finally{busy=false}}
 setTimeout(()=>{map=L.map("map").setView([8.7,77.7],9);L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"Ã‚&copy; OpenStreetMap",maxZoom:19}).addTo(map);startWatch();ui()});return e};
routes.lpadmin=async()=>{if(U.role!=="ADMINISTRATOR")throw new Error("Administrators only");
 const w=H(`<div><div class="c"><h2>Submitted pollution reports</h2><div id="reports"></div></div><div class="c"><h2>Submitted live evidence</h2><div id="evidence"></div><div id="evidenceDetail"></div></div><div class="c"><h2>Accept/reject history</h2><div id="reviewHistory"></div></div></div>`);
 async function load(){
  const[{items:reports},{items:evidence},{items:history}]=await Promise.all([api("/admin/reports"),api("/liveproof/admin"),api("/admin/reports/review-history")]);
  const submitted=reports.filter(r=>["SUBMITTED","UNDER_VERIFICATION"].includes(r.status));
  w.querySelector("#reports").innerHTML=submitted.map(r=>`<div class="r"><span><b>${esc(r.description||CATS[r.category]+" report")}</b><br><small>${esc(r.reporter.profile?.fullName||r.reporter.email)}  |  ${CATS[r.category]}  |  ${new Date(r.createdAt).toLocaleString()}  |  ${r.location.latitude.toFixed(5)}, ${r.location.longitude.toFixed(5)}</small>${r.photoUrls?.length?`<br><a target="_blank" href="/api/reports/${encodeURIComponent(r.id)}/photo/0">View submitted photo</a>`:""}</span><span><button class="rv" data-i="${r.id}" data-s="VERIFIED">Verify</button> <button class="a rv" data-i="${r.id}" data-s="CLOSED">Reject</button></span></div>`).join("")||"<small>No submitted pollution reports.</small>";
  w.querySelectorAll(".rv").forEach(b=>b.onclick=()=>run(async()=>{const status=b.dataset.s;await api(`/reports/${b.dataset.i}/status`,{method:"PATCH",body:{status}});toast(status==="VERIFIED"?"Report verified":"Report rejected");await load()}));
  const pending=evidence.filter(x=>["SUBMITTED","UNDER_REVIEW"].includes(x.status));
  w.querySelector("#evidence").innerHTML=pending.map(x=>`<div class="r"><span><b>${esc(x.ref)}</b> ${pill(x.status)}<br><small>${esc(x.volunteer?.name||"Volunteer")}  |  ${CATS[x.activityType]}  |  ${fmt(x.serverTimestamp)}  |  +/-${Math.round(x.gpsAccuracy)} m</small></span><button class="a sm evdetail" data-i="${x.id}">Review details</button></div>`).join("")||"<small>No submitted live evidence.</small>";
  w.querySelectorAll(".evdetail").forEach(b=>{
   b.onclick=()=>{
    const x=pending.find(e=>e.id===b.dataset.i),d=lpDetail(x,true),slot=w.querySelector("#evidenceDetail");
    slot.innerHTML=d.h;d.init();
    slot.querySelectorAll("[data-s]").forEach(action=>{
     action.onclick=()=>run(async()=>{
      const status=action.dataset.s,remarks=slot.querySelector("#rm")?.value;
      if(status==="REJECTED"&&!remarks?.trim())throw new Error("Add remarks before rejecting evidence");
      await api(`/liveproof/${x.id}/review`,{method:"PATCH",body:{status,remarks}});
      toast(`Evidence ${status.toLowerCase().replace("_"," ")}`);await load();
     });
    });
    slot.scrollIntoView({behavior:"smooth",block:"start"});
   };
  });
  w.querySelector("#reviewHistory").innerHTML=history.map(h=>{const status=h.meta?.status||"Updated",accepted=status==="VERIFIED",rejected=["REJECTED","CLOSED"].includes(status),result=accepted?"Accepted":rejected?"Rejected":status.replace(/_/g," "),report=reports.find(r=>r.id===h.entityId),live=evidence.find(x=>x.id===h.entityId),subject=report?(report.description||`${CATS[report.category]} report`):live?`Live evidence ${live.ref}`:`Report ${h.entityId}`;return`<div class="r"><span><b>${esc(result)}</b><br><small>${esc(subject)}  |  ${esc(h.actor?.email||"Administrator")}  |  ${new Date(h.createdAt).toLocaleString()}</small></span></div>`}).join("")||"<small>No review decisions yet.</small>";
 }
 await load();return w;
};
