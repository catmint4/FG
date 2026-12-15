// app.js — 主程式（v3：修正卡住的載入畫面、合併分頁、深化分析、精簡日期列）

const INK="#1B2430", TEAL="#2F6F5E", GOLD="#C08A3E", RUST="#B5533C", SLATE="#5C7290", PLUM="#7A5C7E", MOSS="#7A8B5A", SAND="#D8C9A3", STONE="#8C97A6";
const CAT_COLORS = {"建案頁":RUST,"生活提案(其他)":SAND,"專家文章":PLUM,"建案熱區巡禮":MOSS,"其他頁面":STONE};
const CHAN_COLORS = {"LINE":"#06C755","Paid Search/Display":GOLD,"Direct":SLATE,"Organic Social":PLUM,"Organic Search":TEAL,"Other":STONE,"Unassigned":"#C2C2C2","Referral":SAND,"Paid Social":RUST};
const BIG_COLORS = {"稅務與繼承":TEAL,"不動產交易":SLATE,"區域環境":SAND,"建築與品牌":MOSS,"居住與維護":PLUM,"市場與政策":STONE,"商用不動產":GOLD};
const SITE_ORIGIN = "https://www.farglory-realty.com.tw";

function fmt(n){ return Math.round(n||0).toLocaleString('en-US'); }
function pct(n){ return (n>0?'+':'') + n.toFixed(1) + '%'; }
function hasChart(){ return typeof Chart !== 'undefined'; }
function linkFor(url){ return SITE_ORIGIN + url; }
function chartBox(id, heightPx){ return `<div class="chart-box" style="height:${heightPx||220}px"><canvas id="${id}"></canvas></div>`; }
function safeChart(canvasId, config){
  if(!hasChart()){
    const el = document.getElementById(canvasId);
    if(el) el.parentElement.replaceWith(Object.assign(document.createElement('div'), {className:'chart-fallback', textContent:'圖表庫尚未載入，僅顯示表格數字'}));
    return null;
  }
  config.options = config.options || {};
  config.options.responsive = true;
  config.options.maintainAspectRatio = false;
  return new Chart(document.getElementById(canvasId), config);
}
function articleLink(url){
  const title = getArticleTitle(url);
  return `<a href="${linkFor(url)}" target="_blank" rel="noopener"><div>${title}</div><div class="url-sub">${url}</div></a>`;
}

// 依「進站意圖→內容成效→導流成效」邏輯排序的分頁
const TABS = [
  {id:'overview', label:'① 總覽'},
  {id:'traffic', label:'② 流量與來源（自然搜尋）'},
  {id:'keywords', label:'③ 進站意圖：關鍵字'},
  {id:'seo', label:'④ 內容成效：文章與分類'},
  {id:'monitor', label:'⑤ 內容健康監控'},
  {id:'aio', label:'⑥ AIO引用監測'},
  {id:'path', label:'⑦ 導流成效：內容→建案'},
  {id:'conversion', label:'⑧ 轉換與留單'},
  {id:'building', label:'⑨ 建案獨立分析'},
  {id:'social', label:'⑩ 自媒體'},
  {id:'guide', label:'📋 資料說明'}
];

let DATA = {};
let CLS_MAP = {};
let TITLE_MAP = {};
let ALL_MONTHS = [];
let RANGE_A = {start:null, end:null};
let RANGE_B = null;

function buildShell(){
  document.getElementById('mainArea').innerHTML = ''; // 修正：清空原本卡住的「資料載入中」文字
  const tabbar = document.getElementById('tabbar');
  TABS.forEach(t=>{ const b=document.createElement('button'); b.className='tabbtn'; b.textContent=t.label; b.dataset.id=t.id; b.onclick=()=>switchTab(t.id); tabbar.appendChild(b); });
  const main = document.getElementById('mainArea');
  TABS.forEach(t=>{ const div=document.createElement('div'); div.className='panel'; div.id='panel-'+t.id; main.appendChild(div); });
  switchTab('overview');
}
function switchTab(id){
  document.querySelectorAll('.tabbtn').forEach(b=>b.classList.toggle('active', b.dataset.id===id));
  document.querySelectorAll('.panel').forEach(p=>p.classList.toggle('active', p.id==='panel-'+id));
}
function renderEmpty(id, title, desc, needs){
  document.getElementById('panel-'+id).innerHTML = `
    <div class="panel-head"><h2>${title}</h2></div>
    <div class="empty-state"><div class="icon">🔲</div><h4>${desc}</h4>
    ${(needs||[]).map(n=>`<span class="need-tag">${n}</span>`).join('')}</div>`;
}
/* 頁籤標題 → sources 分頁的「分頁／資料表」值，用來帶出撈法 */
const SRC_KEY = {
  '總覽':'gsc_page', '流量與來源':'traffic_source', '進站意圖：關鍵字':'gsc_query',
  '內容成效：文章與分類':'pageview', '內容健康監控':'gsc_page',
  '內容有沒有被AI引用':'ai_assistant', '導流成效：內容→建案':'pageview',
  '流量有沒有變成名單':'utm_buttons', '單一建案表現':'pageview', '自媒體':'social'
};
function srcRow(key){
  if(!window.SOURCES || !key) return null;
  return window.SOURCES.find(r => String(r['分頁／資料表']||'').split('/').map(x=>x.trim()).includes(key)) || null;
}
function openSrcModal(key){
  const r = srcRow(key); if(!r) return;
  const row = (k,v) => v ? `<tr><td style="white-space:nowrap;color:var(--ink-soft)">${k}</td><td>${String(v).replace(/</g,'&lt;')}</td></tr>` : '';
  document.getElementById('modalContent').innerHTML = `
    <div class="modal-head"><div><h2>資料怎麼撈：${r['分頁／資料表']||key}</h2>
    <div class="modal-meta">照這張表操作就能重現這一頁的數字</div></div>
    <button class="modal-close" onclick="document.getElementById('overlay').classList.remove('show')">&times;</button></div>
    <table style="font-size:12.5px">
      ${row('來源系統', r['來源系統'])}${row('怎麼撈', r['怎麼撈（照這個做就對）'])}
      ${row('維度', r['維度'])}${row('指標', r['指標'])}${row('篩選條件', r['篩選條件'])}
      ${row('涵蓋期間', r['涵蓋期間'])}${row('更新頻率', r['更新頻率'])}${row('負責人', r['負責人'])}
      ${r['備註與已知問題'] ? `<tr><td style="white-space:nowrap;color:var(--ink-soft)">備註</td><td style="color:#A14232">${String(r['備註與已知問題']).replace(/</g,'&lt;')}</td></tr>` : ''}
    </table>`;
  document.getElementById('overlay').classList.add('show');
}
function panelHead(title, purpose, source, note){
  const key = SRC_KEY[title];
  const r = key ? srcRow(key) : null;
  const link = r ? ` 　<a href="javascript:void(0)" onclick="openSrcModal('${key}')" style="color:var(--teal,#2F6B5F);text-decoration:underline">撈法與欄位 ⓘ</a>` : '';
  const freq = r && r['更新頻率'] ? `　｜　更新：${r['更新頻率']}` : '';
  return `<div class="panel-head"><h2>${title}</h2>
    <div class="panel-q">目的：${purpose}</div>
    <div class="panel-desc">資料來源：${source}${note ? '　｜　'+note : ''}${freq}${link}</div></div>`;
}
function monthsInRange(start, end){ return ALL_MONTHS.filter(m => m >= start && m <= end); }
function monthLabel(m){ return m.slice(2).replace('-','/'); }
function previousPeriodMonths(mA){
  if(!mA.length) return [];
  const idx0 = ALL_MONTHS.indexOf(mA[0]);
  const n = mA.length;
  const prevStart = idx0 - n;
  if(prevStart < 0) return ALL_MONTHS.slice(0, idx0);
  return ALL_MONTHS.slice(prevStart, idx0);
}
function getArticleTitle(url){
  return TITLE_MAP[url] || (CLS_MAP[url] && CLS_MAP[url].title) || url;
}

/* ===== 共用工具（期間對齊、季度、量化差異） ===== */
function sortedMonths(byMonth){
  if(!byMonth || typeof byMonth !== 'object') return [];
  return Object.keys(byMonth).filter(m=>/^\d{4}-\d{2}$/.test(m)).sort();
}
function shiftMonth(m, n){
  const y = +m.slice(0,4), mo = +m.slice(5,7);
  const t = y*12 + (mo-1) + n;
  return String(Math.floor(t/12)).padStart(4,'0') + '-' + String(t%12+1).padStart(2,'0');
}
/* 前期：緊接在選取區間之前、等長的月份 */
function prevPeriodRange(a){
  const ms = monthsInRange(a.start, a.end); if(!ms.length) return null;
  const n = ms.length;
  return { start: shiftMonth(a.start, -n), end: shiftMonth(a.start, -1) };
}
/* 去年同期：同樣月份往前推 12 個月 */
function yoyRange(a){ return { start: shiftMonth(a.start,-12), end: shiftMonth(a.end,-12) }; }
/* 區間內實際有資料的月份數，用來標示涵蓋是否完整 */
function coverage(r){
  if(!r) return {have:0, want:0};
  const want = (+r.end.slice(0,4)*12 + +r.end.slice(5,7)) - (+r.start.slice(0,4)*12 + +r.start.slice(5,7)) + 1;
  return { have: monthsInRange(r.start, r.end).length, want };
}
function quarterOf(m){ return m.slice(0,4)+'Q'+(Math.floor((+m.slice(5,7)-1)/3)+1); }
/* 量化差異：同時給絕對值與百分比，避免只看比例 */
function delta(a, b, digits){
  const d = digits==null ? 0 : digits;
  if(b===0 || b==null) return {abs:a, txt:'—', cls:''};
  const diff = a-b, rel = diff/Math.abs(b)*100;
  return { abs:diff, rel,
           txt:(diff>=0?'+':'') + (d? diff.toFixed(d) : fmt(diff)) + '（' + (rel>=0?'+':'') + rel.toFixed(1) + '%）',
           cls: diff>0 ? 'up' : (diff<0 ? 'down' : '') };
}
/* 排名的進退：名次變小是進步，百分比以「舊名次」為分母 */
function deltaRankCell(nowPos, oldPos){
  if(!oldPos || !nowPos) return `<td class="num">—</td>`;
  const gain = oldPos - nowPos, rel = gain/oldPos*100;
  const color = gain>0 ? TEAL : (gain<0 ? RUST : '#888');
  return `<td class="num" style="color:${color}">${(gain>=0?'進步 ':'退步 ')}${Math.abs(gain).toFixed(1)} 名（${(rel>=0?'+':'')}${rel.toFixed(1)}%）</td>`;
}
function deltaCell(a, b, digits){
  const x = delta(a,b,digits);
  const color = x.cls==='up' ? TEAL : (x.cls==='down' ? RUST : '#888');
  return `<td class="num" style="color:${color}">${x.txt}</td>`;
}
/* 比例一律附上分子/分母，避免「只有百分比沒有量」 */
function ratio(num, den, digits){
  const d = digits==null ? 1 : digits;
  const r = den ? num/den*100 : 0;
  return `${r.toFixed(d)}% <span class="cap">(${fmt(num)}/${fmt(den)})</span>`;
}

/* ============ 日期區間列（含自動對齊比較期間） ============ */
let COMPARE_MODE = 'none';   // none | prev | yoy | custom
function buildRangeBar(){
  const bar = document.getElementById('rangebar');
  if(!ALL_MONTHS.length){ bar.style.display='none'; return; }
  const latest = ALL_MONTHS[ALL_MONTHS.length-1];
  RANGE_A = { start: latest, end: latest };
  const opts = ALL_MONTHS.map(m=>`<option value="${m}">${m}</option>`).join('');
  const optsAll = ALL_MONTHS.concat(
      [1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24].map(i=>shiftMonth(ALL_MONTHS[0],-i))
    ).filter((v,i,a)=>a.indexOf(v)===i).sort().map(m=>`<option value="${m}">${m}</option>`).join('');
  bar.innerHTML = `
    <div class="rangebar-row">
      <label>檢視期間</label>
      <select id="rangeAStart">${opts}</select><span>至</span><select id="rangeAEnd">${opts}</select>
      <span class="cmp-presets">
        <label>對比</label>
        <button class="cmp-btn" data-mode="none">不比較</button>
        <button class="cmp-btn" data-mode="prev">前期</button>
        <button class="cmp-btn" data-mode="yoy">去年同期</button>
        <button class="cmp-btn" data-mode="custom">自訂</button>
      </span>
      <span id="compareFields" style="display:none">
        <select id="rangeBStart">${optsAll}</select><span>至</span><select id="rangeBEnd">${optsAll}</select>
      </span>
      <button id="applyRangeBtn" class="apply-btn">套用</button>
    </div>
    <div class="rangebar-row" id="cmpHint" style="opacity:.75;font-size:12px;margin-top:4px;"></div>
  `;
  document.getElementById('rangeAStart').value = latest;
  document.getElementById('rangeAEnd').value = latest;
  bar.querySelectorAll('.cmp-btn').forEach(b=>{
    b.onclick = ()=>{ COMPARE_MODE = b.dataset.mode; syncCompareUI(); };
  });
  ['rangeAStart','rangeAEnd'].forEach(id=>{
    document.getElementById(id).addEventListener('change', syncCompareUI);
  });
  document.getElementById('applyRangeBtn').addEventListener('click', applyRange);
  syncCompareUI();
}
/* 依選取的檢視期間，自動算出對比期間並顯示出來 */
function autoCompareRange(){
  const a = { start: document.getElementById('rangeAStart').value, end: document.getElementById('rangeAEnd').value };
  if(a.start > a.end) { const t=a.start; a.start=a.end; a.end=t; }
  if(COMPARE_MODE==='prev') return prevPeriodRange(a);
  if(COMPARE_MODE==='yoy')  return yoyRange(a);
  return null;
}
function syncCompareUI(){
  const bar = document.getElementById('rangebar');
  bar.querySelectorAll('.cmp-btn').forEach(b=>b.classList.toggle('on', b.dataset.mode===COMPARE_MODE));
  const custom = COMPARE_MODE==='custom';
  document.getElementById('compareFields').style.display = custom ? 'inline-flex' : 'none';
  const hint = document.getElementById('cmpHint');
  if(COMPARE_MODE==='none'){ hint.textContent=''; return; }
  if(custom){ hint.textContent='自訂對比期間：請在右方選擇起訖月份。'; return; }
  const r = autoCompareRange();
  if(!r){ hint.textContent=''; return; }
  document.getElementById('rangeBStart').value = r.start;
  document.getElementById('rangeBEnd').value = r.end;
  const cov = coverage(r);
  const label = COMPARE_MODE==='prev' ? '前期' : '去年同期';
  hint.innerHTML = `自動對比${label}：<b>${r.start} ~ ${r.end}</b>`
    + (cov.have < cov.want ? `　<span style="color:${RUST}">⚠ 該期間只有 ${cov.have}/${cov.want} 個月有資料，差異僅供參考</span>` : '');
}
function applyRange(){
  RANGE_A = { start: document.getElementById('rangeAStart').value, end: document.getElementById('rangeAEnd').value };
  if(RANGE_A.start > RANGE_A.end){ const t=RANGE_A.start; RANGE_A.start=RANGE_A.end; RANGE_A.end=t; }
  if(COMPARE_MODE==='none') RANGE_B = null;
  else if(COMPARE_MODE==='custom') RANGE_B = { start: document.getElementById('rangeBStart').value, end: document.getElementById('rangeBEnd').value };
  else RANGE_B = autoCompareRange();
  syncCompareUI();
  renderAll();
}
function cmpLabel(){
  if(!RANGE_B) return '';
  const t = COMPARE_MODE==='prev' ? '前期' : (COMPARE_MODE==='yoy' ? '去年同期' : '對比期');
  return `${t} ${RANGE_B.start}~${RANGE_B.end}`;
}

async function main(){
  buildShell();
  const [pageviewByMonth, trafficByMonth, gscQueryByMonth, gscPageByMonth, aiAssistByMonth,
         aioPagesByMonth, aioDailyByMonth, utmByMonth, bannerAdsByMonth, classificationRaw,
         configRaw, sourcesRaw, pvOrgByMonth, gscAiByMonth, aiRefByMonth, engByMonth, pvPathByMonth, leadsByMonth] = await Promise.all([
    loadMonthlyFolder('pageview'), loadMonthlyFolder('traffic-source'), loadMonthlyFolder('gsc-query'),
    loadMonthlyFolder('gsc-page'), loadMonthlyFolder('ai-assistant'),
    loadMonthlyFolder('gsc-aio', m => `${m}-pages.csv`), loadMonthlyFolder('gsc-aio', m => `${m}-daily.csv`),
    loadMonthlyFolder('utm-buttons'), loadMonthlyFolder('banner-ads'), loadSingleFile('data/classification/latest.csv'),
    (typeof loadConfig === 'function' ? loadConfig() : Promise.resolve({})),
    (typeof loadSources === 'function' ? loadSources() : Promise.resolve([])),
    loadMonthlyFolder('pageview-organic'),
    loadMonthlyFolder('gsc-ai'),
    loadMonthlyFolder('ai-referral'),
    loadMonthlyFolder('engagement'),
    loadMonthlyFolder('pageview-organic-path'),
    loadMonthlyFolder('leads')
  ]);
  DATA = { pageview:pageviewByMonth, traffic:trafficByMonth, kw:gscQueryByMonth, seo:gscPageByMonth,
            ai:aiAssistByMonth, aioPages:aioPagesByMonth, aioDaily:aioDailyByMonth, utm:utmByMonth, bannerAds:bannerAdsByMonth };
  window.CONFIG = configRaw || {};
  window.SOURCES = Array.isArray(sourcesRaw) ? sourcesRaw : [];
  DATA.pvOrg = pvOrgByMonth || {};
  DATA.gscAi = gscAiByMonth || {};
  DATA.aiRef = aiRefByMonth || {};
  DATA.eng = engByMonth || {};
  DATA.pvPath = pvPathByMonth || {};
  window.LEADS = leadsByMonth || {};   // 留單_彙總：不放進 DATA，避免 12 月（只有留單）變成可選月份
  CLS_MAP = buildClassificationMap(classificationRaw);

  // 建立全站標題對照表（供文章連結顯示標題用）
  Object.values(pageviewByMonth).forEach(m=>{ m.data.forEach(r=>{ const u=normUrl(r['到達網頁']); if(u && !TITLE_MAP[u]) TITLE_MAP[u]=r['網頁標題']; }); });

  const monthSet = new Set();
  Object.values(DATA).forEach(byMonth => Object.keys(byMonth).forEach(m=>monthSet.add(m)));
  ALL_MONTHS = Array.from(monthSet).sort();

  if(!ALL_MONTHS.length){
    document.getElementById('mainArea').innerHTML = `<div class="empty-state" style="margin-top:40px;"><div class="icon">📂</div><h4>data/ 資料夾內還沒有任何資料</h4></div>`;
    return;
  }
  buildRangeBar();
  renderAll();
}

function renderAll(){
  const mA = monthsInRange(RANGE_A.start, RANGE_A.end);
  const mB = RANGE_B ? monthsInRange(RANGE_B.start, RANGE_B.end) : null;
  renderOverview(mA, mB);
  renderTraffic(mA, mB);
  renderKeywords(mA, mB);
  renderSEO(mA, mB);
  renderMonitor();
  renderAIO(mA, mB);
  renderPath(mA, mB);
  renderConversion(mA, mB);
  renderBuilding(mA);
  renderSocial();
  renderGuide();
}


/* 監控角色：SEO操作字／專家專欄／建案頁／生活提案一般
   CORE_KW：核心關鍵字操作頁 url -> { 操作字, 上刊或改版日, 類型 }
   2026-01 起逐月執行，視為獨立檢視項目，不與 2025 年比較。
   要新增或調整操作字，只改這一個物件即可，篩選與成效表會一起更新。 */
const CORE_KW = {
  '/life-proposal/kw_brand_construction_20240109'            : { kw:'建商',           pub:'2024-01-09', mod:'2026-01-27', old:true },
  '/life-proposal/area_presold-house-in-tainan'              : { kw:'台南預售屋',     pub:'2026-02-06', mod:'',           old:false },
  '/life-proposal/seo_youth-home-loan'                       : { kw:'新青安',         pub:'2026-03-11', mod:'',           old:false },
  '/life-proposal/area_presold-house-in-taichung'            : { kw:'台中預售屋',     pub:'2026-01',    mod:'2026-05-14', old:false, est:true },
  '/life-proposal/area_presold-house-in-kaohsiung'           : { kw:'高雄預售屋',     pub:'2026-02',    mod:'2026-05-14', old:false, est:true },
  '/life-proposal/pre-sale-house-payment-methods'            : { kw:'預售屋付款方式', pub:'2026-07-03', mod:'',           old:false },
  '/life-proposal/pre-sale-property'                         : { kw:'預售屋',         pub:'2026-08-10', mod:'',           old:false },
  '/life-proposal/how-to-calculate-house-size'               : { kw:'坪數怎麼算',     pub:'2026-08-27', mod:'',           old:false },
  '/life-proposal/area_taichung-14th-redevelopment-zone'     : { kw:'台中14期',       pub:'2026-09-17', mod:'',           old:false },
  '/life-proposal/area-pingshi-redevelopment'                : { kw:'平實重劃區',     pub:'2026-11-12', mod:'',           old:false },
  '/life-proposal/area-kaohsiung-nanzi_nuk_function_20250211' : { kw:'高大特區',       pub:'2025-05-31', mod:'2026-11-24', old:true },
  '/life-proposal/things-to-note-when-viewing-a-house-2'     : { kw:'看屋注意事項',   pub:'',           mod:'',           old:true }
};
const SEO_URLS = new Set(Object.keys(CORE_KW));
function coreKwOf(url){ return CORE_KW[String(url||'')] || null; }
const EXPERT_KEYS = [['law_y-rlee','律師'],['hoshichang','何世昌'],['housing-market','何世昌'],
  ['peizhen','劉佩真'],['macromicro','財經M平方'],['expert_zhu','朱智豪'],
  ['expert_li','李同榮'],['expert-li','李同榮']];
function expertOf(url){
  const s = String(url||'');
  if(s.includes('expert_ken')) return null;           // 商用不動產舊文，不列入專家
  for(const [k,name] of EXPERT_KEYS) if(s.includes(k)) return name;
  return null;
}
function classifyRole(url){
  const u = String(url||'');
  if(SEO_URLS.has(u)) return 'SEO操作字';
  if(u.startsWith('/buildings/')) return '建案頁';
  if(expertOf(u)) return '專家專欄';
  if(u.startsWith('/life-proposal') && /\/area[-_]/.test(u)) return '建案熱區巡禮';
  if(u.startsWith('/life-proposal')) return '生活提案一般';
  return '其他';
}

/* ===== 內容群（role）彙總：外部成效用 gsc_page，站內導流/行動用 pageview_organic ===== */
const ROLE_ORDER = ['SEO操作字','專家專欄','建案熱區巡禮','生活提案一般','建案頁','其他'];
const ROLE_COLORS = {'SEO操作字':RUST,'專家專欄':PLUM,'建案熱區巡禮':MOSS,'生活提案一般':SAND,'建案頁':GOLD,'其他':STONE};
const ACTION_COLS = ['點擊預約賞屋','點擊Line','點擊客服Omi','點擊來電0800','點擊實價','點擊導航'];

/* gsc_page → 每個內容群的曝光/點擊/曝光加權平均排名 */
function roleSearch(months){
  const out = {}; const got = [];
  months.forEach(m=>{
    const d = DATA.seo && DATA.seo[m]; if(!d) return;
    got.push(m);
    d.data.forEach(r=>{
      const u = normUrl(r['到達網頁'] || Object.values(r)[0]);
      const role = classifyRole(u);
      const imp = toNum(r['Google自然搜尋曝光次數']), clk = toNum(r['Google自然搜尋點擊次數']);
      const pos = toNum(r['Google自然搜尋平均排名']);
      const o = out[role] = out[role] || {imp:0, clk:0, posW:0, pages:new Set()};
      o.imp += imp; o.clk += clk; o.posW += pos*imp; o.pages.add(u);
    });
  });
  Object.values(out).forEach(o=>{ o.ctr = o.imp? o.clk/o.imp*100 : 0; o.pos = o.imp? o.posW/o.imp : 0; o.n = o.pages.size; });
  Object.defineProperty(out, '__months', {value: got, enumerable:false});
  return out;
}
function roleSearchSeries(months){ return months.map(m=>({month:m, roles: roleSearch([m])})); }

/* pageview_organic → 每個內容群的自然工作階段與站內行動（含預約賞屋、LINE） */
function roleActions(months){
  const out = {}; const got = [];
  months.forEach(m=>{
    const d = DATA.pvOrg && DATA.pvOrg[m]; if(!d) return;
    got.push(m);
    d.data.forEach(r=>{
      const u = normUrl(r['到達網頁']); const role = classifyRole(u);
      const o = out[role] = out[role] || {ses:0, users:0, act:0, appt:0, line:0, cs:0, tel:0, price:0, nav:0, cta:0};
      o.ses += toNum(r['工作階段']); o.users += toNum(r['所有使用者']);
      o.appt += toNum(r['點擊預約賞屋']); o.line += toNum(r['點擊Line']); o.cs += toNum(r['點擊客服Omi']);
      o.tel += toNum(r['點擊來電0800']); o.price += toNum(r['點擊實價']); o.nav += toNum(r['點擊導航']);
      o.cta  += toNum(r['預約賞屋曝光']);
      ACTION_COLS.forEach(c=>{ o.act += toNum(r[c]); });
    });
  });
  Object.values(out).forEach(o=>{ o.per1k = o.ses? o.act/o.ses*1000 : 0; o.apptPer1k = o.ses? o.appt/o.ses*1000 : 0; o.linePer1k = o.ses? o.line/o.ses*1000 : 0; });
  return { roles: out, months: got };
}
/* pageview_organic_path → 每個內容群的自然工作階段與平均停留秒數（涵蓋完整，但沒有事件） */
function roleTraffic(months){
  const out = {}; const got = [];
  months.forEach(m=>{
    const d = DATA.pvPath && DATA.pvPath[m]; if(!d) return;
    got.push(m);
    d.data.forEach(r=>{
      const u = normUrl(r['到達網頁']); const role = classifyRole(u);
      const users = toNum(r['所有使用者']), sec = toNum(r['平均參與秒']);
      const o = out[role] = out[role] || {ses:0, users:0, secW:0};
      o.ses += toNum(r['工作階段']); o.users += users; o.secW += sec*users;
    });
  });
  Object.values(out).forEach(o=>{ o.sec = o.users? o.secW/o.users : 0; });
  return { roles: out, months: got };
}
function roleTrafficSeries(months){ return months.map(m=>({month:m, ...roleTraffic([m])})); }

/* 期間缺資料時給一句明確提示，而不是默默顯示 0 */
function gapNote(wantMonths, gotMonths, what){
  const miss = wantMonths.filter(m=>!gotMonths.includes(m));
  if(!miss.length) return '';
  return `<div class="note-box" style="border-color:${GOLD}">⚠ ${what}：此期間有 ${miss.length} 個月沒有資料（${miss.join('、')}），下列數字僅涵蓋 ${gotMonths.length ? gotMonths.join('、') : '無'}。</div>`;
}

function buildClassificationMap(raw){
  const map = {};
  if(!raw) return map;
  const cleanStr = s => String(s||'').replace(/[\u200b\u200c\u200d\ufeff]/g,'').trim();
  raw.data.forEach(row=>{
    let url = normUrl(row['官網連結']);
    if(!url) return;
    const big = cleanStr(row['大分類']);
    const mid = cleanStr(row['中分類']) === '遺產與贈與稅' ? '遺產與贈與' : cleanStr(row['中分類']);
    const title = cleanStr(row['標題']);
    const publish = cleanStr(row['上刊時間']) || null;
    const topic = cleanStr(row['生活提案']);
    if(big || title) map[url] = { big, mid, title, publish, topic };
  });
  return map;
}

/* ---------- 通用彙總 ---------- */
function aggTraffic(months){
  let chanTotals={}, catTotals={}, organicByCat={}, total=0;
  months.forEach(m=>{
    const tr = DATA.traffic[m]; if(!tr) return;
    tr.data.forEach(row=>{
      const users = toNum(row['所有使用者']);
      const chan = classifyChannel(row['來源/媒介']);
      const cat = classifyPage(row['網頁路徑'], row['網頁標題']);
      total += users; chanTotals[chan]=(chanTotals[chan]||0)+users; catTotals[cat]=(catTotals[cat]||0)+users;
      if(chan==='Organic Search') organicByCat[cat]=(organicByCat[cat]||0)+users;
    });
  });
  return {chanTotals, catTotals, organicByCat, total};
}
function trafficMonthlySeries(months){
  return months.map(m=>{
    const tr = DATA.traffic[m]; let total=0, organic=0; const organicByCat={};
    if(tr) tr.data.forEach(row=>{
      const u=toNum(row['所有使用者']); total+=u;
      const chan = classifyChannel(row['來源/媒介']);
      if(chan==='Organic Search'){ organic+=u; const cat=classifyPage(row['網頁路徑'],row['網頁標題']); organicByCat[cat]=(organicByCat[cat]||0)+u; }
    });
    return {month:m, total, organic, organicByCat};
  });
}
function aggKeywords(months){
  let catTotals={}, totalClicks=0, allRows=[];
  months.forEach(m=>{
    const kw = DATA.kw[m]; if(!kw) return;
    kw.data.forEach(r=>{
      const clicks = toNum(r['Google自然搜尋點擊次數']);
      const cat = classifyKeyword(r['Google自然搜尋關鍵字']);
      catTotals[cat]=(catTotals[cat]||0)+clicks; totalClicks+=clicks;
      allRows.push({ keyword:r['Google自然搜尋關鍵字'], clicks, impressions:toNum(r['Google自然搜尋曝光次數']), ctr:toNum(r['Google自然搜尋點擊率']), position:toNum(r['Google自然搜尋平均排名']) });
    });
  });
  const merged = {};
  allRows.forEach(r=>{
    if(!merged[r.keyword]) merged[r.keyword] = {keyword:r.keyword, clicks:0, impressions:0, position:0, ctr:0, n:0};
    merged[r.keyword].clicks += r.clicks; merged[r.keyword].impressions += r.impressions;
    merged[r.keyword].position += r.position; merged[r.keyword].ctr += r.ctr; merged[r.keyword].n++;
  });
  const rows = Object.values(merged).map(r=>({...r, position:r.position/r.n, ctr:r.ctr/r.n}));
  return {catTotals, totalClicks, rows};
}
function keywordMonthlySeries(months){
  return months.map(m=>{
    const kw = DATA.kw[m]; let total=0;
    if(kw) kw.data.forEach(r=>{ total += toNum(r['Google自然搜尋點擊次數']); });
    return {month:m, total};
  });
}
function aggSEO(months){
  const merged = {};
  months.forEach(m=>{
    const seo = DATA.seo[m]; if(!seo) return;
    seo.data.forEach(r=>{
      const url = normUrl(r['到達網頁'] || Object.values(r)[0]);
      const clicks = toNum(r['Google自然搜尋點擊次數']||r['clicks']);
      if(!merged[url]) merged[url] = { url, clicks:0, impressions:0, position:0, ctr:0, n:0 };
      merged[url].clicks += clicks;
      merged[url].impressions += toNum(r['Google自然搜尋曝光次數']||r['impressions']);
      merged[url].position += toNum(r['Google自然搜尋平均排名']||r['position']);
      merged[url].ctr += toNum(r['Google自然搜尋點擊率']||r['ctr']);
      merged[url].n++;
    });
  });
  return Object.values(merged).map(r=>({...r, position:r.position/r.n, ctr:r.ctr/r.n, cat:classifyPage(r.url)}));
}
function seoMonthlySeries(months){
  return months.map(m=>{
    const seo = DATA.seo[m]; let total=0;
    if(seo) seo.data.forEach(r=>{ total += toNum(r['Google自然搜尋點擊次數']); });
    return {month:m, total};
  });
}
function aggConversion(months){
  const byCat = {};
  months.forEach(m=>{
    const pv = DATA.pageview[m]; if(!pv) return;
    pv.data.forEach(r=>{
      const url = normUrl(r['到達網頁']); const title = r['網頁標題'];
      const cat = classifyPage(url, title);
      byCat[cat] = byCat[cat] || { users:0, appts:0, click_line:0, click_cs:0, click_phone:0, click_price:0, click_nav:0 };
      byCat[cat].users += toNum(r['所有使用者']); byCat[cat].appts += toNum(r['點擊預約賞屋']);
      byCat[cat].click_line += toNum(r['點擊Line']); byCat[cat].click_cs += toNum(r['點擊客服Omi']);
      byCat[cat].click_phone += toNum(r['點擊來電0800']); byCat[cat].click_price += toNum(r['點擊實價']); byCat[cat].click_nav += toNum(r['點擊導航']);
    });
  });
  return byCat;
}
function conversionMonthlySeries(months){
  return months.map(m=>{
    const pv = DATA.pageview[m]; let users=0, appts=0;
    if(pv) pv.data.forEach(r=>{ users+=toNum(r['所有使用者']); appts+=toNum(r['點擊預約賞屋']); });
    return {month:m, cvr: users? appts/users*100 : 0};
  });
}

/* ============ ① 總覽（含全歷史趨勢，不受篩選期間限制） ============ */
function renderOverview(mA, mB){
  const p = document.getElementById('panel-overview');
  const A = aggTraffic(mA);
  const kwA = aggKeywords(mA);
  let aioImpr = 0; mA.forEach(m=>{ const d=DATA.aioDaily[m]; if(d) d.data.forEach(r=>aioImpr+=toNum(r['曝光'])); });
  const rangeLabel = mA.length ? (mA.length===1? mA[0] : `${mA[0]} ~ ${mA[mA.length-1]}`) : '—';

  // 全歷史趨勢（不受篩選影響，讓總覽真正看得出走勢）
  const trendSeries = trafficMonthlySeries(ALL_MONTHS);
  const kwTrendSeries = keywordMonthlySeries(ALL_MONTHS);

  let compareBlock = '';
  if(mB && mB.length){
    compareBlock = `<div class="card" style="margin-bottom:18px;"><h3>期間比較</h3><div class="cap">A：${mA[0]}~${mA[mA.length-1]}　vs　B：${mB[0]}~${mB[mB.length-1]}</div>${chartBox('cmpChart', 200)}</div>`;
  }
  p.innerHTML = `
    ${panelHead('總覽', '一眼看懂網站整體表現與長期走勢', 'GA4到達頁面／Google Search Console', `目前檢視：${rangeLabel}`)}
    <div class="stat-row">
      <div class="stat-chip"><div class="n">${fmt(A.total)}</div><div class="l">全站使用者總數</div></div>
      <div class="stat-chip"><div class="n">${fmt(A.chanTotals['Organic Search']||0)}</div><div class="l">自然搜尋使用者</div></div>
      <div class="stat-chip"><div class="n">${fmt(kwA.totalClicks)}</div><div class="l">Google搜尋點擊總數</div></div>
      <div class="stat-chip"><div class="n">${fmt(aioImpr)}</div><div class="l">AI摘要曝光總次數</div></div>
    </div>
    <div class="card" style="margin-bottom:18px;"><h3>全站流量長期趨勢</h3><div class="cap">${ALL_MONTHS[0]} ~ ${ALL_MONTHS[ALL_MONTHS.length-1]}，不受上方檢視月份篩選影響</div>${chartBox('ovTrend',240)}</div>
    ${compareBlock}
    <div class="grid2">
      <div class="card"><h3>頁面類別佔比（全通路，當期）</h3>${chartBox('ovDonut1',200)}</div>
      <div class="card"><h3>流量管道佔比（當期）</h3>${chartBox('ovDonut2',200)}</div>
    </div>
  `;
  safeChart('ovTrend', { type:'line', data:{ labels: trendSeries.map(s=>monthLabel(s.month)), datasets:[
    {label:'全站使用者', data:trendSeries.map(s=>s.total), borderColor:SLATE, backgroundColor:SLATE, tension:.3},
    {label:'自然搜尋使用者', data:trendSeries.map(s=>s.organic), borderColor:TEAL, backgroundColor:TEAL, tension:.3},
    {label:'Google搜尋點擊', data:kwTrendSeries.map(s=>s.total), borderColor:GOLD, backgroundColor:GOLD, tension:.3, yAxisID:'y1', borderDash:[4,3]}
  ]}, options:{ plugins:{legend:{position:'bottom'}}, scales:{ y:{title:{display:true,text:'使用者數'}}, y1:{position:'right', title:{display:true,text:'搜尋點擊'}, grid:{drawOnChartArea:false}} } } });
  const cats = Object.keys(A.catTotals);
  safeChart('ovDonut1', { type:'doughnut', data:{labels:cats, datasets:[{data:cats.map(c=>A.catTotals[c]), backgroundColor:cats.map(c=>CAT_COLORS[c]||STONE)}]}, options:{plugins:{legend:{position:'bottom',labels:{boxWidth:9,font:{size:10}}}}, cutout:'58%'} });
  const chans = Object.keys(A.chanTotals);
  safeChart('ovDonut2', { type:'doughnut', data:{labels:chans, datasets:[{data:chans.map(c=>A.chanTotals[c]), backgroundColor:chans.map(c=>CHAN_COLORS[c]||STONE)}]}, options:{plugins:{legend:{position:'bottom',labels:{boxWidth:9,font:{size:9.5}}}}, cutout:'58%'} });
  if(mB && mB.length){
    const B = aggTraffic(mB); const kwB = aggKeywords(mB);
    safeChart('cmpChart', { type:'bar', data:{ labels:['全站使用者','自然搜尋使用者','Google搜尋點擊'],
      datasets:[ {label:'期間A', data:[A.total, A.chanTotals['Organic Search']||0, kwA.totalClicks], backgroundColor:TEAL},
                 {label:'期間B', data:[B.total, B.chanTotals['Organic Search']||0, kwB.totalClicks], backgroundColor:GOLD} ] },
      options:{ plugins:{legend:{position:'bottom'}} } });
  }
}

/* ============ ② 流量與來源（聚焦自然搜尋） ============ */
function renderTraffic(mA, mB){
  const p = document.getElementById('panel-traffic');
  if(!mA.length){ renderEmpty('traffic','流量與來源','此期間尚無資料',['data/traffic-source/YYYY-MM.csv']); return; }
  const A = aggTraffic(mA);
  const fullSeries = trafficMonthlySeries(ALL_MONTHS);
  const organicShareSeries = fullSeries.map(s=>({month:s.month, share: s.total? s.organic/s.total*100 : 0}));
  const organicCatSeries = fullSeries.map(s=>s.organicByCat);
  const cats = Object.keys(CAT_COLORS);

  const rows = Object.keys(A.chanTotals).map(c=>({name:c, users:A.chanTotals[c], share:A.chanTotals[c]/A.total*100})).sort((a,b)=>b.users-a.users);

  /* 停留時間：自然搜尋的平均使用者參與秒數（需要 engagement 分頁） */
  const engMonths = sortedMonths(DATA.eng);
  const engSeries = engMonths.map(m=>{
    let sw=0, su=0, aw=0, au=0;
    DATA.eng[m].data.forEach(r=>{
      const u = toNum(r['所有使用者']), sec = toNum(r['平均參與秒']);
      const g = String(r['管道群組']||'').trim();
      aw += sec*u; au += u;
      /* 只取自然搜尋，不可用 /organic/ 比對，否則會把 Organic Social 一起算進來 */
      if(/^organic\s*search$/i.test(g) || /自然搜尋/.test(g)){ sw += sec*u; su += u; }
    });
    return { month:m, organic: su? sw/su : null, all: au? aw/au : null };
  });
  const engQ = {};
  engSeries.forEach(e=>{ const q=quarterOf(e.month); engQ[q]=engQ[q]||{s:0,n:0}; if(e.organic!=null){ engQ[q].s+=e.organic; engQ[q].n++; } });
  const engQArr = Object.entries(engQ).filter(([,v])=>v.n).map(([q,v])=>({q, sec:v.s/v.n}));
  const engFirst = engSeries.find(e=>e.organic!=null), engLast = [...engSeries].reverse().find(e=>e.organic!=null);
  /* 各內容群的停留秒數與工作階段佔比：全站秒數下滑可能只是組成改變，不是內容變差 */
  const pvMonths = sortedMonths(DATA.pvPath);
  const trfSeries = pvMonths.map(m=>({month:m, ...roleTraffic([m])}));
  const trfRoles = ROLE_ORDER.filter(r=>trfSeries.some(x=>x.roles[r] && x.roles[r].users>0));
  const artRoles = ['SEO操作字','專家專欄','建案熱區巡禮','生活提案一般'];
  const shareSeries = trfSeries.map(x=>{
    let tot=0, art=0; Object.keys(x.roles).forEach(r=>{ tot+=x.roles[r].ses; if(artRoles.includes(r)) art+=x.roles[r].ses; });
    return tot? art/tot*100 : null;
  });
  const firstT = trfSeries[0], lastT = trfSeries[trfSeries.length-1];
  const mixBlock = trfSeries.length ? `
    <div class="grid2">
      <div class="card"><h3>各內容群：平均停留秒數</h3><div class="cap">文章類頁面的停留秒數是否真的變短</div>${chartBox('roleSec',220)}</div>
      <div class="card"><h3>文章頁佔自然工作階段的比重(%)</h3><div class="cap">組成改變才是全站秒數下滑的主因</div>${chartBox('artShare',220)}</div>
    </div>
    <div class="note-box">全站平均秒數是各類頁面的加權結果。文章頁的停留時間遠高於建案頁與功能頁，當文章流量萎縮、比重下降時，<b>就算每一類都沒變差，全站平均也會往下掉</b>。判斷內容好壞要看左圖的分群曲線，不是全站那一條。</div>
  ` : '';

  const engBlock = engSeries.length ? `
    <h3 class="section-label">停留時間：自然搜尋訪客的平均參與秒數</h3>
    <div class="stat-row">
      <div class="stat-chip"><div class="n">${engLast? engLast.organic.toFixed(1):'—'}</div><div class="l">最新月份（${engLast?engLast.month:'—'}）</div></div>
      <div class="stat-chip"><div class="n">${engFirst? engFirst.organic.toFixed(1):'—'}</div><div class="l">最早月份（${engFirst?engFirst.month:'—'}）</div></div>
      <div class="stat-chip"><div class="n" style="color:${(engFirst&&engLast&&engLast.organic<engFirst.organic)?RUST:TEAL}">${(engFirst&&engLast)? ((engLast.organic-engFirst.organic)>=0?'+':'')+(engLast.organic-engFirst.organic).toFixed(1)+' 秒':'—'}</div><div class="l">期間變化</div></div>
    </div>
    <div class="grid2">
      <div class="card"><h3>逐月：自然搜尋平均參與秒數</h3>${chartBox('engTrend',200)}</div>
      <div class="card"><h3>逐季：自然搜尋平均參與秒數</h3>${chartBox('engQ',200)}</div>
    </div>
    ${mixBlock}
    <div class="note-box">這個數字回答「訪客停留時間有沒有變長」。但它是全站加權值，下滑可能來自組成改變而非內容變差——請一併看下方的分群曲線再下判斷。</div>
  ` : `<div class="empty-state" style="margin:14px 0;"><div class="icon">⏱</div><h4>停留時間資料待補</h4>
      <p>GA4 →「探索」→ 自由形式，維度：工作階段來源/媒介，指標：所有使用者、工作階段、平均使用者參與，逐月匯出後貼到試算表 <b>engagement</b> 分頁（欄位：年月／管道群組／所有使用者／工作階段／平均參與秒）。</p>
      <span class="need-tag">試算表分頁 engagement</span></div>`;

  p.innerHTML = `
    ${panelHead('流量與來源', '深入分析自然搜尋流量的重要性與組成，其他管道僅供對照', 'GA4到達頁面（依來源/媒介重建管道分類）')}
    <div class="stat-row">
      <div class="stat-chip"><div class="n">${fmt(A.chanTotals['Organic Search']||0)}</div><div class="l">當期自然搜尋使用者</div></div>
      <div class="stat-chip"><div class="n">${A.total? ((A.chanTotals['Organic Search']||0)/A.total*100).toFixed(1) : '0.0'}%</div><div class="l">自然搜尋佔全站比例　<span class="cap">${fmt(A.chanTotals['Organic Search']||0)}/${fmt(A.total)}</span></div></div>
      <div class="stat-chip"><div class="n">${fmt(A.total)}</div><div class="l">全站使用者（對照用）</div></div>
    </div>
    <div class="card" style="margin-bottom:18px;"><h3>自然搜尋佔比長期趨勢</h3><div class="cap">${ALL_MONTHS[0]} ~ ${ALL_MONTHS[ALL_MONTHS.length-1]}，自然搜尋使用者佔全站比例</div>${chartBox('organicShareTrend',220)}</div>
    <div class="card" style="margin-bottom:18px;"><h3>自然搜尋流量：依頁面類別逐月趨勢</h3><div class="cap">哪類內容承接自然搜尋流量、趨勢如何</div>${chartBox('organicCatTrend',240)}</div>
    ${engBlock}
    <h3 class="section-label">對照：全通路管道組成（當期）</h3>
    <div class="grid2">
      <div class="card"><h3>流量管道佔比</h3>${chartBox('trChart',200)}</div>
      <div class="card"><h3>各管道使用者數</h3><table><thead><tr><th>管道</th><th class="num">使用者數</th><th class="num">佔比</th></tr></thead>
      <tbody>${rows.map(r=>`<tr><td>${r.name}</td><td class="num">${fmt(r.users)}</td><td class="num">${r.share.toFixed(1)}%</td></tr>`).join('')}<tr style="font-weight:600;background:#f6f6f4"><td>合計</td><td class="num">${fmt(A.total)}</td><td class="num">100.0%</td></tr></tbody></table></div>
    </div>
  `;
  safeChart('organicShareTrend', { type:'line', data:{ labels: fullSeries.map(s=>monthLabel(s.month)), datasets:[{label:'自然搜尋佔比(%)', data: organicShareSeries.map(s=>s.share), borderColor:TEAL, backgroundColor:TEAL, tension:.3}] }, options:{plugins:{legend:{display:false}}} });
  safeChart('organicCatTrend', { type:'line', data:{ labels: fullSeries.map(s=>monthLabel(s.month)), datasets: cats.map(c=>({label:c, data: organicCatSeries.map(o=>o[c]||0), borderColor:CAT_COLORS[c], backgroundColor:CAT_COLORS[c], tension:.3})) }, options:{plugins:{legend:{position:'bottom'}}} });
  if(trfSeries.length){
    const labs = trfSeries.map(x=>monthLabel(x.month));
    safeChart('roleSec', { type:'line', data:{ labels: labs, datasets: trfRoles.map(r=>({label:r,
      data: trfSeries.map(x=>x.roles[r]? Math.round(x.roles[r].sec) : null),
      borderColor:ROLE_COLORS[r], backgroundColor:ROLE_COLORS[r], tension:.3, spanGaps:true})) },
      options:{plugins:{legend:{position:'bottom'}}, scales:{y:{title:{display:true,text:'秒'}}}} });
    safeChart('artShare', { type:'line', data:{ labels: labs, datasets:[{label:'文章頁佔比(%)',
      data: shareSeries.map(v=>v==null?null:+v.toFixed(1)), borderColor:TEAL, backgroundColor:TEAL, tension:.3, fill:false}] },
      options:{plugins:{legend:{display:false}}, scales:{y:{title:{display:true,text:'%'}}}} });
  }
  if(engSeries.length){
    safeChart('engTrend', { type:'line', data:{ labels: engSeries.map(e=>monthLabel(e.month)),
      datasets:[{label:'自然搜尋（秒）', data: engSeries.map(e=>e.organic), borderColor:TEAL, backgroundColor:TEAL, tension:.3, spanGaps:true}] },
      options:{plugins:{legend:{display:false}}, scales:{y:{title:{display:true,text:'秒'}}}} });
    safeChart('engQ', { type:'bar', data:{ labels: engQArr.map(e=>e.q),
      datasets:[{label:'平均參與秒數', data: engQArr.map(e=>+e.sec.toFixed(1)), backgroundColor:TEAL}] },
      options:{plugins:{legend:{display:false}}, scales:{y:{title:{display:true,text:'秒'}}}} });
  }
  safeChart('trChart', { type:'bar', data:{labels:rows.map(r=>r.name), datasets:[{label:'使用者數', data:rows.map(r=>r.users), backgroundColor:rows.map(r=>CHAN_COLORS[r.name]||STONE)}]}, options:{plugins:{legend:{display:false}}, indexAxis:'y'} });
}

/* ============ ③ 進站意圖：關鍵字 ============ */
function renderKeywords(mA, mB){
  const p = document.getElementById('panel-keywords');
  if(!mA.length){ renderEmpty('keywords','進站關鍵字','此期間尚無資料',['data/gsc-query/YYYY-MM.csv']); return; }
  const A = aggKeywords(mA);
  const catArr = Object.entries(A.catTotals).sort((a,b)=>b[1]-a[1]);
  const top15 = A.rows.slice().sort((a,b)=>b.clicks-a.clicks).slice(0,15);
  const series = keywordMonthlySeries(ALL_MONTHS);

  // 分析①：漲跌幅比較（跟上一個等長期間比）
  const prevMonths = previousPeriodMonths(mA);
  const prevA = prevMonths.length ? aggKeywords(prevMonths) : null;
  let moversHtml = '<p class="cap">尚無足夠歷史資料可比較</p>';
  if(prevA){
    const prevMap = {}; prevA.rows.forEach(r=>prevMap[r.keyword]=r.clicks);
    const movers = A.rows.map(r=>({keyword:r.keyword, now:r.clicks, prev:prevMap[r.keyword]||0, delta:r.clicks-(prevMap[r.keyword]||0)})).filter(r=>r.now>=5||r.prev>=5);
    const rising = movers.slice().sort((a,b)=>b.delta-a.delta).slice(0,8);
    const falling = movers.slice().sort((a,b)=>a.delta-b.delta).slice(0,8);
    moversHtml = `<div class="grid2">
      <div><h4 class="mini-h">📈 上升最多</h4><table><thead><tr><th>關鍵字</th><th class="num">前期→本期</th><th class="num">變化</th></tr></thead>
      <tbody>${rising.map(r=>`<tr><td>${r.keyword}</td><td class="num">${fmt(r.prev)}→${fmt(r.now)}</td><td class="num" style="color:${TEAL}">+${fmt(r.delta)}</td></tr>`).join('')}</tbody></table></div>
      <div><h4 class="mini-h">📉 下滑最多</h4><table><thead><tr><th>關鍵字</th><th class="num">前期→本期</th><th class="num">變化</th></tr></thead>
      <tbody>${falling.map(r=>`<tr><td>${r.keyword}</td><td class="num">${fmt(r.prev)}→${fmt(r.now)}</td><td class="num" style="color:${RUST}">${fmt(r.delta)}</td></tr>`).join('')}</tbody></table></div>
    </div>`;
  }

  // 分析②：高曝光低點閱率機會字（排名不錯但沒人點，標題/摘要可能要優化）
  const avgCtr = A.rows.reduce((s,r)=>s+r.ctr,0)/Math.max(1,A.rows.length);
  const opportunities = A.rows.filter(r=>r.impressions>=50 && r.ctr < avgCtr*0.6).sort((a,b)=>b.impressions-a.impressions).slice(0,10);

  p.innerHTML = `
    ${panelHead('進站意圖：關鍵字', '了解大家用什麼字搜尋進站，並找出上升/下滑趨勢與優化機會', 'Google Search Console')}
    <div class="card" style="margin-bottom:18px;"><h3>逐月點擊趨勢</h3><div class="cap">${ALL_MONTHS[0]} ~ ${ALL_MONTHS[ALL_MONTHS.length-1]}</div>${chartBox('kwTrend',200)}</div>
    <h3 class="section-label">分析①：本期 vs 上一期，誰漲誰跌</h3>
    <div class="card" style="margin-bottom:18px;">${moversHtml}</div>
    <h3 class="section-label">分析②：高曝光低點閱率（標題/摘要優化機會）</h3>
    <div class="card" style="margin-bottom:18px;"><div class="cap">曝光≥50次、點閱率低於當期平均60%的關鍵字——代表排名尚可但沒吸引人點擊</div>
    <table><thead><tr><th>關鍵字</th><th class="num">曝光</th><th class="num">點擊</th><th class="num">點閱率</th><th class="num">平均排名</th></tr></thead>
    <tbody>${opportunities.map(r=>`<tr><td>${r.keyword}</td><td class="num">${fmt(r.impressions)}</td><td class="num">${fmt(r.clicks)}</td><td class="num" style="color:${GOLD}">${(r.ctr*100).toFixed(2)}%</td><td class="num">${r.position.toFixed(1)}</td></tr>`).join('') || '<tr><td colspan="5">此期間無明顯機會字</td></tr>'}</tbody></table></div>
    <h3 class="section-label">基本盤：搜尋意圖10大類 ＋ TOP15關鍵字</h3>
    <div class="grid2">
      <div class="card"><h3>搜尋意圖10大類佔比</h3>${chartBox('kwDonut',220)}</div>
      <div class="card"><h3>類別清單</h3><table><thead><tr><th>分類</th><th class="num">點擊</th><th class="num">佔比</th></tr></thead>
      <tbody>${catArr.map(([c,v])=>`<tr><td>${c}</td><td class="num">${fmt(v)}</td><td class="num">${(v/A.totalClicks*100).toFixed(1)}%</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="card"><h3>搜尋量前15名關鍵字</h3><table><thead><tr><th>關鍵字</th><th class="num">點擊</th><th class="num">曝光</th><th class="num">點閱率</th><th class="num">平均排名</th></tr></thead>
    <tbody>${top15.map(r=>`<tr><td>${r.keyword}</td><td class="num">${fmt(r.clicks)}</td><td class="num">${fmt(r.impressions)}</td><td class="num">${(r.ctr*100).toFixed(1)}%</td><td class="num">${r.position.toFixed(1)}</td></tr>`).join('')}</tbody></table></div>
  `;
  safeChart('kwTrend', { type:'line', data:{labels:series.map(s=>monthLabel(s.month)), datasets:[{label:'點擊', data:series.map(s=>s.total), borderColor:TEAL, backgroundColor:TEAL, tension:.3}]}, options:{plugins:{legend:{display:false}}} });
  const palette=[RUST,TEAL,GOLD,SLATE,PLUM,MOSS,SAND,STONE,"#4A5568","#BFAF9B"];
  safeChart('kwDonut', { type:'doughnut', data:{labels:catArr.map(c=>c[0]), datasets:[{data:catArr.map(c=>c[1]), backgroundColor:palette}]}, options:{plugins:{legend:{position:'bottom',labels:{boxWidth:9,font:{size:9.5}}}}, cutout:'55%'} });
}

/* ============ ④ 內容成效：文章與分類（原④+④b合併） ============ */
function renderSEO(mA, mB){
  const p = document.getElementById('panel-seo');
  if(!mA.length){ renderEmpty('seo','內容成效：文章與分類','此期間尚無資料',['data/gsc-page/YYYY-MM.csv']); return; }
  const rows = aggSEO(mA);
  const nonbuild = rows.filter(r=>r.cat!=='建案頁');
  const top20 = nonbuild.slice().sort((a,b)=>b.clicks-a.clicks).slice(0,20);
  const top20Sum = top20.reduce((s,r)=>s+r.clicks,0);
  const nbTotal = nonbuild.reduce((s,r)=>s+r.clicks,0);
  const grandTotal = rows.reduce((s,r)=>s+r.clicks,0);
  let bigTotals={}, coveredClicks=0;
  nonbuild.forEach(r=>{ const c = CLS_MAP[r.url]; if(c && c.big){ bigTotals[c.big]=(bigTotals[c.big]||0)+r.clicks; coveredClicks += r.clicks; } });
  const bigArr = Object.entries(bigTotals).sort((a,b)=>b[1]-a[1]);
  const coverage = nbTotal ? (coveredClicks/nbTotal*100) : 0;
  const series = seoMonthlySeries(ALL_MONTHS);

  /* ===== 內容群：配合時間軸的趨勢，以及期間對比（量化數字＋Δ） ===== */
  const roleSeriesAll = roleSearchSeries(ALL_MONTHS);
  const rolesShown = ROLE_ORDER.filter(r=>r!=='建案頁' && r!=='其他')
                     .filter(r=>roleSeriesAll.some(x=>x.roles[r] && x.roles[r].imp>0));
  const rA = roleSearch(mA);
  const rB = mB && mB.length ? roleSearch(mB) : null;
  const actA = roleActions(mA);
  const actB = mB && mB.length ? roleActions(mB) : null;
  const trfA = roleTraffic(mA);
  const trfB = mB && mB.length ? roleTraffic(mB) : null;
  /* 兩期有資料的月數不同時，規模欄位一律換成「每月平均」再比，否則 2 個月對 6 個月會得到假的衰退 */
  const nSearchA = (rA.__months||[]).length || 1, nSearchB = rB ? ((rB.__months||[]).length || 1) : 1;
  const nActA = actA.months.length || 1, nActB = actB ? (actB.months.length || 1) : 1;
  const nTrfA = trfA.months.length || 1, nTrfB = trfB ? (trfB.months.length || 1) : 1;
  const searchPerMonth = rB && nSearchA !== nSearchB;
  const actPerMonth = actB && nActA !== nActB;
  const trfPerMonth = trfB && nTrfA !== nTrfB;
  const roleRow = (role)=>{
    const a = rA[role] || {imp:0,clk:0,ctr:0,pos:0,n:0};
    const b = rB ? (rB[role] || {imp:0,clk:0,ctr:0,pos:0,n:0}) : null;
    const sa = (actA.roles[role]||{ses:0,act:0,per1k:0});
    const sb = actB ? (actB.roles[role]||{ses:0,act:0,per1k:0}) : null;
    const impA = searchPerMonth ? a.imp/nSearchA : a.imp, impB = b ? (searchPerMonth ? b.imp/nSearchB : b.imp) : 0;
    const clkA = searchPerMonth ? a.clk/nSearchA : a.clk, clkB = b ? (searchPerMonth ? b.clk/nSearchB : b.clk) : 0;
    const ta = trfA.roles[role] || {ses:0, sec:0}, tb = trfB ? (trfB.roles[role] || {ses:0, sec:0}) : null;
    const sesA = trfPerMonth ? ta.ses/nTrfA : ta.ses, sesB = tb ? (trfPerMonth ? tb.ses/nTrfB : tb.ses) : 0;
    return `<tr><td><span class="dot" style="background:${ROLE_COLORS[role]}"></span>${role}</td>
      <td class="num">${fmt(a.n)}</td>
      <td class="num">${fmt(impA)}</td>${b?deltaCell(impA,impB):''}
      <td class="num">${fmt(clkA)}</td>${b?deltaCell(clkA,clkB):''}
      <td class="num">${a.ctr.toFixed(2)}%</td>${b?deltaCell(a.ctr,b.ctr,2):''}
      <td class="num">${a.pos.toFixed(1)}</td>${b?deltaRankCell(a.pos,b.pos):''}
      <td class="num">${fmt(sesA)}</td>${tb?deltaCell(sesA,sesB):''}
      <td class="num">${ta.sec.toFixed(0)}</td>${tb?deltaCell(ta.sec,tb.sec,0):''}
      <td class="num">${actA.months.length? sa.per1k.toFixed(2) : '<span class="cap">無資料</span>'}</td>${rB?((actA.months.length&&actB&&actB.months.length)?deltaCell(sa.per1k,sb.per1k,2):'<td class="num"><span class="cap">—</span></td>'):''}</tr>`;
  };
  const cmpHead = rB ? `<th class="num">Δ</th>` : '';
  const roleBlock = `
    <h3 class="section-label">Ⓐ 內容群成效：配合時間軸看方向，不只看單期比例</h3>
    <div class="note-box">點閱率會被曝光量這個分母拉動，單看一期的比例無法判斷一個內容群是變好還變壞。以下四張圖都以<b>月</b>為軸，曝光與點擊看規模、點閱率與排名看效率，四者一起看才看得出方向。</div>
    <div class="grid2">
      <div class="card"><h3>各內容群：每月曝光</h3>${chartBox('roleImp',200)}</div>
      <div class="card"><h3>各內容群：每月點擊</h3>${chartBox('roleClk',200)}</div>
    </div>
    <div class="grid2">
      <div class="card"><h3>各內容群：每月點閱率(%)</h3>${chartBox('roleCtr',200)}</div>
      <div class="card"><h3>各內容群：每月平均排名（越低越好）</h3>${chartBox('rolePos',200)}</div>
    </div>
    <div class="card" style="margin-bottom:18px;">
      <h3>內容群期間對比${rB?`：${RANGE_A.start}~${RANGE_A.end} vs ${cmpLabel()}`:`（當期，未選對比期間）`}</h3>
      <div class="cap">Δ 同時標示絕對變化與百分比，排名則以「進步／退步幾名」呈現。${(searchPerMonth||actPerMonth||trfPerMonth)?`<b style="color:${RUST}">兩期有資料的月數不同（搜尋 ${nSearchA} vs ${nSearchB}、流量 ${nTrfA} vs ${nTrfB}、事件 ${nActA} vs ${nActB} 個月），標示「每月平均」的欄位已換算成每月平均再比較。</b>`:''}</div>
      <table><thead><tr><th>內容群</th><th class="num">頁數</th>
        <th class="num">曝光${searchPerMonth?'<br><span class="cap">每月平均</span>':''}</th>${cmpHead}
        <th class="num">點擊${searchPerMonth?'<br><span class="cap">每月平均</span>':''}</th>${cmpHead}
        <th class="num">點閱率</th>${cmpHead}<th class="num">平均排名</th>${cmpHead}
        <th class="num">自然工作階段${trfPerMonth?'<br><span class="cap">每月平均</span>':''}</th>${cmpHead}
        <th class="num">平均停留秒</th>${cmpHead}
        <th class="num">每千階段行動</th>${cmpHead}</tr></thead>
      <tbody>${rolesShown.map(roleRow).join('')}</tbody></table>
      ${gapNote(mA, rA.__months||[], '搜尋成效（gsc_page）')}
      ${gapNote(mA, trfA.months, '自然工作階段與停留秒數（pageview_organic_path）')}
      ${gapNote(mA, actA.months, '站內行動事件（pageview_organic，需到達網頁＋事件格式）')}
      ${rB ? gapNote(mB, rB.__months||[], '對比期間的搜尋成效（gsc_page）') : ''}
      ${rB ? gapNote(mB, trfB?trfB.months:[], '對比期間的自然工作階段') : ''}
      ${rB ? gapNote(mB, actB?actB.months:[], '對比期間的站內行動事件') : ''}
    </div>
    <h3 class="section-label">Ⓑ 單篇文章與分類</h3>`;

  // 分析①：本期 vs 上一期 文章漲跌
  const prevMonths = previousPeriodMonths(mA);
  const prevRows = prevMonths.length ? aggSEO(prevMonths) : [];
  const prevMap = {}; prevRows.forEach(r=>prevMap[r.url]=r.clicks);
  const movers = nonbuild.map(r=>({url:r.url, now:r.clicks, prev:prevMap[r.url]||0, delta:r.clicks-(prevMap[r.url]||0)})).filter(r=>r.now>=5||r.prev>=5);
  const rising = movers.slice().sort((a,b)=>b.delta-a.delta).slice(0,6);
  const falling = movers.slice().sort((a,b)=>a.delta-b.delta).slice(0,6);

  // 分析②：高曝光低點閱率文章（標題待優化）
  const avgCtr = nonbuild.reduce((s,r)=>s+r.ctr,0)/Math.max(1,nonbuild.length);
  const opportunities = nonbuild.filter(r=>r.impressions>=100 && r.ctr < avgCtr*0.6).sort((a,b)=>b.impressions-a.impressions).slice(0,8);

  // 大分類逐月（全歷史）+ 分類結構（供展開）
  const bigMonthly = {}; const structure = {};
  ALL_MONTHS.forEach(m=>{
    const seo = DATA.seo[m]; if(!seo) return;
    seo.data.forEach(r=>{
      const url = normUrl(r['到達網頁'] || Object.values(r)[0]);
      const clicks = toNum(r['Google自然搜尋點擊次數']);
      const c = CLS_MAP[url]; if(!c || !c.big) return;
      bigMonthly[c.big] = bigMonthly[c.big] || {};
      bigMonthly[c.big][m] = (bigMonthly[c.big][m]||0) + clicks;
      if(mA.includes(m)){
        structure[c.big] = structure[c.big] || {};
        structure[c.big][c.mid] = structure[c.big][c.mid] || {};
        structure[c.big][c.mid][url] = structure[c.big][c.mid][url] || { title:getArticleTitle(url), clicks:0 };
        structure[c.big][c.mid][url].clicks += clicks;
      }
    });
  });
  const bigCatsAll = Object.keys(bigMonthly);

  // 主題軸（分類表的「生活提案」欄）：每主題的篇數、點擊、每篇平均點擊
  const topicAgg = {};
  nonbuild.forEach(r=>{
    const c = CLS_MAP[r.url]; const t = (c && c.topic) ? c.topic : '（未分類）';
    const o = topicAgg[t] = topicAgg[t] || {clicks:0, imp:0, n:0};
    o.clicks += r.clicks; o.imp += r.impressions; o.n += 1;
  });
  const topicArr = Object.entries(topicAgg).sort((a,b)=>b[1].clicks-a[1].clicks);
  const topicTotal = topicArr.reduce((s,[,v])=>s+v.clicks,0) || 1;
  const structTotals = {}; Object.keys(structure).forEach(big=>{ structTotals[big]=Object.values(structure[big]).reduce((s,mid)=>s+Object.values(mid).reduce((s2,a)=>s2+a.clicks,0),0); });
  const bigOrder = Object.keys(structure).sort((a,b)=>structTotals[b]-structTotals[a]);
  const structGrand = Object.values(structTotals).reduce((s,v)=>s+v,0);

  /* 核心關鍵字操作成效：只看 CORE_KW 指定的操作頁，獨立於全站 */
  const prevPosMap = {}; prevRows.forEach(r=>prevPosMap[r.url]=r.position);
  const prevImpMap = {}; prevRows.forEach(r=>prevImpMap[r.url]=r.impressions);
  const curMap = {}; rows.forEach(r=>curMap[r.url]=r);
  const coreRows = Object.entries(CORE_KW).map(([url,info])=>{
    const c = curMap[url] || null;
    const firstM = ALL_MONTHS.find(m=>{
      const s = DATA.seo[m]; if(!s) return false;
      return s.data.some(r=>normUrl(r['到達網頁']||Object.values(r)[0])===url && toNum(r['Google自然搜尋曝光次數'])>0);
    }) || null;
    return {
      url, kw:info.kw, pub:info.pub, mod:info.mod, old:info.old, est:!!info.est, firstM,
      imp: c?c.impressions:0, clicks: c?c.clicks:0, pos: c?c.position:null,
      ctr: (c&&c.impressions)?(c.clicks/c.impressions*100):0,
      prevClicks: prevMap[url]||0, prevImp: prevImpMap[url]||0, prevPos: prevPosMap[url]||null
    };
  }).sort((a,b)=>b.imp-a.imp);
  const coreImp = coreRows.reduce((s,r)=>s+r.imp,0);
  const coreClk = coreRows.reduce((s,r)=>s+r.clicks,0);
  const siteImp = rows.reduce((s,r)=>s+r.impressions,0);
  const arrow = (now, prev, lowerBetter) => {
    if(prev===null || prev===undefined || !prev) return '<span style="color:#9aa">—</span>';
    if(now===null) return '<span style="color:#9aa">—</span>';
    const d = now - prev, good = lowerBetter ? d < 0 : d > 0;
    if(Math.abs(d) < (lowerBetter?0.3:0.5)) return '<span style="color:#9aa">持平</span>';
    return `<span style="color:${good?TEAL:RUST}">${d>0?'+':''}${lowerBetter?d.toFixed(1):fmt(Math.round(d))}</span>`;
  };

  p.innerHTML = `
    ${panelHead('內容成效：文章與分類', '了解進站後大家看什麼文章、哪個主題該投入，並找出上升/下滑與優化機會', 'Google Search Console ＋ 遠房官網文章對應分類表')}
    ${roleBlock}
    <h3 class="section-label">核心關鍵字操作成效（SEO 操作字）</h3>
    <div class="card" style="margin-bottom:18px;">
      <div class="cap" style="margin-bottom:10px;">
        2026-01 起逐月執行，<b>獨立檢視、不與 2025 年比較</b>。「vs 上一期」為與等長前期相比；排名以數字變小為進步。
        各欄可點擊標題排序。操作字清單維護於 <code>app.js</code> 的 <code>CORE_KW</code>。
      </div>
      <div class="stat-row" style="margin-bottom:12px;">
        <div class="stat-chip"><div class="n">${fmt(coreImp)}</div><div class="l">操作頁本期曝光</div></div>
        <div class="stat-chip"><div class="n">${fmt(coreClk)}</div><div class="l">操作頁本期點擊</div></div>
        <div class="stat-chip"><div class="n">${siteImp?(coreImp/siteImp*100).toFixed(1):0}%</div><div class="l">佔全站曝光</div></div>
        <div class="stat-chip"><div class="n">${coreImp?(coreClk/coreImp*100).toFixed(2):0}%</div><div class="l">操作頁平均 CTR</div></div>
      </div>
      <table><thead><tr>
        <th data-sort>操作字</th><th data-sort>上刊日</th><th data-sort>修改日</th><th data-sort>首次有曝光</th>
        <th data-sort class="num">曝光</th><th data-sort class="num">vs上期</th>
        <th data-sort class="num">點擊</th><th data-sort class="num">vs上期</th>
        <th data-sort class="num">CTR</th><th data-sort class="num">平均排名</th><th data-sort class="num">排名vs上期</th>
      </tr></thead><tbody>
      ${coreRows.map(r=>`<tr>
        <td>${articleLink(r.url)}<br><span class="cap">${r.kw}</span></td>
        <td>${r.pub||'—'}${r.old?'<br><span class="cap" style="color:#A14232">舊文修改</span>':''}${r.est?'<br><span class="cap" style="color:#A14232">依資料推估</span>':''}</td>
        <td>${r.mod||'—'}</td>
        <td>${r.firstM||'—'}${(r.pub&&r.firstM&&r.firstM<r.pub.slice(0,7))?'<br><span class="cap" style="color:#A14232">早於上刊日</span>':''}</td>
        <td class="num">${r.imp?fmt(r.imp):'—'}</td>
        <td class="num">${arrow(r.imp, r.prevImp, false)}</td>
        <td class="num">${r.clicks?fmt(r.clicks):'0'}</td>
        <td class="num">${arrow(r.clicks, r.prevClicks, false)}</td>
        <td class="num">${r.imp?r.ctr.toFixed(2)+'%':'—'}</td>
        <td class="num">${r.pos?r.pos.toFixed(1):'—'}</td>
        <td class="num">${arrow(r.pos, r.prevPos, true)}</td>
      </tr>`).join('')}
      <tr style="font-weight:700;background:#f4f2ec;">
        <td>合計／均值</td><td>—</td><td>—</td><td>—</td>
        <td class="num">${fmt(coreImp)}</td><td class="num">—</td>
        <td class="num">${fmt(coreClk)}</td><td class="num">—</td>
        <td class="num">${coreImp?(coreClk/coreImp*100).toFixed(2)+'%':'—'}</td>
        <td class="num">—</td><td class="num">—</td>
      </tr>
      </tbody></table>
      <div class="cap" style="margin-top:10px;">
        「—」代表該期間此頁無曝光紀錄。標為「早於上刊日」者，表示 GSC 在對照表所載上刊日之前就有該頁曝光，需回頭確認對照表。標為「依資料推估」者，對照表日期與實際不符，已改用 GSC 首次出現曝光的月份。2026-11 之後才上刊或改版的頁面（平實重劃區、高大特區）在目前資料區間內尚無成效可評價。
      </div>
    </div>
    <div class="stat-row">
      <div class="stat-chip"><div class="n">${fmt(top20Sum)}</div><div class="l">TOP20頁面合計點擊</div></div>
      <div class="stat-chip"><div class="n">${nbTotal?(top20Sum/nbTotal*100).toFixed(1):0}%</div><div class="l">佔非建案內容比重</div></div>
      <div class="stat-chip"><div class="n">${grandTotal?(top20Sum/grandTotal*100).toFixed(1):0}%</div><div class="l">佔全站比重</div></div>
      <div class="stat-chip"><div class="n">${coverage.toFixed(1)}%</div><div class="l">官方分類表收錄率</div></div>
    </div>
    <div class="card" style="margin-bottom:18px;"><h3>逐月點擊趨勢（不含建案頁）</h3><div class="cap">${ALL_MONTHS[0]} ~ ${ALL_MONTHS[ALL_MONTHS.length-1]}</div>${chartBox('seoTrend',200)}</div>

    <h3 class="section-label">分析①：本期 vs 上一期，哪些文章漲跌最多</h3>
    <div class="card" style="margin-bottom:18px;"><div class="grid2">
      <div><h4 class="mini-h">📈 上升最多</h4><table><thead><tr><th>文章</th><th class="num">前期→本期</th><th class="num">變化</th></tr></thead>
      <tbody>${rising.map(r=>`<tr><td>${articleLink(r.url)}</td><td class="num">${fmt(r.prev)}→${fmt(r.now)}</td><td class="num" style="color:${TEAL}">+${fmt(r.delta)}</td></tr>`).join('') || '<tr><td colspan="3">尚無足夠資料比較</td></tr>'}</tbody></table></div>
      <div><h4 class="mini-h">📉 下滑最多</h4><table><thead><tr><th>文章</th><th class="num">前期→本期</th><th class="num">變化</th></tr></thead>
      <tbody>${falling.map(r=>`<tr><td>${articleLink(r.url)}</td><td class="num">${fmt(r.prev)}→${fmt(r.now)}</td><td class="num" style="color:${RUST}">${fmt(r.delta)}</td></tr>`).join('') || '<tr><td colspan="3">尚無足夠資料比較</td></tr>'}</tbody></table></div>
    </div></div>

    <h3 class="section-label">分析②：高曝光低點閱率（標題待優化）</h3>
    <div class="card" style="margin-bottom:18px;"><div class="cap">曝光≥100次、點閱率低於當期平均60%——排名不錯但標題不吸引人點擊</div>
    <table><thead><tr><th>文章</th><th class="num">曝光</th><th class="num">點擊</th><th class="num">點閱率</th><th class="num">排名</th></tr></thead>
    <tbody>${opportunities.map(r=>`<tr><td>${articleLink(r.url)}</td><td class="num">${fmt(r.impressions)}</td><td class="num">${fmt(r.clicks)}</td><td class="num" style="color:${GOLD}">${(r.ctr*100).toFixed(2)}%</td><td class="num">${r.position.toFixed(1)}</td></tr>`).join('') || '<tr><td colspan="5">此期間無明顯機會文章</td></tr>'}</tbody></table></div>

    <h3 class="section-label">基本盤：TOP20文章 ＋ 官方分類貢獻度</h3>
    <div class="grid2">
      <div class="card"><h3>官方大分類佔比（當期）</h3>${chartBox('seoBigDonut',220)}</div>
      <div class="card"><h3>TOP20文章（點標題開新視窗）</h3><table><thead><tr><th>#</th><th>文章</th><th class="num">點擊</th><th class="num">排名</th><th class="num">點閱率</th></tr></thead>
      <tbody>${top20.slice(0,12).map((a,i)=>`<tr><td>${i+1}</td><td>${articleLink(a.url)}</td><td class="num">${fmt(a.clicks)}</td><td class="num">${a.position.toFixed(1)}</td><td class="num">${(a.ctr*100).toFixed(1)}%</td></tr>`).join('')}</tbody></table></div>
    </div>

    <h3 class="section-label">主題軸：哪一類主題最會帶流量</h3>
    <div class="card" style="margin-bottom:18px;">
      <div class="cap">依分類表「生活提案」欄彙總。<b>每篇平均點擊</b>比總點擊更能看出效率——篇數少但平均高的主題，值得加碼選題。</div>
      <table><thead><tr><th>主題</th><th class="num">篇數</th><th class="num">點擊</th><th class="num">佔比</th><th class="num">曝光</th><th class="num">每篇平均點擊</th></tr></thead>
      <tbody>${topicArr.map(([t,v])=>`<tr><td>${t}</td><td class="num">${fmt(v.n)}</td><td class="num">${fmt(v.clicks)}</td><td class="num">${(v.clicks/topicTotal*100).toFixed(1)}%</td><td class="num">${fmt(v.imp)}</td><td class="num"><b>${(v.clicks/Math.max(1,v.n)).toFixed(0)}</b></td></tr>`).join('') || '<tr><td colspan="6">此期間無分類資料</td></tr>'}</tbody></table>
    </div>

    <h3 class="section-label">大分類逐月趨勢 ＋ 展開至中分類／文章</h3>
    <div class="card" style="margin-bottom:18px;"><div class="cap">${ALL_MONTHS[0]} ~ ${ALL_MONTHS[ALL_MONTHS.length-1]}，長期趨勢不受檢視月份篩選影響</div>${chartBox('bigTrendChart',260)}</div>
    <div class="card"><h3>點大分類展開中分類，再點中分類展開文章（依當期資料）</h3><div id="drilldown"></div></div>
  `;
  drawRoleCharts(roleSeriesAll, rolesShown);
  safeChart('seoTrend', { type:'line', data:{ labels:series.map(s=>monthLabel(s.month)), datasets:[{label:'點擊', data:series.map(s=>s.total), borderColor:TEAL, backgroundColor:TEAL, tension:.3}] }, options:{plugins:{legend:{display:false}}} });
  safeChart('seoBigDonut', { type:'doughnut', data:{labels:bigArr.map(c=>c[0]), datasets:[{data:bigArr.map(c=>c[1]), backgroundColor:[TEAL,SLATE,GOLD,PLUM,MOSS,SAND,STONE]}]}, options:{plugins:{legend:{position:'bottom',labels:{boxWidth:9,font:{size:10}}}}, cutout:'55%'} });
  safeChart('bigTrendChart', { type:'line', data:{ labels: ALL_MONTHS.map(monthLabel), datasets: bigCatsAll.sort((a,b)=>Object.values(bigMonthly[b]).reduce((s,v)=>s+v,0)-Object.values(bigMonthly[a]).reduce((s,v)=>s+v,0)).map(c=>({label:c, data: ALL_MONTHS.map(m=>bigMonthly[c][m]||0), borderColor:BIG_COLORS[c]||STONE, backgroundColor:BIG_COLORS[c]||STONE, tension:.3})) },
    options:{ plugins:{legend:{position:'bottom',labels:{boxWidth:10,font:{size:10}}}} } });

  const dd = document.getElementById('drilldown');
  if(!bigOrder.length){ dd.innerHTML = '<p class="cap">此期間無已分類文章可展開</p>'; return; }
  dd.innerHTML = bigOrder.map(big=>{
    const share = (structTotals[big]/structGrand*100).toFixed(1);
    return `<div class="tree-row tree-big" data-big="${big}"><span class="tree-toggle">▸</span> <b>${big}</b><span class="tree-meta">${fmt(structTotals[big])} 次點擊　·　${share}%</span></div>
    <div class="tree-children" id="mid-${cssId(big)}" style="display:none"></div>`;
  }).join('');
  bigOrder.forEach(big=>{
    const row = dd.querySelector(`.tree-row[data-big="${CSS.escape(big)}"]`);
    row.addEventListener('click', ()=>{
      const container = document.getElementById('mid-'+cssId(big));
      const isOpen = container.style.display !== 'none';
      container.style.display = isOpen ? 'none' : 'block';
      row.querySelector('.tree-toggle').textContent = isOpen ? '▸' : '▾';
      if(!isOpen && !container.dataset.built){
        const mids = structure[big];
        const midTotals = Object.keys(mids).map(mid=>({mid, total: Object.values(mids[mid]).reduce((s,a)=>s+a.clicks,0)})).sort((a,b)=>b.total-a.total);
        container.innerHTML = midTotals.map(({mid,total})=>`
          <div class="tree-row tree-mid" data-big="${big}" data-mid="${mid}"><span class="tree-toggle">▸</span> ${mid} <span class="tree-meta">${fmt(total)} 次點擊</span></div>
          <div class="tree-children" id="art-${cssId(big)}-${cssId(mid)}" style="display:none"></div>`).join('');
        container.dataset.built = '1';
        midTotals.forEach(({mid})=>{
          const midRow = container.querySelector(`.tree-row[data-mid="${CSS.escape(mid)}"]`);
          midRow.addEventListener('click', (ev)=>{
            ev.stopPropagation();
            const artContainer = document.getElementById(`art-${cssId(big)}-${cssId(mid)}`);
            const artOpen = artContainer.style.display !== 'none';
            artContainer.style.display = artOpen ? 'none' : 'block';
            midRow.querySelector('.tree-toggle').textContent = artOpen ? '▸' : '▾';
            if(!artOpen && !artContainer.dataset.built){
              const articles = Object.entries(structure[big][mid]).map(([url,d])=>({url, ...d})).sort((a,b)=>b.clicks-a.clicks);
              artContainer.innerHTML = `<table><thead><tr><th>文章</th><th class="num">點擊</th></tr></thead><tbody>
                ${articles.map(a=>`<tr><td>${articleLink(a.url)}</td><td class="num">${fmt(a.clicks)}</td></tr>`).join('')}
              </tbody></table>`;
              artContainer.dataset.built = '1';
            }
          });
        });
      }
    });
  });
}
function drawRoleCharts(roleSeriesAll, rolesShown){
  const labels = roleSeriesAll.map(x=>monthLabel(x.month));
  const mk = (canvas, pick, opt)=> safeChart(canvas, { type:'line',
    data:{ labels, datasets: rolesShown.map(r=>({ label:r, data: roleSeriesAll.map(x=>pick(x.roles[r])),
      borderColor:ROLE_COLORS[r], backgroundColor:ROLE_COLORS[r], tension:.3, spanGaps:true })) },
    options: Object.assign({plugins:{legend:{position:'bottom'}}}, opt||{}) });
  mk('roleImp', o=>o?o.imp:null);
  mk('roleClk', o=>o?o.clk:null);
  mk('roleCtr', o=>o?+o.ctr.toFixed(2):null);
  mk('rolePos', o=>o?+o.pos.toFixed(1):null, {scales:{y:{reverse:true, title:{display:true,text:'平均排名'}}}});
}

function cssId(s){ return String(s).replace(/[^a-zA-Z0-9\u4e00-\u9fff]/g,'_'); }

/* ============ ⑤ 內容健康監控（三道閘門 × 四級判定 × 區間參數化） ============ */
function renderMonitor(){
  const p = document.getElementById('panel-monitor');
  const months = ALL_MONTHS.filter(m => DATA.seo[m]);
  if(months.length < 2){ renderEmpty('monitor','內容健康監控','至少需要2個月資料才能計算趨勢',['gsc_page 分頁（多個月份）']); return; }

  /* --- 門檻：優先讀 config 分頁，讀不到用預設 --- */
  const C = (typeof CONFIG === 'object' && CONFIG) ? CONFIG : {};
  const num = (k, d) => { const v = parseFloat(C[k]); return isNaN(v) ? d : v; };
  let TH = {
    clickDrop: num('點擊跌幅門檻%', 30),
    posWorsen: num('排名退步門檻', 5),
    minImp:    num('最低曝光門檻_月', 500),
    ctrAchieve:num('CTR達成率門檻%', 60),
    exemptDays:num('新頁豁免天數', 60),
    peakDrop:  num('距高峰跌幅門檻%', 50),
    capN:      num('每期處理上限篇數', 15),
    engageDrop:num('參與率下滑門檻pt', 10),
    minSess:   num('站內最低工作階段', 100)
  };
  let peakMode = (C['距高峰基準']==='絕對') ? 'abs' : 'rel';

  /* --- 建立 url × month 的序列 --- */
  const S = {};
  months.forEach(m=>{
    DATA.seo[m].data.forEach(r=>{
      const url = normUrl(r['到達網頁'] || Object.values(r)[0]);
      if(!url || classifyPage(url)==='建案頁') return;
      (S[url] = S[url] || {c:{},i:{},t:{},p:{}});
      S[url].c[m] = toNum(r['Google自然搜尋點擊次數']);
      S[url].i[m] = toNum(r['Google自然搜尋曝光次數'] || r['Google自然搜尋曝光數']);
      S[url].t[m] = toNum(r['Google自然搜尋點擊率']);
      S[url].p[m] = toNum(r['Google自然搜尋平均排名']);
    });
  });

  /* --- 期間：跟隨頂部的檢視月份 --- */
  function periodMonths(){ return monthsInRange(RANGE_A.start, RANGE_A.end).filter(m=>DATA.seo[m]); }
  function shiftYear(ms){ return ms.map(m=>{ const [y,mm]=m.split('-'); return (Number(y)-1)+'-'+mm; }).filter(m=>DATA.seo[m]); }
  function basisMonths(cur, basis){
    if(basis==='yoy') return shiftYear(cur);
    const i0 = months.indexOf(cur[0]); const n = cur.length;
    return months.slice(Math.max(0,i0-n), i0);
  }
  const sum = (o, ms, k) => ms.reduce((s,m)=>s+((S[o]&&S[o][k][m])||0),0);
  function wPos(o, ms){ let a=0,b=0; ms.forEach(m=>{ const im=(S[o]&&S[o].i[m])||0, ps=(S[o]&&S[o].p[m]); if(im>0&&ps){a+=ps*im;b+=im;} }); return b? a/b : null; }

  /* --- 期望CTR：用本站自己各排名區間的中位數 --- */
  function median(arr){ if(!arr.length) return null; const a=arr.slice().sort((x,y)=>x-y); const h=Math.floor(a.length/2); return a.length%2?a[h]:(a[h-1]+a[h])/2; }
  function buildExpectedCtr(ms){
    const buckets={};
    Object.keys(S).forEach(u=>ms.forEach(m=>{
      const im=S[u].i[m], ps=S[u].p[m], ct=S[u].t[m];
      if(im>=50 && ps){ const b=Math.min(20,Math.max(1,Math.round(ps))); (buckets[b]=buckets[b]||[]).push(ct); }
    }));
    const exp={}; Object.keys(buckets).forEach(b=>exp[b]=median(buckets[b]));
    return pos => { if(!pos) return null; const b=Math.min(20,Math.max(1,Math.round(pos))); return exp[b]||null; };
  }

  /* --- 站內成效（pageview_organic）：自然進站後的參與與轉換 --- */
  const ON = {};
  const CVE = ['點擊預約賞屋','點擊Line','點擊客服Omi','點擊來電0800'];
  Object.keys(DATA.pvOrg || {}).forEach(m => {
    (DATA.pvOrg[m].data || []).forEach(r => {
      const u = normUrl(r['到達網頁']); if(!u) return;
      const o = (ON[u] = ON[u] || {});
      const s = toNum(r['工作階段']);
      let er = toNum(r['參與度']);            // GA4 匯出的參與度是比率(0~1)
      if(er > 1) er = er / Math.max(1, s);     // 若來源改成次數，退回算比率
      const cv = CVE.reduce((t,k)=>t+toNum(r[k]),0);
      const ex = toNum(r['預約賞屋曝光']);
      const p = (o[m] = o[m] || {s:0,e:0,cv:0,ex:0});
      p.s+=s; p.e+=er*s; p.cv+=cv; p.ex+=ex;   // e 存成「參與工作階段數」，加權用
    });
  });
  const onSum = (u, ms, k) => ms.reduce((t,m)=>t+((ON[u]&&ON[u][m]&&ON[u][m][k])||0),0);

  /* --- 全站每月總點擊：把站層級的漲跌從個別文章判定中扣掉 --- */
  const siteTotal = {};
  months.forEach(m=>{ siteTotal[m] = Object.keys(S).reduce((t,u)=>t+(S[u].c[m]||0),0); });

  /* --- 每月 TOP30 名單 → 穩定度（上榜期數 ÷ 總期數） --- */
  const STAB_N = 30;
  const top20Sets = {};
  months.forEach(m=>{
    const arr = Object.keys(S).map(u=>({u, c:S[u].c[m]||0})).filter(x=>x.c>0)
                  .sort((a,b)=>b.c-a.c).slice(0,STAB_N).map(x=>x.u);
    top20Sets[m] = new Set(arr);
  });
  const stability = {};
  Object.keys(S).forEach(u=>{
    const hit = months.filter(m=>top20Sets[m].has(u)).length;
    stability[u] = months.length ? hit/months.length*100 : 0;
  });

  /* --- 首次出現月份（沒有上刊日時的備援） --- */
  const firstSeen={}; Object.keys(S).forEach(u=>{ const ms=months.filter(m=>S[u].c[m]!=null||S[u].i[m]>0); firstSeen[u]=ms.length?ms[0]:null; });
  function ageDays(url, curEnd){
    const cls = CLS_MAP[url];
    const base = (cls && cls.publish) ? cls.publish : (firstSeen[url] ? firstSeen[url]+'-01' : null);
    if(!base) return null;
    return Math.round((new Date(curEnd+'-28') - new Date(base)) / 86400000);
  }

  let basis='prev', group='all', sortMode='lost';

  p.innerHTML = `
    ${panelHead('內容健康監控', '用一致的規則分出「該立刻改版 / 該觀察 / 資料不足 / 正常」，並直接給出建議動作',
      'Google Search Console ＋ 文章對應分類表', '期間跟隨上方「檢視月份」；門檻可在試算表 config 分頁調整')}
    <details class="card" style="margin-bottom:14px;background:#FAF8F4">
      <summary style="cursor:pointer;font-weight:700;font-size:13px;list-style:none">▸ 欄位說明與判定規則（點開）</summary>
      <div style="margin-top:12px">

      <h4 class="mini-h">一、欄位怎麼看</h4>
      <table style="font-size:12px"><thead><tr><th style="width:110px">欄位</th><th>意思</th><th style="width:34%">怎麼判讀</th></tr></thead><tbody>
        <tr><td><b>當期點擊</b></td><td>檢視月份區間的自然搜尋點擊加總</td><td>—</td></tr>
        <tr><td><b>變化</b></td><td>當期點擊 vs 比較期點擊</td><td>▼ 是下滑、▲ 是成長</td></tr>
        <tr><td><b>平均排名</b></td><td>Google 平均排名，用曝光加權</td><td>數字越小越好</td></tr>
        <tr><td><b>排名變化</b></td><td>當期排名減比較期排名</td><td><b>正數＝退步</b>（例如 +4.2 是從第 5 名退到第 9.2 名）</td></tr>
        <tr><td><b>CTR達成率</b></td><td>這篇的 CTR ÷ 本站同排名區間的中位數 CTR</td><td>100%＝跟同排名的其他文章一樣。<b>低於 70% 才是問題</b>，高於 100% 是好事</td></tr>
        <tr><td><b>（下方 pt）</b></td><td>達成率較比較期的增減，單位是百分點</td><td><b>−82pt 就是達成率掉了 82 個百分點</b>，例如從 247% 掉到 165%</td></tr>
        <tr><td><b>穩定度</b></td><td>這篇在全部歷史月份中，進入「當月點擊 TOP30」的比例</td><td>100%＝每個月都在榜上。<b>高穩定度卻亮紅燈＝最該優先處理</b></td></tr>
      </tbody></table>

      <h4 class="mini-h" style="margin-top:16px">二、判定的三道閘門</h4>
      <table style="font-size:12px"><thead><tr><th style="width:110px">閘門</th><th>檢查什麼</th><th style="width:30%">不通過</th></tr></thead><tbody>
        <tr><td>① 曝光門檻</td><td>當期曝光是否達到最低量</td><td><b>⚪ 資料不足</b>，不判定。避免 5 次點擊變 4 次就被當成 −20%</td></tr>
        <tr><td>② 新頁豁免</td><td>上刊是否已滿 <b>60 天（2 個月）</b>，上刊日取自分類表</td><td><b>⚪ 豁免中</b>，不判定衰退。新文章前兩個月排名還在爬升，本來就會震盪。天數可在 config 分頁改</td></tr>
        <tr><td>③ 條件計數</td><td>下表四項各自判斷，看命中幾項</td><td>依命中數分級</td></tr>
      </tbody></table>

      <h4 class="mini-h" style="margin-top:16px">三、六項條件（ａ~ｄ站外搜尋表現，ｅ~ｆ站內成效）</h4>
      <table style="font-size:12px"><thead><tr><th style="width:110px">條件</th><th>觸發標準</th><th style="width:34%">代表什麼</th></tr></thead><tbody>
        <tr><td>ａ 點擊跌幅</td><td>較比較期下滑 ≥ 門檻</td><td>需求流失或被站內其他文章蠶食</td></tr>
        <tr><td>ｂ 排名退步</td><td>較比較期退步 &gt; 門檻名</td><td>內容過時或競爭者超車</td></tr>
        <tr><td>ｃ CTR 達成率</td><td>低於門檻</td><td>排名還在，但標題／摘要沒吸引力</td></tr>
        <tr><td>ｅ 參與率下滑</td><td>自然進站後的參與率較比較期掉超過 10 個百分點</td><td>內容前段沒抓住人，或頁面載入有問題</td></tr>
        <tr><td>ｆ 零站內互動</td><td>自然工作階段 ≥ 100 但完全沒有預約賞屋／LINE／客服／來電</td><td>流量陷阱：有人看但完全沒動作，缺 CTA</td></tr>
        <tr><td>ｄ 距歷史高峰</td><td>較該文最高月下滑 ≥ 門檻（相對全站模式已先扣掉全站同期跌幅）</td><td>長期退燒，單看月變化看不出來</td></tr>
      </tbody></table>

      <h4 class="mini-h" style="margin-top:16px">四、分級與比較期間</h4>
      <table style="font-size:12px"><thead><tr><th style="width:110px">命中項數</th><th>狀態</th><th style="width:34%">處理</th></tr></thead><tbody>
        <tr><td>2 項以上</td><td><b style="color:#A14232">🔴 待改善</b></td><td><b>本期唯一要動的清單</b>，依「建議動作」欄處理</td></tr>
        <tr><td>1 項</td><td><b style="color:#B8892B">🟠 需關注</b></td><td>先不動，下期若升為待改善再處理</td></tr>
        <tr><td>0 項</td><td><b style="color:#2F6B5F">🟢 正常</b></td><td>不需處理</td></tr>
      </tbody></table>
      <div class="cap" style="margin-top:10px;line-height:1.8">
        <b>比較期間</b>跟隨上方「檢視月份」：選 1 個月＝月對月，選 3 個月＝季對季。基準可選「上一期（等長）」或「去年同期」——房地產季節性明顯，季度檢視建議用去年同期。<br>
        <b>監控分群</b>：TOP30/20/50 依<u>當期點擊</u>動態排名，會隨檢視月份改變；SEO操作字／專家專欄／生活提案一般則是固定的內容角色。<br>
        <b>距高峰基準</b>建議用「相對全站」：先扣掉全站同期的漲跌，再看這篇<u>比全站多跌了多少</u>。全站流量整體下滑時，用絕對跌幅會讓幾乎每篇都亮紅燈。<br>
        <b>★ 本期優先</b>：待改善篇數再多，也只有損失點擊最多的前 N 篇會標星號。<u>每期只做這 N 篇</u>，其餘下期再說。N 可用「本期處理上限」調整。<br>
        <b>損失點擊</b>＝相對比較期少掉的點擊數。用它排序等於<u>依實際流量損失決定優先序</u>，而不是依跌幅百分比——小文章跌 80% 可能只少 20 次點擊。<br>
        <b>門檻</b>預設值來自試算表 config 分頁，下方滑桿只是臨時試算，重新整理會回到試算表設定。
      </div>
      </div>
    </details>
    <div class="card" style="margin-bottom:14px;padding-bottom:6px">
      <h3 style="margin-top:0">檢視重點</h3>
      <div class="cap">選下方「監控分群」時，對應那一列會highlight。<b>每次只處理 🔴 待改善 的清單即可。</b></div>
      <table style="font-size:12px;margin-top:8px"><thead><tr>
        <th style="width:130px">分群</th><th style="width:70px">建議頻次</th><th style="width:90px">比較基準</th>
        <th style="width:26%">檢視重點</th><th>主要觀察指標</th></tr></thead>
      <tbody id="mFocusBody">
        <tr data-g="TOP30"><td><b>TOP30 主力文章</b></td><td>每月</td><td>上一期</td>
          <td>主力有沒有掉下來，是全站流量的骨幹</td>
          <td><b>穩定度</b>（高穩定度亮紅燈＝最優先）、距高峰跌幅、點擊變化</td></tr>
        <tr data-g="SEO操作字"><td><b>SEO 操作字（12篇）</b></td><td>每月<br><span style="color:#A14232">新上線3個月內每2週</span></td><td>上一期</td>
          <td>目標關鍵字排名有沒有守住，這是刻意投資的檔案；新上線期要盯排名爬升</td>
          <td><b>平均排名、排名變化</b>、CTR 達成率（排名在但沒人點＝改標題）</td></tr>
        <tr data-g="專家專欄"><td><b>專家專欄</b></td><td>每兩個月</td><td>去年同期</td>
          <td>權威內容看長期趨勢，單月波動多半是雜訊；另看 AI 有沒有引用</td>
          <td><b>距高峰跌幅</b>、曝光趨勢，搭配第 ⑥ 分頁的 AIO 引用監測</td></tr>
        <tr data-g="生活提案一般"><td><b>生活提案一般</b></td><td>每季</td><td>去年同期</td>
          <td>不逐篇看，只撈異常。重點是整體健康與選題方向</td>
          <td>待改善篇數、合計列的整體變化，搭配第 ④ 分頁的主題軸</td></tr>
      </tbody></table>
    </div>
    <div class="stat-row" id="mStatStrip"></div>
    <div class="controls">
      <div class="ctrl-group"><label>比較基準</label>
        <select id="basisSel"><option value="prev">上一期（等長）</option><option value="yoy">去年同期</option></select></div>
      <div class="ctrl-group"><label>監控分群</label>
        <select id="groupSel">
          <option value="all">全部文章</option>
          <option value="TOP30">TOP30 主力（當期點擊前30名）</option>
          <option value="TOP20">TOP20</option>
          <option value="TOP50">TOP50</option>
          <option value="SEO操作字">SEO 操作字（核心關鍵字 12 篇）</option>
          <option value="建案熱區巡禮">建案熱區巡禮（area）</option>
          <option value="專家專欄">專家專欄</option>
          <option value="生活提案一般">生活提案一般</option>
        </select></div>
      <div class="ctrl-group"><label>點擊跌幅門檻</label><div class="row"><input type="range" id="thClick" min="5" max="60" value="${TH.clickDrop}"><span class="ctrl-val" id="thClickV">${TH.clickDrop}%</span></div></div>
      <div class="ctrl-group"><label>最低曝光門檻（期間合計）</label><div class="row"><input type="range" id="thImp" min="0" max="3000" step="50" value="${TH.minImp}"><span class="ctrl-val" id="thImpV">${TH.minImp}</span></div></div>
      <div class="ctrl-group"><label>距高峰基準</label>
        <select id="peakSel"><option value="rel">相對全站（建議）</option><option value="abs">絕對跌幅</option></select></div>
      <div class="ctrl-group"><label>本期處理上限</label><div class="row"><input type="range" id="thCap" min="5" max="50" step="5" value="${TH.capN}"><span class="ctrl-val" id="thCapV">${TH.capN}篇</span></div></div>
      <div class="ctrl-group"><label>排序依據</label>
        <select id="sortSel"><option value="lost">損失點擊（建議）</option><option value="alert">警示等級</option><option value="clicks">當期點擊</option><option value="drop">跌幅</option></select></div>
    </div>
    <div class="panel-desc" id="mPeriodNote" style="margin:8px 0 12px"></div>
    <table><thead><tr>
      <th style="width:20px" title="警示等級，點擊可依嚴重度排序"></th>
      <th title="點列可看該文的逐月點擊與排名趨勢">文章</th>
      <th title="分類表的大分類／中分類">分類</th>
      <th class="num" title="檢視月份區間的自然搜尋點擊加總">當期點擊</th>
      <th class="num" title="當期點擊 vs 比較期點擊，▼為下滑">變化</th>
      <th class="num" title="Google 平均排名，用曝光加權計算，數字越小越好">平均排名</th>
      <th class="num" title="正數代表排名退步，例如 +4.2 是從第5名退到第9.2名">排名變化</th>
      <th class="num" title="實際CTR ÷ 本站同排名區間的中位數CTR。100%=與同排名文章表現相同，低於70%才是問題。下方 pt 為較比較期的增減百分點">CTR達成率</th>
      <th class="num" title="在全部歷史月份中進入當月點擊TOP30的比例。高穩定度卻亮紅燈最該優先處理">穩定度</th>
      <th class="num" title="自然搜尋進站後的參與率＝參與度÷工作階段，下方為較比較期的增減">站內參與率</th>
      <th class="num" title="每千個自然工作階段產生的站內互動（預約賞屋、LINE、客服、來電、預約曝光）">每千階段互動</th>
      <th title="依觸發的條件自動給出建議">建議動作</th></tr></thead>
    <tbody id="mTableBody"></tbody><tfoot id="mTableFoot"></tfoot></table>`;

  function evaluate(){
    const cur = periodMonths(); if(!cur.length) return {rows:[], cur:[], base:[]};
    const base = basisMonths(cur, basis);
    const expCtr = buildExpectedCtr(cur);
    const expCtr0 = base.length ? buildExpectedCtr(base) : null;
    const curEnd = cur[cur.length-1];
    const rows = Object.keys(S).map(u=>{
      const cls = CLS_MAP[u] || {};
      const role = (typeof classifyRole==='function') ? classifyRole(u) : (cls.role || '生活提案一般');
      const c1=sum(u,cur,'c'), i1=sum(u,cur,'i'), c0=sum(u,base,'c');
      const p1=wPos(u,cur), p0=wPos(u,base);
      const ctr = i1>0 ? c1/i1 : null;
      const e = expCtr(p1);
      const achieve = (ctr!=null && e) ? ctr/e*100 : null;
      const i0 = sum(u,base,'i');
      const ctr0 = i0>0 ? c0/i0 : null;
      const e0 = expCtr0 ? expCtr0(p0) : null;
      const achieve0 = (ctr0!=null && e0) ? ctr0/e0*100 : null;
      const dAchieve = (achieve!=null && achieve0!=null) ? achieve-achieve0 : null;
      const dClick = (c0>0) ? (c1-c0)/c0*100 : null;
      const dPos = (p1!=null && p0!=null) ? p1-p0 : null;          // 正=退步
      let peak=0, peakM=null;
      months.forEach(m=>{ const v=S[u].c[m]||0; if(v>peak){peak=v;peakM=m;} });
      const perMonthNow = c1/Math.max(1,cur.length);
      const siteNow = cur.reduce((t,m)=>t+(siteTotal[m]||0),0)/Math.max(1,cur.length);
      const siteAtPeak = peakM ? (siteTotal[peakM]||0) : 0;
      const expectFromPeak = (peakMode==='rel' && siteAtPeak>0) ? peak*(siteNow/siteAtPeak) : peak;
      const peakDrop = expectFromPeak>0 ? Math.max(0,(expectFromPeak-perMonthNow)/expectFromPeak*100) : 0;
      const lost = (c0>0 && c1<c0) ? (c0-c1) : (expectFromPeak>perMonthNow ? (expectFromPeak-perMonthNow)*cur.length : 0);
      const age = ageDays(u, curEnd);
      // 站內成效：參與率與每千階段互動
      const os1=onSum(u,cur,'s'), oe1=onSum(u,cur,'e'), oc1=onSum(u,cur,'cv'), ox1=onSum(u,cur,'ex');
      const os0=onSum(u,base,'s'), oe0=onSum(u,base,'e'), oc0=onSum(u,base,'cv');
      const engage  = os1>0 ? oe1/os1*100 : null;
      const engage0 = os0>0 ? oe0/os0*100 : null;
      const dEngage = (engage!=null&&engage0!=null) ? engage-engage0 : null;
      const cvr  = os1>0 ? (oc1+ox1)/os1*1000 : null;   // 每千階段站內互動（含預約曝光）
      const cvr0 = os0>0 ? oc0/os0*1000 : null;
      const engageDrop = (dEngage!=null && dEngage <= -TH.engageDrop);
      const noOnsite = (os1>=TH.minSess && (oc1+ox1)===0);
      const scissors = (i0>0) ? ((i1-i0)/i0*100 > 0 && dClick!=null && dClick < -10) : false;

      let status, reasons=[];
      if(i1 < TH.minImp){ status='na'; }
      else if(age!=null && age < TH.exemptDays){ status='exempt'; }
      else {
        const hit=[];
        if(dClick!=null && dClick <= -TH.clickDrop) hit.push('click');
        if(dPos!=null && dPos > TH.posWorsen) hit.push('pos');
        if(achieve!=null && achieve < TH.ctrAchieve) hit.push('ctr');
        if(peakDrop >= TH.peakDrop) hit.push('peak');
        if(engageDrop) hit.push('engage');
        if(noOnsite) hit.push('noconv');
        reasons=hit;
        if(hit.length>=2) status='red';
        else if(hit.length===1) status='orange';
        else status='green';
      }
      const has = k => reasons.includes(k);
      let action;
      if(status==='na') action='曝光不足，本期不判定';
      else if(status==='exempt') action='新頁觀察期，只看成長不判衰退';
      else if(reasons.length>=3) action='文章檢視，並重新對齊搜尋意圖';
      else if(has('pos') && has('ctr')) action='文章改寫：排名與點閱雙弱';
      else if(has('pos') && has('click')) action='更新時效內容（法規、數據、年份）';
      else if(has('peak') && has('pos')) action='內容過時，補充深度與最新資訊';
      else if(has('peak') && has('click')) action='長期退燒，評估改寫或與相近主題合併';
      else if(has('ctr') && has('click')) action='改寫標題與 meta 描述';
      else if(has('ctr') && has('peak')) action='改寫標題，並檢查是否已失去搜尋需求';
      else if(has('pos')) action='補內容深度，檢查競品是否超車';
      else if(has('ctr')) action='改寫標題與 meta 描述';
      else if(has('click')) action='檢查是否被站內其他文章蠶食';
      else if(has('peak')) action='長期退燒，排入改版清單';
      else if(has('noconv')) action='有自然流量但零站內互動，補 CTA 與在地建案推薦';
      else if(has('engage')) action='參與率下滑，檢查內容前段與頁面載入';
      else if(scissors) action='曝光漲但點擊跌，改寫標題';
      else action='維持現狀';
      return {u, cls, role, c1, i1, dClick, p1, dPos, achieve, dAchieve, peakDrop, lost:Math.round(lost), status, action, stab: stability[u]||0, os1, engage, dEngage, cvr};
    }).filter(r => r.c1>0 || r.i1>0);
    return {rows, cur, base};
  }

  const BADGE={red:'🔴 待改善',orange:'🟠 需關注',green:'🟢 正常',na:'⚪ 資料不足',exempt:'⚪ 豁免中'};
  const COLOR={red:RUST,orange:GOLD,green:TEAL,na:STONE,exempt:STONE};

  function render(){
    const fb=document.getElementById('mFocusBody');
    if(fb) Array.prototype.forEach.call(fb.rows, tr=>{
      tr.style.background = (tr.getAttribute('data-g')===group) ? '#EDF3F0' : '';
    });
    const {rows, cur, base} = evaluate();
    document.getElementById('mPeriodNote').innerHTML = cur.length
      ? `當期：${cur[0]} ~ ${cur[cur.length-1]}（${cur.length}個月）　｜　比較基準：${base.length? base[0]+' ~ '+base[base.length-1] : '<b style="color:'+RUST+'">無對應期間，變化欄為空</b>'}`
      : '請於上方選擇檢視月份';
    const reds = rows.filter(r=>r.status==='red').sort((a,b)=>b.lost-a.lost);
    const prio = new Set(reds.slice(0,TH.capN).map(r=>r.u));
    rows.forEach(r=>r.prio = prio.has(r.u));

    let shown;
    if(group==='all') shown = rows;
    else if(group.startsWith('TOP')){
      const n = parseInt(group.slice(3),10);
      shown = rows.slice().sort((a,b)=>b.c1-a.c1).slice(0,n);
    } else shown = rows.filter(r => r.role===group);
    const counts={red:0,orange:0,green:0,na:0,exempt:0};
    shown.forEach(r=>counts[r.status]++);
    const prioCount = shown.filter(r=>r.prio).length;
    document.getElementById('mStatStrip').innerHTML =
      `<div class="stat-chip" style="border:2px solid ${RUST}"><div class="n" style="color:${RUST}">${prioCount}</div><div class="l">★ 本期優先</div></div>` +
      ['red','orange','green','na','exempt'].map(k=>
      `<div class="stat-chip"><div class="n" style="color:${COLOR[k]}">${counts[k]}</div><div class="l">${BADGE[k]}</div></div>`).join('');
    const ord={red:0,orange:1,green:2,exempt:3,na:4};
    let list=shown.slice();
    if(sortMode==='lost') list.sort((a,b)=>(b.prio?1:0)-(a.prio?1:0) || b.lost-a.lost);
    else if(sortMode==='alert') list.sort((a,b)=>ord[a.status]-ord[b.status] || b.lost-a.lost);
    else if(sortMode==='clicks') list.sort((a,b)=>b.c1-a.c1);
    else list.sort((a,b)=>(a.dClick??0)-(b.dClick??0));
    list=list.slice(0,120);
    document.getElementById('mTableBody').innerHTML = list.map(r=>{
      const dc = r.dClick==null ? '—' : `<span style="color:${r.dClick>=0?TEAL:RUST}">${r.dClick>=0?'▲':'▼'}${Math.abs(r.dClick).toFixed(0)}%</span>`;
      const dp = r.dPos==null ? '—' : `<span style="color:${r.dPos<=0?TEAL:RUST}">${r.dPos>0?'+':''}${r.dPos.toFixed(1)}</span>`;
      const ac = r.achieve==null ? '—' : `<span style="color:${r.achieve<TH.ctrAchieve?RUST:INK}">${r.achieve.toFixed(0)}%</span>` +
        (r.dAchieve==null ? '' : `<div class="url-sub" style="color:${r.dAchieve>=0?TEAL:RUST}">${r.dAchieve>=0?'+':''}${r.dAchieve.toFixed(0)}pt</div>`);
      const ordv = {red:0,orange:1,green:2,exempt:3,na:4}[r.status];
      return `<tr onclick='openMonitorModal(${JSON.stringify(r.u)})'>
        <td data-sort="${ordv}"><span class="dot ${r.status==='na'||r.status==='exempt'?'green':r.status}" style="background:${COLOR[r.status]}"></span></td>
        <td data-sort="${(getArticleTitle(r.u)||'').replace(/"/g,'')}">${r.prio?`<span style="color:${RUST};font-weight:700">★ </span>`:''}<b>${getArticleTitle(r.u)}</b><div class="url-sub">${r.u}</div></td>
        <td>${(r.cls.big||'')}${r.cls.mid?' / '+r.cls.mid:''}</td>
        <td class="num" data-sort="${r.c1}">${fmt(r.c1)}${r.lost>0?`<div class="url-sub" style="color:${RUST}">少 ${fmt(r.lost)}</div>`:''}</td>
        <td class="num" data-sort="${r.dClick==null?'':r.dClick.toFixed(2)}">${dc}</td>
        <td class="num" data-sort="${r.p1==null?'':r.p1.toFixed(2)}">${r.p1?r.p1.toFixed(1):'—'}</td>
        <td class="num" data-sort="${r.dPos==null?'':r.dPos.toFixed(2)}">${dp}</td>
        <td class="num" data-sort="${r.achieve==null?'':r.achieve.toFixed(1)}">${ac}</td>
        <td class="num" data-sort="${r.stab.toFixed(1)}">${r.stab>0?r.stab.toFixed(0)+'%':'—'}</td>
        <td class="num" data-sort="${r.engage==null?'':r.engage.toFixed(1)}">${r.engage==null?'—':r.engage.toFixed(0)+'%'}${r.dEngage==null?'':`<div class="url-sub" style="color:${r.dEngage>=0?TEAL:RUST}">${r.dEngage>=0?'+':''}${r.dEngage.toFixed(0)}pt</div>`}</td>
        <td class="num" data-sort="${r.cvr==null?'':r.cvr.toFixed(2)}">${r.cvr==null?'—':r.cvr.toFixed(1)}</td>
        <td data-sort="${ordv}"><span class="badge ${r.status==='na'||r.status==='exempt'?'green':r.status}">${BADGE[r.status]}</span><div class="url-sub">${r.action}</div></td></tr>`;
    }).join('') || `<tr><td colspan="12" style="text-align:center;padding:24px;color:#888">此分群在本期間沒有資料</td></tr>`;

    /* 合計／加權平均：點擊與曝光用加總後再算，不是平均各篇的百分比 */
    const C1=list.reduce((s,r)=>s+r.c1,0), I1=list.reduce((s,r)=>s+r.i1,0);
    const wp=list.filter(r=>r.p1!=null&&r.i1>0);
    const avgPos = wp.length ? wp.reduce((s,r)=>s+r.p1*r.i1,0)/wp.reduce((s,r)=>s+r.i1,0) : null;
    const wa=list.filter(r=>r.achieve!=null&&r.i1>0);
    const avgAch = wa.length ? wa.reduce((s,r)=>s+r.achieve*r.i1,0)/wa.reduce((s,r)=>s+r.i1,0) : null;
    const dc=list.filter(r=>r.dClick!=null);
    const sumC0 = dc.reduce((s,r)=>s+r.c1/(1+r.dClick/100),0);
    const totDelta = sumC0>0 ? (dc.reduce((s,r)=>s+r.c1,0)-sumC0)/sumC0*100 : null;
    const avgStab = list.length ? list.reduce((s,r)=>s+r.stab,0)/list.length : 0;
    document.getElementById('mTableFoot').innerHTML = list.length ? `
      <tr style="background:#F4F1EA;font-weight:700">
        <td class="nosort"></td><td>合計／加權平均（目前顯示 ${list.length} 篇）</td><td></td>
        <td class="num">${fmt(C1)}</td>
        <td class="num">${totDelta==null?'—':`<span style="color:${totDelta>=0?TEAL:RUST}">${totDelta>=0?'▲':'▼'}${Math.abs(totDelta).toFixed(0)}%</span>`}</td>
        <td class="num">${avgPos?avgPos.toFixed(1):'—'}</td><td class="num">—</td>
        <td class="num">${avgAch?avgAch.toFixed(0)+'%':'—'}</td>
        <td class="num">${avgStab.toFixed(0)}%</td>
        <td>曝光合計 ${fmt(I1)}</td></tr>` : '';
  }

  window.openMonitorModal = function(url){
    const s=S[url]; if(!s) return;
    const cs=months.map(m=>s.c[m]??null), ps=months.map(m=>s.p[m]??null);
    document.getElementById('modalContent').innerHTML = `
      <div class="modal-head"><div><h2>${articleLink(url)}</h2>
      <div class="modal-meta">${months[0]} ~ ${months[months.length-1]} 全期間點擊與平均排名</div></div>
      <button class="modal-close" onclick="document.getElementById('overlay').classList.remove('show')">&times;</button></div>
      ${chartBox('trendChart',240)}`;
    document.getElementById('overlay').classList.add('show');
    setTimeout(()=>{ safeChart('trendChart',{type:'line',data:{labels:months.map(monthLabel),datasets:[
      {label:'點擊',data:cs,borderColor:TEAL,backgroundColor:TEAL,tension:.3,yAxisID:'y',spanGaps:true},
      {label:'平均排名',data:ps,borderColor:GOLD,backgroundColor:GOLD,tension:.3,yAxisID:'y1',borderDash:[4,3],spanGaps:true}
    ]},options:{plugins:{legend:{position:'bottom'}},scales:{y:{title:{display:true,text:'點擊'}},
      y1:{position:'right',reverse:true,title:{display:true,text:'平均排名'},grid:{drawOnChartArea:false}}}}}); },30);
  };
  document.getElementById('overlay').addEventListener('click', e=>{ if(e.target.id==='overlay') e.target.classList.remove('show'); });
  document.getElementById('basisSel').addEventListener('change', e=>{ basis=e.target.value; render(); });
  document.getElementById('groupSel').addEventListener('change', e=>{ group=e.target.value; render(); });
  document.getElementById('sortSel').addEventListener('change', e=>{ sortMode=e.target.value; render(); });
  document.getElementById('thClick').addEventListener('input', e=>{ TH.clickDrop=+e.target.value; document.getElementById('thClickV').textContent=TH.clickDrop+'%'; render(); });
  document.getElementById('thImp').addEventListener('input', e=>{ TH.minImp=+e.target.value; document.getElementById('thImpV').textContent=TH.minImp; render(); });
  document.getElementById('thCap').addEventListener('input', e=>{ TH.capN=+e.target.value; document.getElementById('thCapV').textContent=TH.capN+'篇'; render(); });
  document.getElementById('peakSel').addEventListener('change', e=>{ peakMode=e.target.value; render(); });
  render();
}

/* ============ ⑥ AIO引用監測（含逐月趨勢） ============ */
function renderAIO(mA, mB){
  const p = document.getElementById('panel-aio');
  const hasG = ALL_MONTHS.some(m=>DATA.gscAi && DATA.gscAi[m]);
  const hasR = ALL_MONTHS.some(m=>DATA.aiRef && DATA.aiRef[m]);
  const hasA = ALL_MONTHS.some(m=>DATA.ai && DATA.ai[m]);
  if(!hasG && !hasR && !hasA){ renderEmpty('aio','AI 成效：引用端與到站端','尚無資料',['試算表分頁 gsc_ai','試算表分頁 ai_referral','試算表分頁 ai_assistant']); return; }

  const isExpert = u => /expert|peizhen|macromicro|hoshichang|law_y-rlee/i.test(String(u||''));
  const catOf = u => { const s=String(u||''); return s.startsWith('/life-proposal') ? '生活提案文章'
                      : (s.startsWith('/buildings') ? '建案頁' : '其他'); };

  /* ---- 引用端：GSC 生成式 AI ---- */
  function gscSeries(months){
    return months.map(m=>{
      const d = DATA.gscAi && DATA.gscAi[m]; let imp=0, art=0, exp=0, pages=0;
      if(d) d.data.forEach(r=>{
        const u = normUrl(r['到達網頁']), v = toNum(r['AIO曝光']);
        imp+=v; pages++;
        if(catOf(u)==='生活提案文章'){ art+=v; if(isExpert(u)) exp+=v; }
      });
      return {month:m, imp, art, exp, pages};
    });
  }
  /* ---- 到站端：ai_referral（長期）＋ ai_assistant（落地頁/參與度）---- */
  function refSeries(months){
    return months.map(m=>{
      const d = DATA.aiRef && DATA.aiRef[m]; let ses=0, art=0; const byTool={};
      if(d) d.data.forEach(r=>{
        const v=toNum(r['工作階段']), tool=String(r['AI工具']||'其他');
        ses+=v; byTool[tool]=(byTool[tool]||0)+v;
        if(catOf(normUrl(r['到達網頁']))==='生活提案文章') art+=v;
      });
      return {month:m, ses, art, byTool};
    });
  }
  const gAll = gscSeries(ALL_MONTHS), rAll = refSeries(ALL_MONTHS);

  /* 季度：AI 摘要曝光佔比 vs 全站點閱率（回答「外在環境變了多少」） */
  const qAgg = {};
  ALL_MONTHS.forEach(m=>{
    const se = DATA.seo && DATA.seo[m]; if(!se) return;
    const q = quarterOf(m); const g = DATA.gscAi && DATA.gscAi[m];
    qAgg[q] = qAgg[q] || {imp:0, clk:0, aio:0, impAio:0, aioMonths:[], months:[]};
    qAgg[q].months.push(m);
    let impM = 0;
    se.data.forEach(r=>{ const v=toNum(r['Google自然搜尋曝光次數']); impM += v; qAgg[q].clk += toNum(r['Google自然搜尋點擊次數']); });
    qAgg[q].imp += impM;
    if(g){ qAgg[q].aioMonths.push(m); qAgg[q].impAio += impM; g.data.forEach(r=>{ qAgg[q].aio += toNum(r['AIO曝光']); }); }
  });
  const qArr = Object.keys(qAgg).sort().map(q=>{ const v=qAgg[q];
    return { q, imp:v.imp, clk:v.clk, aio:v.aio, hasAio:v.aioMonths.length>0, months:v.months, aioMonths:v.aioMonths,
             partial: v.aioMonths.length>0 && v.aioMonths.length < v.months.length,
             share: v.impAio ? v.aio/v.impAio*100 : null,
             ctr: v.imp ? v.clk/v.imp*100 : 0 }; });
  const aioFirstMonth = sortedMonths(DATA.gscAi)[0] || '—';
  const qBlock = `
    <h3 class="section-label">Ⓞ 外在環境：季對季的 AI 摘要佔比與點閱率</h3>
    <div class="card" style="margin-bottom:18px;">
      <h3>季度趨勢</h3>
      <div class="cap">AI 摘要曝光佔比＝AIO曝光 ÷ <b>同樣那幾個月</b>的全站自然搜尋曝光，不會被沒有 AIO 資料的月份稀釋。GSC 的「AI 功能」搜尋外觀自 ${aioFirstMonth} 起才有資料，更早的季度沒有佔比可算。</div>
      ${chartBox('aioQ',220)}
      <table style="margin-top:10px;"><thead><tr><th>季度</th><th>涵蓋月份</th><th class="num">曝光</th><th class="num">點擊</th><th class="num">點閱率</th><th class="num">AI摘要曝光</th><th class="num">佔比</th></tr></thead>
      <tbody>${qArr.map(x=>`<tr><td>${x.q}</td><td class="cap">${x.months.length} 個月（${x.months[0]}~${x.months[x.months.length-1]}）</td>
        <td class="num">${fmt(x.imp)}</td><td class="num">${fmt(x.clk)}</td><td class="num">${x.ctr.toFixed(2)}%</td>
        <td class="num">${x.hasAio?fmt(x.aio):'<span class="cap">無資料</span>'}</td>
        <td class="num">${x.share==null?'<span class="cap">—</span>':x.share.toFixed(1)+'%'+(x.partial?`<br><span class="cap" style="color:${GOLD}">僅 ${x.aioMonths.join('、')}</span>`:'')}</td></tr>`).join('')}</tbody></table>
      <div class="note-box">季度長度不一定相同（最新一季可能只有 1～2 個月），表格已標示涵蓋月份；比較時請看點閱率與佔比這類比例，不要直接比曝光總量。</div>
    </div>`;
  const gCur = gscSeries(mA), rCur = refSeries(mA);
  const sum = (a,k)=>a.reduce((t,x)=>t+(x[k]||0),0);
  const gImp=sum(gCur,'imp'), gArt=sum(gCur,'art'), gExp=sum(gCur,'exp');
  const rSes=sum(rCur,'ses'), rArt=sum(rCur,'art');

  // 當期 GSC 總曝光（對照用）
  let gscTotal=0; mA.forEach(m=>{ const d=DATA.seo && DATA.seo[m];
    if(d) d.data.forEach(r=>gscTotal+=toNum(r['Google自然搜尋曝光次數'])); });

  // 參與度（ai_assistant）
  let aSes=0, aEng=0;
  mA.forEach(m=>{ const d=DATA.ai && DATA.ai[m]; if(!d) return;
    d.data.forEach(r=>{ const s0=toNum(r['工作階段']); let er=toNum(r['參與度']);
      if(er>1) er=er/Math.max(1,s0); aSes+=s0; aEng+=er*s0; }); });

  // 引用最多的頁（當期合計）
  const pg={};
  mA.forEach(m=>{ const d=DATA.gscAi && DATA.gscAi[m]; if(!d) return;
    d.data.forEach(r=>{ const u=normUrl(r['到達網頁']); pg[u]=(pg[u]||0)+toNum(r['AIO曝光']); }); });
  const topPages=Object.entries(pg).sort((a,b)=>b[1]-a[1]).slice(0,12);

  // 各 AI 工具（當期）
  const tool={};
  rCur.forEach(x=>Object.entries(x.byTool).forEach(([k,v])=>tool[k]=(tool[k]||0)+v));
  const topTool=Object.entries(tool).sort((a,b)=>b[1]-a[1]).slice(0,8);

  p.innerHTML = `
    ${panelHead('AI 成效：引用端與到站端', 'AI 有沒有看見我們的內容（引用端），以及 AI 有沒有把人送過來（到站端）',
      'GSC 生成式AI ＋ GA4 AI Assistant／AI 來源', '兩端單位不同，只能分別看，不可相加')}
    ${qBlock}

    <h3 class="section-label">① 引用端：Google AI 摘要引用了我們多少（單位：曝光）</h3>
    <div class="stat-row">
      <div class="stat-chip"><div class="n">${fmt(gImp)}</div><div class="l">AI 摘要曝光（當期）</div></div>
      <div class="stat-chip"><div class="n">${gscTotal?(gImp/gscTotal*100).toFixed(1):'—'}%</div><div class="l">佔 GSC 總曝光　<span class="cap">${fmt(gImp)}/${fmt(gscTotal)}</span></div></div>
      <div class="stat-chip"><div class="n">${gImp?(gArt/gImp*100).toFixed(0):0}%</div><div class="l">引用落在生活提案文章　<span class="cap">${fmt(gArt)}/${fmt(gImp)}</span></div></div>
      <div class="stat-chip"><div class="n">${gArt?(gExp/gArt*100).toFixed(0):0}%</div><div class="l">其中專家專欄佔比　<span class="cap">${fmt(gExp)}/${fmt(gArt)}</span></div></div>
    </div>
    <div class="grid2">
      <div class="card"><h3>AI 摘要曝光 vs 非 AI 曝光</h3>
        <div class="cap">兩條都來自 GSC，可直接比較。衰退若集中在非 AI 曝光，代表問題在傳統搜尋而非被 AI 取代</div>
        ${chartBox('aioVsRest',230)}</div>
      <div class="card"><h3>被 AI 摘要引用最多的頁（當期）</h3>
        <table><thead><tr><th>頁面</th><th class="num">AIO曝光</th></tr></thead><tbody>
        ${topPages.map(([u,v])=>`<tr><td>${articleLink(u)}${isExpert(u)?' <span class="badge">專家</span>':''}</td><td class="num">${fmt(v)}</td></tr>`).join('') || '<tr><td colspan="2">當期無資料</td></tr>'}
        </tbody></table></div>
    </div>

    <h3 class="section-label">② 到站端：AI 助理把多少人送進站（單位：工作階段）</h3>
    <div class="stat-row">
      <div class="stat-chip"><div class="n">${fmt(rSes)}</div><div class="l">AI 導流工作階段（當期）</div></div>
      <div class="stat-chip"><div class="n">${rSes?(rArt/rSes*100).toFixed(0):0}%</div><div class="l">落在生活提案文章</div></div>
      <div class="stat-chip"><div class="n">${aSes?(aEng/aSes*100).toFixed(0):'—'}%</div><div class="l">參與率（AI Assistant）</div></div>
      <div class="stat-chip"><div class="n">${fmt(aSes)}</div><div class="l">GA4 內建管道計得（會低估）</div></div>
    </div>
    <div class="grid2">
      <div class="card"><h3>AI 導流：逐月趨勢</h3><div class="cap">${ALL_MONTHS[0]} ~ ${ALL_MONTHS[ALL_MONTHS.length-1]}，來源關鍵字版（較完整）</div>${chartBox('aiRefTrend',230)}</div>
      <div class="card"><h3>各 AI 工具導流（當期）</h3>
        <table><thead><tr><th>AI 工具</th><th class="num">工作階段</th><th class="num">佔比</th></tr></thead><tbody>
        ${topTool.map(([k,v])=>`<tr><td>${k}</td><td class="num">${fmt(v)}</td><td class="num">${rSes?(v/rSes*100).toFixed(1):0}%</td></tr>`).join('') || '<tr><td colspan="3">當期無資料</td></tr>'}
        </tbody></table></div>
    </div>
    <div class="note-box">
      <b>兩端不可相加</b>：引用端是 GSC 的曝光次數，到站端是 GA4 的工作階段，量測對象不同。<br>
      <b>GA4 內建管道會低估</b>：同樣是 ChatGPT，GA4 有時歸 ai-assistant、有時歸 referral 或 (not set)，所以趨勢用來源關鍵字版。<br>
      <b>AI Overview 的點擊測不到</b>：AIO 的點擊在 GA4 仍算 Organic Search，GSC 也不分開列，只能用 CTR 變化間接推論。
    </div>`;

  const nonAI = gAll.map((g,i)=>{
    let tot=0; const d=DATA.seo && DATA.seo[g.month];
    if(d) d.data.forEach(r=>tot+=toNum(r['Google自然搜尋曝光次數']));
    return tot ? Math.max(0, tot-g.imp) : null;
  });
  safeChart('aioVsRest', { type:'line', data:{ labels:gAll.map(s=>monthLabel(s.month)), datasets:[
      {label:'AI 摘要曝光', data:gAll.map(s=>s.imp||null), borderColor:GOLD, backgroundColor:GOLD, tension:.3, spanGaps:true},
      {label:'非 AI 曝光', data:nonAI, borderColor:SLATE, backgroundColor:SLATE, tension:.3, spanGaps:true}
    ]}, options:{plugins:{legend:{position:'bottom'}}} });
  safeChart('aiRefTrend', { type:'line', data:{ labels:rAll.map(s=>monthLabel(s.month)), datasets:[
      {label:'AI 導流工作階段', data:rAll.map(s=>s.ses||null), borderColor:TEAL, backgroundColor:TEAL, tension:.3, spanGaps:true},
      {label:'其中落在文章', data:rAll.map(s=>s.art||null), borderColor:GOLD, backgroundColor:GOLD, tension:.3, borderDash:[4,3], spanGaps:true}
    ]}, options:{plugins:{legend:{position:'bottom'}}} });
}

/* ============ ⑦ 新增：自然搜尋導流漏斗 + 留單來源 ============ */
function orgStats(months){
  const o = {ses:0, bld:0, enter:0, hasEnter:false, appt:0, line:0, months:[]};
  months.forEach(m=>{
    const d = DATA.pvOrg && DATA.pvOrg[m]; if(!d) return;
    o.months.push(m);
    d.data.forEach(r=>{
      const ses = toNum(r['工作階段']); o.ses += ses;
      if(classifyRole(normUrl(r['到達網頁']))==='建案頁') o.bld += ses;
      const e = r['進建案頁工作階段'];
      if(e!==undefined && e!==null && String(e).trim()!==''){ o.hasEnter = true; o.enter += toNum(e); }
      o.appt += toNum(r['點擊預約賞屋']); o.line += toNum(r['點擊Line']);
    });
  });
  o.step2 = o.hasEnter ? o.enter : o.bld;
  return o;
}
const LEAD_GROUPS = ['付費廣告','自營導流','LINE個帳','AI接待','其他','無UTM'];
const LEAD_COLORS = {'付費廣告':GOLD,'自營導流':TEAL,'LINE個帳':SLATE,'AI接待':PLUM,'其他':STONE,'無UTM':RUST};
function leadGroup(src){
  const s = String(src==null?'':src).trim().toLowerCase();
  if(s==='' || s==='(無utm)') return '無UTM';
  if(['fgr-line','line-fgr','socialmedia','web-edm'].includes(s)) return '自營導流';
  if(s==='line') return 'LINE個帳';
  if(s==='ai') return 'AI接待';
  if(/^google(_kw|_gdn)?$/.test(s) || ['gdn','fb','ig','line-lap','line_lap','news','dsp','pmp','taboola','leju','mydachi','webnews','web-udn','web-cnyes','web-ltn','web-ettoday','yahoo_native'].includes(s)) return '付費廣告';
  return '其他';
}
function leadStats(months){
  const out = {byMonth:{}, total:0, noutm:0, months:[]};
  months.forEach(m=>{
    const d = window.LEADS && window.LEADS[m]; if(!d) return;
    out.months.push(m);
    const bm = out.byMonth[m] = {};
    d.data.forEach(r=>{
      if(String(r['預約來源']||'').trim() !== '本站') return;   // 外部留單不歸本站來源分析
      const n = toNum(r['留單筆數']); const g = leadGroup(r['utm_source']);
      bm[g] = (bm[g]||0) + n; out.total += n; if(g==='無UTM') out.noutm += n;
    });
  });
  return out;
}
/* 好壞判斷：和比較期差 5% 以上才算變好／變差 */
function verdict(a, b, higherBetter){
  if(b==null || !b) return {label:'未選比較期間', color:'#888', txt:'', arrow:''};
  const rel = (a-b)/Math.abs(b)*100, thr = 5;
  const good = higherBetter ? rel>thr : rel<-thr, bad = higherBetter ? rel<-thr : rel>thr;
  return { label: good?'變好':(bad?'變差':'持平'), color: good?TEAL:(bad?RUST:'#888'),
           txt: (rel>=0?'+':'')+rel.toFixed(1)+'%', arrow: rel>0?'▲':(rel<0?'▼':'■') };
}
function kpiCard(valueTxt, label, v, cmpTxt){
  return `<div class="stat-chip"><div class="n">${valueTxt}</div><div class="l">${label}</div>
    <div class="cap" style="color:${v.color};margin-top:6px;font-weight:600">${v.arrow} ${v.txt} ${v.label}</div>
    ${cmpTxt?`<div class="cap">${cmpTxt}</div>`:''}</div>`;
}
function buildPathOverview(mA, mB){
  const A = orgStats(mA), B = mB ? orgStats(mB) : null;
  if(!A.months.length) return {html:'', init:()=>{}};
  const LA = leadStats(mA), LB = mB ? leadStats(mB) : null;
  const rate = (n,d)=> d? n/d*100 : 0;
  const bRate = B && B.ses ? rate(B.step2,B.ses) : null;
  const step2Name = A.hasEnter ? '進建案頁率' : '直接從建案頁進站比率';
  const apA = A.ses? A.appt/A.ses*1000 : 0, apB = B && B.ses ? B.appt/B.ses*1000 : null;
  const noA = LA.total? LA.noutm/LA.total*100 : null;
  const noB = LB && LB.total ? LB.noutm/LB.total*100 : null;
  const cards = [
    kpiCard(fmt(A.ses), '自然搜尋工作階段', verdict(A.ses, B?B.ses:null, true), B?`${cmpLabel()}：${fmt(B.ses)}`:'' ),
    kpiCard(rate(A.step2,A.ses).toFixed(1)+'%', step2Name, verdict(rate(A.step2,A.ses), bRate, true), bRate!=null?`比較期 ${bRate.toFixed(1)}%`:''),
    kpiCard(apA.toFixed(2), '點預約賞屋（每千工作階段）', verdict(apA, apB, true), apB!=null?`比較期 ${apB.toFixed(2)}`:''),
    kpiCard(noA==null?'—':noA.toFixed(1)+'%', '本站留單中「無 UTM」占比（越低越好）', verdict(noA||0, noB, false), noB!=null?`比較期 ${noB.toFixed(1)}%`:'留單只有 2026 年，沒有去年同期可比')
  ].join('');
  const rowsDef = [
    ['自然搜尋進站（工作階段）', A.ses, B?B.ses:null, A.ses, B?B.ses:null],
    [A.hasEnter?'進建案頁（工作階段內有看過建案頁）':'直接從建案頁進站（暫代：待新增「進建案頁工作階段」欄位）', A.step2, B?B.step2:null, A.ses, B?B.ses:null],
    ['點預約賞屋（事件次數）', A.appt, B?B.appt:null, A.ses, B?B.ses:null],
    ['點 LINE（事件次數）', A.line, B?B.line:null, A.ses, B?B.ses:null]
  ];
  const funnelRows = rowsDef.map(([name,a,b,da,db],i)=>{
    const share = da? a/da*100 : 0, shareB = (b!=null && db)? b/db*100 : null;
    const w = i===0 ? 100 : Math.max(2, Math.min(100, share));
    const dv = (shareB!=null && i>0) ? verdict(share, shareB, true) : null;
    return `<tr><td>${name}</td>
      <td class="num">${fmt(a)}</td>
      <td style="width:28%"><div style="background:${SAND};height:14px;border-radius:7px;width:100%"><div style="background:${i===0?SLATE:TEAL};height:14px;border-radius:7px;width:${w}%"></div></div></td>
      <td class="num">${i===0?'100%':share.toFixed(2)+'%'}</td>
      <td class="num">${shareB==null?'—':(i===0?fmt(b):shareB.toFixed(2)+'%')}</td>
      <td class="num" style="color:${dv?dv.color:'#888'}">${dv?`${dv.arrow} ${dv.txt}`:'—'}</td></tr>`;
  }).join('');
  const monthsAll = mA.filter(m=>DATA.pvOrg && DATA.pvOrg[m]);
  const html = `
    <h3 class="section-label">總覽：自然搜尋導流漏斗（整體層級的參考值）</h3>
    <div class="stat-row">${cards}</div>
    <div class="card" style="margin-bottom:18px;">
      <h3>自然搜尋進站後做了什麼</h3>
      <table><thead><tr><th>步驟</th><th class="num">本期</th><th></th><th class="num">佔自然搜尋進站</th><th class="num">比較期占比</th><th class="num">變化</th></tr></thead>
      <tbody>${funnelRows}</tbody></table>
      <div class="note-box">這是整體層級的參考值，不是名單對照：預約賞屋、LINE 事件是「整段工作階段」的點擊次數，歸給進站頁。${A.hasEnter?'':'「進建案頁」目前只能用「直接從建案頁進站」暫代，會低估從文章再進建案頁的人；Looker 新增「進建案頁工作階段」欄位後會自動改用。'}
      綠色＝比比較期好 5% 以上，紅色＝差 5% 以上；要看好壞請在上方日期列選「去年同期」比較。${gapNote(mA, A.months, '自然搜尋到達頁事件（pageview_organic）')}</div>
    </div>
    <div class="card" style="margin-bottom:18px;"><h3>逐月：自然搜尋進站、預約賞屋密度、無 UTM 留單</h3>
      <div class="cap">長條＝自然搜尋工作階段（左軸）；線＝點預約賞屋每千階段（右軸）、無 UTM 留單筆數（右軸，只有有留單資料的月份）。各來源的留單請看最下面的 Ⓔ，付費廣告等來源的留單不是自然搜尋帶來的</div>${chartBox('ovFunnelTrend',240)}</div>`;
  const init = ()=>{
    const ml = monthsAll;
    const per = m=>{ const s=orgStats([m]); return s.ses? s.appt/s.ses*1000 : null; };
    const ses = m=>orgStats([m]).ses;
    const lead = m=>{ const l=leadStats([m]); return l.months.length? l.noutm : null; };   // 只畫「無UTM」留單：全來源合計和自然搜尋放一起沒有意義
    safeChart('ovFunnelTrend', { data:{ labels: ml.map(monthLabel), datasets:[
      {type:'bar', label:'自然搜尋工作階段', data: ml.map(ses), backgroundColor:SAND, yAxisID:'y'},
      {type:'line', label:'預約賞屋每千階段', data: ml.map(per), borderColor:TEAL, backgroundColor:TEAL, yAxisID:'y1', tension:.3, spanGaps:true},
      {type:'line', label:'無 UTM 留單（含自然、直接、不明，不等於自然）', data: ml.map(lead), borderColor:RUST, backgroundColor:RUST, yAxisID:'y1', tension:.3, spanGaps:true}
    ]}, options:{ plugins:{legend:{position:'bottom'}}, scales:{ y:{title:{display:true,text:'工作階段'}}, y1:{position:'right', grid:{drawOnChartArea:false}} } } });
  };
  return {html, init};
}
function buildLeadBlock(mA, mB){
  const LA = leadStats(mA);
  if(!LA.months.length) return {html:`<h3 class="section-label">Ⓔ 留單來源與無 UTM 占比</h3><div class="empty-state"><div class="icon">🔲</div><h4>此期間尚無留單資料</h4><span class="need-tag">試算表分頁 留單_彙總</span></div>`, init:()=>{}};
  const LB = mB ? leadStats(mB) : null;
  const tot = {}; LEAD_GROUPS.forEach(g=>{ tot[g]=0; });
  LA.months.forEach(m=>Object.entries(LA.byMonth[m]).forEach(([g,n])=>{ tot[g]=(tot[g]||0)+n; }));
  const rows = LEAD_GROUPS.map(g=>`<tr><td><span class="dot" style="background:${LEAD_COLORS[g]}"></span>${g}</td><td class="num">${fmt(tot[g])}</td><td class="num">${LA.total? (tot[g]/LA.total*100).toFixed(1):'0.0'}%</td></tr>`).join('');
  const html = `
    <h3 class="section-label">Ⓔ 留單來源與無 UTM 占比</h3>
    <div class="grid2">
      <div class="card"><h3>本站留單：來源分布</h3><table><thead><tr><th>來源</th><th class="num">留單</th><th class="num">占比</th></tr></thead>
      <tbody>${rows}<tr style="font-weight:600;background:#f6f6f4"><td>合計</td><td class="num">${fmt(LA.total)}</td><td class="num">100.0%</td></tr></tbody></table></div>
      <div class="card"><h3>逐月留單與無 UTM 占比</h3>${chartBox('leadTrend',230)}</div>
    </div>
    <div class="note-box">「無 UTM」不等於自然搜尋：無 UTM 的工作階段裡，直接進站、自然搜尋、來源不明各占一部分，留單目前無法歸給自然搜尋。要證明留單是自然流量帶來的，需要預約表單加進站來源隱藏欄位（見待辦）。只統計「本站」預約；外部預約不計入。留單資料從 2026 年起，12 月只到 12/3。${gapNote(mA, LA.months, '留單_彙總')}</div>`;
  const init = ()=>{
    const ml = LA.months;
    safeChart('leadTrend', { data:{ labels: ml.map(monthLabel), datasets:[
      ...LEAD_GROUPS.map(g=>({type:'bar', label:g, data: ml.map(m=>(LA.byMonth[m]||{})[g]||0), backgroundColor:LEAD_COLORS[g], stack:'s', yAxisID:'y'})),
      {type:'line', label:'無 UTM 占比 %', data: ml.map(m=>{ const b=LA.byMonth[m]||{}; const t=Object.values(b).reduce((x,y)=>x+y,0); return t? (b['無UTM']||0)/t*100 : null; }), borderColor:INK, backgroundColor:INK, yAxisID:'y1', tension:.3}
    ]}, options:{ plugins:{legend:{position:'bottom'}}, scales:{ x:{stacked:true}, y:{stacked:true, title:{display:true,text:'留單筆數'}}, y1:{position:'right', min:0, max:100, grid:{drawOnChartArea:false}, title:{display:true,text:'無 UTM %'}} } } });
  };
  return {html, init};
}

function renderPath(mA, mB){
  const p = document.getElementById('panel-path');
  const ov = buildPathOverview(mA, mB), ld = buildLeadBlock(mA, mB);
  const utmMonths = mA.filter(m=>DATA.utm[m]);
  const bannerMonths = mA.filter(m=>DATA.bannerAds[m]);
  const act = roleActions(mA);
  if(!utmMonths.length && !bannerMonths.length && !act.months.length){
    renderEmpty('path','導流成效：內容→建案','此期間尚無資料',['試算表分頁 utm_buttons','試算表分頁 bn_article','試算表分頁 pageview_organic']); return; }

  /* ---------- 文章按鈕（utm_buttons） ---------- */
  let btnSes=0, btnByMonth={}, destByMonth={}, destTotals={}, campaignTotals={};
  let nsSes=0, nsBuilding=0, icSes=0;          // 未依規範、官網內文廣告（不算文章按鈕）
  const btnMonthsSet = new Set();
  utmMonths.forEach(m=>{
    DATA.utm[m].data.forEach(r=>{
      const url = r['網頁路徑']||r['url'];
      const ses = toNum(r['工作階段']) || toNum(r['所有使用者']);
      const dest = classifyDest(url);
      const cls = r['規範分類'] || '官網文章按鈕';
      if(cls === '未依規範'){ nsSes += ses; if(dest==='建案頁') nsBuilding += ses; return; }
      if(cls === '官網內文廣告'){ icSes += ses; return; }
      btnMonthsSet.add(m);
      btnSes += ses; btnByMonth[m]=(btnByMonth[m]||0)+ses;
      destByMonth[dest] = destByMonth[dest]||{}; destByMonth[dest][m]=(destByMonth[dest][m]||0)+ses;
      destTotals[dest]=(destTotals[dest]||0)+ses;
      const camp = r['廣告活動']||'—'; campaignTotals[camp]=(campaignTotals[camp]||0)+ses;
    });
  });
  const destTypes = Object.keys(destTotals).sort((a,b)=>destTotals[b]-destTotals[a]);
  const campArr = Object.entries(campaignTotals).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const buildingLike = destTypes.filter(d=>/建案|預約|賞屋/.test(d));
  const btnToBuilding = buildingLike.reduce((t,d)=>t+destTotals[d],0);   // 建案頁＋建案總覽/搜尋＋預約賞屋頁
  const btnToBuildingOnly = destTotals['建案頁']||0;                      // 只算建案頁
  const btnMonthList = Array.from(btnMonthsSet).sort();
  const btnRange = btnMonthList.length ? (btnMonthList[0]+' ～ '+btnMonthList[btnMonthList.length-1]) : '—';

  /* ---------- 內文廣告（bn_article） ---------- */
  let bnImpr=0, bnClicks=0, bnLineImpr=0, bnLineClicks=0, bnByMonth={}, bnSeg={}, bnMat={}, bnDest={};
  bannerMonths.forEach(m=>{
    DATA.bannerAds[m].data.forEach(r=>{
      const impr=toNum(r['曝光']), clicks=toNum(r['點擊']);
      bnImpr+=impr; bnClicks+=clicks;
      if(/LINE_PROMO/i.test(r['圖片名稱']||'') || r['素材建案']==='LINE_PROMO'){ bnLineImpr+=impr; bnLineClicks+=clicks; }
      bnByMonth[m]=bnByMonth[m]||{impr:0,clicks:0};
      bnByMonth[m].impr+=impr; bnByMonth[m].clicks+=clicks;
      const seg = r['版位段落']||'未標示';
      bnSeg[seg]=bnSeg[seg]||{impr:0,clicks:0}; bnSeg[seg].impr+=impr; bnSeg[seg].clicks+=clicks;
      const mat = r['素材建案'] || extractBannerDest(r['圖片名稱']) || '未標示';
      bnMat[mat]=bnMat[mat]||{impr:0,clicks:0}; bnMat[mat].impr+=impr; bnMat[mat].clicks+=clicks;
      const d = extractBannerDest(r['圖片名稱']);
      bnDest[d]=bnDest[d]||{impr:0,clicks:0}; bnDest[d].impr+=impr; bnDest[d].clicks+=clicks;
    });
  });
  const bnCTR = bnImpr? bnClicks/bnImpr*100 : 0;
  const segArr = Object.entries(bnSeg).sort((a,b)=>b[1].impr-a[1].impr);
  const matArr = Object.entries(bnMat).sort((a,b)=>(b[1].impr?b[1].clicks/b[1].impr:0)-(a[1].impr?a[1].clicks/a[1].impr:0)).slice(0,10);
  const bnDestArr = Object.entries(bnDest).sort((a,b)=>b[1].impr-a[1].impr).slice(0,10);

  /* ---------- 兩種版位放在同一張表比效率 ---------- */
  const bnBldImpr = bnImpr-bnLineImpr, bnBldClicks = bnClicks-bnLineClicks;
  const pct = (a,b)=> b? (a/b*100).toFixed(3)+'%' : '—';
  const cmpRows = [
    {name:'文章內按鈕（官網文章按鈕）', impr:null, out:btnSes, ctr:null,
     toB: btnSes? btnToBuildingOnly/btnSes*100 : 0, toBn: btnToBuildingOnly,
     note:`UTM 只記錄「點了之後的工作階段」，沒有曝光，無法算點閱率。資料期間 ${btnRange}。「導向建案」只算建案頁；含建案總覽／預約賞屋頁為 ${ratio(btnToBuilding, btnSes)}`},
    {name:'站內 fg UTM（未依規範）', impr:null, out:nsSes, ctr:null,
     toB: nsSes? nsBuilding/nsSes*100 : 0, toBn: nsBuilding,
     note:'媒介欄沒照規範填，無法判斷是哪個版位，不併入文章按鈕'},
    {name:'內文廣告橫幅－看建案', impr:bnBldImpr, out:bnBldClicks, ctr: bnBldImpr? bnBldClicks/bnBldImpr*100:0,
     toB: null, toBn: null,
     note:'曝光與點擊都有，但點擊後看不到最終到達頁'},
    {name:'內文廣告橫幅－加 LINE（LINE_PROMO）', impr:bnLineImpr, out:bnLineClicks, ctr: bnLineImpr? bnLineClicks/bnLineImpr*100:0,
     toB: null, toBn: null,
     note:'導向官方 LINE，不是建案頁；不要和看建案合算'}
  ];

  /* ---------- 內容群 → 站內行動（含專家專欄、LINE 意圖） ---------- */
  const rolesForAct = ROLE_ORDER.filter(r=>act.roles[r] && act.roles[r].ses>0);
  const actB = (mB && mB.length) ? roleActions(mB) : null;
  const nA = act.months.length||1, nB = actB ? (actB.months.length||1) : 1;
  const actRow = (role)=>{
    const a = act.roles[role], b = actB ? actB.roles[role] : null;
    return `<tr><td><span class="dot" style="background:${ROLE_COLORS[role]}"></span>${role}</td>
      <td class="num">${fmt(a.ses)}</td>
      <td class="num">${fmt(a.appt)}</td><td class="num">${a.apptPer1k.toFixed(2)}</td>${b?deltaCell(a.apptPer1k,b.apptPer1k,2):''}
      <td class="num">${fmt(a.line)}</td><td class="num">${a.linePer1k.toFixed(2)}</td>${b?deltaCell(a.linePer1k,b.linePer1k,2):''}
      <td class="num">${fmt(a.cs+a.tel)}</td>
      <td class="num">${fmt(a.act)}</td><td class="num">${a.per1k.toFixed(2)}</td>${b?deltaCell(a.per1k,b.per1k,2):''}</tr>`;
  };
  const dH = actB ? '<th class="num">Δ</th>' : '';

  p.innerHTML = `
    ${panelHead('導流成效：內容→建案', '把文章內兩種導流版位放在一起比效率，再看讀者進站後實際做了什麼', '站內按鈕 UTM（utm_buttons）＋ 內文廣告（bn_article）＋ 自然流量到達頁事件（pageview_organic）', '文章按鈕沒有曝光數、內文廣告沒有到達頁，兩者只能在各自可比的欄位上對照')}

    ${ov.html}

    <h3 class="section-label">Ⓐ 兩種站內版位的效率對照</h3>
    <div class="stat-row">
      <div class="stat-chip"><div class="n">${fmt(btnSes)}</div><div class="l">文章按鈕帶來的工作階段</div></div>
      <div class="stat-chip"><div class="n">${fmt(bnImpr)}</div><div class="l">內文廣告曝光</div></div>
      <div class="stat-chip"><div class="n">${fmt(bnClicks)}</div><div class="l">內文廣告點擊</div></div>
      <div class="stat-chip"><div class="n">${bnCTR.toFixed(3)}%</div><div class="l">內文廣告點閱率</div></div>
    </div>
    <div class="card" style="margin-bottom:18px;">
      <h3>同一張表看兩個版位</h3>
      <table><thead><tr><th>版位</th><th class="num">曝光</th><th class="num">帶來的點擊／工作階段</th><th class="num">點閱率</th><th class="num">導向建案相關</th><th>可比性說明</th></tr></thead>
      <tbody>${cmpRows.map(r=>`<tr><td><b>${r.name}</b></td>
        <td class="num">${r.impr==null?'<span class="cap">無此資料</span>':fmt(r.impr)}</td>
        <td class="num">${fmt(r.out)}</td>
        <td class="num">${r.ctr==null?'<span class="cap">無法計算</span>':r.ctr.toFixed(3)+'%'}</td>
        <td class="num">${r.toB==null?'<span class="cap">無法計算</span>':ratio(r.toBn, r.out)}</td>
        <td class="cap">${r.note}</td></tr>`).join('')}</tbody></table>
      <div class="note-box">各版位只能在各自有資料的欄位上比較。文章按鈕有「到達哪裡」但沒有曝光；內文廣告有曝光與點擊，但看不到到達頁。要讓全站版位可比，需把文章內按鈕與內文廣告都改成 GTM「曝光＋點擊」事件（記主題、點擊對象、頁面），並拿掉站內 fg UTM（會蓋掉原始進站來源）。其他版位的埋碼狀態見「內容_怡凌」。</div>
    </div>
    <div class="card" style="margin-bottom:18px;"><h3>兩個版位的逐月走勢（同一張圖）</h3><div class="cap">左軸：內文廣告曝光　右軸：內文廣告點擊與按鈕工作階段</div>${chartBox('mixTrend',240)}</div>

    <h3 class="section-label">Ⓑ 文章按鈕：導去哪裡</h3>
    ${utmMonths.length ? `
    <div class="grid2">
      <div class="card"><h3>目的地類型</h3><table><thead><tr><th>類型</th><th class="num">工作階段</th><th class="num">佔比</th></tr></thead>
      <tbody>${destTypes.map(d=>`<tr><td>${d}</td><td class="num">${fmt(destTotals[d])}</td><td class="num">${ratio(destTotals[d], btnSes)}</td></tr>`).join('')}
      <tr style="font-weight:600;background:#f6f6f4"><td>合計</td><td class="num">${fmt(btnSes)}</td><td class="num">100.0%</td></tr></tbody></table></div>
      <div class="card"><h3>依廣告活動代碼（目的地）</h3><table><thead><tr><th>代碼</th><th class="num">工作階段</th><th class="num">佔比</th></tr></thead>
      <tbody>${campArr.map(([c,v])=>`<tr><td>${c}</td><td class="num">${fmt(v)}</td><td class="num">${ratio(v, btnSes)}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="card" style="margin-bottom:18px;"><h3>目的地類型逐月趨勢</h3>${chartBox('pathTrend',220)}</div>
    ` : `<div class="empty-state"><div class="icon">🔲</div><h4>此期間尚無按鈕 UTM 資料</h4><span class="need-tag">試算表分頁 utm_buttons</span></div>`}

    <h3 class="section-label">Ⓒ 內文廣告：版位與素材</h3>
    ${bannerMonths.length ? `
    <div class="grid2">
      <div class="card"><h3>依版位段落</h3><table><thead><tr><th>段落</th><th class="num">曝光</th><th class="num">點擊</th><th class="num">點閱率</th></tr></thead>
      <tbody>${segArr.map(([d,v])=>`<tr><td>${d}</td><td class="num">${fmt(v.impr)}</td><td class="num">${fmt(v.clicks)}</td><td class="num">${v.impr?(v.clicks/v.impr*100).toFixed(3):'0.000'}%</td></tr>`).join('')}
      <tr style="font-weight:600;background:#f6f6f4"><td>合計</td><td class="num">${fmt(bnImpr)}</td><td class="num">${fmt(bnClicks)}</td><td class="num">${bnCTR.toFixed(3)}%</td></tr></tbody></table></div>
      <div class="card"><h3>素材點閱率排行（前 10）</h3><table><thead><tr><th>素材／建案</th><th class="num">曝光</th><th class="num">點擊</th><th class="num">點閱率</th></tr></thead>
      <tbody>${matArr.map(([d,v])=>`<tr><td>${d}</td><td class="num">${fmt(v.impr)}</td><td class="num">${fmt(v.clicks)}</td><td class="num">${v.impr?(v.clicks/v.impr*100).toFixed(3):'0.000'}%</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="card" style="margin-bottom:18px;"><h3>依目的地建案代碼</h3><table><thead><tr><th>代碼</th><th class="num">曝光</th><th class="num">點擊</th><th class="num">點閱率</th></tr></thead>
    <tbody>${bnDestArr.map(([d,v])=>`<tr><td>${d}</td><td class="num">${fmt(v.impr)}</td><td class="num">${fmt(v.clicks)}</td><td class="num">${v.impr?(v.clicks/v.impr*100).toFixed(3):'0.000'}%</td></tr>`).join('')}</tbody></table></div>
    ` : `<div class="empty-state"><div class="icon">🔲</div><h4>此期間尚無內文廣告資料</h4><span class="need-tag">試算表分頁 bn_article</span></div>`}

    <h3 class="section-label">Ⓓ 讀者進站後做了什麼：各內容群的轉換意圖</h3>
    ${act.months.length ? `
    <div class="card">
      <h3>自然流量到達各內容群後的行動密度${actB?`（Δ 對比 ${cmpLabel()}）`:''}</h3>
      <div class="cap">每千階段＝該行動數 ÷ 自然工作階段 × 1000。預約賞屋與 LINE 分開看，因為兩者代表不同的轉換意圖。</div>
      <table><thead><tr><th>內容群</th><th class="num">自然工作階段</th>
        <th class="num">預約賞屋</th><th class="num">每千階段</th>${dH}
        <th class="num">點擊LINE</th><th class="num">每千階段</th>${dH}
        <th class="num">客服＋來電</th>
        <th class="num">行動合計</th><th class="num">每千階段</th>${dH}</tr></thead>
      <tbody>${rolesForAct.map(actRow).join('')}</tbody></table>
      ${gapNote(mA, act.months, '自然流量到達頁事件（pageview_organic）')}
      ${actB ? gapNote(mB, actB.months, '對比期間的站內事件') : ''}
      <div class="note-box">這張表回答「做 SEO 的文章有沒有把人帶向建案」：看 <b>預約賞屋每千階段</b>；回答「有沒有留下聯繫意圖」：看 <b>LINE 每千階段</b>。兩個數字低、但自然工作階段高的內容群，就是該優先補出口的地方。</div>
    </div>` : `<div class="empty-state"><div class="icon">🔲</div><h4>此期間尚無自然流量到達頁事件資料</h4>
      <p>需要 GA4「到達網頁」維度＋事件指標，並以管道=自然搜尋篩選後匯出。</p>
      <span class="need-tag">試算表分頁 pageview_organic</span></div>`}

    ${ld.html}
  `;
  ov.init(); ld.init();

  /* 兩個版位的合併趨勢圖 */
  const mixMonths = mA.slice();
  safeChart('mixTrend', { data:{ labels: mixMonths.map(monthLabel), datasets:[
      {type:'bar',  label:'內文廣告曝光', data: mixMonths.map(m=>(bnByMonth[m]||{}).impr||0), backgroundColor:SAND, yAxisID:'y'},
      {type:'line', label:'內文廣告點擊', data: mixMonths.map(m=>(bnByMonth[m]||{}).clicks||0), borderColor:RUST, backgroundColor:RUST, yAxisID:'y1', tension:.3},
      {type:'line', label:'文章按鈕工作階段', data: mixMonths.map(m=>btnByMonth[m]||0), borderColor:TEAL, backgroundColor:TEAL, yAxisID:'y1', tension:.3}
    ]}, options:{ plugins:{legend:{position:'bottom'}},
      scales:{ y:{title:{display:true,text:'內文廣告曝光'}}, y1:{position:'right', title:{display:true,text:'點擊／工作階段'}, grid:{drawOnChartArea:false}} } } });

  if(utmMonths.length){
    safeChart('pathTrend', { type:'bar', data:{ labels: utmMonths.map(monthLabel), datasets: destTypes.map((d,i)=>({label:d, data:utmMonths.map(m=>destByMonth[d][m]||0), backgroundColor:[RUST,GOLD,TEAL,SLATE,PLUM,STONE][i%6]})) },
      options:{ plugins:{legend:{position:'bottom'}}, scales:{x:{stacked:true},y:{stacked:true}} } });
  }
}

/* ============ ⑧ 轉換與留單 ============ */
function renderConversion(mA, mB){
  const p = document.getElementById('panel-conversion');
  if(!mA.some(m=>DATA.pageview[m])){ renderEmpty('conversion','流量有沒有變成名單','此期間尚無資料',['data/pageview/YYYY-MM.csv']); return; }
  const byCat = aggConversion(mA);
  let notfoundUsers=0, notfoundAppts=0;
  mA.forEach(m=>{ const pv=DATA.pageview[m]; if(!pv) return; pv.data.forEach(r=>{ if(String(r['網頁標題']).includes('找不到頁面')){ notfoundUsers+=toNum(r['所有使用者']); notfoundAppts+=toNum(r['點擊預約賞屋']); } }); });
  const catArr = Object.entries(byCat).sort((a,b)=>b[1].users-a[1].users);
  const build = byCat['建案頁'] || {users:0,appts:0,click_line:0,click_cs:0,click_phone:0,click_price:0,click_nav:0};
  const series = conversionMonthlySeries(ALL_MONTHS);
  p.innerHTML = `
    ${panelHead('流量有沒有變成名單', '了解流量最後有沒有變成名單，哪裡在浪費流量', 'GA4到達頁面')}
    <div class="card" style="margin-bottom:18px;"><h3>建案頁轉換率逐月趨勢</h3><div class="cap">${ALL_MONTHS[0]}~${ALL_MONTHS[ALL_MONTHS.length-1]}</div>${chartBox('cvTrend',200)}</div>
    <div class="grid2">
      <div class="card"><h3>各類別預約賞屋轉換率（當期）</h3>${chartBox('cvChart',220)}</div>
      <div class="card"><h3>各類型點擊數（建案頁，當期）</h3><table><thead><tr><th>類型</th><th class="num">點擊數</th></tr></thead>
      <tbody><tr><td>預約賞屋</td><td class="num">${fmt(build.appts)}</td></tr><tr><td>點擊LINE</td><td class="num">${fmt(build.click_line)}</td></tr>
      <tr><td>點擊客服Omi</td><td class="num">${fmt(build.click_cs)}</td></tr><tr><td>點擊來電0800</td><td class="num">${fmt(build.click_phone)}</td></tr>
      <tr><td>點擊實價</td><td class="num">${fmt(build.click_price)}</td></tr><tr><td>點擊導航</td><td class="num">${fmt(build.click_nav)}</td></tr></tbody></table></div>
    </div>
    <div class="card"><h3>404流失清單（當期）</h3><div class="stat-row" style="margin-top:10px;">
      <div class="stat-chip"><div class="n" style="color:${RUST}">${fmt(notfoundUsers)}</div><div class="l">404頁面訪問人次</div></div>
      <div class="stat-chip"><div class="n" style="color:${RUST}">${fmt(notfoundAppts)}</div><div class="l">其中轉換數</div></div></div></div>
    <div class="empty-state"><div class="icon">🔲</div><h4>第一次接觸到成交歷程 — 目前資料無法回答</h4>
    <p>需要銷售系統的成交名單反查造訪紀錄，或GA4事件層級明細＋使用者ID才能建立。</p>
    <span class="need-tag">銷售成交名單</span><span class="need-tag">GA4事件層級明細</span></div>
  `;
  safeChart('cvTrend', { type:'line', data:{labels:series.map(s=>monthLabel(s.month)), datasets:[{label:'建案頁轉換率(%)', data:series.map(s=>s.cvr), borderColor:RUST, backgroundColor:RUST, tension:.3}]}, options:{plugins:{legend:{display:false}}} });
  safeChart('cvChart', { type:'bar', data:{labels:catArr.map(x=>x[0]), datasets:[{label:'轉換率(%)', data:catArr.map(x=>x[1].users?x[1].appts/x[1].users*100:0), backgroundColor:catArr.map(x=>CAT_COLORS[x[0]]||SLATE)}]}, options:{plugins:{legend:{display:false}}} });
}

/* ============ ⑨ 建案獨立分析 ============ */
function renderBuilding(mA){
  const p = document.getElementById('panel-building');
  const months = mA.filter(m=>DATA.pageview[m]);
  if(!months.length){ renderEmpty('building','單一建案表現','此期間尚無資料',['同⑧']); return; }
  const buildings = {}; const buildingsMonthly = {};
  months.forEach(m=>{
    DATA.pageview[m].data.forEach(r=>{
      const url = normUrl(r['到達網頁']); if(!url.includes('buildings')) return;
      buildings[url] = buildings[url] || { title:r['網頁標題'], users:0, appts:0 };
      buildings[url].users += toNum(r['所有使用者']); buildings[url].appts += toNum(r['點擊預約賞屋']);
      buildingsMonthly[url] = buildingsMonthly[url] || {};
      buildingsMonthly[url][m] = (buildingsMonthly[url][m]||0) + toNum(r['所有使用者']);
    });
  });
  const list = Object.entries(buildings).sort((a,b)=>b[1].users-a[1].users);
  p.innerHTML = `
    ${panelHead('單一建案表現', '檢視單一建案自己的表現，不與其他建案混在一起看', 'GA4到達頁面')}
    <div class="controls"><div class="ctrl-group"><label>選擇建案</label><select id="buildingSelect">
      ${list.map(([u,d])=>`<option value="${u}">${d.title}</option>`).join('')}
    </select></div></div>
    <div id="buildingDetail"></div>
  `;
  function showBuilding(url){
    const d = buildings[url];
    document.getElementById('buildingDetail').innerHTML = `
      <div class="stat-row"><div class="stat-chip"><div class="n">${fmt(d.users)}</div><div class="l">使用者數（當期）</div></div>
      <div class="stat-chip"><div class="n">${fmt(d.appts)}</div><div class="l">預約賞屋點擊</div></div>
      <div class="stat-chip"><div class="n">${d.users?(d.appts/d.users*100).toFixed(2):0}%</div><div class="l">轉換率</div></div></div>
      <div class="card"><h3>逐月流量趨勢</h3>${chartBox('buildingTrend',200)}</div>`;
    const fullMonths = ALL_MONTHS.filter(m=>DATA.pageview[m]);
    const fullSeries = fullMonths.map(m=>{
      const pv = DATA.pageview[m]; let u=0;
      pv.data.forEach(r=>{ if(normUrl(r['到達網頁'])===url) u+=toNum(r['所有使用者']); });
      return {month:m, users:u};
    });
    safeChart('buildingTrend', { type:'line', data:{ labels: fullMonths.map(monthLabel), datasets:[{label:'使用者數', data: fullSeries.map(s=>s.users), borderColor:RUST, backgroundColor:RUST, tension:.3}] }, options:{plugins:{legend:{display:false}}} });
  }
  document.getElementById('buildingSelect').addEventListener('change', e=>showBuilding(e.target.value));
  if(list.length) showBuilding(list[0][0]);
}

function renderSocial(){
  renderEmpty('social','FB/IG/YT/TikTok經營成效','待每月人工填表（觸及/互動/完播率/受眾池新增/導站外數/廣告花費/廣告轉換）',['data/social/YYYY-MM.csv（人工填寫）']);
}

function renderGuide(){
  const p = document.getElementById('panel-guide');
  const stat = (obj, label) => { const ms = sortedMonths(obj); return `<tr><td>${label}</td><td>${ms.length? ms.join(', ') : '<i>尚無資料</i>'}</td></tr>`; };
  p.innerHTML = `
    <div class="panel-head"><h2>資料說明</h2></div>
    <div class="card"><h3>目前已偵測到的資料月份</h3>
      <table class="req-table"><thead><tr><th>資料夾</th><th>已有的月份</th></tr></thead><tbody>
        ${stat(DATA.pageview,'data/pageview/')}${stat(DATA.traffic,'data/traffic-source/')}${stat(DATA.kw,'data/gsc-query/')}
        ${stat(DATA.seo,'data/gsc-page/')}${stat(DATA.ai,'data/ai-assistant/')}${stat(DATA.utm,'data/utm-buttons/')}${stat(DATA.bannerAds,'data/banner-ads/')}
        <tr><td>data/classification/latest.csv</td><td>${Object.keys(CLS_MAP).length ? ('已載入，'+Object.keys(CLS_MAP).length+'筆') : '<i>尚無資料</i>'}</td></tr>
      </tbody></table>
    </div>
    <div class="card" style="margin-top:16px;"><h3>資料來源一覽（來自試算表 sources 分頁）</h3>
      <div class="cap">每次要重撈資料時看這張就好。內容改在試算表的 sources 分頁，這裡會自動跟著變。</div>
      ${(window.SOURCES && window.SOURCES.length) ? `<table style="font-size:12px"><thead><tr>
        <th>分頁／資料表</th><th>用在哪個頁籤</th><th>來源系統</th><th style="width:30%">怎麼撈</th><th>更新頻率</th><th>負責人</th><th style="width:22%">備註與已知問題</th></tr></thead>
        <tbody>${window.SOURCES.map(r=>`<tr>
          <td><b>${r['分頁／資料表']||''}</b></td><td>${r['用在哪個頁籤']||''}</td><td>${r['來源系統']||''}</td>
          <td>${r['怎麼撈（照這個做就對）']||''}</td><td>${r['更新頻率']||''}</td><td>${r['負責人']||''}</td>
          <td style="color:#A14232">${r['備註與已知問題']||''}</td></tr>`).join('')}</tbody></table>`
        : '<div class="cap" style="color:#A14232">尚未讀到 sources 分頁。請確認主資料表裡有一個名為 sources 的分頁，且共用設定為「知道連結的任何人」。</div>'}
    </div>
    <div class="card" style="margin-top:16px;"><h3>怎麼加新月份資料</h3>
      <ol style="font-size:12.5px;color:var(--ink-soft);line-height:1.9;">
        <li>每月匯出時維持相同欄位格式（跟現有檔案一致）</li>
        <li>檔名存成 <code>YYYY-MM.csv</code>，丟進對應的 <code>data/</code> 子資料夾</li>
        <li>commit並push到GitHub，重新整理網頁即可看到新月份自動出現在上方的檢視月份選單裡</li>
        <li>分類表只有新增文章時才需要更新，直接覆蓋 <code>data/classification/latest.csv</code></li>
      </ol>
    </div>
  `;
}

main();


/* ============ 表格排序：所有表格點表頭即可升冪／降冪 ============ */
(function installTableSort(){
  const css = document.createElement('style');
  css.textContent = `
    table thead th{cursor:pointer;user-select:none;position:relative;padding-right:16px}
    table thead th.nosort{cursor:default}
    table thead th::after{content:'\\2195';position:absolute;right:4px;opacity:.22;font-size:10px}
    table thead th.nosort::after{content:''}
    table thead th.sort-asc::after{content:'\\2191';opacity:.9}
    table thead th.sort-desc::after{content:'\\2193';opacity:.9}`;
  document.head.appendChild(css);

  function cellVal(tr, i){
    const td = tr.children[i]; if(!td) return '';
    const d = td.getAttribute('data-sort');
    return d !== null ? d : td.textContent.trim();
  }
  function toNumeric(v){
    if(v === '' || v === '—' || v === null) return null;
    const n = parseFloat(String(v).replace(/[,%\s\u25b2\u25bc+]/g,''));
    return isNaN(n) ? null : n;
  }

  document.addEventListener('click', function(e){
    const th = e.target.closest('thead th');
    if(!th || th.classList.contains('nosort')) return;
    const table = th.closest('table'); if(!table) return;
    const tbody = table.tBodies[0]; if(!tbody) return;
    const idx = Array.prototype.indexOf.call(th.parentNode.children, th);

    const rows = Array.prototype.filter.call(tbody.rows,
      r => !r.querySelector('td[colspan]'));
    if(rows.length < 2) return;

    const asc = !th.classList.contains('sort-asc');
    Array.prototype.forEach.call(th.parentNode.children,
      x => x.classList.remove('sort-asc','sort-desc'));
    th.classList.add(asc ? 'sort-asc' : 'sort-desc');

    const vals = rows.map(r => cellVal(r, idx));
    const allNum = vals.every(v => v === '' || v === '—' || toNumeric(v) !== null);

    rows.sort((a,b)=>{
      const va = cellVal(a, idx), vb = cellVal(b, idx);
      if(allNum){
        const na = toNumeric(va), nb = toNumeric(vb);
        if(na === null && nb === null) return 0;
        if(na === null) return 1;          // 空值永遠排最後
        if(nb === null) return -1;
        return asc ? na - nb : nb - na;
      }
      return asc ? String(va).localeCompare(String(vb),'zh-Hant')
                 : String(vb).localeCompare(String(va),'zh-Hant');
    });
    rows.forEach(r => tbody.appendChild(r));
  }, false);
})();
