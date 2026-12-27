(() => {
  "use strict";
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
  const countries = [
    "Afghanistan",
    "Albania",
    "Algeria",
    "Andorra",
    "Angola",
    "Anguilla",
    "Antarctica",
    "Antigua & Barbuda",
    "Argentina",
    "Armenia",
    "Aruba",
    "Australia",
    "Austria",
    "Azerbaijan",
    "Bahamas",
    "Bahrain",
    "Bangladesh",
    "Barbados",
    "Belarus",
    "Belgium",
    "Belize",
    "Benin",
    "Bermuda",
    "Bhutan",
    "Bolivia",
    "Bosnia & Herzegovina",
    "Botswana",
    "Brazil",
    "Britain (UK)",
    "Brunei",
    "Bulgaria",
    "Burkina Faso",
    "Burundi",
    "Cambodia",
    "Cameroon",
    "Canada",
    "Cape Verde",
    "Cayman Islands",
    "Central African Rep.",
    "Chad",
    "Chile",
    "China",
    "Colombia",
    "Comoros",
    "Congo (Dem. Rep.)",
    "Congo (Rep.)",
    "Cook Islands",
    "Costa Rica",
    "Croatia",
    "Cuba",
    "Cura\u00e7ao",
    "Cyprus",
    "Czech Republic",
    "C\u00f4te d\u2019Ivoire",
    "Denmark",
    "Djibouti",
    "Dominica",
    "Dominican Republic",
    "East Timor",
    "Ecuador",
    "Egypt",
    "El Salvador",
    "Equatorial Guinea",
    "Eritrea",
    "Estonia",
    "Eswatini (Swaziland)",
    "Ethiopia",
    "Falkland Islands",
    "Faroe Islands",
    "Fiji",
    "Finland",
    "France",
    "French Guiana",
    "French Polynesia",
    "Gabon",
    "Gambia",
    "Georgia",
    "Germany",
    "Ghana",
    "Gibraltar",
    "Greece",
    "Greenland",
    "Grenada",
    "Guadeloupe",
    "Guam",
    "Guatemala",
    "Guernsey",
    "Guinea",
    "Guinea-Bissau",
    "Guyana",
    "Haiti",
    "Honduras",
    "Hong Kong",
    "Hungary",
    "Iceland",
    "India",
    "Indonesia",
    "Iran",
    "Iraq",
    "Ireland",
    "Isle of Man",
    "Israel",
    "Italy",
    "Jamaica",
    "Japan",
    "Jersey",
    "Jordan",
    "Kazakhstan",
    "Kenya",
    "Kiribati",
    "Korea (North)",
    "Korea (South)",
    "Kuwait",
    "Kyrgyzstan",
    "Laos",
    "Latvia",
    "Lebanon",
    "Lesotho",
    "Liberia",
    "Libya",
    "Liechtenstein",
    "Lithuania",
    "Luxembourg",
    "Macau",
    "Madagascar",
    "Malawi",
    "Malaysia",
    "Maldives",
    "Mali",
    "Malta",
    "Marshall Islands",
    "Martinique",
    "Mauritania",
    "Mauritius",
    "Mayotte",
    "Mexico",
    "Micronesia",
    "Moldova",
    "Monaco",
    "Mongolia",
    "Montenegro",
    "Montserrat",
    "Morocco",
    "Mozambique",
    "Myanmar (Burma)",
    "Namibia",
    "Nauru",
    "Nepal",
    "Netherlands",
    "New Caledonia",
    "New Zealand",
    "Nicaragua",
    "Niger",
    "Nigeria",
    "Niue",
    "North Macedonia",
    "Northern Mariana Islands",
    "Norway",
    "Oman",
    "Pakistan",
    "Palau",
    "Palestine",
    "Panama",
    "Papua New Guinea",
    "Paraguay",
    "Peru",
    "Philippines",
    "Pitcairn",
    "Poland",
    "Portugal",
    "Puerto Rico",
    "Qatar",
    "Romania",
    "Russia",
    "Rwanda",
    "R\u00e9union",
    "Samoa (American)",
    "Samoa (western)",
    "San Marino",
    "Sao Tome & Principe",
    "Saudi Arabia",
    "Senegal",
    "Serbia",
    "Seychelles",
    "Sierra Leone",
    "Singapore",
    "Slovakia",
    "Slovenia",
    "Solomon Islands",
    "Somalia",
    "South Africa",
    "South Sudan",
    "Spain",
    "Sri Lanka",
    "St Barthelemy",
    "St Helena",
    "St Kitts & Nevis",
    "St Lucia",
    "St Maarten (Dutch)",
    "St Martin (French)",
    "St Pierre & Miquelon",
    "St Vincent",
    "Sudan",
    "Suriname",
    "Sweden",
    "Switzerland",
    "Syria",
    "Taiwan",
    "Tajikistan",
    "Tanzania",
    "Thailand",
    "Togo",
    "Tokelau",
    "Tonga",
    "Trinidad & Tobago",
    "Tunisia",
    "Turkey",
    "Turkmenistan",
    "Turks & Caicos Is",
    "Tuvalu",
    "Uganda",
    "Ukraine",
    "United Arab Emirates",
    "United States",
    "Uruguay",
    "Uzbekistan",
    "Vanuatu",
    "Vatican City",
    "Venezuela",
    "Vietnam",
    "Virgin Islands (UK)",
    "Virgin Islands (US)",
    "Wallis & Futuna",
    "Western Sahara",
    "Yemen",
    "Zambia",
    "Zimbabwe",
  ];
  const meta = (s) => ({ ...s.session?.user?.user_metadata, ...s.portfolio?.data });
  const name = (s) =>
    meta(s).client_display_name ||
    meta(s).full_name ||
    meta(s).name ||
    s.session?.user?.email?.split("@")[0] ||
    "Fuse Creator";
  const avatar = (s) =>
    localStorage.getItem("fuse-avatar-" + s.session.user.id) ||
    meta(s).avatar_url ||
    "media/fuse-mark-palette.webp";
  const title = (s) =>
    meta(s).client_title || s.profile?.offer_title || s.profile?.skill || "";
  const about = (s) =>
    meta(s).client_about || s.profile?.purpose || s.profile?.day1 || "";
  const market = (s) =>
    Array.isArray(meta(s).client_markets)
      ? meta(s).client_markets
      : (s.profile?.market || "")
          .split(/[,;\n]/)
          .map((x) => x.trim())
          .filter(Boolean);
  const edit = (key, label) =>
    `<button class="profile-edit" type="button" data-edit="${key}" aria-label="Edit ${label}">✎</button>`;
  const linkFields = [
    ["portfolio", "Portfolio"],
    ["instagram", "Instagram"],
    ["tiktok", "TikTok"],
    ["upwork", "Upwork"],
    ["whatsapp", "WhatsApp"],
    ["other", "Others"],
  ];
  const linkValue = (s, key) =>
    meta(s)["client_link_" + key] ?? (
    (key === "portfolio" ? s.profile?.portfolio : "") || "");
  const customLinks = (s) => Array.isArray(meta(s).client_custom_links) ? meta(s).client_custom_links : [];
  const deleteLinkButton = `<button type="button" class="link-delete" data-delete-link aria-label="Delete link" title="Delete link"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg></button>`;
  function customLinkRows(s) {
    return customLinks(s).map((link, index) => `
      <div class="profile-link-row"><div><strong>${esc(link.title)}</strong><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.url)}</a></div>
        <button type="button" class="profile-edit" data-link-editor="customLinkInline${index}" aria-label="Edit ${esc(link.title)}" aria-expanded="false" aria-controls="customLinkInline${index}">✎</button>
      </div>
      <div id="customLinkInline${index}" class="link-inline-editor" data-custom-link-index="${index}" hidden><form>
        <label>Link Title<input name="title" required maxlength="80" value="${esc(link.title)}"></label>
        <label>Link Url<input type="url" name="url" required value="${esc(link.url)}"></label>
        <div class="link-inline-actions">${deleteLinkButton}<button type="button" data-close-inline>Cancel</button><button type="submit" class="chrome-button">Save</button></div>
        <p role="alert"></p>
      </form></div>`).join("");
  }
  function portfolioProjects(s){
    const m=meta(s),hidden=m.client_portfolio_hidden||[],overrides=m.client_portfolio_overrides||{};
    const base=(s.profile?.projects||[]).map((p,i)=>({...p,...(overrides[i]||{}),_source:'base',_index:i})).filter(p=>p.title&&!hidden.includes(p._index));
    const added=(m.client_portfolio_projects||[]).map((p,i)=>({...p,_source:'added',_index:i})).filter(p=>p.title);
    return [...added.reverse(), ...base];
  }
  function renderPortfolio(projects) {
    if (!projects.length) return '<p class="profile-muted">Your saved projects will appear here.</p>';
    const pageSize = 4;
    const cards = projects.map((p, i) => `<div class="profile-work-card"><button type="button" class="profile-work" data-project="${i}" aria-label="View ${esc(p.title)}"><div class="profile-work-cover">${projectPreview(p)}</div><h3><span>${esc(p.title)}</span></h3></button><button type="button" class="portfolio-more" data-project-menu="${i}" aria-label="Options for ${esc(p.title)}" aria-expanded="false">⋮</button><div class="portfolio-menu" data-menu="${i}" hidden><button type="button" data-project-edit="${i}">Edit</button><button type="button" class="chrome-text" data-project-share="${i}">Copy Link</button><button type="button" data-project-delete="${i}">Delete</button></div></div>`);
    const pages = [];
    for (let start = 0; start < cards.length; start += pageSize) {
      pages.push('<div class="profile-portfolio">' + cards.slice(start, start + pageSize).join("") + '</div>');
    }
    if (pages.length === 1) return pages[0];
    return '<div class="profile-portfolio-scroll" role="region" aria-label="Portfolio projects, scroll horizontally for more" tabindex="0">' +
      pages.join("") + '</div>';
  }
  function render(s) {
    const user = name(s),
      parts = user.trim().split(/\s+/),
      display =
        parts.length > 1
          ? `${esc(parts[0])}<br>${esc(parts.slice(1).join(" "))}`
          : esc(user);
    const won = s.prospects.filter((x) =>
      ["won", "deposit_paid", "in_delivery", "delivered"].includes(x.status),
    ).length;
    const projects = portfolioProjects(s);
    return `<section class="client-profile" aria-label="My Profile"><div class="profile-hero"><div class="profile-avatar-wrap"><img class="profile-avatar" src="${esc(avatar(s))}" alt="${esc(user)} profile photo"><span class="profile-online" title="Active"></span><button type="button" id="clientAvatarEdit" class="profile-avatar-edit" aria-label="Change profile photo">✎</button><input id="clientAvatarInput" type="file" accept="image/jpeg,image/png,image/webp" hidden></div><div class="profile-identity"><div class="profile-name-line"><h1>${display}</h1>${edit("name", "name")}</div><p id="clientLocalTime" class="profile-time"></p></div></div>
 <div class="profile-stats"><div><strong class="chrome-text">${s.prospects.length}</strong><span>Total prospects</span></div><div><strong class="chrome-text">${won}</strong><span>Total jobs</span></div></div>
 <section class="profile-section profile-service"><div class="profile-service-row profile-service-title"><p class="profile-value">${esc(title(s)) || "Add a title that describes your work."}</p>${edit("title", "title")}</div><div class="profile-service-row"><p class="profile-price chrome-text">${esc(meta(s).client_starter_price || s.profile?.price_amount || "—")}</p>${edit("price", "starter price")}</div><div class="profile-service-row profile-service-about"><p class="profile-about">${esc(about(s)) || "Tell clients what you can create and how you work."}</p>${edit("about", "about")}</div></section>
 <section class="profile-portfolio-section"><div class="profile-section-head"><h2>Portfolio</h2><button type="button" class="portfolio-add" id="addPortfolio" aria-label="Add portfolio project"><span>+</span></button></div>${renderPortfolio(projects)}</section>
 <section class="profile-section profile-market-section"><div class="profile-section-head"><h2 class="chrome-text">Your Target Market</h2></div><div class="market-grid">${market(
   s,
 )
   .map(
     (x) =>
       `<div class="market-chip"><span>${esc(x)}</span><button type="button" data-remove-country="${esc(x)}" aria-label="Remove ${esc(x)}">×</button></div>`,
   )
   .join(
     "",
   )}<button type="button" id="addCountry" class="market-add">+ Add country</button></div><div id="countryPicker" class="country-picker" hidden><label for="countrySearch">Search for a country</label><input id="countrySearch" type="search" autocomplete="off" placeholder="Search countries"><div id="countryResults" class="country-results"></div></div></section>
 <section class="profile-links-section"><h2 class="chrome-text">Your Links</h2><div class="profile-link-list"><div class="profile-link-row portfolio-link-row"><div><strong>Portfolio <span class="link-lock" aria-label="Fixed link title">▣</span></strong>${linkValue(s,"portfolio") ? `<a href="${esc(linkValue(s,"portfolio"))}" target="_blank" rel="noopener noreferrer">${esc(linkValue(s,"portfolio"))}</a>` : '<span>Not added yet</span>'}</div><button type="button" class="profile-edit" data-link-editor="portfolioLinkInline" aria-expanded="false" aria-controls="portfolioLinkInline" aria-label="Edit portfolio URL">✎</button></div><div id="portfolioLinkInline" class="link-inline-editor" hidden><form><label>Link Url<input type="url" name="url" required value="${esc(linkValue(s,"portfolio"))}" placeholder="https://example.com"></label><div class="link-inline-actions">${linkValue(s,"portfolio") ? deleteLinkButton : ""}<button type="button" data-close-inline>Cancel</button><button type="submit" class="chrome-button">Save</button></div><p role="alert"></p></form></div>${customLinkRows(s)}<button type="button" data-link-editor="addLinkInline" aria-expanded="false" aria-controls="addLinkInline" class="profile-link-add">+ Add A Link</button><div id="addLinkInline" class="link-inline-editor" hidden><form><label>Link Title<input name="title" required maxlength="80" placeholder="Link Title"></label><label>Link Url<input name="url" type="url" required placeholder="https://example.com"></label><div class="link-inline-actions"><button type="button" data-close-inline>Cancel</button><button type="submit" class="chrome-button">Save</button></div><p role="alert"></p></form></div></div></section></section><dialog id="clientProfileDialog" class="client-profile-dialog" aria-labelledby="clientProfileDialogTitle"><form id="clientProfileForm"><div class="profile-modal-head"><h2 id="clientProfileDialogTitle"></h2><button type="button" id="closeProfileEdit" aria-label="Close">×</button></div><div id="clientProfileField"></div><button type="submit" class="chrome-button">Save</button><p id="clientProfileError" role="alert"></p></form></dialog>`;
  }
  function image(link) {
    try {
      return /\.(png|jpe?g|webp|gif|avif)$/i.test(new URL(link).pathname);
    } catch {
      return false;
    }
  }
  function video(link) {
    try {
      return /\.(mp4|mov|webm)$/i.test(new URL(link).pathname);
    } catch {
      return false;
    }
  }
  function projectPreview(p) {
    const cover=[p.url,...(p.media||[]).map(x=>x.url)].find(x=>image(x)||video(x));
    if (image(cover))return `<img src="${esc(cover)}" alt="${esc(p.title)}" loading="lazy">`;
    if (video(cover))return `<video src="${esc(cover)}" muted playsinline preload="metadata" aria-label="${esc(p.title)} video preview"></video>`;
    return "<span>View project ↗</span>";
  }
  async function save(s, patch, rerender, toast, onSaved) {
    if (Object.keys(patch).some(key => key.startsWith('client_portfolio_'))) {
      const { portfolio } = await Fuse.api('client-agent', { action: 'save-portfolio', revision: s.portfolio?.revision || 0, patch });
      s.portfolio = portfolio;
    } else {
      const sb = await Fuse.client();
      const { data, error } = await sb.auth.updateUser({ data: patch });
      if (error) throw error;
      s.session.user = data.user;
    }
    onSaved?.();
    rerender();
    toast("Profile updated.");
  }
  async function uploadLargeVideo(file, publicUrl, token, apiKey, onProgress, signal, key) {
    const endpoint = new URL('/storage/v1/upload/resumable', publicUrl);
    endpoint.hostname = endpoint.hostname.replace(/^(\w+)\.supabase\.co$/, '$1.storage.supabase.co');
    const headers = {Authorization:'Bearer '+token, apikey:apiKey, 'Tus-Resumable':'1.0.0'};
    const metadata = {bucketName:'avatars', objectName:key, contentType:file.type || 'video/mp4', cacheControl:'3600'};
    const create = await fetch(endpoint, {method:'POST',signal,headers:{...headers,
      'Upload-Length':String(file.size),
      'Upload-Metadata':Object.entries(metadata).map(([k,v])=>k+' '+btoa(v)).join(',')
    }});
    const location = create.headers.get('Location');
    if (!create.ok || !location) throw new Error(create.status===413 ? 'Storage rejected this video size.' : 'Could not start upload ('+create.status+').');
    const target = new URL(location,endpoint);
    if (target.origin !== endpoint.origin && target.origin !== new URL(publicUrl).origin) throw new Error('Invalid storage address.');
    let offset=0, retries=0;
    while (offset < file.size) {
      const end=Math.min(file.size,offset+6*1024*1024);
      try {
        const res=await fetch(target,{method:'PATCH',signal,body:file.slice(offset,end),headers:{...headers,
          'Content-Type':'application/offset+octet-stream','Upload-Offset':String(offset)}});
        if (!res.ok || Number(res.headers.get('Upload-Offset'))!==end) throw new Error('Video upload failed ('+res.status+').');
        offset=end;
        retries=0;
      } catch(err) {
        if (signal.aborted || ++retries>3) throw err;
        await new Promise(resolve=>setTimeout(resolve,1000*retries));
        const head=await fetch(target,{method:'HEAD',signal,headers,cache:'no-store'});
        const current=Number(head.headers.get('Upload-Offset'));
        if (!head.ok || !head.headers.has('Upload-Offset') || !Number.isSafeInteger(current) || current<offset || current>end) throw err;
        offset=current;
      }
      onProgress(offset);
    }
  }
  function uploadPortfolioFile(file, publicUrl, token, apiKey, onProgress, signal, key) {
    if (file.size > 20*1024*1024) return uploadLargeVideo(file,publicUrl,token,apiKey,onProgress,signal,key);
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.upload.onprogress = event => { if (event.lengthComputable) onProgress(Math.min(event.loaded, file.size)); };
      xhr.open('POST', publicUrl.replace('/storage/v1/object/public/', '/storage/v1/object/'));
      xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      xhr.setRequestHeader('apikey', apiKey);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.setRequestHeader('cache-control', 'max-age=3600');
      xhr.timeout = (file.size > 40 * 1024 * 1024 ? 60 : 10) * 60 * 1000;
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) return resolve();
        let detail;
        try { detail = JSON.parse(xhr.responseText)?.message; } catch {}
        reject(new Error('Upload failed: ' + (detail || 'HTTP ' + xhr.status)));
      };
      xhr.onerror = xhr.ontimeout = () => reject(new Error('The upload was interrupted. Tap Save project to retry.'));
      xhr.onabort = () => reject(new Error('Upload cancelled.'));
      signal.addEventListener('abort', () => xhr.abort(), {once:true});
      xhr.send(file);
    });
  }
  function mount(s, rerender, toast) {
    const projects=portfolioProjects(s);
    const safeLink=value=>{try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}};
    const mediaList=p=>{const items=(p.media?.length?p.media:(p.url?[{url:p.url,name:p.title}]:[]));const content=items.map(item=>{const link=safeLink(item.url);if(!link)return '';return video(link)?'<video controls playsinline src="'+esc(link)+'"></video>':image(link)?'<img src="'+esc(link)+'" alt="'+esc(item.name||p.title)+'">':/\.(mp3|wav|m4a|ogg|aac)$/i.test(new URL(link).pathname)?'<audio controls src="'+esc(link)+'"></audio>':'<a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">'+esc(item.name||'Open attachment')+' ↗</a>'}).join('');return content+(p.website&&p.website!==p.url&&safeLink(p.website)?'<a href="'+esc(p.website)+'" target="_blank" rel="noopener noreferrer">View website ↗</a>':'')};
    document.querySelectorAll('[data-project]').forEach(button=>button.onclick=()=>{
      const p=projects[Number(button.dataset.project)],dialog=document.createElement('dialog');
      dialog.className='portfolio-dialog';
      dialog.innerHTML='<div class="portfolio-dialog-head"><h2>'+esc(p.title)+'</h2><button type="button" aria-label="Close">×</button></div><p><strong>My role</strong><br>'+esc(p.role||p.my_role||'—')+'</p><p><strong>Project description</strong><br>'+esc(p.description||'—')+'</p><div class="portfolio-detail-media">'+mediaList(p)+'</div>';
      document.body.append(dialog);dialog.querySelector('button').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.showModal();
    });
    document.querySelectorAll('[data-project-menu]').forEach(button=>button.onclick=()=>{const menu=document.querySelector('[data-menu="'+button.dataset.projectMenu+'"]'),open=menu.hidden;document.querySelectorAll('.portfolio-menu').forEach(x=>x.hidden=true);document.querySelectorAll('[data-project-menu]').forEach(x=>x.setAttribute('aria-expanded','false'));menu.hidden=!open;button.setAttribute('aria-expanded',String(open))});
    document.querySelectorAll('[data-project-share]').forEach(button=>button.onclick=async()=>{
      const project=projects[Number(button.dataset.projectShare)];
      button.disabled=true;
      try{
        const {url}=await Fuse.api('client-portfolio-share',{source:project._source,index:project._index});
        try{
          await navigator.clipboard.writeText(url);
          toast('Project link copied.');
        }catch{
          window.prompt('Copy your public project link:',url);
        }
      }catch(error){
        toast(error.message||'Could not create a project link.');
      }finally{
        button.disabled=false;
      }
    });
    document.querySelectorAll('[data-project-delete]').forEach(button=>button.onclick=()=>{const p=projects[Number(button.dataset.projectDelete)],dialog=document.createElement('dialog');dialog.className='portfolio-delete-dialog';dialog.innerHTML='<p>Are you sure you want to delete this project?</p><div><button type="button" class="chrome-button" data-confirm-delete>Yes</button><button type="button" class="delete-no" data-cancel-delete>No</button></div>';document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.querySelector('[data-cancel-delete]').onclick=()=>dialog.close();dialog.querySelector('[data-confirm-delete]').onclick=async()=>{const yes=dialog.querySelector('[data-confirm-delete]');yes.disabled=true;try{if(p._source==='base')await save(s,{client_portfolio_hidden:[...new Set([...(meta(s).client_portfolio_hidden||[]),p._index])]},rerender,toast);else await save(s,{client_portfolio_projects:(meta(s).client_portfolio_projects||[]).filter((_,i)=>i!==p._index)},rerender,toast);dialog.close()}catch(e){yes.disabled=false;toast(e.message||'Could not delete project.')}};dialog.showModal()});
    const linkEditors = [...document.querySelectorAll('[data-link-editor]')];
    let savingLink = false;
    function toggleLinkEditor(activeButton) {
      for (const button of linkEditors) {
        const open = button === activeButton;
        document.getElementById(button.dataset.linkEditor).hidden = !open;
        button.setAttribute('aria-expanded', String(open));
      }
    }
    for (const button of linkEditors) {
      const panel = document.getElementById(button.dataset.linkEditor);
      const form = panel.querySelector('form');
      const error = form.querySelector('[role="alert"]');
      const isPortfolio = panel.id === 'portfolioLinkInline';
      const isAdd = panel.id === 'addLinkInline';
      const index = Number(panel.dataset.customLinkIndex);
      button.onclick = () => {
        if (savingLink) return;
        toggleLinkEditor(panel.hidden ? button : null);
        if (!panel.hidden) form.querySelector('input').focus();
      };
      form.querySelector('[data-close-inline]').onclick = () => {
        if (savingLink) return;
        form.reset();
        error.textContent = '';
        toggleLinkEditor(null);
        button.focus();
      };
      async function persistLink(patch) {
        savingLink = true;
        error.textContent = '';
        const controls = form.querySelectorAll('button');
        controls.forEach(control => control.disabled = true);
        try {
          await save(s, patch, rerender, toast);
        } catch (err) {
          error.textContent = err.message || 'Could not update the link.';
        } finally {
          savingLink = false;
          controls.forEach(control => control.disabled = false);
        }
      }
      form.onsubmit = async event => {
        event.preventDefault();
        if (savingLink) return;
        const url = safeLink(form.elements.url.value.trim());
        const title = form.elements.title?.value.trim();
        if (!url || (!isPortfolio && !title)) {
          error.textContent = 'Enter a complete http or https link and a title if required.';
          return;
        }
        const links = customLinks(s);
        const updated = { title, url };
        const patch = isPortfolio ? { client_link_portfolio: url } : {
          client_custom_links: isAdd ? [...links, updated] :
            links.map((link, i) => i === index ? { ...link, ...updated } : link)
        };
        await persistLink(patch);
      };
      const deleteButton = form.querySelector('[data-delete-link]');
      if (deleteButton) deleteButton.onclick = async () => {
        if (savingLink) return;
        await persistLink(isPortfolio ? { client_link_portfolio: '' } : {
          client_custom_links: customLinks(s).filter((_, i) => i !== index)
        });
      };
    }
    function openProjectEditor(existing=null){
      const dialog=document.createElement('dialog');dialog.className='portfolio-dialog portfolio-create';
      dialog.innerHTML='<form><div class="portfolio-dialog-head"><h2>'+(existing?'Edit Your Project':'Add a new portfolio project')+'</h2><button type="button" aria-label="Close">×</button></div><p>All fields are required unless otherwise indicated.</p><label>Project title *<input name="title" required maxlength="100" placeholder="Enter a brief but descriptive title." value="'+esc(existing?.title||'')+'"></label><small class="portfolio-count" data-for="title">100 characters left</small><label>Your role (optional)<input name="role" maxlength="100" placeholder="e.g., AI Video Creator & Editor" value="'+esc(existing?.role||existing?.my_role||'')+'"></label><small class="portfolio-count" data-for="role">100 characters left</small><label>Project description *<textarea name="description" required maxlength="2000" rows="4" placeholder="Briefly describe the project’s goals, your solution and the impact you made here.">'+esc(existing?.description||'')+'</textarea></label><small class="portfolio-count" data-for="description">2000 characters left</small><div class="portfolio-upload">Add images, videos, audio or files<div style="display:flex;gap:8px;margin-top:10px"><button type="button" class="secondary-button" data-pick="media" style="flex:1;min-width:0">Choose Files</button><button type="button" class="secondary-button" data-pick="photos" style="flex:1;min-width:0">Choose Photo</button></div><input name="media" type="file" multiple hidden style="display:none"><input name="photos" type="file" accept="image/*,video/*" multiple hidden style="display:none"><small style="display:block;margin-top:8px">Up to 3 videos per project · 1 GB each</small></div><label>Website link (optional)<input name="website" type="url" placeholder="https://example.com" value="'+esc(existing?.website||'')+'"></label><div class="portfolio-preview"></div><p class="portfolio-status" role="status"></p><p class="portfolio-error" role="alert"></p><div class="portfolio-actions"><button type="submit" class="chrome-button">Save project</button></div></form>';
      document.body.append(dialog);dialog.showModal();dialog.scrollTop=0;dialog.querySelector('.portfolio-dialog-head button').focus({preventScroll:true});dialog.querySelector('.portfolio-dialog-head button').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
      for(const input of dialog.querySelectorAll('[maxlength]')){const count=()=>dialog.querySelector('[data-for="'+input.name+'"]').textContent=(input.maxLength-input.value.length)+' characters left';input.oninput=count;count()}
      const pickers = [...dialog.querySelectorAll('input[type="file"]')];
      const pickButtons = [...dialog.querySelectorAll('[data-pick]')];
      const replacements = new Map();
      const existingMedia = existing?.media?.length ? [...existing.media] : existing?.url && existing.url !== existing.website ? [{url:existing.url,name:existing.title}] : [];
      const isVideo = file => (file.type || '').startsWith('video/') || /\.(mp4|mov|webm|m4v|avi|mkv|3gp|mpeg|mpg|ogv)(?:$|[?#])/i.test(file.name || file.url || '') || /\.(mp4|mov|webm|m4v|avi|mkv|3gp|mpeg|mpg|ogv)(?:$|[?#])/i.test(file.url || '');
      // Draft order is independent of the saved project until Save succeeds.
      const draft = [...existingMedia];
      const pendingFiles = () => draft.filter(item => !existingMedia.includes(item));
      function addFile(file, index = draft.length) {
        if(button.disabled) return;
        error.textContent = '';
        if (tooLarge(file)) { error.textContent = file.name + ' exceeds the ' + (isVideo(file) ? '1 GB' : '20 MB') + ' limit.'; return; }
        if (pendingFiles().some(f => f !== draft[index] && f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) {
          error.textContent = 'This file is already selected.'; return;
        }
        if(isVideo(file) && draft.filter((item,i) => i !== index && isVideo(item)).length >= 3) {
          error.textContent='You can add up to 3 videos per project.'; return;
        }
        const previous = draft[index];
        if (previous) {
          replacements.set(file, replacements.get(previous) || previous);
          replacements.delete(previous);
          discard(previous);
        }
        draft[index] = file;
        if (isVideo(file)) startUpload(file);
        renderSelected();
        showProgress();
      }
      function renderSelected() {
        const box = dialog.querySelector('.portfolio-preview');
        box.replaceChildren();
        draft.forEach((file,index) => {
          const saved = existingMedia.includes(file);
          if (saved) box.insertAdjacentHTML('beforeend',mediaList({media:[file],title:existing.title}));
          else {
            const label = document.createElement('p');
            label.textContent = file.name;
            label.style.overflowWrap = 'anywhere';
            box.append(label);
          }
          const actions = document.createElement('div');
          actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin:8px 0 16px';
          function action(label,handler) {
            const btn = document.createElement('button');
            btn.type='button'; btn.className='secondary-button'; btn.textContent=label;
            btn.style.cssText='flex:1;min-height:44px;width:auto';
            btn.onclick=()=>{if(!button.disabled) handler()};
            actions.append(btn);
          }
          if (saved) action('Replace',()=>{
            const input=document.createElement('input');
            input.type='file';
            if(isVideo(file)) input.accept='video/*';
            input.onchange=()=>{
              const next=input.files[0];
              if (next && draft[index]===file) addFile(next,index);
            };
            input.click();
          });
          action(replacements.has(file)?'Undo replacement':'Remove',()=>{
            if(replacements.has(file)) draft[index]=replacements.get(file);
            else draft.splice(index,1);
            replacements.delete(file);
            discard(file);
            error.textContent='';
            renderSelected();
            showProgress();
          });
          box.append(actions);
        });
        if(existing?.website) box.insertAdjacentHTML('beforeend',mediaList({website:existing.website}));
      }
      pickButtons.forEach(btn => btn.onclick = () => dialog.querySelector('[name="'+btn.dataset.pick+'"]').click());
      pickers.forEach(input => input.onchange = () => {
        for(const file of input.files) addFile(file);
        input.value = '';
      });
      renderSelected();
      const form = dialog.querySelector('form');
      const button = form.querySelector('[type="submit"]');
      const closeButton = dialog.querySelector('.portfolio-dialog-head button');
      const status = form.querySelector('.portfolio-status');
      const error = form.querySelector('.portfolio-error');
      const limitMB = file => isVideo(file) ? 1024 : 20;
      const tooLarge = file => file.size > limitMB(file) * 1024 * 1024;
      const jobs = new Map();
      const queue = [];
      let active = 0;
      function showProgress() {
        const all = [...jobs.values()];
        if (!all.length) { status.textContent = ''; return; }
        if (all.some(j => j.error)) { status.textContent = 'Upload failed. Tap Save project to retry.'; return; }
        const total = all.reduce((sum,j) => sum+j.file.size,0);
        const bytes = all.reduce((sum,j) => sum+j.loaded,0);
        status.textContent = all.every(j => j.media) ? 'Upload complete. Ready to save.' :
          'Uploading media… ' + Math.min(99,Math.floor(100*bytes/(total || 1))) + '%';
      }
      function discard(file) {
        const job = jobs.get(file);
        if (!job) return;
        jobs.delete(file);
        job.controller.abort();
        if (job.key) job.bucket.remove([job.key]).catch(() => {});
      }
      dialog.onclose = () => {
        for (const file of jobs.keys()) discard(file);
        dialog.remove();
      };
      async function transfer(job) {
        const {file,controller} = job;
        const sb = await Fuse.client();
        const session = await Fuse.session();
        if (controller.signal.aborted) return;
        if (!session?.user || session.user.id !== s.session.user.id) throw new Error('Please sign in again.');
        job.bucket = sb.storage.from('avatars');
        const extension = file.name.match(/\.([a-z0-9]{1,10})$/i)?.[1]?.toLowerCase();
        job.key = session.user.id + '/client-portfolio/' + crypto.randomUUID() + (extension ? '.' + extension : '');
        const url = job.bucket.getPublicUrl(job.key).data.publicUrl;
        await uploadPortfolioFile(file, url, session.access_token, sb.supabaseKey, loaded => {
          job.loaded = loaded;
          showProgress();
        }, controller.signal, job.key);
        job.loaded = file.size;
        job.media = {url, name:file.name, type:file.type};
      }
      function pump() {
        while (active < 2 && queue.length) {
          const job = queue.shift();
          if (job.controller.signal.aborted) { job.finish(); continue; }
          active++;
          transfer(job).catch(err => { job.error = err; }).finally(() => {
            active--;
            job.finish();
            if (!job.controller.signal.aborted) showProgress();
            pump();
          });
        }
      }
      function startUpload(file) {
        const previous = jobs.get(file);
        if (previous && !previous.error) return previous;
        if (previous) discard(file);
        const job = {file, loaded:0, controller:new AbortController()};
        job.done = new Promise(resolve => { job.finish = resolve; });
        jobs.set(file,job);
        queue.push(job);
        showProgress();
        pump();
        return job;
      }
      dialog.oncancel = event => {
        if (button.disabled) event.preventDefault();
      };
      form.onsubmit = async event => {
        event.preventDefault();
        if (button.disabled) return;
        error.textContent = '';
        const title = form.elements.title.value.trim();
        const role = form.elements.role.value.trim();
        const description = form.elements.description.value.trim();
        const website = safeLink(form.elements.website.value.trim());
        const files = pendingFiles();
        if (draft.filter(isVideo).length > 3 && files.some(isVideo)) { error.textContent = "You can add up to 3 videos per project."; return; }
        if (!title || !description) {
          error.textContent = 'Add a title and project description.';
          return;
        }
        if (form.elements.website.value.trim() && !website) {
          error.textContent = 'Enter a complete website link beginning with http:// or https://.';
          return;
        }

        button.disabled = closeButton.disabled = true;
        [...pickers,...pickButtons].forEach(control => control.disabled = true);
        try {
          const uploads = files.map(startUpload);
          if (uploads.some(job => !job.media)) button.textContent = 'Uploading…';
          await Promise.all(uploads.map(job => job.done));
          const failed = uploads.find(job => job.error);
          if (failed) throw failed.error;
          const media = draft.map(item => existingMedia.includes(item) ? item : jobs.get(item).media);
          button.textContent = 'Saving project…';
          status.textContent = 'Saving the project to your profile.';
          const project = { title, role, description, website, url: media[0]?.url || website, media };
          let patch;
          if (existing?._source === 'base') {
            patch = { client_portfolio_overrides: { ...(meta(s).client_portfolio_overrides || {}), [existing._index]: project } };
          } else {
            const list = [...(meta(s).client_portfolio_projects || [])];
            if (existing) list[existing._index] = project;
            else list.push(project);
            patch = { client_portfolio_projects: list };
          }
          await save(s, patch, rerender, toast, () => { jobs.clear(); dialog.close(); });
        } catch (err) {
          error.textContent = err.message || 'Could not save project. Try again.';
        } finally {
          status.textContent = '';
          button.textContent = 'Save project';
          button.disabled = closeButton.disabled = false;
          [...pickers,...pickButtons].forEach(control => control.disabled = false);
        }
      };
    }
    document.getElementById('addPortfolio').onclick=()=>openProjectEditor();
    document.querySelectorAll('[data-project-edit]').forEach(button=>button.onclick=()=>openProjectEditor(projects[Number(button.dataset.projectEdit)]));
    const overview=document.querySelector('.profile-about');
    if(overview&&about(s).length>260){const full=about(s),toggle=document.createElement('button');toggle.type='button';toggle.className='overview-toggle';toggle.textContent='more';overview.textContent=full.slice(0,260).trimEnd()+'…';overview.after(toggle);toggle.onclick=()=>{const expanded=toggle.textContent==='more';overview.textContent=expanded?full:full.slice(0,260).trimEnd()+'…';toggle.textContent=expanded?'less':'more'}}
    const clock = document.getElementById("clientLocalTime");
    const now = () => {
      if (clock?.isConnected)
        clock.textContent =
          new Intl.DateTimeFormat("en", {
            hour: "numeric",
            minute: "2-digit",
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }).format(new Date()) + " local time";
    };
    now();
    clearInterval(window.clientProfileClock);
    window.clientProfileClock = setInterval(now, 30000);
    document.querySelectorAll("[data-edit]").forEach(
      (b) =>
        (b.onclick = () => {
          const key = b.dataset.edit,
            dialog = document.getElementById("clientProfileDialog"),
            field = document.getElementById("clientProfileField"),
            isLink = key.startsWith("link_"),
            linkKey = key.replace("link_", ""),
            linkLabel = linkFields.find((x) => x[0] === linkKey)?.[1];
          document.getElementById("clientProfileDialogTitle").textContent =
            isLink
              ? linkLabel + " Link"
              : {
                  name: "Your Name",
                  title: "Your Title",
                  price: "Your Price",
                  about: "About Your Work",
                }[key];
          field.innerHTML =
            key === "about"
              ? `<label for="profileEditValue">What you can do</label><textarea id="profileEditValue" maxlength="2000" rows="7">${esc(about(s))}</textarea>`
              : `<label for="profileEditValue">${isLink ? linkLabel + " URL" : key === "price" ? "Input Price" : key === "name" ? "Input Name" : "Your title"}</label><input id="profileEditValue" ${key === "price" ? 'type="number" min="1" step="0.01"' : isLink ? 'type="url" inputmode="url"' : 'type="text"'} maxlength="300" value="${esc(isLink ? linkValue(s, linkKey) : key === "name" ? name(s) : key === "title" ? title(s) : key === "price" ? meta(s).client_starter_price || s.profile?.price_amount || "" : "")}">`;
          dialog.dataset.key = key;
          dialog.classList.toggle('profile-name-dialog',key==='name'||key==='price');
          dialog.classList.toggle('profile-overview-dialog',key==='about');
          dialog.classList.toggle('profile-title-dialog',key==='title');
          dialog.querySelector('.title-edit-actions')?.remove();
          dialog.querySelector('button[type="submit"]').hidden=false;
          if(key==='title'){
            document.getElementById('clientProfileDialogTitle').textContent='Edit your title';
            field.innerHTML='<p class="title-edit-description">Enter a single sentence description of your professional skills/experience (e.g. AI UGC Creator | Website Designer)</p><label class="chrome-text" for="profileEditValue">Your title *</label><input id="profileEditValue" type="text" maxlength="160" value="'+esc(title(s))+'">';
            dialog.querySelector('button[type="submit"]').hidden=true;
            const actions=document.createElement('div');actions.className='title-edit-actions';actions.innerHTML='<button type="button" class="title-edit-cancel">Cancel</button><button type="submit" class="chrome-button">Save</button>';dialog.querySelector('form').append(actions);actions.querySelector('.title-edit-cancel').onclick=()=>dialog.close();
          }
          if(key==='about'){
            document.getElementById('clientProfileDialogTitle').textContent='Profile overview';
            field.innerHTML='<div class="overview-guidance"><p>Use this space to tailor your searches to get the exact prospects you’re looking to work for.</p><ul><li>Describe your strengths and skills</li><li>Highlight projects, accomplishments and education</li><li>Keep it short and make sure it’s error-free</li></ul></div><label class="chrome-text" for="profileEditValue">Profile overview</label><textarea id="profileEditValue" maxlength="50000" rows="7">'+esc(about(s))+'</textarea><p class="overview-counter"></p>';
            const input=field.querySelector('textarea'),counter=field.querySelector('.overview-counter');const count=()=>counter.textContent=(50000-input.value.length)+' characters left';input.oninput=count;count();dialog.querySelector('button[type="submit"]').hidden=true;
            const actions=document.createElement('div');actions.className='title-edit-actions';actions.innerHTML='<button type="button" class="chrome-button">Cancel</button><button type="submit" class="chrome-button">Save</button>';actions.firstElementChild.onclick=()=>dialog.close();dialog.querySelector('form').append(actions);
          }
          dialog.showModal();
          if(key==='name'||key==='price'){const rect=document.querySelector(key==='name'?'.profile-identity':'.profile-price').getBoundingClientRect();dialog.style.setProperty('--name-top',Math.min(rect.bottom+8,window.innerHeight-210)+'px');dialog.style.setProperty('--name-left',Math.max(12,Math.min(rect.left,window.innerWidth-242))+'px')}
          field.querySelector("input,textarea")?.focus();
        }),
    );
    const dialog = document.getElementById("clientProfileDialog");
    document.getElementById("closeProfileEdit").onclick = () => dialog.close();
    document.getElementById("clientProfileForm").onsubmit = async (e) => {
      e.preventDefault();
      const key = dialog.dataset.key,
        val = document.getElementById("profileEditValue").value.trim(),
        error = document.getElementById("clientProfileError"),
        button = e.currentTarget.querySelector('[type="submit"]'),
        isLink = key.startsWith("link_");
      if (!val || (key === "price" && !(Number(val) > 0))) {
        error.textContent = "Enter a valid value.";
        return;
      }
      if (isLink) {
        try {
          new URL(val);
        } catch {
          error.textContent = "Enter a complete link beginning with https://";
          return;
        }
      }
      button.disabled = true;
      try {
        const patch = isLink
          ? { ["client_" + key]: val }
          : {
              name: { client_display_name: val, full_name: val },
              title: { client_title: val },
              price: { client_starter_price: Number(val) },
              about: { client_about: val },
            }[key];
        await save(s, patch, rerender, toast);
      } catch (x) {
        error.textContent = x.message || "Could not save.";
        button.disabled = false;
      }
    };
    document.getElementById("clientAvatarEdit").onclick = () =>
      window.openClientPhotoEditor(s,rerender,toast);
    document.getElementById("clientAvatarInput").onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 2e6
      ) {
        toast("Use a JPG, PNG or WebP photo under 2 MB.");
        return;
      }
      try {
        const sb = await Fuse.client(),
          path =
            s.session.user.id +
            "/client-profile/" +
            crypto.randomUUID() +
            "." +
            file.type.split("/")[1],
          r = await sb.storage
            .from("avatars")
            .upload(path, file, { contentType: file.type, upsert: false });
        if (r.error) throw r.error;
        const publicUrl = sb.storage.from("avatars").getPublicUrl(path)
          .data.publicUrl;
        await save(s, { avatar_url: publicUrl }, rerender, toast);
        try {
          localStorage.setItem("fuse-avatar-" + s.session.user.id, publicUrl);
        } catch {}
        rerender();
      } catch (x) {
        toast(x.message || "Photo upload failed.");
      }
    };
    const picker = document.getElementById("countryPicker"),
      input = document.getElementById("countrySearch"),
      results = document.getElementById("countryResults");
    document.getElementById("addCountry").onclick = () => {
      picker.hidden = !picker.hidden;
      if (!picker.hidden) {
        showCountries("");
        input.focus();
      }
    };
    input.oninput = () => showCountries(input.value);
    function showCountries(q) {
      const current = new Set(market(s).map((x) => x.toLowerCase()));
      results.innerHTML =
        countries
          .filter(
            (x) =>
              !current.has(x.toLowerCase()) &&
              x.toLowerCase().includes(q.trim().toLowerCase()),
          )
          .slice(0, 60)
          .map(
            (x) =>
              `<button type="button" data-country="${esc(x)}">${esc(x)}</button>`,
          )
          .join("") || "<p>No matching countries</p>";
      results
        .querySelectorAll("[data-country]")
        .forEach(
          (b) =>
            (b.onclick = () =>
              updateMarkets([...market(s), b.dataset.country])),
        );
    }
    async function updateMarkets(list) {
      try {
        await save(
          s,
          { client_markets: [...new Set(list)].slice(0, 60) },
          rerender,
          toast,
        );
      } catch (x) {
        toast(x.message || "Could not save market.");
      }
    }
    document
      .querySelectorAll("[data-remove-country]")
      .forEach(
        (b) =>
          (b.onclick = () =>
            updateMarkets(
              market(s).filter((x) => x !== b.dataset.removeCountry),
            )),
      );
  }
  window.ClientProfile = { render, mount };
})();

