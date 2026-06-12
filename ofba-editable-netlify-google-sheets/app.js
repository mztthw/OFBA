let DATA = null;
let DATA_SOURCE = 'Local demo data';
let activeSplit = 0;
let activeView = 'overview';
const USERS = {
  admin: { hash: '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4', label: 'League Office' },
  rays: { hash: '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4', label: 'Rays Clubhouse' }
};
const $ = (q) => document.querySelector(q);
const safe = (value = '') => String(value ?? '').replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
async function sha256(text){
  const raw = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', raw);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2,'0')).join('');
}
function parseCSV(text){
  const rows=[];let row=[];let cell='';let quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];const next=text[i+1];
    if(ch==='"' && quoted && next==='"'){cell+='"';i++;continue;}
    if(ch==='"'){quoted=!quoted;continue;}
    if(ch===',' && !quoted){row.push(cell);cell='';continue;}
    if((ch==='\n'||ch==='\r') && !quoted){
      if(ch==='\r' && next==='\n') i++;
      row.push(cell);cell='';
      if(row.some(v=>String(v).trim()!=='')) rows.push(row);
      row=[];continue;
    }
    cell+=ch;
  }
  row.push(cell);
  if(row.some(v=>String(v).trim()!=='')) rows.push(row);
  return rows.map(r=>r.map(c=>c.trim()));
}
function objects(rows){
  if(!rows || rows.length<2) return [];
  const headers = rows[0].map(h => String(h).trim());
  return rows.slice(1).filter(r=>r.some(v=>String(v).trim()!=='')).map(r=>{
    const obj={};headers.forEach((h,i)=>obj[h]=r[i] ?? '');return obj;
  });
}
async function sheetRows(sheetId, name){
  const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(name)}`;
  const res = await fetch(url, { cache: 'no-store' });
  if(!res.ok) throw new Error(`Could not load ${name}`);
  return parseCSV(await res.text());
}
function withHeader(header, objs, keys){
  const rows = [header];
  objs.forEach(o=>rows.push(keys.map(k=>o[k] ?? '')));
  return rows;
}
function statPlayer(row){
  const stats=[];
  ['ERA','S','WHIP','AVG','HR'].forEach(k=>{ if(row[k]) stats.push(`${k}: ${row[k]}`); });
  return { name: row.Name || '', pos: row.Position || '', stats };
}
function sheetData(tabs, fallback){
  const overviewPairs = objects(tabs['Overview']);
  const map = {}; overviewPairs.forEach(r=>map[String(r.Key || '').trim()] = r.Value || '');
  const groups = {};
  objects(tabs['Roster Groups']).forEach(r=>{ if(!r.Group || !r.Name) return; (groups[r.Group] ||= []).push(r.Name); });
  const splits = {};
  objects(tabs['Schedule Splits']).forEach(r=>{
    const label = r.Split || 'Current';
    splits[label] ||= { label, rotation: [], lineup: [] };
    const item = [r.Order || '', r.Name || '', r.Position || '', r.Stat || ''];
    if(String(r.Type).toLowerCase().includes('line')) splits[label].lineup.push(item); else splits[label].rotation.push(item);
  });
  const tx = objects(tabs['Transactions']);
  const txHeader = ['Traded / Signed','With','For','Contract To','On'];
  const txRows = (section) => [txHeader, ...tx.filter(r=>(r.Section||'')===section).map(r=>txHeader.map(k=>r[k] ?? ''))];
  const media = objects(tabs['Media Images']).map(r=>r['Image URL or Local Path']).filter(Boolean);
  const deckRows = objects(tabs['Slide Deck']);
  return {
    ...fallback,
    overview: {
      team: map.Team || fallback.overview.team,
      league: map.League || fallback.overview.league,
      tagline: map.Tagline || fallback.overview.tagline,
      record: map.Record || fallback.overview.record,
      divisionRank: map.DivisionRank || fallback.overview.divisionRank,
      leagueRank: map.LeagueRank || fallback.overview.leagueRank,
      currentRun: map.CurrentRun || fallback.overview.currentRun
    },
    alEast: tabs['AL East']?.length ? tabs['AL East'] : fallback.alEast,
    leagueStandings: tabs['League']?.length ? tabs['League'] : fallback.leagueStandings,
    currentRotation: tabs['Current Rotation']?.length ? tabs['Current Rotation'] : fallback.currentRotation,
    currentLineup: tabs['Current Lineup']?.length ? tabs['Current Lineup'] : fallback.currentLineup,
    groups: Object.keys(groups).length ? groups : fallback.groups,
    pitchingStaff: objects(tabs['Pitching Staff']).map(statPlayer),
    hitters: objects(tabs['Hitters']).map(statPlayer),
    fortyMan: objects(tabs['40 Man']).map(statPlayer),
    transactions1: txRows('Nov').length > 1 ? txRows('Nov') : fallback.transactions1,
    transactions2: txRows('Feb-May').length > 1 ? txRows('Feb-May') : fallback.transactions2,
    scheduleSplits: Object.values(splits).length ? Object.values(splits) : fallback.scheduleSplits,
    mediaImages: media.length ? media : fallback.mediaImages,
    deck: deckRows.length ? deckRows.map((r,i)=>({ number: r.Number || i+1, title: r.Title || `Slide ${i+1}`, image: r.Image || fallback.slideImages[i] || '', texts: r.Text ? [r.Text] : [], tables: [] })) : fallback.deck
  };
}
async function loadData(){
  const fallback = await fetch('data/ofba-data.json', {cache:'no-store'}).then(r=>r.json());
  const cfg = window.OFBA_CONFIG || {};
  const sheetId = String(cfg.googleSheetId || '').trim();
  if(!sheetId){ DATA_SOURCE = 'Local demo data'; return fallback; }
  const names = ['Overview','AL East','League','Current Rotation','Current Lineup','Roster Groups','Pitching Staff','Hitters','40 Man','Transactions','Schedule Splits','Media Images','Slide Deck'];
  const tabs = {};
  for(const name of names) tabs[name] = await sheetRows(sheetId, name);
  DATA_SOURCE = 'Live Google Sheet';
  return sheetData(tabs, fallback);
}
function table(rows){
  if(!rows || !rows.length) return '<p class="muted">No data yet.</p>';
  const header = rows[0].some(cell => /place|team|w|l|traded|signed|with|for|contract|on|order|name|pos|era|avg|hr/i.test(cell));
  const head = header ? `<thead><tr>${rows[0].map(c=>`<th>${safe(c)}</th>`).join('')}</tr></thead>` : '';
  const bodyRows = header ? rows.slice(1) : rows;
  return `<div class="table-wrap"><table>${head}<tbody>${bodyRows.map(r=>`<tr>${r.map(c=>`<td>${safe(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function players(list){
  const usable = (list || []).filter(p=>p && p.name);
  if(!usable.length) return '<p class="muted">No players yet.</p>';
  return `<div class="cards">${usable.map(p=>`<div class="player"><strong>${safe(p.name)}</strong>${(p.stats||[]).map(s=>`<div>${safe(s)}</div>`).join('')}<span class="badge">${safe(p.pos)}</span></div>`).join('')}</div>`;
}
function updateSourceUI(){
  $('#loginSource').textContent = DATA_SOURCE;
  $('#dataSourcePill').textContent = DATA_SOURCE;
}
function showBanner(text){
  const box = $('#dataBanner');
  if(!text){ box.classList.add('hidden'); box.textContent=''; return; }
  box.textContent = text;
  box.classList.remove('hidden');
}
function renderOverview(){
  $('#viewTitle').textContent = 'Overview';
  activeView = 'overview';
  $('#view').innerHTML = `
    <section class="hero">
      <div class="panel">
        <p class="eyebrow">${safe(DATA.overview.league)}</p>
        <h1 class="hero-title">${safe(DATA.overview.team)}</h1>
        <p class="muted">${safe(DATA.overview.tagline)}</p>
        <div class="stat-grid">
          <div class="stat"><span>Record</span><strong>${safe(DATA.overview.record)}</strong></div>
          <div class="stat"><span>Division</span><strong>${safe(DATA.overview.divisionRank)}</strong></div>
          <div class="stat"><span>League</span><strong>${safe(DATA.overview.leagueRank)}</strong></div>
          <div class="stat"><span>Current</span><strong>${safe(DATA.overview.currentRun || 'Live')}</strong></div>
        </div>
      </div>
      <div class="panel"><img class="big-logo" src="assets/ofba-logo.webp" alt="OFBA logo"></div>
    </section>
    <section class="grid two" style="margin-top:18px">
      <div class="panel"><div class="section-title"><h3>AL East</h3></div>${table(DATA.alEast)}</div>
      <div class="panel"><div class="section-title"><h3>League</h3></div>${table(DATA.leagueStandings)}</div>
    </section>
    <section class="panel" style="margin-top:18px"><div class="section-title"><h3>Current Lineup Split</h3><span class="mini">editable sheet</span></div><div class="grid two"><div>${table(DATA.currentRotation)}</div><div>${table(DATA.currentLineup)}</div></div></section>`;
}
function renderRoster(){
  $('#viewTitle').textContent = 'Roster'; activeView = 'roster';
  $('#view').innerHTML = `
    <section class="grid three">
      ${Object.entries(DATA.groups || {}).map(([group, names]) => `<div class="list-card"><h4>${safe(group)}</h4><div class="name-list">${names.map(n=>`<span>${safe(n)}</span>`).join('')}</div></div>`).join('')}
    </section>
    <section class="panel" style="margin-top:18px"><div class="section-title"><h3>Pitching Staff</h3></div>${players(DATA.pitchingStaff)}</section>
    <section class="panel" style="margin-top:18px"><div class="section-title"><h3>Infield / Outfield</h3></div>${players(DATA.hitters)}</section>
    <section class="panel" style="margin-top:18px"><div class="section-title"><h3>Remaining of 40-Man</h3></div>${players(DATA.fortyMan)}</section>`;
}
function renderLineups(){
  $('#viewTitle').textContent = 'Lineups'; activeView = 'lineups';
  const splits = DATA.scheduleSplits || [];
  if(!splits.length){ $('#view').innerHTML = '<section class="panel"><p class="muted">No lineup splits yet.</p></section>'; return; }
  activeSplit = Math.min(activeSplit, splits.length-1);
  const tabs = splits.map((s,i)=>`<button class="tab ${i===activeSplit?'active':''}" data-split="${i}">${safe(s.label)}</button>`).join('');
  const split = splits[activeSplit];
  $('#view').innerHTML = `<section class="panel"><div class="section-title"><h3>Lineup Split</h3><span class="mini">${safe(split.label)}</span></div><div class="tabs">${tabs}</div><div class="grid two"><div><h4>Rotation</h4>${table(split.rotation)}</div><div><h4>Batting Order</h4>${table(split.lineup)}</div></div><p class="footer-note">Edit the Schedule Splits tab in Google Sheets to change this page.</p></section>`;
  document.querySelectorAll('[data-split]').forEach(btn=>btn.addEventListener('click',()=>{activeSplit = Number(btn.dataset.split); renderLineups();}));
}
function renderTransactions(){
  $('#viewTitle').textContent = 'Transactions'; activeView = 'transactions';
  $('#view').innerHTML = `<section class="grid two"><div class="panel"><div class="section-title"><h3>Recent Transactions</h3><span class="mini">Nov</span></div>${table(DATA.transactions1)}</div><div class="panel"><div class="section-title"><h3>Recent Transactions</h3><span class="mini">Feb–May</span></div>${table(DATA.transactions2)}</div></section>`;
}
function renderImages(){
  $('#viewTitle').textContent = 'Pictures'; activeView = 'images';
  $('#view').innerHTML = `<section class="panel"><div class="section-title"><h3>Slideshow Pictures</h3><span class="mini">Logos + player photos</span></div><div class="image-grid">${(DATA.mediaImages||[]).map((src,i)=>`<img loading="lazy" src="${safe(src)}" alt="OFBA slideshow picture ${i+1}">`).join('')}</div></section>`;
}
function renderDeck(){
  $('#viewTitle').textContent = 'Slide Deck'; activeView = 'deck';
  $('#view').innerHTML = `<section class="panel"><div class="section-title"><h3>Full Attached Slideshow</h3><span class="mini">Every slide as uploaded</span></div><div class="slide-grid">${(DATA.deck||[]).map(s=>`<article class="slide-card"><img loading="lazy" src="${safe(s.image)}" alt="Slide ${safe(s.number)}"><details><summary>Slide ${safe(s.number)}: ${safe(s.title)}</summary><pre>${safe((s.texts||[]).join('\n\n'))}${s.tables && s.tables.length ? '\n\nTables:\n' + safe(s.tables.map(t=>t.map(r=>r.join(' | ')).join('\n')).join('\n\n')) : ''}</pre></details></article>`).join('')}</div></section>`;
}
function renderSetup(){
  $('#viewTitle').textContent = 'Edit Setup'; activeView = 'setup';
  const id = String((window.OFBA_CONFIG || {}).googleSheetId || '').trim();
  const sheetLink = id ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit` : '';
  $('#view').innerHTML = `<section class="panel"><div class="section-title"><h3>How editing works</h3><span class="mini">no more re-uploading for stats</span></div><div class="setup-steps">
    <div class="setup-step"><strong>1. Edit the Google Sheet</strong><p class="muted">Roster, standings, lineups, transactions, and schedule splits load from the sheet once it is connected.</p>${sheetLink ? `<a class="link-btn" href="${sheetLink}" target="_blank" rel="noreferrer">Open connected sheet</a>` : '<p class="footer-note">No sheet is connected yet. Add your sheet ID in settings.js.</p>'}</div>
    <div class="setup-step"><strong>2. Refresh this site</strong><p class="muted">Hit Refresh above, or reload the page. The site also refreshes by itself based on refreshMinutes in settings.js.</p></div>
    <div class="setup-step"><strong>3. Only re-upload for design changes</strong><p class="muted">Changing the theme, buttons, or built-in images still needs a code update. Changing OFBA data does not.</p></div>
    <div class="setup-step"><strong>settings.js</strong><code class="code">window.OFBA_CONFIG = {\n  googleSheetId: "PASTE_YOUR_SHEET_ID_HERE",\n  refreshMinutes: 5\n};</code></div>
  </div></section>`;
}
const views = {overview:renderOverview, roster:renderRoster, lineups:renderLineups, transactions:renderTransactions, images:renderImages, deck:renderDeck, setup:renderSetup};
function renderActive(){ (views[activeView] || renderOverview)(); }
function showDashboard(account){
  $('#loginScreen').classList.add('hidden');
  $('#dashboard').classList.remove('hidden');
  $('#accountName').textContent = USERS[account]?.label || 'Clubhouse';
  updateSourceUI();
  renderActive();
}
function showLogin(){
  $('#dashboard').classList.add('hidden');
  $('#loginScreen').classList.remove('hidden');
  $('#username').value = '';
  $('#password').value = '';
  $('#loginError').textContent = '';
  updateSourceUI();
}
async function refreshData(){
  showBanner('Refreshing OFBA data...');
  try{
    DATA = await loadData();
    updateSourceUI();
    showBanner('');
    if(!$('#dashboard').classList.contains('hidden')) renderActive();
  }catch(err){
    console.error(err);
    const fallback = await fetch('data/ofba-data.json', {cache:'no-store'}).then(r=>r.json());
    DATA = fallback;
    DATA_SOURCE = 'Local backup data';
    updateSourceUI();
    showBanner('Google Sheet did not load, so the site is showing the built-in backup data. Check sharing/publishing and the sheet ID in settings.js.');
    if(!$('#dashboard').classList.contains('hidden')) renderActive();
  }
}
$('#loginForm').addEventListener('submit', async (e)=>{
  e.preventDefault();
  const username = $('#username').value.trim().toLowerCase();
  const password = $('#password').value;
  const account = USERS[username];
  if(account && await sha256(password) === account.hash){ localStorage.setItem('ofbaUser', username); showDashboard(username); }
  else $('#loginError').textContent = 'That login does not match an OFBA account.';
});
$('#togglePass').addEventListener('click', ()=>{
  const input = $('#password');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  $('#togglePass').textContent = show ? 'Hide' : 'Show';
});
$('#logoutBtn').addEventListener('click', ()=>{localStorage.removeItem('ofbaUser');showLogin();});
$('#refreshBtn').addEventListener('click', refreshData);
document.querySelectorAll('.nav').forEach(btn=>btn.addEventListener('click',()=>{
  document.querySelectorAll('.nav').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  activeView = btn.dataset.view;
  renderActive();
}));
(async function init(){
  await refreshData();
  const saved = localStorage.getItem('ofbaUser');
  if(saved && USERS[saved]) showDashboard(saved); else showLogin();
  const mins = Number((window.OFBA_CONFIG || {}).refreshMinutes || 0);
  if(mins > 0) setInterval(refreshData, mins * 60 * 1000);
})();
