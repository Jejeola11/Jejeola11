(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const access=$('courseAccess'),lesson=$('courseLesson'),player=$('modulePlayer'),drawer=$('moduleDrawer'),backdrop=$('drawerBackdrop');
  const summaries=[
    'Choose an audience and personality, then create two consistent AI influencer variations.',
    'Spot a strong video idea, remix it with your own character in Fuse Scene Remix, and produce your first remix video.'
  ];
  const moduleHeadings=[
    'Module 1 · FOUNDATION & CHARACTER',
    'Module 2 · SPOT IT. REMIX IT.'
  ];
  const tasks=[
    'Create two AI influencer variations and submit both.',
    'Create your first AI remix video and submit it.'
  ];
  let modules=[],current=0;
  function closeDrawer(){drawer.classList.remove('open');drawer.setAttribute('aria-hidden','true');backdrop.hidden=true;$('openModules').setAttribute('aria-expanded','false');}
  function openDrawer(){drawer.classList.add('open');drawer.setAttribute('aria-hidden','false');backdrop.hidden=false;$('openModules').setAttribute('aria-expanded','true');$('closeModules').focus();}
  $('openModules').onclick=openDrawer;$('closeModules').onclick=closeDrawer;backdrop.onclick=closeDrawer;
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeDrawer()});
  function media(url){
    if(!url)return null;
    const parsed=new URL(url),host=parsed.hostname.toLowerCase();
    if(['youtube.com','www.youtube.com','youtu.be','www.youtu.be','youtube-nocookie.com','www.youtube-nocookie.com'].includes(host)){
      const id=host.includes('youtu.be')?parsed.pathname.slice(1):parsed.searchParams.get('v')||parsed.pathname.match(/\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
      if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))return null;
      const frame=document.createElement('iframe');frame.src='https://www.youtube-nocookie.com/embed/'+id+'?rel=0&playsinline=1';frame.title='Module video';frame.allow='accelerometer;autoplay;encrypted-media;picture-in-picture;fullscreen';frame.allowFullscreen=true;return frame;
    }
    if(host==='drive.google.com'){
      const id=parsed.pathname.match(/\/file\/d\/([^/]+)/)?.[1];if(!id)return null;
      const frame=document.createElement('iframe');frame.src='https://drive.google.com/file/d/'+encodeURIComponent(id)+'/preview';frame.title='Module video';frame.allowFullscreen=true;return frame;
    }
    if(host==='res.cloudinary.com'){
      const video=document.createElement('video');video.src=url;video.controls=true;video.playsInline=true;video.preload='metadata';return video;
    }
    return null;
  }
  function select(index){
    lesson.hidden=false;$("courseWorkbook").hidden=true;
    $("openWorkbook").classList.remove("active");$("openWorkbook").removeAttribute("aria-current");
    current=index;const module=modules[index];
    $('moduleHeading').textContent=moduleHeadings[index]||module.title;
    $('moduleSummary').textContent=summaries[index]||'';
    $('moduleAction').textContent=tasks[index]||'Complete the exercise from this lesson and share it in the course group.';
    player.replaceChildren();
    let video=null;try{video=media(module.url)}catch{}
    if(video)player.append(video);else{const placeholder=document.createElement('span');placeholder.textContent='Video coming soon';player.append(placeholder)}
    $('nextModule').hidden=index===modules.length-1;
    $('nextModule').disabled=index===modules.length-1;
    $('drawerProgress').style.width=((index+1)/modules.length*100)+'%';
    [...$('moduleList').children].forEach((button,i)=>{button.classList.toggle('active',i===index);button.setAttribute('aria-current',i===index?'step':'false')});
    history.replaceState(null,'',location.pathname+'?module='+module.number);
    closeDrawer();window.scrollTo({top:0,behavior:'smooth'});
  }
  $('nextModule').onclick=()=>{if(current<modules.length-1)select(current+1)};
  function showWorkbook(){
    lesson.hidden=true;
    player.replaceChildren();
    $("courseWorkbook").hidden=false;
    for(const button of $("moduleList").children){button.classList.remove("active");button.removeAttribute("aria-current");}
    const button=$("openWorkbook");
    button.classList.add("active");button.setAttribute("aria-current","page");
    history.replaceState(null,"",location.pathname+"?bonus=workbook");
    closeDrawer();$("workbookTitle").focus({preventScroll:true});window.scrollTo({top:0,behavior:"smooth"});
  }
  $("openWorkbook").onclick=showWorkbook;
  function mountWorkbook(userId){
    const pages=[
      {title:'Your concept and method',fields:[
        ['audience','Who will watch, and what do they want to see?','Modest-fashion shoppers who want to see how a dress moves'],
        ['character','What character will you make?','Name, face reference, and signature detail'],
        ['voice','How will your character sound?','Calm, clear, editorial'],
        ['track','Which production track will you start with?','Choose one of the 10 tracks, such as short film, product ad or fashion reel.'],
        ['series','What series will you repeat?','One Outfit, Three Angles: full look, walk, fabric detail'],
        ['test','What will you test and measure?','Try three opening shots and compare watch time, saves and comments'],
        ['brand','What type of brand could hire you, and for what?','A modest-fashion boutique could hire me for a 15-second dress reel']
      ]},
      {title:'Your tools and budget',fields:[
        ['tools','What tools will you use, and which accounts do you need to open?','Fuse Atelier, your editor, TikTok. Mark each as ready or to open.'],
        ['shots','What shots will you plan before you generate?','Full outfit, walking shot, fabric detail'],
        ['credits','What’s your credit cap for the first session?','Example: 10 credits. Check the cost before each generation.'],
        ['cash','What’s your extra cash spending cap?','Example: ₦0'],
        ['retries','What’s your retry limit?','Example: one retry for the test shot'],
        ['fallback','What will you do when you reach the cap?','Test the sequence in my editor with the stills I already have']
      ]},
      {title:'Your 30-day calendar',fields:[
        ['week1','Week 1 · Character brief and reference sheet','Choose dates for writing the brief, generating references and choosing the final sheet.'],
        ['week2','Week 2 · Shot list and first rough cut','Choose dates for shot planning, generation and editing.'],
        ['week3','Week 3 · Finished project and three launch posts','Choose post dates and an analytics review date. Decide what to test next.'],
        ['week4','Week 4 · Portfolio sample, offer and five pitches','Choose dates to finish your reel, shortlist five brands and pitch them.'],
        ['buffer','Days 29–30 · Catch up and review','Reserve two dates to finish anything that slipped and note what you learned.']
      ]},
      {title:'Your first session',fields:[
        ['accounts','Which tool accounts are open and ready?','Check Fuse Atelier, your editor if needed, and TikTok.'],
        ['reference','Where did you save your visual reference, and why did you choose it?','Name the file or folder and what it helps you plan.'],
        ['session','When will you sit down for your first session?','Include the date, time and duration.'],
        ['task','What will you finish in that session?','Example: write my character brief and choose my reference.']
      ]}
    ];
    const key='fuse.influencer.workbook.v1:'+userId;
    const fields=$('workbookFields'), status=$('workbookStatus');
    const previous=$('workbookPrevious'),next=$('workbookNext'),heading=$('workbookStep');
    let saved={}, page=0, storageAvailable=true;
    try{saved=JSON.parse(localStorage.getItem(key))||{};}catch{storageAvailable=false;}
    function render(moveFocus){
      const step=pages[page];
      heading.textContent='Page '+(page+1)+' of '+pages.length+' · '+step.title;
      fields.replaceChildren();
      for(const [name,title,hint] of step.fields){
        const label=document.createElement('label');
        label.textContent=title;
        const input=document.createElement('textarea');
        input.rows=2;
        input.maxLength=2000;
        input.placeholder=hint;
        input.value=saved[name]||'';
        input.addEventListener('input',()=>{
          saved[name]=input.value;
          try{
            localStorage.setItem(key,JSON.stringify(saved));
            storageAvailable=true;
            status.textContent='Saved on this device.';
          }catch{
            storageAvailable=false;
            status.textContent='Saving is unavailable. Copy your answers before closing this page.';
          }
        });
        label.append(input);
        fields.append(label);
      }
      previous.hidden=page===0;
      next.hidden=page===pages.length-1;
      $('workbookReady').hidden=page!==pages.length-1;
      if(moveFocus)heading.focus();
    }
    previous.onclick=()=>{page--;render(true);};
    next.onclick=()=>{page++;render(true);};
    status.textContent=storageAvailable?'Answers are saved in this browser on this device.':'Saving is unavailable. Copy your answers before closing this page.';
    render(false);

  }
  (async()=>{
    try{
      const client=await Fuse.client();const {data}=await client.auth.getSession();const token=data?.session?.access_token;
      if(!token){access.innerHTML='<p>Sign in to check access to this course.</p><a href="/signup/">Sign in</a>';return;}
      const response=await fetch('/api/influencer-course',{headers:{authorization:'Bearer '+token},cache:'no-store'});
      const course=await response.json();if(!response.ok){access.textContent=course.error||'Could not open this course.';return;}
      modules=(course.modules||[]).filter(module=>module.number===1||module.number===2);
      if(!modules.length){access.textContent='No course modules are currently available.';return;}
      modules.forEach((module,index)=>{const button=document.createElement('button');button.type='button';const dot=document.createElement('i');dot.setAttribute('aria-hidden','true');const title=document.createElement('span');title.textContent='Module '+module.number+' · '+module.title;button.append(dot,title);button.onclick=()=>select(index);$('moduleList').append(button)});
      mountWorkbook(data.session.user.id);
      access.hidden=true;$('courseBonuses').hidden=false;
      const params=new URLSearchParams(location.search);
      if(params.get('bonus')==='workbook'){showWorkbook();return;}
      const requested=Number(params.get('module'));
      select(Number.isInteger(requested)&&requested>=1&&requested<=modules.length?requested-1:0);
    }catch{access.textContent='Could not check course access. Please try again.';}
  })();
})();
