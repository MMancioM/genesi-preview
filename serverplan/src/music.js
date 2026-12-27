"use strict";
// Shared by the Pages client and the Studio server. Never ingest arbitrary
// links, audio, extra properties or unrelated items from a remote feed.
function spotifyFeedRows(data) {
  if (data?.source !== "spotify" || !Array.isArray(data.releases) || !data.releases.length ||
      data.releases.length>3000) throw Error("Invalid music feed");
  const ids=new Set(), links=new Set();
  return data.releases.map(row=>{
    const {id,title,artist,label,releaseDate,year,genre,url,cover}=row;
    if (typeof id!=="string" || !/^[a-z0-9][a-z0-9-]{0,99}$/.test(id) || ids.has(id) || links.has(url) ||
        [title,artist,label].some(s=>typeof s!=="string" || !s.trim() || s.length>300) ||
        (genre!=null && (typeof genre!=="string" || genre.length>100)) ||
        typeof url!=="string" || !/^https:\/\/open\.spotify\.com\/track\/[A-Za-z0-9]{22}$/.test(url) ||
        typeof cover!=="string" || !/^https:\/\/(?:image-cdn-(?:ak|fa)\.spotifycdn\.com|i\.scdn\.co)\/image\/[a-f0-9]+$/.test(cover) ||
        typeof releaseDate!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate) ||
        new Date(releaseDate).toISOString().slice(0,10)!==releaseDate ||
        Number(releaseDate.slice(0,4))!==year || year<2023 || /\bextended\b/i.test(title))
      throw Error("Invalid music entry");
    ids.add(id); links.add(url);
    return {id,title,artist,label,releaseDate,year,genre,url,cover};
  }).sort((a,b)=>b.releaseDate.localeCompare(a.releaseDate));
}

// Both the static site and Studio accept only the fields published by tour.yml.
function tourFeedRows(data) {
  if (data?.source!=="bandsintown" || !Array.isArray(data.shows) || data.shows.length>3000)
    throw Error("Invalid tour feed");
  return data.shows.map(({date,datetime,city,venue,url,action,_key})=>{
    const link=new URL(url);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || new Date(date).toISOString().slice(0,10)!==date ||
        typeof datetime!=="string" || !datetime.startsWith(date+"T") ||
        typeof city!=="string" || !city.trim() || typeof venue!=="string" ||
        !["ticket","event"].includes(action) || link.protocol!=="https:" || link.username ||
        link.password || link.searchParams.has("app_id")) throw Error("Invalid show");
    return {date,datetime,city,venue,url:link.href,action,_key};
  });
}

// Pre-saves are editorial links, separate from audio and Spotify metadata.
// This allowlist is shared by Studio, the publishing workflow and Pages.
function preSaveId(value) {
  return typeof value==="string" && /^presave-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
}
function preSaveRow(input) {
  const {id,title,artist,url,releaseDate="",genre="",label="",cover=""}=input;
  if (!preSaveId(id) || [title,artist,label,genre].some(s=>typeof s!=="string" || s.length>180) ||
      !title.trim() || !artist.trim() || typeof url!=="string" || url.length>1800 ||
      !/^https:\/\//i.test(url)) throw Error("Invalid pre-save");
  const link=new URL(url);
  if(link.protocol!=="https:" || !link.hostname || link.username || link.password) throw Error("Invalid link");
  if(typeof releaseDate!=="string" || (releaseDate && (!/^\d{4}-\d{2}-\d{2}$/.test(releaseDate) ||
      new Date(releaseDate).toISOString().slice(0,10)!==releaseDate))) throw Error("Invalid date");
  if(typeof cover!=="string" || cover.length>54000 ||
    (cover && !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/.test(cover))) throw Error("Invalid image");
  return {id,kind:"presave",title:title.trim(),artist:artist.trim(),label:label.trim(),url:link.href,
    releaseDate,year:releaseDate?Number(releaseDate.slice(0,4)):null,genre,cover};
}
function preSaveRows(data) {
  if(data?.source!=="studio" || !Array.isArray(data.presaves)) throw Error("Invalid pre-save list");
  const rows=data.presaves.map(preSaveRow);
  if(new Set(rows.map(t=>t.id)).size!==rows.length) throw Error("Duplicate pre-save");
  return rows;
}

export {preSaveRow, spotifyFeedRows, tourFeedRows};
