// Shared interface behavior; the audio engine and patch state are unchanged.
export function setupInterface(){
  for(const input of document.querySelectorAll('input[type="file"]')){
    const label=input.closest('label')||document.querySelector(`label[for="${input.id}"]`);
    if(!label)continue;
    const button=document.createElement('button');
    button.type='button';button.className=label.className;button.textContent=label.textContent.trim();button.dataset.fileFor=input.id;
    button.onclick=()=>input.click();input.hidden=true;
    label.replaceWith(button);button.after(input);
  }
  const nav=document.querySelector('.rack-nav');if(!nav)return;
  const links=[...nav.querySelectorAll('a[href^="#"]')].map(link=>({link,section:document.querySelector(link.hash)})).filter(item=>item.section);
  setupMap(links);
  setupGuide();
  const monitor=document.querySelector('.monitor-bar');
  new ResizeObserver(()=>{
    document.documentElement.style.setProperty('--monitor-height',monitor.offsetHeight+'px');
  }).observe(monitor);
  const rail=nav.querySelector('.rack-links');
  const edges=()=>{
    rail.classList.toggle('more-left',rail.scrollLeft>1);
    rail.classList.toggle('more-right',rail.scrollLeft+rail.clientWidth<rail.scrollWidth-1);
  };
  rail.addEventListener('scroll',edges,{passive:true});
  new ResizeObserver(edges).observe(rail);
  let current=null,scheduled=false;
  const mark=item=>{
    if(current===item)return;
    current?.link.removeAttribute('aria-current');
    current=item;
    if(!item)return;
    const {link}=item;
    link.setAttribute('aria-current','location');
    const rect=link.getBoundingClientRect(), view=rail.getBoundingClientRect();
    if(rect.left<view.left+14||rect.right>view.right-14)rail.scrollLeft+=rect.left-view.left-(view.width-rect.width)/2;
  };
  const update=()=>{
    scheduled=false;
    document.body.classList.toggle('below-desk',document.querySelector('#desk').getBoundingClientRect().bottom<80);
    const boundary=nav.getBoundingClientRect().bottom+36;
    // A final short section cannot always scroll up to the navigation bar.
    const currentTop=current?.section.getBoundingClientRect().top;
    if(scrollY+innerHeight>=document.documentElement.scrollHeight-4&&currentTop>boundary&&currentTop<innerHeight-80)return;
    const visible=links.map(item=>({...item,rect:item.section.getBoundingClientRect()})).filter(item=>item.rect.top<=boundary&&item.rect.bottom>boundary);
    if(!visible.length){mark(null);return;}
    const top=Math.max(...visible.map(item=>item.rect.top)),row=visible.filter(item=>Math.abs(item.rect.top-top)<4);
    const selected=row.find(item=>item.link===current?.link)||row[0];mark(links.find(item=>item.link===selected.link));
  };
  const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(update);}};
  for(const item of links)item.link.addEventListener('click',()=>mark(item));
  // Mixer shortcuts and direct links can target either cabinet in a paired row.
  const markHash=()=>mark(links.find(({link})=>link.hash===location.hash));
  window.addEventListener('hashchange',markHash);
  if(location.hash)markHash();
  new ResizeObserver(()=>{document.documentElement.style.setProperty('--rack-nav-height',nav.offsetHeight+'px');schedule();}).observe(nav);
  window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule,{passive:true});schedule();
}

// Keep one authoritative set of destinations. The map also works while a cable is loose.
function setupMap(links) {
  const open = document.querySelector('#studio-map-open');
  const map = document.createElement('dialog');
  map.id = 'studio-map';
  map.setAttribute('aria-labelledby','map-title');
  map.innerHTML = `<header><h2 id="map-title">Jump to section</h2><button>Close</button></header>
    <div class="map-groups"></div>`;
  document.body.append(map);
  const groups = {
    'Play & patch':['desk','cab-bridge','cab-tools','routing'],
    'Instruments':['cab-moog','cab-buchla','cab-arp','cab-ems','cab-euro','cab-fx'],
    'Session':['studio-transport','instrument-parts','performance-memory','clip-editor','tape','hardware-panel']
  };
  for (const [name, ids] of Object.entries(groups)) {
    const group = document.createElement('div');
    const heading = document.createElement('h3');
    heading.textContent = name;
    group.append(heading);
    for (const id of ids) {
      const target = links.find(item=>item.section.id===id);
      if (!target) continue;
      const link = target.link.cloneNode(true);
      link.onclick = e=>{
        e.preventDefault();
        map.close();
        target.link.click();
        if (target.section.tabIndex<0) target.section.tabIndex=-1;
        target.section.focus({preventScroll:true});
      };
      group.append(link);
    }
    map.querySelector('.map-groups').append(group);
  }
  open.onclick = ()=>{
    for (const link of map.querySelectorAll('a')) {
      const active = links.some(item=>item.link.hash===link.hash && item.link.hasAttribute('aria-current'));
      if (active) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
    map.showModal();
    (map.querySelector('[aria-current]')||map.querySelector('a')).focus();
  };
  map.querySelector('button').onclick=()=>map.close();
}

function setupGuide() {
  const guide = document.querySelector('#guide');
  const title = guide.querySelector('h1');
  title.id='guide-title';
  guide.setAttribute('aria-labelledby',title.id);
  const header = document.createElement('header');
  const close = guide.querySelector('.close-dialog');
  header.append(close,guide.querySelector('.eyebrow'),title);
  const topics = document.createElement('select');
  topics.setAttribute('aria-label','Guide topic');
  const toc = document.createElement('nav');
  toc.setAttribute('aria-label','Guide topics');
  const article = document.createElement('article');
  const headings = [...guide.querySelectorAll('h2')];
  const show = i=>{
    topics.selectedIndex=i;
    [...toc.children].forEach((button,index)=>button.setAttribute('aria-pressed', index===i));
    for (const [index,part] of [...article.children].entries()) part.hidden=index!==i;
    article.scrollTop=0;
  };
  for (const [index,h2] of headings.entries()) {
    topics.add(new Option(h2.textContent,String(index)));
    const item = document.createElement('button');
    item.textContent=h2.textContent;
    item.onclick=()=>show(index);
    toc.append(item);
    const section = document.createElement('section');
    while (h2.nextSibling && h2.nextSibling!==headings[index+1]) section.append(h2.nextSibling);
    section.prepend(h2);
    article.append(section);
  }
  topics.onchange=()=>show(topics.selectedIndex);
  header.append(topics);
  guide.replaceChildren(header,toc,article);
  close.onclick=()=>guide.close();
  document.querySelector('#help').onclick=()=>{show(0);guide.showModal();};
  document.querySelector('#about').onclick=()=>{
    show(Math.max(0,headings.findIndex(h=>h.textContent==='What is modeled')));
    guide.showModal();
    toc.querySelector('[aria-pressed=true]').scrollIntoView({block:'nearest'});
  };
}
