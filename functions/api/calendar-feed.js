const headers={"Content-Type":"text/calendar; charset=utf-8","Cache-Control":"no-store, no-cache, must-revalidate"};

export async function onRequestGet({request,env}) {
  const platform=(new URL(request.url).searchParams.get('platform')||'airbnb').toLowerCase();
  const sources={airbnb:{key:'AIRBNB_ICAL_URL',label:'Airbnb'},booking:{key:'BOOKING_ICAL_URL',label:'Booking.com'}};
  const source=sources[platform];
  if(!source)return new Response('Unsupported calendar source.',{status:400,headers});
  if(!env[source.key])return new Response(`${source.label} calendar is not configured.`,{status:503,headers});
  try{
    const response=await fetch(env[source.key],{
      signal:AbortSignal.timeout(15000),
      headers:{Accept:'text/calendar,text/plain;q=0.9,*/*;q=0.8','User-Agent':'THE-5R-VILLA-Calendar-Sync/2.0'},
      cf:{cacheTtl:0,cacheEverything:false}
    });
    if(!response.ok)return new Response(`${source.label} upstream HTTP ${response.status}`,{status:502,headers});
    const text=await readCalendar(response);
    return new Response(text,{status:200,headers});
  }catch{
    return new Response(`${source.label} calendar fetch failed.`,{status:502,headers});
  }
}

async function readCalendar(response){
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let size=0,text='';
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>2*1024*1024){await reader.cancel();throw new Error('Calendar is too large');}
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
  }finally{reader.releaseLock();}
  if(!/BEGIN:VCALENDAR/i.test(text)||!/END:VCALENDAR/i.test(text))throw new Error('Invalid calendar');
  return text;
}
