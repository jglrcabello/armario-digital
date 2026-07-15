import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  Heart, Search, SlidersHorizontal, Plus, X, Upload, Camera, Sparkles,
  Trash2, Check, ChevronLeft, Tag, Calendar, Loader2, Shirt, Layers,
  RotateCcw, PencilLine
} from "lucide-react";

/* ---------------------------------------------------------------
   CONSTANTS
--------------------------------------------------------------- */
const CATEGORIES = [
  "Camisetas", "Camisas", "Polos", "Sudaderas", "Jerseys", "Chaquetas",
  "Abrigos", "Vaqueros", "Pantalones", "Shorts", "Trajes", "Zapatos",
  "Zapatillas", "Botas", "Accesorios", "Relojes", "Gorras", "Mochilas", "Otros"
];

const SEASONS = ["Primavera", "Verano", "Otoño", "Invierno"];

const OCCASIONS = ["Trabajo", "Fiesta", "Deporte", "Casual", "Formal", "Viaje", "Verano", "Invierno"];

const COLOR_DICT = [
  ["Negro", "#111111"], ["Blanco", "#F2F1EC"], ["Gris", "#8B8B85"], ["Gris claro", "#C9C7C0"],
  ["Azul marino", "#1C2740"], ["Azul", "#3A5F82"], ["Celeste", "#9FC0D6"],
  ["Verde", "#4B5C3F"], ["Verde oliva", "#6B6B3D"],
  ["Beige", "#D8C8A8"], ["Marrón", "#5E4632"], ["Camel", "#B78E5C"],
  ["Burdeos", "#5B2333"], ["Rojo", "#A23A34"], ["Rosa", "#D9A8B4"],
  ["Amarillo", "#D9BC4A"], ["Naranja", "#C97A3C"], ["Morado", "#5F4470"],
  ["Caqui", "#9C9269"], ["Denim", "#476278"]
];

const CATEGORY_ABBR = (cat) => {
  const map = { "Camisetas": "CAM", "Camisas": "CAM", "Polos": "POL", "Sudaderas": "SUD",
    "Jerseys": "JER", "Chaquetas": "CHQ", "Abrigos": "ABR", "Vaqueros": "VAQ",
    "Pantalones": "PAN", "Shorts": "SHO", "Trajes": "TRJ", "Zapatos": "ZAP",
    "Zapatillas": "ZAP", "Botas": "BOT", "Accesorios": "ACC", "Relojes": "REL",
    "Gorras": "GOR", "Mochilas": "MOC", "Otros": "OTR" };
  return map[cat] || cat.slice(0, 3).toUpperCase();
};

function colorHex(name) {
  const found = COLOR_DICT.find(([n]) => n.toLowerCase() === (name || "").toLowerCase());
  return found ? found[1] : "#CFCBC2";
}

function nearestColorName(r, g, b) {
  let best = "Gris", bd = Infinity;
  for (const [name, hex] of COLOR_DICT) {
    const cr = parseInt(hex.slice(1, 3), 16), cg = parseInt(hex.slice(3, 5), 16), cb = parseInt(hex.slice(5, 7), 16);
    const d = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (d < bd) { bd = d; best = name; }
  }
  return best;
}

/* ---------------------------------------------------------------
   IMAGE HELPERS
--------------------------------------------------------------- */
function fileToCompressedDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1000;
        let { width, height } = img;
        if (width > height) { if (width > maxDim) { height *= maxDim / width; width = maxDim; } }
        else { if (height > maxDim) { width *= maxDim / height; height = maxDim; } }
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function extractDominantColorFallback(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 32;
      const canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, size, size);
      let data;
      try { data = ctx.getImageData(0, 0, size, size).data; } catch (e) { resolve("Gris"); return; }
      const buckets = {};
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
        if (a < 100) continue;
        if (r > 235 && g > 235 && b > 235) continue;
        const key = [Math.round(r / 32), Math.round(g / 32), Math.round(b / 32)].join(",");
        if (!buckets[key]) buckets[key] = { count: 0, r: 0, g: 0, b: 0 };
        buckets[key].count++; buckets[key].r += r; buckets[key].g += g; buckets[key].b += b;
      }
      let bestKey = null, bestCount = 0;
      for (const k in buckets) { if (buckets[k].count > bestCount) { bestCount = buckets[k].count; bestKey = k; } }
      if (!bestKey) { resolve("Blanco"); return; }
      const { count, r, g, b } = buckets[bestKey];
      resolve(nearestColorName(r / count, g / count, b / count));
    };
    img.onerror = () => resolve("Gris");
    img.src = dataUrl;
  });
}

async function analyzeGarmentAI(dataUrl) {
  try {
    const match = dataUrl.match(/^data:(image\/[a-zA-Z]+);base64,(.*)$/);
    if (!match) return null;
    const media_type = match[1];
    const base64 = match[2];
    const prompt = `Eres un experto en moda. Analiza la prenda de ropa de esta fotografia y responde UNICAMENTE con un objeto JSON valido (sin markdown, sin texto adicional) con esta forma exacta:
{"categoria":"...","nombre_sugerido":"...","color_principal":"...","colores_secundarios":["..."],"manga":"...","estilo":"...","material_aproximado":"..."}
Reglas:
- categoria debe ser EXACTAMENTE una de: ${CATEGORIES.join(", ")}.
- color_principal y colores_secundarios en espanol, nombres simples de color (ej: Negro, Blanco, Azul marino, Beige, Gris, Verde, Marron, Burdeos, Camel, Caqui, Denim).
- manga: "larga", "corta", "sin mangas" o "no aplica" si la prenda no tiene mangas.
- estilo: una o dos palabras, ej: casual, formal, deportivo, elegante.
- material_aproximado: estimacion breve, ej: algodon, denim, lana, piel sintetica, poliester.
- nombre_sugerido: nombre corto y descriptivo de la prenda.`;
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        messages: [{
          role: "user", content: [
            { type: "image", source: { type: "base64", media_type, data: base64 } },
            { type: "text", text: prompt }
          ]
        }]
      })
    });
    const data = await response.json();
    const textBlock = (data.content || []).find((b) => b.type === "text");
    if (!textBlock) return null;
    const clean = textBlock.text.replace(/```json|```/g, "").trim();
    return JSON.parse(clean);
  } catch (e) {
    console.error("AI analysis failed", e);
    return null;
  }
}

/* ---------------------------------------------------------------
   STORAGE HELPERS
--------------------------------------------------------------- */
async function loadKey(key, fallback) {
  try {
    const res = await window.storage.get(key, false);
    if (res && res.value) return JSON.parse(res.value);
    return fallback;
  } catch (e) {
    return fallback;
  }
}
async function saveKey(key, value) {
  try { await window.storage.set(key, JSON.stringify(value), false); }
  catch (e) { console.error("storage save failed", e); }
}

function uid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }

/* ---------------------------------------------------------------
   STYLE
--------------------------------------------------------------- */
const Style = () => (
  <style>{`
  .zw-root{
    --bg:#FAFAF8; --surface:#FFFFFF; --ink:#17150F; --ink-soft:#4A463E;
    --stone:#9C968B; --line:#E7E3DA; --accent:#5B2333; --accent-soft:#F4E9EB;
    --success:#3E5C3E;
    font-family:'Inter',system-ui,-apple-system,sans-serif;
    background:var(--bg); color:var(--ink); min-height:100vh; width:100%;
    -webkit-font-smoothing:antialiased;
  }
  .zw-root *{box-sizing:border-box;}
  .zw-display{font-family:'Bodoni Moda','Playfair Display',Georgia,serif;}
  .zw-header{
    position:sticky; top:0; z-index:30; background:rgba(250,250,248,0.92);
    backdrop-filter:blur(10px); border-bottom:1px solid var(--line);
    padding:18px 20px 14px;
  }
  .zw-header-row{display:flex; align-items:center; justify-content:space-between; max-width:1180px; margin:0 auto;}
  .zw-wordmark{
    font-size:22px; letter-spacing:0.22em; font-weight:600; text-transform:uppercase;
    text-align:center; flex:1; color:var(--ink);
  }
  .zw-icon-btn{
    background:none; border:none; cursor:pointer; color:var(--ink); padding:8px;
    display:flex; align-items:center; justify-content:center; border-radius:999px;
    transition:background .15s ease;
  }
  .zw-icon-btn:hover{background:var(--line);}
  .zw-icon-btn.active{background:var(--ink); color:var(--surface);}
  .zw-tabs{display:flex; gap:22px; justify-content:center; margin-top:14px; max-width:1180px; margin-left:auto; margin-right:auto;}
  .zw-tab{
    background:none; border:none; cursor:pointer; font-size:12.5px; letter-spacing:0.14em;
    text-transform:uppercase; color:var(--stone); padding:6px 2px; position:relative;
  }
  .zw-tab.active{color:var(--ink);}
  .zw-tab.active:after{content:''; position:absolute; left:0; right:0; bottom:-7px; height:2px; background:var(--accent);}
  .zw-search-wrap{max-width:1180px; margin:12px auto 0; padding:0 0;}
  .zw-search-input{
    width:100%; border:1px solid var(--line); background:var(--surface); border-radius:2px;
    padding:11px 14px; font-size:14px; color:var(--ink); outline:none;
  }
  .zw-search-input:focus{border-color:var(--ink);}
  .zw-pillrow{
    display:flex; gap:8px; overflow-x:auto; padding:14px 20px 4px; max-width:1180px; margin:0 auto;
    scrollbar-width:none;
  }
  .zw-pillrow::-webkit-scrollbar{display:none;}
  .zw-pill{
    flex:0 0 auto; border:1px solid var(--line); background:var(--surface); color:var(--ink-soft);
    font-size:11.5px; letter-spacing:0.08em; text-transform:uppercase; padding:7px 14px;
    border-radius:999px; cursor:pointer; white-space:nowrap; transition:all .15s ease;
  }
  .zw-pill.active{background:var(--ink); color:var(--surface); border-color:var(--ink);}
  .zw-filter-panel{
    max-width:1180px; margin:0 auto; padding:14px 20px; border-bottom:1px solid var(--line);
    display:flex; flex-wrap:wrap; gap:22px; background:var(--surface);
  }
  .zw-filter-group{display:flex; flex-direction:column; gap:6px; min-width:140px;}
  .zw-filter-label{font-size:10.5px; letter-spacing:0.12em; text-transform:uppercase; color:var(--stone);}
  .zw-chip{
    border:1px solid var(--line); background:var(--bg); font-size:11.5px; padding:5px 10px;
    border-radius:999px; cursor:pointer; color:var(--ink-soft);
  }
  .zw-chip.on{background:var(--accent); color:#fff; border-color:var(--accent);}
  .zw-select{border:1px solid var(--line); background:var(--bg); padding:7px 8px; font-size:12.5px; border-radius:2px;}
  .zw-main{max-width:1180px; margin:0 auto; padding:20px;}
  .zw-count{font-size:11.5px; color:var(--stone); letter-spacing:.06em; text-transform:uppercase; margin-bottom:14px;}
  .zw-grid{
    display:grid; grid-template-columns:repeat(2,1fr); gap:18px 14px;
  }
  @media(min-width:640px){ .zw-grid{grid-template-columns:repeat(3,1fr);} }
  @media(min-width:940px){ .zw-grid{grid-template-columns:repeat(4,1fr);} }
  .zw-card{cursor:pointer; position:relative;}
  .zw-card-photo{
    position:relative; aspect-ratio:3/4; background:var(--surface); border:1px solid var(--line);
    overflow:hidden; display:flex; align-items:center; justify-content:center;
  }
  .zw-card-photo img{width:100%; height:100%; object-fit:cover; transition:transform .4s ease;}
  .zw-card:hover .zw-card-photo img{transform:scale(1.045);}
  .zw-tag-corner{
    position:absolute; top:8px; left:-2px; background:var(--accent); color:#fff;
    font-size:9.5px; letter-spacing:.1em; padding:3px 8px 3px 10px; border-radius:0 3px 3px 0;
    box-shadow:0 2px 4px rgba(0,0,0,.15);
  }
  .zw-heart-btn{
    position:absolute; top:8px; right:8px; background:rgba(255,255,255,.88); border:none;
    border-radius:999px; width:30px; height:30px; display:flex; align-items:center; justify-content:center;
    cursor:pointer;
  }
  .zw-card-info{padding:9px 1px 0;}
  .zw-card-name{font-size:13px; font-weight:500; line-height:1.25; color:var(--ink);}
  .zw-card-meta{display:flex; align-items:center; gap:6px; margin-top:4px;}
  .zw-dot{width:10px; height:10px; border-radius:999px; border:1px solid rgba(0,0,0,.12); flex:0 0 auto;}
  .zw-card-color{font-size:11px; color:var(--stone);}
  .zw-empty{
    text-align:center; padding:80px 20px; color:var(--stone);
  }
  .zw-empty h3{font-size:18px; color:var(--ink); margin:14px 0 6px; font-weight:600;}
  .zw-empty p{font-size:13.5px; max-width:340px; margin:0 auto 18px;}
  .zw-fab{
    position:fixed; bottom:26px; right:22px; z-index:40; background:var(--ink); color:#fff;
    border:none; border-radius:999px; width:56px; height:56px; display:flex; align-items:center; justify-content:center;
    cursor:pointer; box-shadow:0 8px 20px rgba(0,0,0,.25);
  }
  .zw-btn{
    border:1px solid var(--ink); background:var(--ink); color:#fff; padding:11px 20px; font-size:12.5px;
    letter-spacing:.08em; text-transform:uppercase; cursor:pointer; border-radius:2px; display:inline-flex;
    align-items:center; gap:8px; justify-content:center;
  }
  .zw-btn.secondary{background:transparent; color:var(--ink);}
  .zw-btn.danger{background:transparent; color:var(--accent); border-color:var(--accent);}
  .zw-btn:disabled{opacity:.5; cursor:not-allowed;}
  .zw-overlay{
    position:fixed; inset:0; background:rgba(20,18,14,.5); z-index:50; display:flex; justify-content:flex-end;
    animation:zwFade .18s ease;
  }
  .zw-overlay.center{justify-content:center; align-items:center;}
  @keyframes zwFade{from{opacity:0;} to{opacity:1;}}
  .zw-drawer{
    background:var(--bg); width:min(460px,100%); height:100%; overflow-y:auto;
    animation:zwSlide .22s ease;
  }
  @keyframes zwSlide{from{transform:translateX(30px); opacity:0;} to{transform:translateX(0); opacity:1;}}
  .zw-modal{
    background:var(--bg); width:min(520px,94vw); max-height:92vh; overflow-y:auto; border-radius:3px;
  }
  .zw-drawer-head{
    display:flex; align-items:center; justify-content:space-between; padding:16px 18px;
    border-bottom:1px solid var(--line); position:sticky; top:0; background:var(--bg); z-index:2;
  }
  .zw-drawer-body{padding:18px;}
  .zw-detail-photo{
    width:100%; aspect-ratio:3/4; background:var(--surface); border:1px solid var(--line);
    display:flex; align-items:center; justify-content:center; overflow:hidden; margin-bottom:16px;
  }
  .zw-detail-photo img{width:100%; height:100%; object-fit:cover;}
  .zw-field{margin-bottom:14px;}
  .zw-field label{display:block; font-size:10.5px; letter-spacing:.1em; text-transform:uppercase; color:var(--stone); margin-bottom:5px;}
  .zw-field input, .zw-field select, .zw-field textarea{
    width:100%; border:1px solid var(--line); background:var(--surface); padding:10px 11px; font-size:13.5px;
    border-radius:2px; font-family:inherit; color:var(--ink);
  }
  .zw-field textarea{resize:vertical; min-height:64px;}
  .zw-field input:focus, .zw-field select:focus, .zw-field textarea:focus{outline:none; border-color:var(--ink);}
  .zw-row2{display:grid; grid-template-columns:1fr 1fr; gap:12px;}
  .zw-tags-input{display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;}
  .zw-tag-chip{
    background:var(--accent-soft); color:var(--accent); font-size:11px; padding:4px 9px; border-radius:999px;
    display:flex; align-items:center; gap:5px;
  }
  .zw-tag-chip button{background:none; border:none; cursor:pointer; color:var(--accent); display:flex;}
  .zw-uploadbox{
    border:1.5px dashed var(--line); border-radius:3px; padding:34px 16px; text-align:center; cursor:pointer;
    color:var(--stone); background:var(--surface);
  }
  .zw-uploadbox:hover{border-color:var(--ink);}
  .zw-analyzing{
    display:flex; align-items:center; gap:8px; font-size:12.5px; color:var(--accent); margin-top:10px;
    justify-content:center;
  }
  .spin{animation:zwSpin 1s linear infinite;}
  @keyframes zwSpin{to{transform:rotate(360deg);}}
  .zw-stats-row{display:flex; gap:10px; margin:14px 0;}
  .zw-stat{
    flex:1; border:1px solid var(--line); padding:10px; text-align:center; background:var(--surface);
  }
  .zw-stat b{display:block; font-size:20px; font-family:'Bodoni Moda',serif;}
  .zw-stat span{font-size:10px; letter-spacing:.08em; text-transform:uppercase; color:var(--stone);}
  .zw-outfit-card{
    border:1px solid var(--line); background:var(--surface); cursor:pointer; overflow:hidden;
  }
  .zw-outfit-thumbs{display:grid; grid-template-columns:1fr 1fr; aspect-ratio:1/1;}
  .zw-outfit-thumbs img{width:100%; height:100%; object-fit:cover; border:1px solid var(--bg);}
  .zw-outfit-info{padding:11px 12px;}
  .zw-outfit-info h4{font-size:13.5px; margin:0 0 3px;}
  .zw-outfit-info span{font-size:11px; color:var(--stone); text-transform:uppercase; letter-spacing:.06em;}
  .zw-select-tile{
    position:relative; cursor:pointer; border:2px solid transparent;
  }
  .zw-select-tile.selected{border-color:var(--accent);}
  .zw-select-tick{
    position:absolute; top:6px; right:6px; width:22px; height:22px; border-radius:999px;
    background:rgba(255,255,255,.9); border:1.5px solid var(--stone); display:flex; align-items:center; justify-content:center;
  }
  .zw-select-tile.selected .zw-select-tick{background:var(--accent); border-color:var(--accent); color:#fff;}
  .zw-hint{font-size:11.5px; color:var(--stone); margin-top:6px; line-height:1.5;}
  `}</style>
);

/* ---------------------------------------------------------------
   COLOR SELECT COMPONENT
--------------------------------------------------------------- */
function ColorPicker({ value, onChange, label = "Color principal" }) {
  return (
    <div className="zw-field">
      <label>{label}</label>
      <select value={value || ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">Seleccionar color…</option>
        {COLOR_DICT.map(([name]) => <option key={name} value={name}>{name}</option>)}
      </select>
    </div>
  );
}

function TagsField({ tags, onChange, placeholder = "Añadir etiqueta y pulsar Enter" }) {
  const [val, setVal] = useState("");
  const add = () => {
    const v = val.trim();
    if (v && !tags.includes(v)) onChange([...tags, v]);
    setVal("");
  };
  return (
    <div className="zw-field">
      <label>Etiquetas</label>
      <input
        value={val} placeholder={placeholder}
        onChange={(e) => setVal(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
      />
      <div className="zw-tags-input">
        {tags.map((t) => (
          <span className="zw-tag-chip" key={t}>
            {t}
            <button onClick={() => onChange(tags.filter((x) => x !== t))}><X size={11} /></button>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   ADD GARMENT MODAL
--------------------------------------------------------------- */
function AddGarmentModal({ onClose, onSave }) {
  const [image, setImage] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiUsed, setAiUsed] = useState(false);
  const [form, setForm] = useState({
    nombre: "", categoria: "", colorPrincipal: "", coloresSecundarios: [],
    marca: "", temporada: "", etiquetas: [], fechaCompra: "", observaciones: "",
    manga: "", estilo: "", material: ""
  });
  const fileRef = useRef(null);

  const handleFile = async (file) => {
    if (!file) return;
    const dataUrl = await fileToCompressedDataUrl(file);
    setImage(dataUrl);
    setAnalyzing(true);
    const ai = await analyzeGarmentAI(dataUrl);
    if (ai) {
      setAiUsed(true);
      setForm((f) => ({
        ...f,
        nombre: ai.nombre_sugerido || f.nombre,
        categoria: CATEGORIES.includes(ai.categoria) ? ai.categoria : f.categoria,
        colorPrincipal: ai.color_principal || f.colorPrincipal,
        coloresSecundarios: Array.isArray(ai.colores_secundarios) ? ai.colores_secundarios : f.coloresSecundarios,
        manga: ai.manga || "",
        estilo: ai.estilo || "",
        material: ai.material_aproximado || ""
      }));
    } else {
      const fallbackColor = await extractDominantColorFallback(dataUrl);
      setForm((f) => ({ ...f, colorPrincipal: f.colorPrincipal || fallbackColor }));
    }
    setAnalyzing(false);
  };

  const canSave = image && form.nombre.trim() && form.categoria;

  return (
    <div className="zw-overlay center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="zw-modal">
        <div className="zw-drawer-head">
          <span className="zw-display" style={{ fontSize: 16 }}>Nueva prenda</span>
          <button className="zw-icon-btn" onClick={onClose}><X size={19} /></button>
        </div>
        <div className="zw-drawer-body">
          {!image ? (
            <div className="zw-uploadbox" onClick={() => fileRef.current?.click()}>
              <Upload size={26} style={{ margin: "0 auto 10px" }} />
              <div style={{ fontSize: 13.5, color: "var(--ink)", marginBottom: 4 }}>Sube una fotografía</div>
              <div style={{ fontSize: 11.5 }}>Desde el móvil (cámara) o el ordenador</div>
              <input
                ref={fileRef} type="file" accept="image/*" capture="environment" hidden
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </div>
          ) : (
            <>
              <div className="zw-detail-photo">
                <img src={image} alt="preview" />
              </div>
              {analyzing && (
                <div className="zw-analyzing">
                  <Loader2 size={15} className="spin" /> Analizando prenda con IA…
                </div>
              )}
              {!analyzing && aiUsed && (
                <div className="zw-hint">
                  <Sparkles size={12} style={{ display: "inline", marginRight: 4 }} />
                  Datos sugeridos por IA. Revisa y edita lo que necesites antes de guardar.
                </div>
              )}
            </>
          )}

          {image && !analyzing && (
            <div style={{ marginTop: 18 }}>
              <div className="zw-field">
                <label>Nombre de la prenda</label>
                <input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Ej. Camisa de lino blanca" />
              </div>
              <div className="zw-row2">
                <div className="zw-field">
                  <label>Categoría</label>
                  <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                    <option value="">Seleccionar…</option>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <ColorPicker value={form.colorPrincipal} onChange={(v) => setForm({ ...form, colorPrincipal: v })} />
              </div>
              <div className="zw-row2">
                <div className="zw-field">
                  <label>Marca (opcional)</label>
                  <input value={form.marca} onChange={(e) => setForm({ ...form, marca: e.target.value })} />
                </div>
                <div className="zw-field">
                  <label>Temporada</label>
                  <select value={form.temporada} onChange={(e) => setForm({ ...form, temporada: e.target.value })}>
                    <option value="">Seleccionar…</option>
                    {SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="zw-row2">
                <div className="zw-field">
                  <label>Manga</label>
                  <select value={form.manga} onChange={(e) => setForm({ ...form, manga: e.target.value })}>
                    <option value="">—</option>
                    <option value="larga">Larga</option>
                    <option value="corta">Corta</option>
                    <option value="sin mangas">Sin mangas</option>
                    <option value="no aplica">No aplica</option>
                  </select>
                </div>
                <div className="zw-field">
                  <label>Estilo</label>
                  <input value={form.estilo} onChange={(e) => setForm({ ...form, estilo: e.target.value })} placeholder="Casual, formal…" />
                </div>
              </div>
              <div className="zw-row2">
                <div className="zw-field">
                  <label>Material aproximado</label>
                  <input value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value })} />
                </div>
                <div className="zw-field">
                  <label>Fecha de compra</label>
                  <input type="date" value={form.fechaCompra} onChange={(e) => setForm({ ...form, fechaCompra: e.target.value })} />
                </div>
              </div>
              <TagsField tags={form.etiquetas} onChange={(t) => setForm({ ...form, etiquetas: t })} />
              <div className="zw-field">
                <label>Observaciones</label>
                <textarea value={form.observaciones} onChange={(e) => setForm({ ...form, observaciones: e.target.value })} />
              </div>
              <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
                <button className="zw-btn secondary" style={{ flex: 1 }} onClick={onClose}>Cancelar</button>
                <button
                  className="zw-btn" style={{ flex: 2 }} disabled={!canSave}
                  onClick={() => onSave({ ...form, image })}
                >
                  <Check size={15} /> Guardar prenda
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   GARMENT DETAIL DRAWER
--------------------------------------------------------------- */
function GarmentDetail({ garment, onClose, onUpdate, onDelete }) {
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState(garment);

  useEffect(() => { setForm(garment); setEdit(false); }, [garment]);

  const save = () => { onUpdate(form); setEdit(false); };
  const markWorn = () => {
    const today = new Date().toISOString().slice(0, 10);
    const updated = { ...garment, wearCount: (garment.wearCount || 0) + 1, wearHistory: [today, ...(garment.wearHistory || [])].slice(0, 40) };
    onUpdate(updated);
  };
  const lastWorn = garment.wearHistory && garment.wearHistory[0];

  return (
    <div className="zw-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="zw-drawer">
        <div className="zw-drawer-head">
          <button className="zw-icon-btn" onClick={onClose}><ChevronLeft size={19} /></button>
          <div style={{ display: "flex", gap: 6 }}>
            <button className="zw-icon-btn" onClick={() => setEdit((e) => !e)}>
              {edit ? <X size={17} /> : <PencilLine size={17} />}
            </button>
            <button className="zw-icon-btn" onClick={() => onDelete(garment.id)}><Trash2 size={17} /></button>
          </div>
        </div>
        <div className="zw-drawer-body">
          <div className="zw-detail-photo">
            <img src={garment.image} alt={garment.nombre} />
          </div>

          {!edit ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div className="zw-display" style={{ fontSize: 19 }}>{garment.nombre}</div>
                  <div style={{ fontSize: 12, color: "var(--stone)", textTransform: "uppercase", letterSpacing: ".06em", marginTop: 3 }}>{garment.categoria}</div>
                </div>
                <button className="zw-icon-btn" onClick={() => onUpdate({ ...garment, favorito: !garment.favorito })}>
                  <Heart size={20} fill={garment.favorito ? "var(--accent)" : "none"} color={garment.favorito ? "var(--accent)" : "var(--ink)"} />
                </button>
              </div>

              <div className="zw-stats-row">
                <div className="zw-stat"><b>{garment.wearCount || 0}</b><span>Veces usada</span></div>
                <div className="zw-stat"><b>{lastWorn ? lastWorn.slice(5) : "—"}</b><span>Última vez</span></div>
                <div className="zw-stat"><b>{garment.temporada ? garment.temporada.slice(0, 3) : "—"}</b><span>Temporada</span></div>
              </div>

              <button className="zw-btn" style={{ width: "100%", marginBottom: 18 }} onClick={markWorn}>
                <Check size={15} /> Marcar como usada hoy
              </button>

              <DetailRow label="Color principal">
                <span className="zw-dot" style={{ background: colorHex(garment.colorPrincipal), display: "inline-block", marginRight: 6, verticalAlign: "-1px" }} />
                {garment.colorPrincipal || "—"}
              </DetailRow>
              {garment.coloresSecundarios?.length > 0 && (
                <DetailRow label="Colores secundarios">{garment.coloresSecundarios.join(", ")}</DetailRow>
              )}
              <DetailRow label="Marca">{garment.marca || "—"}</DetailRow>
              <DetailRow label="Estilo">{garment.estilo || "—"}</DetailRow>
              <DetailRow label="Manga">{garment.manga || "—"}</DetailRow>
              <DetailRow label="Material">{garment.material || "—"}</DetailRow>
              <DetailRow label="Fecha de compra">{garment.fechaCompra || "—"}</DetailRow>
              {garment.etiquetas?.length > 0 && (
                <div className="zw-field">
                  <label>Etiquetas</label>
                  <div className="zw-tags-input">
                    {garment.etiquetas.map((t) => <span className="zw-tag-chip" key={t}>{t}</span>)}
                  </div>
                </div>
              )}
              {garment.observaciones && <DetailRow label="Observaciones">{garment.observaciones}</DetailRow>}
              {garment.wearHistory?.length > 0 && (
                <DetailRow label="Historial de uso">{garment.wearHistory.slice(0, 8).join(" · ")}</DetailRow>
              )}
            </>
          ) : (
            <>
              <div className="zw-field"><label>Nombre</label><input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></div>
              <div className="zw-row2">
                <div className="zw-field">
                  <label>Categoría</label>
                  <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <ColorPicker value={form.colorPrincipal} onChange={(v) => setForm({ ...form, colorPrincipal: v })} />
              </div>
              <div className="zw-row2">
                <div className="zw-field"><label>Marca</label><input value={form.marca || ""} onChange={(e) => setForm({ ...form, marca: e.target.value })} /></div>
                <div className="zw-field">
                  <label>Temporada</label>
                  <select value={form.temporada || ""} onChange={(e) => setForm({ ...form, temporada: e.target.value })}>
                    <option value="">—</option>
                    {SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="zw-row2">
                <div className="zw-field"><label>Estilo</label><input value={form.estilo || ""} onChange={(e) => setForm({ ...form, estilo: e.target.value })} /></div>
                <div className="zw-field"><label>Material</label><input value={form.material || ""} onChange={(e) => setForm({ ...form, material: e.target.value })} /></div>
              </div>
              <div className="zw-field"><label>Fecha de compra</label><input type="date" value={form.fechaCompra || ""} onChange={(e) => setForm({ ...form, fechaCompra: e.target.value })} /></div>
              <TagsField tags={form.etiquetas || []} onChange={(t) => setForm({ ...form, etiquetas: t })} />
              <div className="zw-field"><label>Observaciones</label><textarea value={form.observaciones || ""} onChange={(e) => setForm({ ...form, observaciones: e.target.value })} /></div>
              <div style={{ display: "flex", gap: 10 }}>
                <button className="zw-btn secondary" style={{ flex: 1 }} onClick={() => setEdit(false)}>Cancelar</button>
                <button className="zw-btn" style={{ flex: 2 }} onClick={save}><Check size={15} /> Guardar cambios</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
function DetailRow({ label, children }) {
  return (
    <div className="zw-field">
      <label>{label}</label>
      <div style={{ fontSize: 13.5 }}>{children}</div>
    </div>
  );
}

/* ---------------------------------------------------------------
   OUTFIT BUILDER
--------------------------------------------------------------- */
function OutfitBuilder({ garments, onClose, onSave }) {
  const [selected, setSelected] = useState([]);
  const [nombre, setNombre] = useState("");
  const [ocasion, setOcasion] = useState("");
  const [tags, setTags] = useState([]);

  const toggle = (id) => setSelected((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
  const canSave = nombre.trim() && selected.length > 0;

  return (
    <div className="zw-overlay center" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="zw-modal">
        <div className="zw-drawer-head">
          <span className="zw-display" style={{ fontSize: 16 }}>Crear outfit</span>
          <button className="zw-icon-btn" onClick={onClose}><X size={19} /></button>
        </div>
        <div className="zw-drawer-body">
          <div className="zw-field"><label>Nombre del outfit</label><input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Look de oficina" /></div>
          <div className="zw-row2">
            <div className="zw-field">
              <label>Ocasión</label>
              <select value={ocasion} onChange={(e) => setOcasion(e.target.value)}>
                <option value="">Seleccionar…</option>
                {OCCASIONS.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          </div>
          <TagsField tags={tags} onChange={setTags} />
          <div className="zw-field">
            <label>Selecciona las prendas ({selected.length})</label>
          </div>
          <div className="zw-grid" style={{ marginBottom: 16 }}>
            {garments.map((g) => (
              <div key={g.id} className={`zw-select-tile ${selected.includes(g.id) ? "selected" : ""}`} onClick={() => toggle(g.id)}>
                <div className="zw-card-photo" style={{ aspectRatio: "1/1" }}>
                  <img src={g.image} alt={g.nombre} />
                  <div className="zw-select-tick">{selected.includes(g.id) && <Check size={13} />}</div>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button className="zw-btn secondary" style={{ flex: 1 }} onClick={onClose}>Cancelar</button>
            <button className="zw-btn" style={{ flex: 2 }} disabled={!canSave}
              onClick={() => onSave({ nombre, ocasion, etiquetas: tags, garmentIds: selected })}>
              <Check size={15} /> Guardar outfit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function OutfitDetail({ outfit, garments, onClose, onDelete }) {
  const items = outfit.garmentIds.map((id) => garments.find((g) => g.id === id)).filter(Boolean);
  return (
    <div className="zw-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="zw-drawer">
        <div className="zw-drawer-head">
          <button className="zw-icon-btn" onClick={onClose}><ChevronLeft size={19} /></button>
          <button className="zw-icon-btn" onClick={() => onDelete(outfit.id)}><Trash2 size={17} /></button>
        </div>
        <div className="zw-drawer-body">
          <div className="zw-display" style={{ fontSize: 19, marginBottom: 4 }}>{outfit.nombre}</div>
          <div style={{ fontSize: 12, color: "var(--stone)", textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 16 }}>{outfit.ocasion || "Sin ocasión"}</div>
          <div className="zw-grid">
            {items.map((g) => (
              <div key={g.id} className="zw-card">
                <div className="zw-card-photo"><img src={g.image} alt={g.nombre} /></div>
                <div className="zw-card-info">
                  <div className="zw-card-name">{g.nombre}</div>
                  <div className="zw-card-meta">
                    <span className="zw-dot" style={{ background: colorHex(g.colorPrincipal) }} />
                    <span className="zw-card-color">{g.categoria}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {outfit.etiquetas?.length > 0 && (
            <div className="zw-field" style={{ marginTop: 18 }}>
              <label>Etiquetas</label>
              <div className="zw-tags-input">{outfit.etiquetas.map((t) => <span className="zw-tag-chip" key={t}>{t}</span>)}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   MAIN APP
--------------------------------------------------------------- */
export default function App() {
  const [garments, setGarments] = useState([]);
  const [outfits, setOutfits] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const [view, setView] = useState("armario");
  const [activeCategory, setActiveCategory] = useState("Todas");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState({ colores: [], temporada: "", marca: "", sort: "reciente" });

  const [selectedGarment, setSelectedGarment] = useState(null);
  const [selectedOutfit, setSelectedOutfit] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showOutfitBuilder, setShowOutfitBuilder] = useState(false);

  useEffect(() => {
    (async () => {
      const g = await loadKey("wardrobe:garments", []);
      const o = await loadKey("wardrobe:outfits", []);
      setGarments(g); setOutfits(o); setLoaded(true);
    })();
  }, []);

  const persistGarments = useCallback((next) => { setGarments(next); saveKey("wardrobe:garments", next); }, []);
  const persistOutfits = useCallback((next) => { setOutfits(next); saveKey("wardrobe:outfits", next); }, []);

  const addGarment = (data) => {
    const g = { id: uid(), favorito: false, wearCount: 0, wearHistory: [], createdAt: Date.now(), ...data };
    persistGarments([g, ...garments]);
    setShowAddModal(false);
  };
  const updateGarment = (updated) => {
    persistGarments(garments.map((g) => g.id === updated.id ? updated : g));
    setSelectedGarment(updated);
  };
  const deleteGarment = (id) => {
    persistGarments(garments.filter((g) => g.id !== id));
    setSelectedGarment(null);
  };
  const addOutfit = (data) => {
    const o = { id: uid(), createdAt: Date.now(), ...data };
    persistOutfits([o, ...outfits]);
    setShowOutfitBuilder(false);
  };
  const deleteOutfit = (id) => {
    persistOutfits(outfits.filter((o) => o.id !== id));
    setSelectedOutfit(null);
  };

  const brands = useMemo(() => [...new Set(garments.map((g) => g.marca).filter(Boolean))], [garments]);
  const usedColors = useMemo(() => [...new Set(garments.map((g) => g.colorPrincipal).filter(Boolean))], [garments]);

  const filteredGarments = useMemo(() => {
    let list = [...garments];
    if (view === "favoritos") list = list.filter((g) => g.favorito);
    if (activeCategory !== "Todas") list = list.filter((g) => g.categoria === activeCategory);
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((g) =>
        [g.nombre, g.colorPrincipal, g.categoria, g.marca, g.temporada, ...(g.etiquetas || [])]
          .filter(Boolean).some((f) => f.toLowerCase().includes(q))
      );
    }
    if (filters.colores.length) list = list.filter((g) => filters.colores.includes(g.colorPrincipal));
    if (filters.temporada) list = list.filter((g) => g.temporada === filters.temporada);
    if (filters.marca) list = list.filter((g) => g.marca === filters.marca);
    if (filters.sort === "reciente") list.sort((a, b) => b.createdAt - a.createdAt);
    if (filters.sort === "mas_usado") list.sort((a, b) => (b.wearCount || 0) - (a.wearCount || 0));
    if (filters.sort === "menos_usado") list.sort((a, b) => (a.wearCount || 0) - (b.wearCount || 0));
    return list;
  }, [garments, view, activeCategory, searchQuery, filters]);

  const toggleColorFilter = (c) => setFilters((f) => ({ ...f, colores: f.colores.includes(c) ? f.colores.filter((x) => x !== c) : [...f.colores, c] }));

  return (
    <div className="zw-root">
      <Style />
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:wght@500;700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />

      <header className="zw-header">
        <div className="zw-header-row">
          <button className={`zw-icon-btn ${searchOpen ? "active" : ""}`} onClick={() => { setSearchOpen((s) => !s); setFilterOpen(false); }}>
            <Search size={18} />
          </button>
          <div className="zw-wordmark zw-display">Armario</div>
          <button className={`zw-icon-btn ${filterOpen ? "active" : ""}`} onClick={() => { setFilterOpen((f) => !f); setSearchOpen(false); }}>
            <SlidersHorizontal size={18} />
          </button>
        </div>
        <div className="zw-tabs">
          <button className={`zw-tab ${view === "armario" ? "active" : ""}`} onClick={() => setView("armario")}>Armario</button>
          <button className={`zw-tab ${view === "favoritos" ? "active" : ""}`} onClick={() => setView("favoritos")}>Favoritos</button>
          <button className={`zw-tab ${view === "outfits" ? "active" : ""}`} onClick={() => setView("outfits")}>Outfits</button>
        </div>

        {searchOpen && (
          <div className="zw-search-wrap">
            <input className="zw-search-input" autoFocus placeholder="Buscar por nombre, color, categoría, marca…"
              value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
          </div>
        )}

        {view !== "outfits" && (
          <div className="zw-pillrow">
            <button className={`zw-pill ${activeCategory === "Todas" ? "active" : ""}`} onClick={() => setActiveCategory("Todas")}>Todas</button>
            {CATEGORIES.map((c) => (
              <button key={c} className={`zw-pill ${activeCategory === c ? "active" : ""}`} onClick={() => setActiveCategory(c)}>{c}</button>
            ))}
          </div>
        )}
      </header>

      {filterOpen && view !== "outfits" && (
        <div className="zw-filter-panel">
          <div className="zw-filter-group">
            <span className="zw-filter-label">Color</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, maxWidth: 260 }}>
              {usedColors.length === 0 && <span style={{ fontSize: 11.5, color: "var(--stone)" }}>Sin datos aún</span>}
              {usedColors.map((c) => (
                <button key={c} className={`zw-chip ${filters.colores.includes(c) ? "on" : ""}`} onClick={() => toggleColorFilter(c)}>{c}</button>
              ))}
            </div>
          </div>
          <div className="zw-filter-group">
            <span className="zw-filter-label">Temporada</span>
            <select className="zw-select" value={filters.temporada} onChange={(e) => setFilters({ ...filters, temporada: e.target.value })}>
              <option value="">Todas</option>
              {SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="zw-filter-group">
            <span className="zw-filter-label">Marca</span>
            <select className="zw-select" value={filters.marca} onChange={(e) => setFilters({ ...filters, marca: e.target.value })}>
              <option value="">Todas</option>
              {brands.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
          <div className="zw-filter-group">
            <span className="zw-filter-label">Ordenar por</span>
            <select className="zw-select" value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
              <option value="reciente">Más reciente</option>
              <option value="mas_usado">Más usado</option>
              <option value="menos_usado">Menos usado</option>
            </select>
          </div>
          <div className="zw-filter-group" style={{ justifyContent: "flex-end" }}>
            <button className="zw-btn secondary" onClick={() => setFilters({ colores: [], temporada: "", marca: "", sort: "reciente" })}>
              <RotateCcw size={13} /> Limpiar
            </button>
          </div>
        </div>
      )}

      <main className="zw-main">
        {view !== "outfits" ? (
          <>
            <div className="zw-count">{filteredGarments.length} {filteredGarments.length === 1 ? "prenda" : "prendas"}</div>
            {loaded && filteredGarments.length === 0 ? (
              <div className="zw-empty">
                <Shirt size={34} style={{ margin: "0 auto" }} />
                <h3>{view === "favoritos" ? "Aún no tienes favoritos" : "Tu armario está vacío"}</h3>
                <p>{view === "favoritos" ? "Marca prendas con el corazón para encontrarlas aquí al instante." : "Sube tu primera fotografía y deja que la IA sugiera categoría, color y estilo."}</p>
                {view !== "favoritos" && <button className="zw-btn" onClick={() => setShowAddModal(true)}><Plus size={15} /> Añadir prenda</button>}
              </div>
            ) : (
              <div className="zw-grid">
                {filteredGarments.map((g) => (
                  <div key={g.id} className="zw-card" onClick={() => setSelectedGarment(g)}>
                    <div className="zw-card-photo">
                      <img src={g.image} alt={g.nombre} />
                      <span className="zw-tag-corner">{CATEGORY_ABBR(g.categoria)}</span>
                      <button className="zw-heart-btn" onClick={(e) => { e.stopPropagation(); updateGarment({ ...g, favorito: !g.favorito }); }}>
                        <Heart size={14} fill={g.favorito ? "var(--accent)" : "none"} color={g.favorito ? "var(--accent)" : "var(--ink)"} />
                      </button>
                    </div>
                    <div className="zw-card-info">
                      <div className="zw-card-name">{g.nombre}</div>
                      <div className="zw-card-meta">
                        <span className="zw-dot" style={{ background: colorHex(g.colorPrincipal) }} />
                        <span className="zw-card-color">{g.colorPrincipal} · {g.categoria}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="zw-count">{outfits.length} {outfits.length === 1 ? "outfit" : "outfits"}</div>
            {outfits.length === 0 ? (
              <div className="zw-empty">
                <Layers size={34} style={{ margin: "0 auto" }} />
                <h3>Aún no has creado ningún outfit</h3>
                <p>Combina prendas de tu armario para preparar looks completos por ocasión.</p>
                <button className="zw-btn" onClick={() => setShowOutfitBuilder(true)}><Plus size={15} /> Crear outfit</button>
              </div>
            ) : (
              <div className="zw-grid">
                {outfits.map((o) => {
                  const items = o.garmentIds.map((id) => garments.find((g) => g.id === id)).filter(Boolean).slice(0, 4);
                  return (
                    <div key={o.id} className="zw-outfit-card" onClick={() => setSelectedOutfit(o)}>
                      <div className="zw-outfit-thumbs">
                        {items.map((g) => <img key={g.id} src={g.image} alt={g.nombre} />)}
                        {Array.from({ length: Math.max(0, 4 - items.length) }).map((_, i) => <div key={i} style={{ background: "var(--bg)" }} />)}
                      </div>
                      <div className="zw-outfit-info">
                        <h4>{o.nombre}</h4>
                        <span>{o.ocasion || "Sin ocasión"} · {o.garmentIds.length} prendas</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>

      <button className="zw-fab" onClick={() => view === "outfits" ? setShowOutfitBuilder(true) : setShowAddModal(true)}>
        <Plus size={24} />
      </button>

      {showAddModal && <AddGarmentModal onClose={() => setShowAddModal(false)} onSave={addGarment} />}
      {showOutfitBuilder && <OutfitBuilder garments={garments} onClose={() => setShowOutfitBuilder(false)} onSave={addOutfit} />}
      {selectedGarment && (
        <GarmentDetail
          garment={selectedGarment}
          onClose={() => setSelectedGarment(null)}
          onUpdate={updateGarment}
          onDelete={deleteGarment}
        />
      )}
      {selectedOutfit && (
        <OutfitDetail outfit={selectedOutfit} garments={garments} onClose={() => setSelectedOutfit(null)} onDelete={deleteOutfit} />
      )}
    </div>
  );
}
