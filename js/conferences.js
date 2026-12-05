(() => {
  'use strict';
  const root = document.querySelector('#conferences');
  if (!root) return;
  const body = root.querySelector('tbody');
  const search = root.querySelector('input');
  const upcomingOnly = root.querySelector('#conference-upcoming');
  const stamp = root.querySelector('.conference-updated');
  const count = root.querySelector('.conference-count');
  const empty = root.querySelector('.conference-empty');
  const fmt = new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
  let data = window.CONFERENCE_DATA || {conferences:[]};
  let dayKey = '';
  let editionKey = '';
  let calendarRows = [];
  function beijing(instant) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(instant)).map(x => [x.type,x.value]));
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
  }
  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function eventGroups(events) {
    const groups=new Map();
    events.forEach(e=>{
      const split=e.label.lastIndexOf(' · ');
      const group=split<0?'':e.label.slice(split+3);
      if(!groups.has(group)) groups.set(group,[]);
      groups.get(group).push(e);
    });
    return groups;
  }
  function finalDecisionsPassed(row, now) {
    const groups=eventGroups(row.events||[]);
    if(!groups.size || groups.size<(row.expected_rounds||(row.name==='KDD'?2:1))) return false;
    for(const events of groups.values()) {
      const finals=events.filter(e=>/notification|final decisions?/i.test(e.label)&&!/early|first.stage|phase.?1|round.?1|reviews?/i.test(e.label));
      if(!finals.length) return false;
      for(const e of finals) {
        if(e.tentative) return false;
        if(e.instant) {if(now<=Date.parse(e.instant))return false;}
        else if(e.date) {if(beijing(now).slice(0,10)<=e.date)return false;}
        else return false;
      }
    }
    return true;
  }
  function currentEdition(row, now) {
    let c = {...row};
    const ended = finalDecisionsPassed(c,now) || (c.end_date ? now >= Date.parse(c.end_date+'T23:59:59-12:00')+1000 : new Date(now).getUTCFullYear()>c.year);
    if (ended) {
      c.year += c.step || 1;
      while(c.year < new Date(now).getUTCFullYear()) c.year += c.step || 1;
      c.url = c.url_template.replace('{year}',c.year).replace('{short}',String(c.year).slice(-2));
      c.events=[]; c.status='next_edition'; c.end_date=''; delete c.last_success; delete c.location;
    }
    return c;
  }
  function pendingOrFuture(event, now) {
    if (event.instant) return Date.parse(event.instant)>now;
    // Without a cutoff/time zone, do not pretend a calendar date is a precise instant.
    return !event.date || event.date>=beijing(now).slice(0,10);
  }
  function shortLabel(label) {
    if(/major revision/i.test(label)) return 'Revision decision';
    if(/early|first.stage|phase.?1/i.test(label)) return 'Early decision';
    if(/notification|final decisions?/i.test(label)) return 'Final decision';
    if(/abstract|paper registration/i.test(label)) return 'Abstract';
    if(/opens/i.test(label)) return 'Submission opens';
    if(/camera|final paper/i.test(label)) return 'Camera-ready';
    if(/commitment/i.test(label)) return 'Commitment';
    if(/reviews released/i.test(label)) return 'Reviews';
    if(/paper.*(?:submission|deadline|due)|submission deadline/i.test(label)) return 'Full paper';
    return label;
  }
  function fullPaperSortKey(events, now) {
    const candidates=events.filter(e=>shortLabel(e.label.split(' · ')[0])==='Full paper')
      .filter(e=>e.instant ? Number.isFinite(Date.parse(e.instant)) : /^\d{4}-\d{2}-\d{2}$/.test(e.date||''))
      .map(e=>({bucket:pendingOrFuture(e,now)?0:1, date:e.instant?beijing(e.instant):e.date}));
    candidates.sort(compareDeadlineKeys);
    return candidates[0]||{bucket:2,date:''};
  }
  function compareDeadlineKeys(a,b) {
    if(a.bucket!==b.bucket)return a.bucket-b.bucket;
    const order=a.date.localeCompare(b.date);
    return a.bucket===1?-order:order;
  }
  function sortRows(now) {
    const sorted=calendarRows.map(row=>({...row,key:fullPaperSortKey(row.events,now)}))
      .sort((a,b)=>compareDeadlineKeys(a.key,b.key)||a.position-b.position);
    if(sorted.some((row,index)=>body.children[index]!==row.tr))body.append(...sorted.map(row=>row.tr));
  }
  function render() {
    const now=Date.now(); body.replaceChildren(); calendarRows=[];
    const term=search.value.trim().toLowerCase();
    const conferences=data.conferences.filter(c=>c.name!=='IROS').map(c=>currentEdition(c,now));
    let visible=0;
    conferences.forEach(c=>{
      if (!/^https:\/\//.test(c.url)) return;
      if (!`${c.name} ${c.year}`.toLowerCase().includes(term) && !(c.name==='NeurIPS' && term==='nips')) return;
      const groups=eventGroups(c.events||[]);
      if(!groups.size) groups.set('',[]);
      if(c.name==='KDD' && groups.has('First Cycle') && !groups.has('Second Cycle')) groups.set('Second Cycle',[]);
      let shown=false;
      groups.forEach((allEvents,group)=>{
        const events=allEvents.filter(e=>!upcomingOnly.checked||pendingOrFuture(e,now));
        if(upcomingOnly.checked&&allEvents.length&&!events.length)return;
        shown=true;
        const tr=element('tr','conference-row');tr.dataset.conference=c.name;tr.dataset.round=group;
        const name=element('th','conference-name');name.scope='row';
        const link=element('a','conference-link',`${c.name} ${c.year}`);
        link.href=c.url;link.target='_blank';link.rel='noopener noreferrer';
        link.setAttribute('aria-label',`${c.name} ${c.year} official dates (opens in a new tab)`);
        link.append(element('span','conference-arrow','↗'));name.append(link);
        if(group)name.append(element('span','conference-round-title',group));
        const stale=c.status==='cached'||(c.last_success&&now-Date.parse(c.last_success)>48*3600000);
        if(stale)name.append(element('span','conference-cached',`Verified ${beijing(c.last_success||data.updated_at).slice(0,10)}`));
        const location=element('td','conference-location');
        if(c.location?.year===c.year&&c.location.city) {
          const city=element('a','conference-city',c.location.city);
          city.href=/^https:\/\//.test(c.location.source)?c.location.source:c.url;
          city.target='_blank';city.rel='noopener noreferrer';city.title='Official location announcement';
          location.append(city);
          if(c.location.venue)location.append(element('span','conference-venue',c.location.venue));
        } else location.append(element('span','conference-date-note','Location to be announced'));
        const td=element('td','conference-events');
        const milestones=element('div','conference-milestones');
        if(!events.length) {
          const pending=c.status==='next_edition'?'Next edition · dates to be announced':c.status==='source_unavailable'?'Schedule unavailable · check official link':'Dates to be announced';
          td.append(element('p','conference-pending',pending));
        }
        events.forEach(e=>{
          const item=element('div','conference-event');
          const full=e.label.split(' · ')[0];
          const label=element('span','conference-label',shortLabel(full)+(e.tentative?' (tentative)':''));
          label.title=full;
          const date=element('div','conference-date');
          if(e.instant) {
            const time=element('time','',beijing(e.instant));time.dateTime=e.instant;time.title=`Official: ${e.original}`;date.append(time);
            const timer=element('span','conference-timer');timer.dataset.deadline=e.instant;date.append(timer);
          } else if(e.date) {
            const time=element('span','',e.date);time.title=`Official date: ${e.original}`;date.append(time);
            date.append(element('span','conference-date-note','Time / zone TBA'));
          } else {
            date.append(element('span','conference-tba','TBA'));
            if(e.original&&!/^(TBA|TBD)$/i.test(e.original))date.title=e.original;
          }
          item.append(label,date);milestones.append(item);
        });
        if(events.length)td.append(milestones);
        tr.append(name,location,td);body.append(tr);
        calendarRows.push({tr,events:allEvents,position:calendarRows.length});
      });
      if(shown)visible++;
    });
    count.textContent=`${visible} / ${conferences.length} conferences`;
    empty.hidden=visible>0;
    stamp.textContent=data.updated_at?`Schedule checked ${beijing(data.updated_at)} Beijing time`:'';
    if(data.updated_at&&now-Date.parse(data.updated_at)>48*3600000)stamp.textContent+=' · saved schedule; check official links for changes';
    tick();
  }
  function tick() {
    const now=Date.now();
    sortRows(now);
    root.querySelectorAll('[data-deadline]').forEach(timer=>{
      const seconds=Math.max(0,Math.floor((Date.parse(timer.dataset.deadline)-now)/1000));
      const done=Date.parse(timer.dataset.deadline)<=now;
      timer.classList.toggle('is-past',done);
      timer.classList.toggle('is-soon',!done&&seconds<7*86400);
      const days=Math.floor(seconds/86400),hours=Math.floor(seconds%86400/3600),mins=Math.floor(seconds%3600/60),secs=seconds%60;
      if(done && upcomingOnly.checked) setTimeout(render,0);
      timer.textContent=done?'Closed':`${days}d ${String(hours).padStart(2,'0')}:${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
    });
  }
  async function refresh() {
    if(location.protocol==='file:') return;
    // Raw repository data updates independently of the static Pages build.
    const sources=['conferences.json',root.dataset.feed].filter(Boolean);
    const responses=await Promise.allSettled(sources.map(async url=>{
      const response=await fetch(`${url}?t=${Math.floor(Date.now()/600000)}`,{cache:'no-store',signal:AbortSignal.timeout(12000)});
      if(!response.ok) throw new Error('Unavailable');
      const fresh=await response.json();
      if(!Array.isArray(fresh.conferences)||fresh.conferences.length!==data.conferences.length||!Number.isFinite(Date.parse(fresh.updated_at)))throw new Error('Invalid calendar');
      return fresh;
    }));
    for(const result of responses) if(result.status==='fulfilled'&&Date.parse(result.value.updated_at)>Date.parse(data.updated_at||0))data=result.value;
    render();
  }
  search.addEventListener('input',render); upcomingOnly.addEventListener('change',render);
  render(); refresh();
  setInterval(()=>{const now=Date.now();const d=beijing(now).slice(0,10);const editions=data.conferences.map(c=>currentEdition(c,now).year).join(',');if(d!==dayKey||editions!==editionKey){dayKey=d;editionKey=editions;render();}else tick();},1000);
  setInterval(refresh,10*60*1000);
})();
