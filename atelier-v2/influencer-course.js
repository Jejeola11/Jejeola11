(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const access=$('courseAccess'),lesson=$('courseLesson'),player=$('modulePlayer'),drawer=$('moduleDrawer'),backdrop=$('drawerBackdrop');
  const lessonDetails={
    'influencer-character-foundation':{
      summary:'Build your AI influencer’s character foundation and define the visual details that make them recognizable.',
      task:'Research video styles and choose the kind of video you want to create. Build your character sheet and save video examples you’d like to remix or recreate. Share your video idea, character sheet, and sample links in the course WhatsApp group.'
    },
    'influencer-m1':{
      summary:'Choose an audience and personality, then create two consistent AI influencer variations.',
      task:'Create two AI influencer variations and submit both.'
    },
    'influencer-consistent-virtual-shoots':{
      summary:'Use your character sheet to create a virtual shoot that keeps your influencer recognizable across different shots.',
      task:'Create three shots from one virtual shoot. Vary the pose or framing while keeping the character and outfit consistent. Share the three shots in the course WhatsApp group.'
    },
    'influencer-m2':{
      summary:'Spot a strong video idea, remix it with your own character in Fuse Scene Remix, and produce your first remix video.',
      task:'Create your first AI remix video and submit it.'
    }
  };
  let modules=[],current=0,locked=true;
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
  const moduleLabel=module=>'Module '+module.number+' · '+module.title;
  function select(index){
    lesson.hidden=false;$("courseWorkbook").hidden=true;
    $("openWorkbook").classList.remove("active");$("openWorkbook").removeAttribute("aria-current");
    current=index;const module=modules[index];
    const details=lessonDetails[module.key];
    $('moduleHeading').textContent=moduleLabel(module);
    $('moduleSummary').textContent=details?.summary||'';
    $('moduleAction').textContent=details?.task||'Complete the exercise from this lesson and share it in the course group.';
    player.replaceChildren();
    let video=null;if(!locked)try{video=media(module.url)}catch{}
    if(video)player.append(video);else{const placeholder=document.createElement('span');placeholder.textContent=locked?'🔒 Unlock to watch':'Video coming soon';player.append(placeholder)}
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
      {title:"Start here",fields:[
        ["track","What do you want to make first?","A 20-second reel showing how a modest dress moves."],
        ["character","Who or what needs to look the same in every shot?","My character’s face, scarf wrap, and the dress details."],
        ["firstSession","When will you start, and what will you finish in that session?","Saturday at 4 p.m. I’ll finish my character sheet and choose three shots."]
      ]},
      {title:"Tools and budget",fields:[
        ["tools","Which tools and accounts do you need?","Fuse Atelier and my phone editor."],
        ["shots","What are your first three shots?","Full outfit, walking shot, and sleeve detail."],
        ["credits","What’s your credit limit?","Example: 10 credits. Check the cost before each generation."],
        ["cash","What’s your extra spending limit, if any?","Example: ₦0."],
        ["fallback","If a shot fails, what will you simplify before generating it again?","Shorten the movement or test the edit with still images first."]
      ]},
      {title:"Your 30-day calendar",fields:[
        ["week1","Week 1 · What will you finish for your character?","Finish the character brief and approve one reference sheet."],
        ["week2","Week 2 · What will you finish for your rough cut?","Plan the shots and assemble one rough edit."],
        ["week3","Week 3 · What will you finish for your launch?","Finish the video and prepare three posts."],
        ["week4","Week 4 · What will you finish for your portfolio and outreach?","Create one portfolio entry and prepare five tailored pitches."]
      ]},
      {title:"Publish and pitch",fields:[
        ["audience","Who is your first post for?","Modest-fashion shoppers who want styling ideas."],
        ["series","What format would you turn into a series?","One outfit, three angles."],
        ["publish","When will you publish and review your results?","Post Tuesday. Review on Sunday."],
        ["test","What will you compare before planning your next post?","Compare watch time and saves for two different opening shots."],
        ["brand","Which brand could use this work, and what would you offer?","A modest-fashion boutique could use a 15-second dress reel."],
        ["pitch","When will you send your first pitch?","Friday afternoon, after I add the sample to my portfolio."]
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
        const question=document.createElement("span");
        question.className="workbook-question";
        question.textContent=title;
        label.append(question);
        const input=document.createElement('textarea');
        input.rows=2;
        input.maxLength=2000;
        input.placeholder=hint;
        input.value=saved[name]??(name==='firstSession'?[saved.session,saved.task].filter(Boolean).join('\n'):'');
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

      const response=await fetch('/api/influencer-course',{headers:token?{authorization:'Bearer '+token}:{},cache:'no-store'});
      const course=await response.json();if(!response.ok){access.textContent=course.error||'Could not open this course.';return;}
      locked=!!course.locked;modules=course.modules||[];
      if(!modules.length){access.textContent='No course modules are currently available.';return;}
      $('moduleCount').textContent=modules.length+(modules.length===1?' module':' modules')+' · Learn at your pace';
      modules.forEach((module,index)=>{const button=document.createElement('button');button.type='button';const dot=document.createElement('i');dot.setAttribute('aria-hidden','true');const title=document.createElement('span');title.textContent=moduleLabel(module);button.append(dot,title);button.onclick=()=>select(index);$('moduleList').append(button)});
      if(!locked)mountWorkbook(data.session.user.id);
      if(!locked&&course.community){
        $('proCommunity').hidden=false;
        const link=$('proCommunityLink');
        if(course.community.invite){link.href=course.community.invite;$('proCommunityMessage').textContent='Your Pro membership includes access to the private community.';}
        else{link.href='https://wa.me/2349044558101?text=Hi%20Director%20Ria%2C%20I%20have%20purchased%20Influencer%20Pro.%20Please%20help%20me%20join%20the%20private%20community.';link.textContent='Request your private invite';$('proCommunityMessage').textContent='Your Pro access is confirmed. Request your private community invite from Director Ria.';}
      }
      access.hidden=true;$('courseBonuses').hidden=locked;
      const params=new URLSearchParams(location.search);
      if(!locked&&params.get('bonus')==='workbook'){showWorkbook();return;}
      const requested=modules.findIndex(module=>module.number===Number(params.get('module')));
      select(Math.max(0,requested));
    }catch{access.textContent='Could not check course access. Please try again.';}
  })();
})();
