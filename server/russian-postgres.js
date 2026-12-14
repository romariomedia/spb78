import pg from 'pg';
const invalid=()=>Object.assign(new Error('LOCAL_POSTGRES_CONFIG_INVALID'),{code:'LOCAL_POSTGRES_CONFIG_INVALID'});
/** Connection config is server-only. With the current single-VPS design the
 * gateway/DB must be exposed on loopback, never sent to an external host.
 */
export function russianPostgresConfig(env=process.env){
 let url,user,password,database;
 try{
  url=new URL(env.SB_POSTGRES_URL);
  user=decodeURIComponent(url.username);
  password=decodeURIComponent(url.password);
  database=decodeURIComponent(url.pathname.slice(1));
 }catch{throw invalid();}
 if(!['postgres:','postgresql:'].includes(url.protocol)||
    !['127.0.0.1','[::1]'].includes(url.hostname)||
    !/^sb78_api(?:\.[A-Za-z0-9_-]{1,80})?$/.test(user)||
    password.length<16||!/^[-A-Za-z0-9_]{1,63}$/.test(database)||
    url.search||url.hash||!url.port)throw invalid();
 return {
  host:url.hostname==='[::1]'?'::1':url.hostname,port:Number(url.port),database,user,password,
  // Same-host traffic only. Any future remote DB must instead use verified TLS.
  ssl:false,max:4,min:0,connectionTimeoutMillis:3000,idleTimeoutMillis:10000,
  statement_timeout:5000,lock_timeout:3000,idle_in_transaction_session_timeout:10000,
  application_name:'sportbuddy-russian-data'
 };
}

export async function verifyRussianDatabase(client){
 // All queries use catalog OIDs when examining foreign schemas; no SELECT of
 // actual personal data. Runtime must not be an owner/admin or read auth.users.
 const {rows}=await client.query(`
 SELECT current_user AS username,
  NOT (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls) AS unprivileged,
  pg_has_role(current_user,'sb78_runtime','USAGE') AS runtime_member,
  has_schema_privilege(current_user,'sb78','USAGE') AS schema_usage,
  NOT has_schema_privilege(current_user,'sb78','CREATE') AS no_schema_create,
  NOT has_schema_privilege(current_user,'public','CREATE') AS no_public_create,
  NOT has_database_privilege(current_user,current_database(),'CREATE') AS no_database_create,
  NOT EXISTS (
    SELECT 1 FROM pg_auth_members m JOIN pg_roles granted ON granted.oid=m.roleid
    WHERE m.member=r.oid AND granted.rolname<>'sb78_runtime'
  ) AS only_runtime_membership,
  NOT EXISTS (
    SELECT 1 FROM pg_auth_members m JOIN pg_roles member ON member.oid=m.member
    WHERE member.rolname='sb78_runtime'
  ) AS runtime_not_inheriting,
  EXISTS (SELECT 1 FROM pg_namespace WHERE nspname='sb78' AND nspowner<>r.oid) AS not_schema_owner,
  EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='sb78' AND c.relname='users' AND c.relowner<>r.oid
      AND has_table_privilege(current_user,c.oid,'SELECT')
      AND has_table_privilege(current_user,c.oid,'INSERT')
      AND has_table_privilege(current_user,c.oid,'UPDATE')
      AND has_table_privilege(current_user,c.oid,'DELETE')
      AND NOT has_table_privilege(current_user,c.oid,'TRUNCATE')
  ) AS limited_users_access,
  NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE (n.nspname='auth' AND c.relname='users' OR
           n.nspname='storage' AND c.relname='objects')
      AND has_table_privilege(current_user,c.oid,'SELECT')
  ) AS no_foreign_data_access
 FROM pg_roles r WHERE r.rolname=current_user
 `);
 const result=rows[0]||{};
 const checks=['unprivileged','runtime_member','schema_usage','no_schema_create','no_public_create',
 'no_database_create','only_runtime_membership','runtime_not_inheriting','not_schema_owner','limited_users_access','no_foreign_data_access'];
 if(result.username!=='sb78_api'||checks.some(key=>result[key]!==true)){
  throw Object.assign(new Error('LOCAL_POSTGRES_ROLE_UNSAFE'),{code:'LOCAL_POSTGRES_ROLE_UNSAFE'});
 }
 return {ok:true,schema:'sb78',role:'sb78_api'};
}
/** Not wired to the live API yet. Each new connection is checked before use. */
export function createRussianPostgresPool(env=process.env,{PoolClass=pg.Pool,onBackgroundError=()=>{}}={}){
 const pool=new PoolClass({...russianPostgresConfig(env),onConnect:verifyRussianDatabase});
 pool.on('error',()=>onBackgroundError('LOCAL_POSTGRES_BACKGROUND_ERROR'));
 return pool;
}
