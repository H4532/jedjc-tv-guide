(() => {
  "use strict";
  const API = "https://api.github.com/repos/H4532/jedjc-tv-guide/contents/portal/content.json?ref=main";
  const el = id => document.getElementById(id);
  const fields = [["room-service","Room Service Menu","dining"],["pricing","Hotel Pricing List","dining"],["laundry","Laundry Services","services"],["numbers","Important Numbers","services"],["tv-guide","TV Channel Guide","entertainment"],["tv-welcome","TV Welcome Page","entertainment"],["promotions","Current Promotions","offers"],["events","Hotel Events","offers"],["visit-saudi","Visit Saudi","discover"]].map(([id,title,category]) => ({
    id, title, category, input:el(id+"-url"), current:el(id+"-current"), preview:el(id+"-preview"), reset:el(id+"-reset"), published:null
  }));
  const form=el("links-form"), save=el("links-save"), status=el("links-status"), output=el("links-output");
  let ready=false, busy=false;
  function message(text,kind=""){status.textContent=text;status.dataset.kind=kind;}
  function validate(raw){
    const value=raw.trim();
    if(!value||value.length>2048||/[\u0000-\u001f\u007f]/.test(value))throw Error("Enter a valid link.");
    const url=new URL(value,new URL("./",location.href));
    if(!["https:","http:"].includes(url.protocol)||url.username||url.password)throw Error("Use an HTTP(S) or relative link without embedded credentials.");
    return {value,href:url.href};
  }
  function item(config,f){
    if(f.id==="tv-welcome"){
      if(!config.hotel||typeof config.hotel!=="object")throw Error("Missing hotel settings.");
      return {get url(){return config.hotel.tvWelcomeUrl??"../tv-welcome/";},set url(value){config.hotel.tvWelcomeUrl=value;}};
    }
    const matches=config.categories?.filter(c=>c.id===f.category).flatMap(c=>c.items||[]).filter(i=>i.titleEn===f.title)||[];
    if(matches.length!==1||typeof matches[0].url!=="string")throw Error("Missing or ambiguous entry: "+f.title);
    return matches[0];
  }
  function setPublished(f,value,replaceInput=true){
    f.published=value;f.current.textContent=value;
    try{f.current.href=validate(value).href;}catch(_){f.current.removeAttribute("href");}
    if(replaceInput)f.input.value=value;
    if(f.id==="tv-welcome"){
      const shortcut=el("tv-welcome-shortcut");
      try{shortcut.href=validate(value).href;}catch(_){shortcut.removeAttribute("href");}
    }
  }
  function edits(){return fields.filter(f=>f.input.value.trim()!==f.published);}
  function controls(){
    fields.forEach(f=>{f.input.disabled=!ready||busy;f.preview.disabled=f.reset.disabled=f.input.disabled;});
    save.disabled=!ready||busy||!edits().length;
  }
  function invalidate(){output.hidden=true;output.value="";message("");controls();}
  async function readLatest(){
    const response=await fetch(API,{headers:{Accept:"application/vnd.github+json"},cache:"no-store"});
    if(!response.ok)throw Error("Could not read latest GitHub configuration (HTTP "+response.status+"). Please use GitHub editor.");
    const file=await response.json();
    if(file.encoding!=="base64"||typeof file.content!=="string")throw Error("Unexpected GitHub response.");
    return new TextDecoder("utf-8",{fatal:true}).decode(Uint8Array.from(atob(file.content.replace(/\s/g,"")),c=>c.charCodeAt(0)));
  }
  fields.forEach(f=>{
    f.input.addEventListener("input",invalidate);
    f.reset.addEventListener("click",()=>{f.input.value=f.published;invalidate();});
    f.preview.addEventListener("click",()=>{try{window.open(validate(f.input.value).href,"_blank","noopener,noreferrer");}catch(err){message(err.message,"error");}});
  });
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(!ready||busy||document.body.classList.contains("auth-pending"))return;
    let changes;
    try{changes=edits().map(f=>({f,value:validate(f.input.value).value}));}catch(err){message(err.message,"error");return;}
    if(!changes.length)return;
    busy=true;controls();output.hidden=true;message("Checking latest repository configuration…");
    try{
      const raw=await readLatest(),config=JSON.parse(raw);
      const conflicts=changes.filter(({f,value})=>{const latest=item(config,f).url;return latest!==f.published&&latest!==value;});
      if(conflicts.length){
        fields.forEach(f=>setPublished(f,item(config,f).url,!changes.some(c=>c.f===f)));
        throw Error("A link changed since this page loaded. Review the current links and prepare again.");
      }
      changes.forEach(({f,value})=>{item(config,f).url=value;});
      const indent=raw.match(/\n([ \t]+)"/)?.[1]||undefined;
      const prepared=JSON.stringify(config,null,indent)+(raw.endsWith("\n")?"\n":"");
      output.value=prepared;output.hidden=false;
      try{await navigator.clipboard.writeText(prepared);message("Copied. Open GitHub editor, replace the file content and commit changes.","success");}
      catch(_){output.focus();output.select();message("Configuration prepared. Copy the selected text, then open GitHub editor and commit changes.","success");}
    }catch(err){message(err.message,"error");}
    finally{busy=false;controls();}
  });
  controls();
  fetch("content.json",{cache:"no-store"}).then(r=>{if(!r.ok)throw Error("Could not load published settings.");return r.json();}).then(config=>{
    fields.forEach(f=>setPublished(f,item(config,f).url));ready=true;controls();
  }).catch(err=>message(err.message,"error"));
})();