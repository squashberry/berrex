type Env = { VAPID_PUBLIC_KEY?: string };
export async function onRequest({request,env}:{request:Request;env:Env}) { if(request.method!=='GET') return Response.json({error:'METHOD_NOT_ALLOWED'},{status:405}); return Response.json({publicKey:env.VAPID_PUBLIC_KEY||null},{headers:{'Cache-Control':'public, max-age=3600'}}); }
