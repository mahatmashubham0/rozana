import { randomBytes } from 'node:crypto';
import { marketing } from '@/lib/marketing/config';
import { events } from '@/lib/marketing/events';

export const dynamic = 'force-dynamic';
// Keep vendor code out of the application DOM. The embedding sandbox has no
// same-origin permission. It receives only allowlisted labels, never a page URL.
export function GET() {
  const config = marketing();
  if (!config.enabled) return new Response(null, { status: 404 });
  const nonce = randomBytes(18).toString('base64');
  const setup = JSON.stringify({ ...config, events }).replace(/</g, '\\u003c');
  const code = `
 const {tags,labels,codes,events}=${setup};
 const load=src=>{const script=document.createElement('script');script.async=true;script.src=src;document.head.append(script)};
 const layer=window.dataLayer=[];
 function gtag(){layer.push(arguments)}
 window.gtag=gtag;
 let started=false;
 function start(){
   if(started)return;
   started=true;
   gtag('consent','default',{analytics_storage:'granted',ad_storage:'granted',ad_user_data:'denied',ad_personalization:'denied'});
   if(tags.gtm){
    layer.push({'gtm.start':Date.now(),event:'gtm.js'});
    load('https://www.googletagmanager.com/gtm.js?id='+tags.gtm);
   }
   if(tags.ga||tags.ads){
    gtag('js',new Date());
    for(const id of [tags.ga,tags.ads].filter(Boolean))gtag('config',id,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false,page_location:location.origin+'/',page_referrer:'',page_title:'Marketplace'});
    load('https://www.googletagmanager.com/gtag/js?id='+(tags.ga||tags.ads));
   }
   if(tags.meta){
    const fbq=window.fbq=window._fbq=function(){if(fbq.callMethod)fbq.callMethod.apply(fbq,arguments);else fbq.queue.push(arguments)};
    fbq.queue=[];fbq.loaded=true;fbq.version='2.0';fbq.push=fbq;
    fbq('set','autoConfig',false,tags.meta);
    fbq('init',tags.meta);
    load('https://connect.facebook.net/en_US/fbevents.js');
   }
 }
 function ready(){if(parent!==self)parent.postMessage('measurement-ready','*')}
 addEventListener('message',event=>{
   if(parent===self||event.source!==parent||event.origin!==location.origin)return;
   if(event.data==='measurement-ping'){ready();return}
   const {type,name,source}=event.data||{};
   if(type!=='metric'||!events.includes(name))return;
   start();
   const attrs={};
   for(const key of ['utm_source','utm_medium','utm_campaign','utm_term','utm_content']){
     if(codes.includes(source?.[key]))attrs[key]=source[key];
   }
   if(['weekly-lunch','kitchen-partners'].includes(source?.landing))attrs.landing=source.landing;
   if(['direct','internal','social','search','referral'].includes(source?.referral_source))attrs.referral_source=source.referral_source;
   if(tags.gtm)layer.push({event:name,...attrs});
   if(tags.ga)gtag('event',name,{...attrs,send_to:tags.ga});
   if(tags.ads&&labels[name])gtag('event','conversion',{send_to:tags.ads+'/'+labels[name],...attrs});
   if(tags.meta)window.fbq('trackCustom',name,attrs);
 });
 ready();
 `;
  return new Response(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Measurement</title></head><body><script nonce="' +
      nonce +
      '">' +
      code +
      '</script></body></html>',
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'; script-src 'nonce-" +
          nonce +
          "' https://www.googletagmanager.com https://connect.facebook.net https://www.googleadservices.com; img-src https://*.google.com https://*.google-analytics.com https://*.googletagmanager.com https://*.doubleclick.net https://*.facebook.com https://*.googleadservices.com; connect-src https://*.google-analytics.com https://*.analytics.google.com https://*.google.com https://*.googletagmanager.com https://*.doubleclick.net https://*.facebook.com https://*.googleadservices.com",
      },
    },
  );
}
