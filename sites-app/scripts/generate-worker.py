from pathlib import Path
import base64, json
root=Path(__file__).resolve().parents[1]
web=root/'web'
assets={}
mimes={'.webp':'image/webp','.png':'image/png'}
for p in sorted((web/'assets').iterdir()):
    if p.is_file() and not p.name.startswith('pix-'):
        assets['/assets/'+p.name]=[mimes[p.suffix],base64.b64encode(p.read_bytes()).decode()]
specials=json.loads((root/'worker/special-affiliates.json').read_text())
approved_file=root/'worker/approved-affiliate-links.json'
approved=json.loads(approved_file.read_text()) if approved_file.is_file() else []
page=(web/'index.html').read_text().replace('/*special-referrals*/[]',json.dumps([x['slug'] for x in specials]))
source='const approvedAffiliateLinks = '+json.dumps(approved)+';\nconst specialAffiliates = '+json.dumps(specials,ensure_ascii=False)+';\nconst page = '+json.dumps(page,ensure_ascii=False)+';\nconst adminPage = '+json.dumps((web/'admin.html').read_text(),ensure_ascii=False)+';\nconst loginPage = '+json.dumps((web/'login.html').read_text(),ensure_ascii=False)+';\nconst assets = '+json.dumps(assets,separators=(',',':'))+';\n'+(root/'worker/api.js').read_text()+'\n'+r"""
export default {
  async fetch(request, env={}) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path.startsWith('/api/')) return handleApi(request,env,path);
    if (request.method==='GET' && (path==='/' || path==='/index.html')) await backfillAffiliateLinks(env);
    // The old URL remains a temporary redirect; authorization is unchanged.
    if (path === '/admin' || path === '/admin/' || path === '/creatorsbradmin/') {
      if (!['GET','HEAD'].includes(request.method)) return new Response('Método não permitido',{status:405,headers:{Allow:'GET, HEAD'}});
      return new Response(null,{status:302,headers:{Location:'/creatorsbradmin'+url.search,'cache-control':'no-store'}});
    }
    if (path === '/creatorsbradmin') return adminResponse(request,env);
    if (!['GET','HEAD'].includes(request.method)) {
      return new Response('Método não permitido', {status:405,headers:{Allow:'GET, HEAD'}});
    }
    const publicRefPath=path.startsWith('/vip/')?path.slice(4):path;
    const legacyCodePath=publicRefPath.match(/^\/(CBE-[A-F0-9]{12})\/?$/i);
    const isHome=path==='/'||path==='/index.html';
    const affiliateMatch=legacyCodePath?await resolveAffiliateCode(env.DB,legacyCodePath[1].toUpperCase()):!isHome?await resolveAffiliatePath(env.DB,publicRefPath):null;
    if(affiliateMatch?.disabled)return new Response(request.method==='HEAD'?null:missingAffiliatePage.replaceAll('Link de indicação não encontrado','Link de indicação desativado'),{status:410,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
    if(affiliateMatch?.compact||(affiliateMatch?.preferredSlug&&affiliateMatch.preferredSlug!==affiliateMatch.slug)){
      // Preserve UTM/referral parameters and redirect to the actual slug; only the destination counts a click.
      const destination=new URL('/'+(affiliateMatch.preferredSlug||affiliateMatch.slug),path.startsWith('/vip/')?'https://www.creatorsexperiencebrasil.site':url.origin);
      destination.search=url.search;
      return new Response(null,{status:302,headers:{Location:destination.href,'cache-control':'no-store'}});
    }
    if (isHome || legacyCodePath || affiliateMatch) {
      await countReferralVisit(request,env,url);
      return new Response(request.method === 'HEAD' ? null : page, {
        headers: {'content-type':'text/html; charset=utf-8','cache-control':'no-store'}
      });
    }
    if (Object.hasOwn(assets,path)) {
      const [type,encoded] = assets[path];
      const body = request.method === 'HEAD' ? null : Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
      return new Response(body,{headers:{'content-type':type,'cache-control':'private, max-age=86400'}});
    }
    if(/^\/[a-z0-9-]+\/?$/i.test(publicRefPath))return new Response(request.method==='HEAD'?null:missingAffiliatePage,{status:404,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
    return new Response('Página não encontrada',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}});
  }
};
"""
(root/'worker').mkdir(exist_ok=True)
(root/'worker/index.js').write_text(source)
