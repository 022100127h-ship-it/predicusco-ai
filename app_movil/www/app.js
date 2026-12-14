/* app.js — PrediCusco AI (orientado al conductor): tema, GPS auto en vivo,
   fecha/hora/velocidad del dispositivo y predicción automática on-device. */
(function () {
  "use strict";

  let modelo = null, sectores = [];
  let map = null, userMarker = null, userCircle = null;
  const sectorMarkers = {};
  let gpsFirstFix = false, gpsSpeedKmh = null, lastMinutePredicho = -1;
  let predTimer = null;

  const $ = (id) => document.getElementById(id);

  // ---------- Tema ----------
  function initTema() {
    const t = localStorage.getItem("tema") || "dark";
    document.documentElement.dataset.theme = t;
    setThemeColor(t);
  }
  function setThemeColor(t) {
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", t === "light" ? "#eef2f7" : "#0b1220");
  }
  function toggleTema() {
    const t = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = t;
    localStorage.setItem("tema", t);
    setThemeColor(t);
  }

  // ---------- Fecha / hora del dispositivo ----------
  function fechaHoraDispositivo() {
    const d = new Date();
    const hora = d.getHours() + d.getMinutes() / 60;
    const dia_semana = (d.getDay() + 6) % 7; // 0=Lunes … 6=Domingo
    return { d, hora, dia_semana };
  }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function tick() {
    const { d } = fechaHoraDispositivo();
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    $("clockTime").textContent = `${hh}:${mm}`;
    try {
      $("clockDay").textContent = cap(d.toLocaleDateString("es-PE", { weekday: "long" }));
      $("clockDate").textContent = d.toLocaleDateString("es-PE", { day: "numeric", month: "long", year: "numeric" });
    } catch (e) {
      $("clockDay").textContent = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"][d.getDay()];
      $("clockDate").textContent = d.toLocaleDateString();
    }
    // Repredecir al cambiar el minuto (mantiene la hora del modelo al día)
    if (d.getMinutes() !== lastMinutePredicho) { lastMinutePredicho = d.getMinutes(); predecirAuto(); }
  }

  // ---------- Carga ----------
  async function init() {
    initTema();
    $("themeToggle").addEventListener("click", toggleTema);
    try {
      const [pesos, datos] = await Promise.all([
        fetch("modelo_pesos.json").then((r) => r.json()),
        fetch("datos.json").then((r) => r.json()),
      ]);
      modelo = new window.PrediCusco.ModeloTransformer(pesos);
      sectores = datos.sectores;
    } catch (e) {
      banner("err", "No se pudo cargar el modelo. Reinicia la app.");
      return;
    }
    poblarSectores();
    initMapa();
    wireUI();
    initSelecciones();
    setInterval(tick, 1000);
    tick();            // reloj + primera predicción inmediata (sin botón)
    startGPS();        // pide permiso e inicia seguimiento automático
  }

  function poblarSectores() {
    const sel = $("sector");
    sectores.forEach((s) => {
      const o = document.createElement("option");
      o.value = s.id;
      o.textContent = `${s.id} · ${s.nombre}`;
      sel.appendChild(o);
    });
  }
  function sectorActual() {
    return sectores.find((s) => s.id === $("sector").value) || sectores[0];
  }

  // ---------- Selecciones por defecto (chips) ----------
  function initSelecciones() {
    seleccionarChip("climaGroup", "despejado");
    seleccionarChip("pavimentoGroup", "seca");
    onSectorChange(false);
  }
  function seleccionarChip(grupoId, valor) {
    $(grupoId).querySelectorAll(".chip-opt").forEach((b) => {
      const on = b.dataset.value === valor;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function valorChip(grupoId) {
    const el = $(grupoId).querySelector(".chip-opt.active");
    return el ? el.dataset.value : null;
  }

  // ---------- Mapa ----------
  function initMapa() {
    map = L.map("map", { zoomControl: false, attributionControl: false }).setView([-13.5244, -71.9682], 13);
    const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 });
    tiles.on("tileerror", () => bannerOnce("sinmapa", "warn", "Sin conexión: el mapa no carga, pero la predicción sigue funcionando."));
    tiles.addTo(map);
    L.control.zoom({ position: "bottomleft" }).addTo(map);
    sectores.forEach((s) => {
      const color = s.es_punto_negro ? "#ef4444" : "#22c55e";
      const m = L.circleMarker([s.coordenadas.lat, s.coordenadas.lng], {
        radius: 9, color: "#0b1220", weight: 2, fillColor: color, fillOpacity: .9,
      }).addTo(map);
      m.bindPopup(`<b>${s.id}</b> — ${s.nombre}<br>${s.tipo_via}<br>${s.es_punto_negro ? "⚠ Punto negro" : "Zona normal"}`);
      m.on("click", () => { $("sector").value = s.id; onSectorChange(true); });
      sectorMarkers[s.id] = m;
    });
  }

  // ---------- GPS en tiempo real ----------
  function gpsChip(cls, text) { $("gpsChip").className = "chip " + cls; $("gpsText").textContent = text; }
  function banner(cls, text, retry) {
    const b = $("statusBanner"); b.className = "banner " + (cls === "err" ? "err" : cls === "ok" ? "ok" : "");
    $("statusText").textContent = text; b.classList.remove("hidden");
    $("btnRetryGps").classList.toggle("hidden", !retry);
  }
  const _banners = {};
  function bannerOnce(key, cls, text) { if (_banners[key]) return; _banners[key] = 1; banner(cls, text, false); setTimeout(() => $("statusBanner").classList.add("hidden"), 6000); }
  function ocultarBanner() { $("statusBanner").classList.add("hidden"); }

  async function startGPS() {
    gpsChip("chip-off", "GPS…");
    const Geo = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation;
    if (Geo) {
      try {
        let p = await Geo.checkPermissions();
        if (p.location !== "granted") p = await Geo.requestPermissions();
        if (p.location === "denied") { permisoDenegado(); return; }
        await Geo.watchPosition({ enableHighAccuracy: true, timeout: 12000 }, (pos, err) => {
          if (err) { gpsChip("chip-err", "GPS err"); return; }
          if (pos && pos.coords) onPos(pos.coords);
        });
      } catch (e) { fallbackNav(); }
    } else { fallbackNav(); }
  }
  function fallbackNav() {
    if (!navigator.geolocation) { gpsChip("chip-err", "Sin GPS"); banner("warn", "Este dispositivo no tiene GPS. Elige el sector manualmente.", false); return; }
    navigator.geolocation.watchPosition(
      (p) => onPos(p.coords),
      (err) => { if (err.code === 1) permisoDenegado(); else gpsChip("chip-err", "GPS err"); },
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 15000 }
    );
  }
  function permisoDenegado() {
    gpsChip("chip-err", "Sin permiso");
    banner("warn", "Permiso de ubicación denegado. Actívalo en Ajustes para el mapa y el sector automático.", true);
  }

  function onPos(coords) {
    ocultarBanner();
    gpsChip("chip-on", "GPS activo");
    const lat = coords.latitude, lng = coords.longitude;
    if (!userMarker) {
      userMarker = L.circleMarker([lat, lng], { radius: 7, color: "#fff", weight: 2, fillColor: "#3b82f6", fillOpacity: 1 }).addTo(map);
      userCircle = L.circle([lat, lng], { radius: coords.accuracy || 30, color: "#3b82f6", weight: 1, fillOpacity: .08 }).addTo(map);
    } else {
      userMarker.setLatLng([lat, lng]);
      userCircle.setLatLng([lat, lng]).setRadius(coords.accuracy || 30);
    }
    // Velocidad real del GPS (m/s -> km/h)
    if (typeof coords.speed === "number" && coords.speed >= 0 && !isNaN(coords.speed)) {
      gpsSpeedKmh = Math.round(coords.speed * 3.6);
      if ($("velAuto").checked) {
        $("velVal").textContent = gpsSpeedKmh;
        $("velocidad").value = Math.min(120, Math.max(10, gpsSpeedKmh));
        $("velBadge").classList.remove("hidden");
      }
    }
    // Sector más cercano
    let best = null, bestD = Infinity;
    sectores.forEach((s) => { const d = haversine(lat, lng, s.coordenadas.lat, s.coordenadas.lng); if (d < bestD) { bestD = d; best = s; } });
    if (best) {
      $("nearestBox").classList.remove("hidden");
      $("nearestName").textContent = `${best.id} · ${best.nombre}`;
      $("nearestDist").textContent = fmtDist(bestD);
      $("btnUsarCercano").dataset.id = best.id;
      if (!gpsFirstFix) { gpsFirstFix = true; $("sector").value = best.id; onSectorChange(false); map.setView([lat, lng], 14); }
    }
    predecirAuto();
  }
  function haversine(la1, lo1, la2, lo2) {
    const R = 6371000, r = Math.PI / 180;
    const dLa = (la2 - la1) * r, dLo = (lo2 - lo1) * r;
    const a = Math.sin(dLa / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function fmtDist(m) { return m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(2) + " km"; }

  // ---------- UI ----------
  function wireUI() {
    $("sector").addEventListener("change", () => onSectorChange(true));
    $("flujo").addEventListener("input", (e) => { $("flujoVal").textContent = e.target.value; predecirAuto(); });
    $("climaGroup").addEventListener("click", (e) => chipClick(e, "climaGroup"));
    $("pavimentoGroup").addEventListener("click", (e) => chipClick(e, "pavimentoGroup"));
    $("velAuto").addEventListener("change", onVelAuto);
    $("velocidad").addEventListener("input", (e) => { $("velVal").textContent = e.target.value; $("velBadge").classList.add("hidden"); predecirAuto(); });
    $("btnUbicar").addEventListener("click", () => { if (userMarker) map.setView(userMarker.getLatLng(), 15); else startGPS(); });
    $("btnUsarCercano").addEventListener("click", (e) => { const id = e.target.dataset.id; if (id) { $("sector").value = id; onSectorChange(true); } });
    $("btnRetryGps").addEventListener("click", () => { ocultarBanner(); startGPS(); });
    document.querySelectorAll(".help-dot").forEach((h) => h.addEventListener("click", () => {
      const map = { flujo: "helpFlujo", pavimento: "helpPavimento", vel: "helpVel" };
      const el = $(map[h.dataset.help]); if (el) el.classList.toggle("hidden");
    }));
  }
  function chipClick(e, grupoId) {
    const btn = e.target.closest(".chip-opt"); if (!btn) return;
    seleccionarChip(grupoId, btn.dataset.value);
    predecirAuto();
  }
  function onVelAuto() {
    const auto = $("velAuto").checked;
    $("velocidad").disabled = auto;
    if (auto && gpsSpeedKmh != null) { $("velVal").textContent = gpsSpeedKmh; $("velocidad").value = Math.min(120, Math.max(10, gpsSpeedKmh)); $("velBadge").classList.remove("hidden"); }
    else { $("velBadge").classList.add("hidden"); $("velVal").textContent = $("velocidad").value; }
    predecirAuto();
  }
  function onSectorChange(repredecir) {
    const s = sectorActual();
    $("sectorDesc").textContent = s.descripcion || "";
    $("flujo").value = s.flujo_promedio_veh_hora; $("flujoVal").textContent = s.flujo_promedio_veh_hora;
    if (!$("velAuto").checked || gpsSpeedKmh == null) { $("velocidad").value = s.velocidad_diseno_kmh; $("velVal").textContent = s.velocidad_diseno_kmh; }
    if (map && sectorMarkers[s.id]) { map.setView([s.coordenadas.lat, s.coordenadas.lng], 14); sectorMarkers[s.id].openPopup(); }
    if (repredecir) predecirAuto();
  }

  function getVelocidad() {
    if ($("velAuto").checked && gpsSpeedKmh != null) return gpsSpeedKmh;
    return parseFloat($("velocidad").value);
  }

  // ---------- Predicción automática (debounced) ----------
  function predecirAuto() {
    if (!modelo) return;
    clearTimeout(predTimer);
    predTimer = setTimeout(ejecutarPrediccion, 120);
  }
  function ejecutarPrediccion() {
    const s = sectorActual();
    const { hora, dia_semana } = fechaHoraDispositivo();
    const params = {
      flujo_vehicular: parseFloat($("flujo").value),
      clima: valorChip("climaGroup") || "despejado",
      calzada: valorChip("pavimentoGroup") || "seca",
      hora, dia_semana,
      velocidad_kmh: getVelocidad(),
    };
    const r = modelo.predecir(params, s);
    render(r);
  }

  function render(r) {
    $("prob").textContent = r.probabilidad_porcentaje.toFixed(1) + "%";
    $("riskFill").style.width = Math.min(100, r.probabilidad_porcentaje) + "%";
    const badge = $("badge");
    if (r.es_punto_negro) { badge.className = "badge rojo"; badge.textContent = "⚠ RIESGO ALTO"; }
    else { badge.className = "badge verde"; badge.textContent = "✓ Riesgo bajo"; }

    const col = { Bajo: "#22c55e", Moderado: "#f59e0b", Alto: "#fb923c", "Crítico": "#ef4444" };
    const bars = $("sevBars"); bars.innerHTML = "";
    Object.entries(r.distribucion_clases).forEach(([k, v]) => {
      const pct = (v * 100).toFixed(1);
      const row = document.createElement("div"); row.className = "bar-row";
      row.innerHTML = `<span>${k}</span><div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${col[k]}"></div></div><span>${pct}%</span>`;
      bars.appendChild(row);
    });
    $("conteo").textContent = r.conteo_estimado_accidentes.toFixed(2);
    const d = new Date();
    $("updated").textContent = `${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}:${String(d.getSeconds()).padStart(2,"0")}`;
    renderHeatmap(r.matriz_atencion_encoder);
  }
  function renderHeatmap(mat) {
    const hm = $("heatmap"); hm.innerHTML = "";
    if (!mat || !mat.length) { hm.textContent = "—"; return; }
    const n = mat.length; hm.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = mat[i][j], cell = document.createElement("div"); cell.className = "heat-cell";
      cell.style.background = `rgba(34,211,238,${0.12 + Math.min(1, Math.max(0, v)) * 0.88})`;
      cell.textContent = v.toFixed(2); hm.appendChild(cell);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
