let stops = [];
let currentIndex = 0;
let watcherId = null;
let canSpeak = 'speechSynthesis' in window;
let autoPlay = false;
const visited = new Set();
let imageCacheWarmed = false;

function getTrailSetting(key, fallback){
  try{
    if (currentTrail && currentTrail.settings && (key in currentTrail.settings)) return currentTrail.settings[key];
  }catch(e){}
  return fallback;
}

function applyTrailStyle(){
  if (stopCircle && currentTrail){
    stopCircle.setStyle({color: currentTrail.color || '#2b90ff'});
  }
}

function chooseVoice(langHint){
  // Try to find a voice matching langHint or containing the hint
  let vs = speechSynthesis.getVoices();
  if (!vs || !vs.length) return null;
  const hint = (langHint||'').toLowerCase();
  let exact = vs.find(v => v.lang && v.lang.toLowerCase() === hint);
  if (exact) return exact;
  let contains = vs.find(v => (v.lang||'').toLowerCase().includes(hint) || (v.name||'').toLowerCase().includes(hint));
  return contains || vs[0];
}

async function downloadForOffline(){
  const btn = document.getElementById('offlineBtn');
  const status = document.getElementById('offlineStatus');
  if (!navigator.onLine){ status.textContent = 'Offline: connect to download.'; return; }
  if (!stops.length){ status.textContent = 'No stops to cache.'; return; }
  btn.classList.add('downloading');
  status.textContent = 'Downloading…';
  try{
    // Gather assets: page files + trail JSON + images
    const core = ['./','./index.html','./styles.css','./app.js','./manifest.json','./sw.js','./data/trails.json'];
    const trailFile = currentTrail ? [currentTrail.file] : [];
    const imgs = Array.from(new Set(stops.flatMap(s => s.images || [])));
    const all = core.concat(trailFile).concat(imgs);
    // Fetch each to store in SW cache
    let ok = 0;
    for (let i=0;i<all.length;i++){
      const u = all[i];
      try{
        await fetch(u, {mode: (u.startsWith('http')?'no-cors':'cors')});
        ok++;
        status.textContent = `Caching ${ok}/${all.length}`;
      }catch(e){ /* ignore */ }
    }
    status.textContent = '✔ Offline cached';
  } finally {
    setTimeout(()=>btn.classList.remove('downloading'), 400);
  }
}


let map, userMarker, stopMarker, stopCircle, tileLayer;
function initMap(){
  if (!map && window.L){
    map = L.map('map');
    tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    });
    tileLayer.addTo(map);
  }
}

function updateMapForStop(s){
  if (!map || !window.L || !s) return;
  const latlng = [s.lat, s.lng];
  if (!stopMarker){
    stopMarker = L.marker(latlng).addTo(map);
  } else {
    stopMarker.setLatLng(latlng);
  }
  if (!stopCircle){
    stopCircle = L.circle(latlng, {radius: s.radius_m || 60, color:'#2b90ff'}).addTo(map);
  } else {
    stopCircle.setLatLng(latlng);
    stopCircle.setRadius(s.radius_m || 60);
  }
  map.setView(latlng, 17);
}

function updateUserMarker(pos){
  if (!map || !window.L) return;
  const latlng = [pos.coords.latitude, pos.coords.longitude];
  if (!userMarker){
    userMarker = L.marker(latlng, {title:'You'}).addTo(map);
  } else {
    userMarker.setLatLng(latlng);
  }
}


async function loadStops() {
  // warm image cache if online via service worker

  const res = await fetch('stops.json');
  stops = await res.json();
  prefetchImages();
  if (!stops.length) return;
  renderStop(0);
  renderList();
}

function renderStop(i) {
  initMap();
  currentIndex = i;
  const s = stops[i];
  document.getElementById('stopTitle').textContent = s.title;
  document.getElementById('stopText').textContent = s.narration_text || '';
  const imgWrap = document.getElementById('images');
  imgWrap.innerHTML = '';
  updateMapForStop(s);
  (s.images || []).forEach(u => {
    const img = document.createElement('img');
    img.loading = "lazy";
    img.src = u;
    imgWrap.appendChild(img);
  });
}

function renderList() {
  const ol = document.getElementById('stopList');
  ol.innerHTML = '';
  stops.forEach((s, idx) => {
    const li = document.createElement('li');
    li.textContent = `${s.id}. ${s.title}`;
    li.onclick = () => renderStop(idx);
    ol.appendChild(li);
  });
}

function metersBetween(lat1,lng1,lat2,lng2){
  const R=6371000; const toRad=(d)=>d*Math.PI/180;
  const dLat=toRad(lat2-lat1), dLng=toRad(lng2-lng1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*Math.sin(dLng/2)**2;
  return 2*R*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}

function updateDistance(pos){
  if (!stops.length) return;
  const s = stops[currentIndex];
  const d = metersBetween(pos.coords.latitude, pos.coords.longitude, s.lat, s.lng);
  const arriveRadius = s.radius_m || getTrailSetting('default_radius_m', 60);
  const el = document.getElementById('distanceInfo');
  el.textContent = `Distance to "${s.title}": ${d.toFixed(0)} m`;
  if (d <= arriveRadius) {
    el.textContent += " • You’re here!";
    if (autoPlay && !visited.has(s.id)) {
      visited.add(s.id);
      const line = s.narration_text || s.title;
      if (line) speak(line);
    }
  }
}

function startGPS(){
  if (!('geolocation' in navigator)) {
    document.getElementById('gpsStatus').textContent = "❌ GPS not available";
    return;
  }
  watcherId = navigator.geolocation.watchPosition(
    (pos)=>{
      document.getElementById('gpsStatus').textContent = "📍 GPS active";
      updateUserMarker(pos);
      updateDistance(pos);
    },
    (err)=>{
      document.getElementById('gpsStatus').textContent = "⚠️ GPS error: " + err.message;
    },
    { enableHighAccuracy:true, maximumAge:5000, timeout:10000 }
  );
}

function stopGPS(){
  if (watcherId) navigator.geolocation.clearWatch(watcherId);
  watcherId = null;
}

function speak(text){
  if (!canSpeak) return alert('Text-to-speech not supported in this browser.');
  const utter = new SpeechSynthesisUtterance(text);
  const lang = getTrailSetting('voice', 'en-US');
  const rate = getTrailSetting('rate', 1.0);
  utter.lang = lang;
  utter.rate = rate;
  const v = chooseVoice(lang);
  if (v) utter.voice = v;
  speechSynthesis.cancel();
  speechSynthesis.speak(utter);
}

document.getElementById('prevBtn').onclick = ()=>{
  if (!stops.length) return;
  const i = (currentIndex - 1 + stops.length) % stops.length;
  renderStop(i);
};
document.getElementById('nextBtn').onclick = ()=>{
  if (!stops.length) return;
  const i = (currentIndex + 1) % stops.length;
  renderStop(i);
};
document.getElementById('playBtn').onclick = ()=>{
  const s = stops[currentIndex];
  speak(s.narration_text || s.title);
};

// PWA install prompt
let deferredPrompt;
window.addEventListener('beforeinstallprompt', (e)=>{
  e.preventDefault(); deferredPrompt = e;
  const btn = document.getElementById('installBtn');
  btn.hidden = false;
  btn.onclick = async ()=>{
    btn.hidden = true;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
  };
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', ()=>{
    navigator.serviceWorker.register('sw.js');
  });
}


const startBtn = document.getElementById('startBtn');
startBtn.onclick = ()=>{
  autoPlay = !autoPlay;
  startBtn.classList.toggle('active', autoPlay);
  startBtn.textContent = autoPlay ? '🔊 Auto‑narration ON' : '🔇 Auto‑narration OFF';
  if (autoPlay && canSpeak){
    try{
      // Prime iOS audio with a very short utterance
      const priming = new SpeechSynthesisUtterance('Tour started');
      priming.lang = 'en-US';
      priming.rate = 1.0;
      speechSynthesis.cancel();
      speechSynthesis.speak(priming);
    }catch(e){}
  }
};

window.addEventListener('online', ()=>{
  document.getElementById('connectionStatus').textContent = "📶 Online";
});
window.addEventListener('offline', ()=>{
  document.getElementById('connectionStatus').textContent = "📴 Offline (cached)";
});


async function prefetchImages(){
  if (imageCacheWarmed) return;
  imageCacheWarmed = true;
  if (!('serviceWorker' in navigator)) return;
  if (!navigator.onLine) return;
  try {
    const all = (stops||[]).flatMap(s => s.images || []);
    const unique = Array.from(new Set(all));
    await Promise.all(unique.map(u => fetch(u, {mode:'no-cors'}).catch(()=>{})));
  } catch(e){}
}

initMap();
loadStops();
startGPS();

if ('speechSynthesis' in window){ speechSynthesis.onvoiceschanged = ()=>{}; }
