(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const asArray = value => Array.isArray(value) ? value : value ? [value] : [];
  const txt = value => typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '');
  const readSaved = key => {try {const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v : [];} catch {return [];}};
  const state = {data:[],pyramids:{},legacyNames:[],families:[],organization:'pyramids',level:'all',pyramidTier:null,notes:[],updated:'2026-12-10',category:'all',scope:'all',status:'all',query:'',view:'cards',favorites:new Set(readSaved('academic-guide-favorites')),favoriteOnly:false,compare:new Set(),detailId:null};
  const favoriteIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 4h12v17l-6-4-6 4z"/></svg>';
  const categoryOrder = ['国家人才称号','国家科研基金','青年与博士后','院所人才','国家荣誉与奖励','广东与深圳','地方代表项目','历史政策档案'];
  const isHistory = p => p.archiveOnly === true || /历史|旧名称|旧版政策/.test(p.status || '') || /历史/.test(p.category || '');
  const isRegional = p => /地方|广东|深圳/.test(p.category || '');
  const policyLevel = p => p.level || (/院所/.test(p.category || '') ? '院所级' : /深圳/.test(p.name || '') ? '市级' : isRegional(p) ? '省级' : '国家级');
  const statusClass = p => isHistory(p) ? 'history' : /待核/.test(p.status || '') ? 'pending' : '';
  const mainAlias = p => asArray(p.aliases)[0] || p.name;
  const shortYear = p => txt(p.policyYear || '年度待核');
  const fundingSummary = p => {
    const f = p.funding || {};
    const research = txt(f.research);
    const personal = txt(f.personal);
    const hasAmount = value => /\d[\d,.–—~～至到\-\s]*(?:亿|万|千)?元|\d[\d,.–—~～至到\-\s]*(?:亿|万|千)(?:\/|每|，|；|。|$)/.test(value);
    if (hasAmount(research) && hasAmount(personal)) return `科研：${research}\n个人：${personal}`;
    if (hasAmount(personal)) return `个人：${personal}`;
    if (hasAmount(research)) return `科研：${research}`;
    if (research && !/^(无|不设|未设|未公开|不适用|没有)/.test(research)) return research;
    if (personal && !/^(无|不设|未设|未公开|不适用|没有)/.test(personal)) return personal;
    return research || personal || '未公布统一资助额度';
  };
  const list = (value, ordered = false) => {const items = asArray(value); return items.length ? `<${ordered ? 'ol' : 'ul'}>${items.map(x => `<li>${esc(txt(x))}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>` : '<p>未见统一公开规定，请按当年度通知核验。</p>';};
  const safeUrl = url => /^https?:\/\//i.test(String(url || '')) ? String(url) : '';
  let toastTimer;
  function toast(message) {$('#toast').textContent = message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 2600);}
  function saveFavorites() {try {localStorage.setItem('academic-guide-favorites', JSON.stringify([...state.favorites]));} catch {toast('浏览器未允许保存，收藏仅在本次访问保留。');}}
  function updateStats() {
    $('#totalStat').textContent = state.data.length;
    $('#nationalStat').textContent = state.data.filter(p=>!isRegional(p)&&!isHistory(p)).length;
    $('#regionalStat').textContent = state.data.filter(p=>isRegional(p)&&!isHistory(p)).length;
    $('#historyStat').textContent = state.data.filter(isHistory).length;
    $('#sourcesStat').textContent = new Set(state.data.flatMap(p=>asArray(p.sources).map(s=>s.url)).filter(Boolean)).size;
    $('#updateDate').textContent = state.updated;
  }
  const pyramidName = p => p.pyramidLabel || p.name;
  function projectButtons(programs) {
    return programs.map(p => `<button data-detail="${esc(p.id)}" title="${esc(p.name)}"><span>${esc(pyramidName(p))}</span>${asArray(p.pyramidTags).map(tag=>`<small class="project-kind">${esc(tag)}</small>`).join('')}${p.applicationOrigin?`<small class="origin-badge origin-${esc(p.applicationOrigin.kind)}" title="${esc(p.applicationOrigin.detail)}">${esc(p.applicationOrigin.label)}</small>`:''}</button>`).join('');
  }
  function familyIds(node) { return [...(node.id&&state.data.some(p=>p.id===node.id)?[node.id]:[]),...asArray(node.children).flatMap(familyIds)]; }
  function treeNode(node,historical=false) {
    const p=node.id?state.data.find(p=>p.id===node.id):null;
    if(node.id&&!p)return '';
    const heading=p?`<button class="branch-leaf" data-detail="${esc(p.id)}" title="${esc(p.name)}"><strong>${esc(node.label||p.name)}</strong><span class="branch-meta">${esc(historical?p.policyYear:p.pyramidTags?.includes('多档')?'多档制度 · 以单位标准为准':p.pyramidTier?`金字塔示意第 ${p.pyramidTier} 层`:'院所级岗位')}</span>${p.applicationOrigin?`<span class="origin-badge origin-${esc(p.applicationOrigin.kind)}">${esc(p.applicationOrigin.label)}</span>`:''}${!historical&&/待核/.test(p.status)?'<span class="branch-status">年度细则待核</span>':''}</button>`:`<div class="branch-category"><strong>${esc(node.label)}</strong>${node.note?`<p>${esc(node.note)}</p>`:''}</div>`;
    return `<li class="branch-node">${heading}${asArray(node.children).length?`<ul class="branch-children">${asArray(node.children).map(n=>treeNode(n,historical)).join('')}</ul>`:''}</li>`;
  }
  function familyCard(f) {
    const count=new Set(familyIds(f)).size;
    return `<article class="family-card ${f.archiveOnly?'family-historical':''}" data-family="${esc(f.id)}"><div class="family-root"><div><span class="family-type">${esc(f.type)}</span><h4>${esc(f.title)}</h4></div><span class="family-count">${count} 个详情条目</span></div><p class="family-note">${esc(f.note)}</p><ul class="family-lanes lanes-${Math.min(3,asArray(f.children).length)}" aria-label="${esc(f.title)}的分支">${asArray(f.children).map(n=>treeNode(n,!!f.archiveOnly)).join('')}</ul></article>`;
  }
  function filterFamilyNode(node,ids) {
    if(node.id)return ids.has(node.id)?node:null;
    const children=asArray(node.children).map(n=>filterFamilyNode(n,ids)).filter(Boolean);
    return children.length?{...node,children}:null;
  }
  function pyramidBranchNode(node) {
    const p=node.id?state.data.find(p=>p.id===node.id):null;
    if(node.id&&!p)return '';
    const title=p?`<button data-detail="${esc(p.id)}" title="${esc(p.name)}"><span>${esc(node.label||p.name)}</span>${p.applicationOrigin?`<small class="origin-badge origin-${esc(p.applicationOrigin.kind)}">${esc(p.applicationOrigin.label)}</small>`:''}${/待核/.test(p.status)?'<small class="inline-pending">年度待核</small>':''}</button>`:`<strong class="inline-category">${esc(node.label)}</strong>`;
    return `<li>${title}${asArray(node.children).length?`<ul>${node.children.map(pyramidBranchNode).join('')}</ul>`:''}</li>`;
  }
  function familyLeafPaths(node,path=[]) {
    if(node.id&&state.data.some(p=>p.id===node.id))return [{id:node.id,path:[...path,node.label].filter(Boolean)}];
    return asArray(node.children).flatMap(c=>familyLeafPaths(c,node.label?[...path,node.label]:path));
  }
  function bandProjects(programs) {
    const active=programs.filter(p=>!p.archiveOnly), grouped=new Map(), independent=[];
    active.forEach(p=>{if(p.familyId){if(!grouped.has(p.familyId))grouped.set(p.familyId,[]);grouped.get(p.familyId).push(p);}else independent.push(p);});
    return `${[...grouped.entries()].map(([familyId,ps])=>{
      const f=state.families.find(f=>f.id===familyId), ids=new Set(ps.map(p=>p.id));if(!f)return '';
      const children=f.children.map(n=>filterFamilyNode(n,ids)).filter(Boolean);
      const otherTiers=new Map();
      familyLeafPaths(f).forEach(item=>{if(ids.has(item.id))return;const p=state.data.find(p=>p.id===item.id);if(!p||p.archiveOnly||!p.pyramidTier)return;const tier=p.pyramidTier;if(!otherTiers.has(tier))otherTiers.set(tier,new Set());otherTiers.get(tier).add(item.path.join(' / '));});
      return `<div class="pyramid-plan-group integrated-branches" data-pyramid-family="${esc(f.id)}" data-pyramid-tier="${esc(ps[0].pyramidTier||0)}"><div class="pyramid-family-heading"><strong>${esc(f.title)}</strong><button class="family-map-button" data-family-map="${esc(f.id)}">全部分支</button></div><ul class="inline-branch-tree">${children.map(pyramidBranchNode).join('')}</ul>${otherTiers.size?`<div class="cross-tier-links"><span>同一计划跨层分支</span>${[...otherTiers].sort(([a],[b])=>a-b).map(([tier,names])=>`<button data-family-target="${esc(f.id)}" data-family-tier="${tier}">第${tier}层：${esc([...names].join('、'))}</button>`).join('')}</div>`:''}</div>`;
    }).join('')}${independent.length?`<div class="pyramid-projects">${projectButtons(independent)}</div>`:''}`;
  }
  function openFamilyMap(id) {
    const family=state.families.find(f=>f.id===id);if(!family)return;
    $('#familyDialogTitle').textContent=family.title;
    $('#familyDialogContent').innerHTML=familyCard(family);
    if(!$('#familyDialog').open)$('#familyDialog').showModal();
    $('#familyDialog').scrollTop=0;
  }
  function renderReferences() {
    const matches=p=>state.level==='all'||policyLevel(p)===state.level;
    const archived=state.data.filter(p=>p.archiveOnly&&matches(p));
    const archivedFamilies=state.families.filter(f=>f.archiveOnly&&(state.level==='all'||f.level===state.level));
    const groupedArchiveIds=new Set(archivedFamilies.flatMap(familyIds));
    const standaloneArchived=archived.filter(p=>!groupedArchiveIds.has(p.id));
    const names=state.legacyNames.filter(item=>{const p=state.data.find(p=>p.id===item.id);return p&&matches(p);});
    if(!archived.length&&!names.length)return '';
    return `<section class="policy-archive" aria-labelledby="archiveTitle"><div class="archive-heading"><div><p class="eyebrow">POLICY ARCHIVE</p><h3 id="archiveTitle">历史项目、旧名称与旧版资料</h3><p>以下条目不参与金字塔分层。仅在有明确依据时标为停止新申报，其余注明旧名称或旧版政策。</p></div></div>${archivedFamilies.map(familyCard).join('')}${standaloneArchived.length?`<div class="archive-grid">${standaloneArchived.map(p=>`<article><span class="archive-level">${esc(policyLevel(p))}</span><button class="archive-project" data-detail="${esc(p.id)}">${esc(p.name)}</button><p class="archive-alias">常见称呼：${esc(asArray(p.aliases).join(' / '))}</p><p class="archive-state">${esc(p.archiveStatus||p.status)}</p><p class="archive-year">政策依据：${esc(p.policyYear)}</p>${p.applicationOrigin?`<span class="origin-badge origin-${esc(p.applicationOrigin.kind)}">${esc(p.applicationOrigin.label)}</span>`:''}</article>`).join('')}</div>`:''}${names.length?`<h4>旧名称对照 · 查看现行项目</h4><div class="legacy-name-list">${names.map(item=>{const p=state.data.find(p=>p.id===item.id);return `<div><div><strong>${esc(item.old)}</strong><p>${esc(item.note)}</p></div><button data-detail="${esc(p.id)}">${esc(p.name)}</button></div>`;}).join('')}</div>`:''}</section>`;
  }
  function renderPyramids() {
    const levelCounts={'国家级':'nationalLevelCount','省级':'provincialLevelCount','市级':'municipalLevelCount'};
    Object.entries(levelCounts).forEach(([level,id])=>{$('#'+id).textContent=state.data.filter(p=>policyLevel(p)===level).length;});
    $('#allLevelCount').textContent=state.data.length;
    $$('.level-tabs button').forEach(b=>{const active=b.dataset.level===state.level;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    const levels=state.level==='all'?['国家级','省级','市级']:[state.level];
    const panels=levels.map(level=>{
      const config=state.pyramids[level]||{}, bands=asArray(config.bands);
      const count=bands.reduce((n,b)=>n+asArray(b.ids).length,0);
      const graph=`<div class="pyramid-stage"><div class="pyramid-axis"><span>认可度 / 人才定位</span><b>高</b><i></i><b>成长</b></div><div class="pyramid-stack">${bands.map((b,index)=>{const programs=asArray(b.ids).map(id=>state.data.find(p=>p.id===id)).filter(p=>p&&!p.archiveOnly);return `<div class="pyramid-band color-${index%4}" style="--band-width:${100-(bands.length-index-1)*14}%;--band-mobile:${100-(bands.length-index-1)*8}%"><div class="pyramid-band-inner"><div class="pyramid-band-title"><strong>${esc(b.label)}</strong><span class="band-count">${programs.length} 个项目</span></div>${b.description?`<p>${esc(b.description)}</p>`:''}${bandProjects(programs)}</div></div>`;}).join('')}</div></div>`;
      return `<article class="pyramid-panel"><div class="pyramid-panel-top"><div><h3>${esc(config.title||level)}</h3><p>${esc(config.note)}</p></div><span>图内 ${count} 个项目</span></div>${graph}</article>`;
    }).join('');
    const otherProvince=state.level==='all'||state.level==='省级'?`<section class="other-provinces"><h3>其他省级代表项目</h3><p>北京、上海为省级行政区；以下与广东省项目分开列示。</p><div>${projectButtons(state.data.filter(p=>policyLevel(p)==='省级'&&!p.id.startsWith('gd-')&&!p.archiveOnly))}</div></section>`:'';
    const institute=state.level==='all'?`<article class="institute-pyramid"><h3>院所级 · 单独理解</h3><p>院级A/B是岗位和引才分档，不能与国家级或省市级直接换算；历史名称在下方对照。</p><div class="pyramid-stack"><div class="pyramid-band color-0" style="--band-width:75%;--band-mobile:100%"><div class="pyramid-band-inner"><div class="pyramid-band-title"><strong>院级高层次人才引进</strong><span class="band-count">A / B 分档</span></div>${bandProjects(state.data.filter(p=>policyLevel(p)==='院所级'&&!p.archiveOnly))}</div></div></div></article>`:'';
    $('#pyramidContent').innerHTML=panels+otherProvince+institute+renderReferences();
  }
  function render() { renderPyramids(); renderCompareBar(); }
  function toggleFavorite(id) {
    state.favorites.has(id)?state.favorites.delete(id):state.favorites.add(id); saveFavorites();render();
    if(state.detailId===id&&$('#detailDialog').open) renderDetail(id);
  }
  function toggleCompare(id,checked) {
    const want = checked ?? !state.compare.has(id);
    if(want&&!state.compare.has(id)&&state.compare.size>=4) {toast('最多同时对比 4 个项目，请先移除一个。');render();return;}
    want?state.compare.add(id):state.compare.delete(id);render();
    if(state.detailId===id&&$('#detailDialog').open) renderDetail(id);
  }
  function renderCompareBar() {
    $('#compareBar').hidden=state.compare.size===0;
    $('#compareCount').textContent=`${state.compare.size} / 4`;
    $('#compareChips').innerHTML=[...state.compare].map(id=>{const p=state.data.find(x=>x.id===id);return p?`<span class="compare-chip">${esc(mainAlias(p))}<button data-remove-compare="${esc(id)}" aria-label="移除${esc(p.name)}">×</button></span>`:'';}).join('');
    $('#openCompare').disabled=state.compare.size<2;
    $('#openCompare').textContent=state.compare.size<2?'再选 1 项':'并排对比';
  }
  function sourceHtml(p) {return asArray(p.sources).map(s=>{const url=safeUrl(s.url);let host='';try {host=new URL(url).hostname;} catch {} return `<div class="source-item">${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(s.title||host)}</a>`:`<p>${esc(s.title||'来源信息待核')}</p>`}<p class="source-meta">${esc(host)}${s.year?` · ${esc(s.year)}`:''}</p>${s.supports?`<p class="source-support">支持信息：${esc(asArray(s.supports).map(txt).join('；'))}</p>`:''}</div>`;}).join('') || '<p>暂无可用的公开来源，请联系主管部门核验。</p>';}
  function section(title,content,cls='') {return `<section class="detail-section ${cls}"><h3>${title}</h3>${content}</section>`;}
  function eligibilityHtml(p) {
    const rows=asArray(p.eligibility).map((value,index)=>{
      const text=txt(value), split=text.indexOf('：');
      const label=split>0&&split<25?text.slice(0,split):`条件 ${index+1}`;
      const content=split>0&&split<25?text.slice(split+1):text;
      return `<tr><th scope="row">${esc(label)}</th><td>${esc(content)}</td></tr>`;
    }).join('');
    return `<p class="requirements-intro">${esc(p.applicationBasis||'按对应年度政策核对。')}</p><table class="requirements-table"><tbody>${rows}</tbody></table>`;
  }
  function renderDetail(id) {
    const p=state.data.find(x=>x.id===id);if(!p)return;
    const f=p.funding||{};
    $('#dialogContext').textContent=`${p.category} · 项目详情`;
    $('#detailContent').innerHTML=`<div class="detail-hero"><div class="detail-eyebrow"><span class="level-badge">${esc(policyLevel(p))}</span><span class="status ${statusClass(p)}">${esc(p.status)}</span><span>政策依据 ${esc(shortYear(p))}</span></div><h2 id="dialogTitle">${esc(p.name)}</h2><p class="detail-aliases">常见称呼：${esc(asArray(p.aliases).join(' / ')||'暂无统一俗称')}</p><p class="detail-summary">${esc(p.summary)}</p><div class="detail-tools"><button class="outline-button ${state.favorites.has(id)?'selected':''}" data-favorite="${esc(id)}">${state.favorites.has(id)?'已收藏 · 取消收藏':'收藏此项目'}</button><button class="outline-button ${state.compare.has(id)?'selected':''}" data-toggle-compare="${esc(id)}">${state.compare.has(id)?'已加入对比 · 移除':'加入项目对比'}</button><button class="outline-button" data-copy-link="${esc(id)}">复制项目链接</button></div></div><div class="detail-layout"><aside class="detail-side"><dl><dt>行政层级</dt><dd>${esc(policyLevel(p))}</dd>${p.familyName?`<dt>所属总计划 / 基金</dt><dd>${esc(p.familyName)}</dd>`:''}<dt>图示定位</dt><dd>${esc(p.pyramidNote || (p.pyramidTier ? `本级示意第 ${p.pyramidTier} 层，非官方排名` : '院所级参考，独立于国家与省市人才分层'))}</dd><dt>主管 / 组织单位</dt><dd>${esc(p.authority)}</dd><dt>依托与申报主体</dt><dd>${esc(p.host)}</dd></dl><dl><dt>职业阶段 / 项目定位</dt><dd>${esc(p.tier)}</dd><dt>政策年度</dt><dd>${esc(shortYear(p))}</dd><dt>资料核验日期</dt><dd>${esc(state.updated)}</dd></dl><p class="detail-side-note">状态说明描述公开政策依据，不代表申请窗口正在开放。经费与条件应回到原始通知逐项确认。</p></aside><div class="detail-body">${p.applicationOrigin?section('海外申请与经历要求',`<div class="origin-detail origin-${esc(p.applicationOrigin.kind)}"><strong>${esc(p.applicationOrigin.label)}</strong><p>${esc(p.applicationOrigin.detail)}</p></div>`):''}${section('认可度与适用场景',`<p>${esc(p.recognition)}</p>`)}${section('资助与经费口径',`<div class="budget-grid"><div class="budget-item"><b>科研经费</b><p>${esc(f.research||'未见统一公开额度')}</p></div><div class="budget-item"><b>个人待遇</b><p>${esc(f.personal||'未见统一公开额度')}</p></div><div class="budget-item"><b>地方 / 单位</b><p>${esc(f.local||'由地方与依托单位另行确定')}</p></div></div>${f.note?`<p class="budget-note">${esc(f.note)}</p>`:''}`)}${section('申请条件 · 逐项核对',eligibilityHtml(p))}${section('材料准备与证明要点',`<p class="documents-note">${esc(p.documentsNote)}</p>${list(p.applicationDocuments)}`)}${section('申报程序',list(p.procedure,true))}${section('限制与兼容性',list(p.restrictions))}${section('待遇与工作保障',list(p.benefits))}${section('申报时间',`<p>${esc(p.timing||'依当年度正式通知与依托单位安排确定。')}</p>`)}${section('仍需核对的信息',`<p>${esc(p.uncertainty||'申报年度、出生日期边界、工作时长及重复资助条件，请向依托单位复核。')}</p>`,'uncertainty-box')}${section('公开政策来源',sourceHtml(p))}</div></div>`;
  }
  function openDetail(id,changeHash=true) {
    if(!state.data.some(p=>p.id===id))return;
    state.detailId=id;renderDetail(id);if(!$('#detailDialog').open)$('#detailDialog').showModal();
    $('#detailDialog').scrollTop=0;
    if(changeHash)history.replaceState(null,'',`#program=${encodeURIComponent(id)}`);
  }
  function closeDialog(d) {d.close();if(d.id==='detailDialog'){state.detailId=null;if(location.hash.startsWith('#program='))history.replaceState(null,'',location.pathname+location.search);}}
  function comparisonTable(items) {
    const rows=[['行政层级',p=>esc(policyLevel(p))],['图示定位',p=>esc(p.pyramidNote || (p.pyramidTier?`本级示意第 ${p.pyramidTier} 层`:'另列政策'))],['正式名称',p=>esc(p.name)],['常见称呼',p=>esc(asArray(p.aliases).join(' / '))],['项目属性',p=>`${esc(p.category)}<br>${esc(p.tier)}`],['主管单位',p=>esc(p.authority)],['依托单位',p=>esc(p.host)],['海外申请与经历要求',p=>p.applicationOrigin?`<strong>${esc(p.applicationOrigin.label)}</strong><p>${esc(p.applicationOrigin.detail)}</p>`:'本版未标注海外限定条件，请查看该项目完整申请资格。'],['政策状态 / 年度',p=>`${esc(p.status)}<br>${esc(shortYear(p))}`],['认可度与适用场景',p=>esc(p.recognition)],['科研经费',p=>esc(p.funding?.research||'未公开统一额度')],['个人待遇',p=>esc(p.funding?.personal||'未公开统一额度')],['地方 / 单位配套',p=>esc(p.funding?.local||'另行确定')],['资金备注',p=>esc(p.funding?.note||'以原通知为准')],['申请条件',p=>list(p.eligibility)],['材料准备提示',p=>`<p>${esc(p.documentsNote)}</p>${list(p.applicationDocuments)}`],['申报程序',p=>list(p.procedure,true)],['限制与兼容性',p=>list(p.restrictions)],['待遇与保障',p=>list(p.benefits)],['申报时间',p=>esc(p.timing)],['待核信息',p=>esc(p.uncertainty)],['政策来源',p=>asArray(p.sources).map(s=>{const u=safeUrl(s.url);return u?`<p><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>${s.year?` (${esc(s.year)})`:''}</p>`:`<p>${esc(s.title)}</p>`;}).join('')]];
    return `<table class="comparison-table"><thead><tr><th>比较维度</th>${items.map(p=>`<th>${esc(mainAlias(p))}<span class="comparison-subtitle">${esc(p.category)}</span></th>`).join('')}</tr></thead><tbody>${rows.map(([title,fn])=>`<tr><th scope="row">${title}</th>${items.map(p=>`<td>${fn(p)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function openComparison() {const items=[...state.compare].map(id=>state.data.find(p=>p.id===id)).filter(Boolean);if(items.length<2)return;$('#compareContent').innerHTML=`<div class="compare-table-wrap">${comparisonTable(items)}</div>`;$('#compareDialog').showModal();}
  function printHtml(p) {const f=p.funding||{};return `<article><h1>${esc(p.name)}</h1><p class="print-meta">${esc(policyLevel(p))} · ${esc(asArray(p.aliases).join(' / '))} · ${esc(p.status)} · 政策依据 ${esc(shortYear(p))}<br>资料核验：${esc(state.updated)} · 中国学术人才计划指南</p><p>${esc(p.summary)}</p><h3>主管与依托单位</h3><p>${esc(p.authority)}；${esc(p.host)}</p>${p.applicationOrigin?`<h3>海外申请与经历要求</h3><p>${esc(p.applicationOrigin.label)}：${esc(p.applicationOrigin.detail)}</p>`:''}<h3>认可度与定位</h3><p>${esc(p.recognition)}</p><h3>资助口径</h3><div class="print-budget"><p>科研经费：${esc(f.research)}</p><p>个人待遇：${esc(f.personal)}</p><p>地方与单位：${esc(f.local)}</p><p>${esc(f.note)}</p></div><h3>申请条件 · 逐项核对</h3>${eligibilityHtml(p)}<h3>材料准备提示</h3><p>${esc(p.documentsNote)}</p>${list(p.applicationDocuments)}<h3>申报程序</h3>${list(p.procedure,true)}<h3>限制与兼容性</h3>${list(p.restrictions)}<h3>待遇与保障</h3>${list(p.benefits)}<h3>申报时间</h3><p>${esc(p.timing)}</p><h3>待核信息</h3><p>${esc(p.uncertainty)}</p><h3>来源</h3>${asArray(p.sources).map(s=>`<p>${esc(s.title)}（${esc(s.year)}）<br><a href="${esc(safeUrl(s.url))}">${esc(s.url)}</a></p>`).join('')}</article>`;}
  function printSelected(compare=false) {
    if(compare){const items=[...state.compare].map(id=>state.data.find(p=>p.id===id)).filter(Boolean);$('#printArea').innerHTML=`<h1>学术人才项目对比</h1><p class="print-meta">资料核验 ${esc(state.updated)} · 不代表官方等级排名</p>${comparisonTable(items)}`;}
    else{const p=state.data.find(p=>p.id===state.detailId);if(!p)return;$('#printArea').innerHTML=printHtml(p);}
    window.print();
  }
  document.addEventListener('click',async e=>{
    const familyMap=e.target.closest('[data-family-map]');if(familyMap){openFamilyMap(familyMap.dataset.familyMap);return;}
    const familyTarget=e.target.closest('[data-family-target]');if(familyTarget){
      const familyId=familyTarget.dataset.familyTarget,tier=familyTarget.dataset.familyTier;
      const groups=$$('[data-pyramid-family]').filter(g=>g.dataset.pyramidFamily===familyId);
      const target=groups.find(g=>g.dataset.pyramidTier===tier);
      if(target){groups.forEach(g=>g.classList.add('family-linked'));target.scrollIntoView({behavior:'smooth',block:'center'});setTimeout(()=>groups.forEach(g=>g.classList.remove('family-linked')),2400);}
      return;
    }
    const level=e.target.closest('[data-level]');if(level){state.level=level.dataset.level;state.pyramidTier=null;state.category='all';state.scope='all';state.favoriteOnly=false;render();return;}
    const detail=e.target.closest('[data-detail]');if(detail){openDetail(detail.dataset.detail);return;}
    const favorite=e.target.closest('[data-favorite]');if(favorite){toggleFavorite(favorite.dataset.favorite);return;}
    const remove=e.target.closest('[data-remove-compare]');if(remove){toggleCompare(remove.dataset.removeCompare,false);return;}
    const compare=e.target.closest('[data-toggle-compare]');if(compare){toggleCompare(compare.dataset.toggleCompare);return;}
    const close=e.target.closest('.close-dialog');if(close){closeDialog(close.closest('dialog'));return;}
    const copy=e.target.closest('[data-copy-link]');if(copy){const url=new URL(location.href);url.hash=`program=${encodeURIComponent(copy.dataset.copyLink)}`;try{await navigator.clipboard.writeText(url.href);toast('项目链接已复制。');}catch{toast('可复制地址栏中的当前项目链接。');}}
  });
  $('#clearCompare').addEventListener('click',()=>{state.compare.clear();render();});$('#openCompare').addEventListener('click',openComparison);
  $('#printDetail').addEventListener('click',()=>printSelected());$('#printCompare').addEventListener('click',()=>printSelected(true));
  $$('dialog').forEach(d=>{d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog(d);}});d.addEventListener('cancel',()=>{if(d.id==='detailDialog'){state.detailId=null;if(location.hash.startsWith('#program='))history.replaceState(null,'',location.pathname+location.search);}});});
  function followHash() {if(location.hash.startsWith('#program=')){try {openDetail(decodeURIComponent(location.hash.slice(9)),false);}catch{}}}
  window.addEventListener('hashchange',followHash);
  Promise.resolve(window.TALENT_GUIDE_DATA).then(data=>{state.data=asArray(data.programs);state.pyramids=data.pyramids||{};state.legacyNames=asArray(data.legacyNames);state.families=asArray(data.families);state.notes=asArray(data.notes);state.updated=data.updated||state.updated;updateStats();render();followHash();}).catch(()=>{$('#pyramidContent').innerHTML='<div class="empty-state" style="grid-column:1/-1"><h3>资料尚未载入</h3><p>请稍后刷新页面，或检查网络连接。</p><button class="primary-button" onclick="location.reload()">重新读取</button></div>';});
})();
