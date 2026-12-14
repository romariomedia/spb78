package ru.sportbuddy.mobile;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import java.io.File;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Device-private journal, outside Android Auto Backup. One unfinished run per UID. */
final class RunGpsStore {
    static final int MAX_POINTS = 12000;
    static final long MAX_RUN_MS = 24L * 60 * 60 * 1000;
    private static RunGpsStore singleton;
    private final SQLiteDatabase db;

    static synchronized RunGpsStore get(Context context) {
        if (singleton == null) singleton = new RunGpsStore(context.getApplicationContext());
        return singleton;
    }
    private RunGpsStore(Context context) {
        db = SQLiteDatabase.openOrCreateDatabase(new File(context.getNoBackupFilesDir(), "sb78-run-v1.db"), null);
        try(Cursor pragma=db.rawQuery("PRAGMA secure_delete=ON",null)){pragma.moveToFirst();}
        db.execSQL("CREATE TABLE IF NOT EXISTS sessions (uid TEXT PRIMARY KEY, run_id TEXT NOT NULL, token TEXT NOT NULL, segment INTEGER NOT NULL, first_at INTEGER NOT NULL, elapsed INTEGER NOT NULL, state TEXT NOT NULL, reason TEXT NOT NULL, route_id TEXT, course_id TEXT, revision TEXT, count INTEGER NOT NULL, activity TEXT NOT NULL DEFAULT 'run')");
        boolean hasActivity=false;try(Cursor columns=db.rawQuery("PRAGMA table_info(sessions)",null)){while(columns.moveToNext())if("activity".equals(columns.getString(columns.getColumnIndexOrThrow("name"))))hasActivity=true;}
        if(!hasActivity)db.execSQL("ALTER TABLE sessions ADD COLUMN activity TEXT NOT NULL DEFAULT 'run'");
        db.execSQL("CREATE TABLE IF NOT EXISTS points (uid TEXT NOT NULL, run_id TEXT NOT NULL, at INTEGER NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, accuracy REAL NOT NULL, segment INTEGER NOT NULL, PRIMARY KEY(uid,run_id,at))");
    }
    static boolean validOwner(String uid) {
        if(uid==null||uid.isEmpty())return false;
        if(uid.startsWith("supabase:"))return uid.matches("supabase:[A-Za-z0-9_-]{1,128}");
        return uid.length()<=128&&!uid.contains("/");
    }
    static boolean validId(String id) { return id != null && id.matches("[A-Za-z0-9_-]{1,80}"); }
    static String optionalId(String id) { return validId(id) ? id : null; }
    private static String[] args(String... values) { return values; }
    static final class Session {
        final String uid, id, token, state, reason, routeId, courseId, revision, activity;
        final int segment, count;
        final long firstAt, elapsed;
        Session(Cursor c) {
            uid=c.getString(0); id=c.getString(1);token=c.getString(2);segment=c.getInt(3);firstAt=c.getLong(4);elapsed=c.getLong(5);
            state=c.getString(6);reason=c.getString(7);routeId=c.getString(8);courseId=c.getString(9);revision=c.getString(10);count=c.getInt(11);activity=c.getString(12);
        }
    }
    static final class Fix {
        final long at; final double lat,lng,accuracy; final int segment;
        Fix(long at,double lat,double lng,double accuracy,int segment){this.at=at;this.lat=lat;this.lng=lng;this.accuracy=accuracy;this.segment=segment;}
        JSONObject json() throws JSONException {return new JSONObject().put("at",at).put("lat",lat).put("lng",lng).put("accuracy",accuracy).put("segment",segment);}
    }
    synchronized Session session(String uid) {
        if (!validOwner(uid)) return null;
        try(Cursor c=db.rawQuery("SELECT uid,run_id,token,segment,first_at,elapsed,state,reason,route_id,course_id,revision,count,activity FROM sessions WHERE uid=?",args(uid))){return c.moveToFirst()?new Session(c):null;}
    }
    synchronized Session prepare(String uid,String id,String token,int segment,long firstAt,long elapsed,String routeId,String courseId,String revision) {
        return prepare(uid,id,token,segment,firstAt,elapsed,routeId,courseId,revision,"run");
    }
    synchronized Session prepare(String uid,String id,String token,int segment,long firstAt,long elapsed,String routeId,String courseId,String revision,String activity) {
        if(!RunGpsPolicy.validActivity(activity)||("bike".equals(activity)&&(courseId!=null||revision!=null)))throw new IllegalArgumentException("Invalid GPS activity");
        if(!validOwner(uid)||!validId(id)||!validId(token)||segment<0||segment>MAX_POINTS||elapsed<0||elapsed>MAX_RUN_MS||firstAt<0||firstAt>System.currentTimeMillis()+30000)throw new IllegalArgumentException("Invalid run session");
        Session old=session(uid);
        if(old!=null&&(!old.id.equals(id)||!old.state.equals("paused")||!old.activity.equals(activity)))throw new IllegalStateException("Unfinished run exists");
        if(old!=null&&old.count>=MAX_POINTS)throw new IllegalStateException("Run limit reached");
        ContentValues values=new ContentValues();values.put("uid",uid);values.put("run_id",id);values.put("token",token);values.put("activity",activity);
        int nextSegment=old==null?segment:Math.max(segment,old.segment+1);
        if(nextSegment>MAX_POINTS)throw new IllegalStateException("Run segment limit reached");
        values.put("segment",nextSegment);values.put("first_at",old!=null&&old.firstAt>0?old.firstAt:firstAt);values.put("elapsed",Math.max(elapsed,old==null?0:old.elapsed));
        values.put("state","starting");values.put("reason","");values.put("route_id",old==null?optionalId(routeId):old.routeId);values.put("course_id",old==null?optionalId(courseId):old.courseId);values.put("revision",old==null?optionalId(revision):old.revision);values.put("count",old==null?0:old.count);
        if(db.insertWithOnConflict("sessions",null,values,SQLiteDatabase.CONFLICT_REPLACE)==-1)throw new IllegalStateException("Cannot save run session");return session(uid);
    }
    synchronized boolean activate(String uid,String id,String token) {
        ContentValues v=new ContentValues();v.put("state","recording");
        return db.update("sessions",v,"uid=? AND run_id=? AND token=? AND state='starting'",args(uid,id,token))==1;
    }
    synchronized Fix lastFix(String uid,String id) {
        try(Cursor c=db.rawQuery("SELECT at,lat,lng,accuracy,segment FROM points WHERE uid=? AND run_id=? ORDER BY at DESC LIMIT 1",args(uid,id))){return c.moveToFirst()?new Fix(c.getLong(0),c.getDouble(1),c.getDouble(2),c.getDouble(3),c.getInt(4)):null;}
    }
    synchronized boolean append(String uid,String id,String token,Fix fix,long elapsed) {
        db.beginTransaction();try{
            Session s=session(uid);if(s==null||!s.id.equals(id)||!s.token.equals(token)||!s.state.equals("recording")||s.count>=MAX_POINTS)return false;
            ContentValues point=new ContentValues();point.put("uid",uid);point.put("run_id",id);point.put("at",fix.at);point.put("lat",fix.lat);point.put("lng",fix.lng);point.put("accuracy",fix.accuracy);point.put("segment",fix.segment);
            if(db.insertWithOnConflict("points",null,point,SQLiteDatabase.CONFLICT_IGNORE)==-1)return false;
            ContentValues v=new ContentValues();v.put("count",s.count+1);v.put("segment",fix.segment);v.put("elapsed",Math.min(MAX_RUN_MS,Math.max(s.elapsed,elapsed)));if(s.firstAt==0)v.put("first_at",fix.at);
            db.update("sessions",v,"uid=? AND run_id=? AND token=?",args(uid,id,token));db.setTransactionSuccessful();return true;
        }finally{db.endTransaction();}
    }
    synchronized void checkpoint(String uid,String id,String token,long elapsed) {
        Session s=session(uid);if(s==null||!s.id.equals(id)||!s.token.equals(token)||!s.state.equals("recording"))return;
        if(elapsed<=s.elapsed)return;ContentValues v=new ContentValues();v.put("elapsed",Math.min(MAX_RUN_MS,elapsed));
        db.update("sessions",v,"uid=? AND run_id=? AND token=? AND state='recording'",args(uid,id,token));
    }
    synchronized void pause(String uid,String id,String token,String reason,long elapsed) {
        Session s=session(uid);if(s==null||!s.id.equals(id)||!s.token.equals(token))return;
        ContentValues v=new ContentValues();v.put("state","paused");v.put("reason",reason);v.put("elapsed",Math.min(MAX_RUN_MS,Math.max(s.elapsed,elapsed)));
        db.update("sessions",v,"uid=? AND run_id=? AND token=?",args(uid,id,token));
    }
    synchronized JSONObject snapshot(String uid,long after,long liveElapsed) throws JSONException {
        Session s=session(uid);if(s==null)return new JSONObject().put("exists",false);
        JSONArray points=new JSONArray();
        try(Cursor c=db.rawQuery("SELECT at,lat,lng,accuracy,segment FROM points WHERE uid=? AND run_id=? AND at>? ORDER BY at LIMIT 12000",args(uid,s.id,Long.toString(after)))){
            while(c.moveToNext())points.put(new Fix(c.getLong(0),c.getDouble(1),c.getDouble(2),c.getDouble(3),c.getInt(4)).json());
        }
        return new JSONObject().put("exists",true).put("runId",s.id).put("activity",s.activity).put("state",s.state).put("reason",s.reason).put("segment",s.segment).put("firstAt",s.firstAt).put("elapsedMs",Math.min(MAX_RUN_MS,Math.max(s.elapsed,liveElapsed))).put("count",s.count).put("routeId",s.routeId).put("courseId",s.courseId).put("courseRevision",s.revision).put("points",points);
    }
    synchronized boolean clear(String uid,String id) {
        Session s=session(uid);if(s==null)return true;if(!s.id.equals(id)||!s.state.equals("paused"))return false;
        db.beginTransaction();try{db.delete("points","uid=? AND run_id=?",args(uid,id));db.delete("sessions","uid=? AND run_id=?",args(uid,id));db.setTransactionSuccessful();return true;}finally{db.endTransaction();}
    }
}
