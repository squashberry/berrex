import { loadRuntimeSecrets } from '../../_shared/berrex-push';
type D1Statement={bind(...v:unknown[]):D1Statement;run():Promise<unknown>;all<T=Record<string,unknown>>():Promise<{results:T[]}>};
type D1Database={prepare(sql:string):D1Statement};
type Env={BERREX_AUTH_DB?:D1Database};
export async function onRequest({request,env}:{request:Request;env:Env}){if(request.method!=='GET')return Response.json({error:'METHOD_NOT_ALLOWED'},{status:405});if(!env.BERREX_AUTH_DB)return Response.json({error:'PUSH_STORAGE_UNAVAILABLE'},{status:503});try{const settings=await loadRuntimeSecrets(env.BERREX_AUTH_DB);return Response.json({publicKey:settings.VAPID_PUBLIC_KEY||null},{headers:{'Cache-Control':'public, max-age=3600'}});}catch{return Response.json({error:'PUSH_CONFIG_UNAVAILABLE'},{status:503});}}
