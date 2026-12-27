const studio = 'https://genesi-studio.shinycrust32.chatgpt.site';
interface Media {
  id:string;
  kind:string;
  src?:string;
  url?:string;
  youtube?:string;
  tracklist?:string;
}
function item(row:Media) {
  const local = !!row.src && /^\/api\/media\.php\?id=[a-f0-9]{32}$/.test(row.src);
  if (typeof row.id !== 'string' || (row.src && !local && !/^\/files\/[a-f0-9-]{36}$/.test(row.src)) ||
      (row.url && !/^https:\/\//.test(row.url)) || (row.youtube && !/^[\w-]{11}$/.test(row.youtube)))
    throw Error('Invalid Studio entry');
  return {...row,src:row.src ? (local ? row.src : studio + row.src) : ''};
}

export async function fetchLibrary() {
  const response = await fetch('/api/',{credentials:'omit',signal:AbortSignal.timeout(8000)});
  if (!response.ok) throw Error('Studio offline');
  const data = await response.json();
  if (!Array.isArray(data.items) || !Array.isArray(data.liveSets)) throw Error('Invalid library');
  return {...data, analytics:data.analytics===true, items:data.items.map(item), liveSets:data.liveSets.map(item)};
}
