package ru.sportbuddy.mobile;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

/** A user-started location FGS. No network, automatic start, boot receiver or background-location permission. */
public final class RunGpsService extends Service implements LocationListener {
    static final String START="ru.sportbuddy.mobile.RUN_START", PAUSE="ru.sportbuddy.mobile.RUN_PAUSE";
    static final String CHANNEL="sb78_run_recording"; private static final int NOTICE=7861;
    private static volatile RunGpsService instance;
    private static volatile String pendingToken, pendingUid, pendingId;
    private RunGpsStore store;private volatile RunGpsStore.Session session;private RunGpsStore.Fix last;
    private LocationManager location;private volatile boolean recording=false;private boolean finished=false;
    private volatile long baseElapsed,firstFixClock=-1;private long serviceStartClock,lastSignalClock=-1;private int lastStartId;private boolean noticeWeak=false;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Runnable health=new Runnable(){@Override public void run(){
        if(!recording)return;
        if(!canRecord(RunGpsService.this)){finish("permission_or_provider");return;}
        if(elapsed()>=RunGpsStore.MAX_RUN_MS||SystemClock.elapsedRealtime()-serviceStartClock>=RunGpsStore.MAX_RUN_MS||(session.firstAt>0&&System.currentTimeMillis()-session.firstAt>=RunGpsStore.MAX_RUN_MS)){finish("duration_limit");return;}
        boolean weak=signalWeak();if(weak!=noticeWeak){noticeWeak=weak;try{NotificationManagerCompat.from(RunGpsService.this).notify(NOTICE,notification(session.uid,session.id));}catch(Exception ignored){/* Recording permission is checked separately. */}}
        try{if(session!=null&&firstFixClock>=0)store.checkpoint(session.uid,session.id,session.token,elapsed());}catch(Exception e){finish("storage_error");return;}
        handler.postDelayed(this,5000);
    }};
    static void ensureChannel(Context c){if(Build.VERSION.SDK_INT>=26){NotificationManager manager=c.getSystemService(NotificationManager.class);manager.createNotificationChannel(new NotificationChannel(CHANNEL,"SB78 RUN · GPS-запись",NotificationManager.IMPORTANCE_LOW));}}
    static boolean notificationsAllowed(Context c){ensureChannel(c);if(!NotificationManagerCompat.from(c).areNotificationsEnabled())return false;if(Build.VERSION.SDK_INT>=26){NotificationChannel channel=c.getSystemService(NotificationManager.class).getNotificationChannel(CHANNEL);return channel!=null&&channel.getImportance()!=NotificationManager.IMPORTANCE_NONE;}return true;}
    static boolean canRecord(Context c){try{return ContextCompat.checkSelfPermission(c,Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED&&notificationsAllowed(c)&&c.getSystemService(LocationManager.class).isProviderEnabled(LocationManager.GPS_PROVIDER);}catch(Exception ignored){return false;}}
    static void requestStart(Context c,RunGpsStore.Session s){
        pendingToken=s.token;pendingUid=s.uid;pendingId=s.id;
        Intent i=new Intent(c,RunGpsService.class).setAction(START).putExtra("uid",s.uid).putExtra("id",s.id).putExtra("token",s.token);
        try{ContextCompat.startForegroundService(c,i);}catch(RuntimeException e){clearPending();RunGpsStore.get(c).pause(s.uid,s.id,s.token,"start_failed",s.elapsed);throw e;}
    }
    private static void clearPending(){pendingToken=null;pendingUid=null;pendingId=null;}
    static boolean isPending(String uid,String id,String token){return token.equals(pendingToken)&&uid.equals(pendingUid)&&id.equals(pendingId);}
    static boolean isRunning(String uid,String id){RunGpsService service=instance;return service!=null&&service.recording&&service.session!=null&&uid.equals(service.session.uid)&&id.equals(service.session.id);}
    static boolean weakSignal(String uid,String id){RunGpsService service=instance;return isRunning(uid,id)&&service!=null&&service.signalWeak();}
    private boolean signalWeak(){return RunGpsPolicy.signalWeak(SystemClock.elapsedRealtime(),serviceStartClock,lastSignalClock);}
    static long liveElapsed(String uid,String id){RunGpsService service=instance;return isRunning(uid,id)&&service!=null?service.elapsed():0;}
    /** Must be called on the main thread; cancelling a pending token prevents a delayed START. */
    static void stopFor(Context c,String uid,String id,String reason){
        if(uid.equals(pendingUid)&&id.equals(pendingId)){RunGpsStore.Session s=RunGpsStore.get(c).session(uid);clearPending();if(s!=null&&id.equals(s.id))RunGpsStore.get(c).pause(uid,id,s.token,reason,s.elapsed);if(instance==null||!instance.recording)c.stopService(new Intent(c,RunGpsService.class));}
        RunGpsService service=instance;if(service!=null&&service.session!=null&&uid.equals(service.session.uid)&&id.equals(service.session.id))service.finish(reason);
    }
    static void stopOther(Context c,String keepUid){
        if(pendingUid!=null&&!pendingUid.equals(keepUid))stopFor(c,pendingUid,pendingId,"account_changed");
        RunGpsService service=instance;if(service!=null&&service.session!=null&&!service.session.uid.equals(keepUid))service.finish("account_changed");
    }
    @Override public void onCreate(){super.onCreate();instance=this;store=RunGpsStore.get(this);ensureChannel(this);}
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public int onStartCommand(Intent i,int flags,int startId){
        lastStartId=startId;
        if(i==null){stopSelf(startId);return START_NOT_STICKY;}
        String uid=i.getStringExtra("uid"),id=i.getStringExtra("id"),token=i.getStringExtra("token");
        if(PAUSE.equals(i.getAction())){if(session!=null&&session.uid.equals(uid)&&session.id.equals(id))finish("notification_pause");else if(!recording)stopSelf(startId);return START_NOT_STICKY;}
        if(!START.equals(i.getAction())||uid==null||id==null||token==null||!isPending(uid,id,token)){if(!recording)stopSelf(startId);return START_NOT_STICKY;}
        // The bridge never starts a second run while the previous session is recording.
        clearPending();session=store.session(uid);if(session==null||!session.id.equals(id)||!session.token.equals(token)){stopSelf(startId);return START_NOT_STICKY;}
        finished=false;baseElapsed=session.elapsed;firstFixClock=-1;lastSignalClock=-1;noticeWeak=false;serviceStartClock=SystemClock.elapsedRealtime();
        try{
            if(!canRecord(this))throw new SecurityException("Location or notification permission unavailable");
            Notification n=notification(uid,id);
            if(Build.VERSION.SDK_INT>=29)startForeground(NOTICE,n,ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);else startForeground(NOTICE,n);
            if(!store.activate(uid,id,token)){finish("start_cancelled");return START_NOT_STICKY;}
            baseElapsed=session.elapsed;last=store.lastFix(uid,id);serviceStartClock=SystemClock.elapsedRealtime();firstFixClock=-1;finished=false;recording=true;
            location=getSystemService(LocationManager.class);
            location.requestLocationUpdates(LocationManager.GPS_PROVIDER,2000L,0f,this,Looper.getMainLooper());
            handler.postDelayed(health,5000);
        }catch(Exception e){finish("start_failed");}
        return START_NOT_STICKY;
    }
    private Notification notification(String uid,String id){
        Intent pause=new Intent(this,RunGpsService.class).setAction(PAUSE).putExtra("uid",uid).putExtra("id",id);
        PendingIntent pauseAction=PendingIntent.getService(this,781,pause,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Intent open=getPackageManager().getLaunchIntentForPackage(getPackageName());
        NotificationCompat.Builder n=new NotificationCompat.Builder(this,CHANNEL).setSmallIcon(R.drawable.ic_stat_sportbuddy).setContentTitle((session!=null&&"bike".equals(session.activity)?"SB78 BIKE":"SB78 RUN")+" · GPS-запись").setContentText(noticeWeak?"Надёжный GPS временно недоступен. Ожидаем сигнал.":"GPS-активность записывается. Нажмите «Пауза», чтобы остановить GPS.").setOngoing(true).setOnlyAlertOnce(true).setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPriority(NotificationCompat.PRIORITY_LOW).addAction(0,"Пауза",pauseAction);
        if(open!=null)n.setContentIntent(PendingIntent.getActivity(this,782,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));return n.build();
    }
    private long elapsed(){return Math.min(RunGpsStore.MAX_RUN_MS,baseElapsed+(firstFixClock<0?0:Math.max(0,SystemClock.elapsedRealtime()-firstFixClock)));}
    @Override public void onLocationChanged(Location p){
        if(!recording||session==null)return;
        long at=p.getTime(),now=System.currentTimeMillis();double lat=p.getLatitude(),lng=p.getLongitude(),accuracy=p.hasAccuracy()?p.getAccuracy():Double.NaN;
        if(!RunGpsPolicy.valid(lat,lng,accuracy,at,now))return;
        lastSignalClock=SystemClock.elapsedRealtime();
        long first=session.firstAt>0?session.firstAt:at;if(at-first>RunGpsStore.MAX_RUN_MS){finish("duration_limit");return;}
        int seg=RunGpsPolicy.segment(last==null?0:last.at,last==null?0:last.lat,last==null?0:last.lng,last==null?0:last.accuracy,last==null?0:last.segment,at,lat,lng,accuracy,session.segment,session.activity);
        if(seg<0)return;if(seg>RunGpsStore.MAX_POINTS){finish("point_limit");return;}
        if(firstFixClock<0)firstFixClock=SystemClock.elapsedRealtime();RunGpsStore.Fix fix=new RunGpsStore.Fix(at,lat,lng,accuracy,seg);
        try{if(!store.append(session.uid,session.id,session.token,fix,elapsed())){finish("point_limit");return;}last=fix;session=store.session(session.uid);if(session.count>=RunGpsStore.MAX_POINTS)finish("point_limit");}catch(Exception e){finish("storage_error");}
    }
    @Override public void onProviderDisabled(String provider){if(LocationManager.GPS_PROVIDER.equals(provider))finish("permission_or_provider");}
    @Override public void onProviderEnabled(String provider){}
    @Override public void onStatusChanged(String provider,int status,Bundle extras){}
    private void finish(String reason){endRecording(reason,true);}
    private void endRecording(String reason,boolean requestStop){
        if(finished)return;finished=true;recording=false;handler.removeCallbacks(health);
        if(location!=null)try{location.removeUpdates(this);}catch(Exception ignored){}
        if(session!=null)try{store.pause(session.uid,session.id,session.token,reason,Math.max(session.elapsed,elapsed()));}catch(Exception ignored){/* Existing fixes remain durable. */}
        stopForeground(STOP_FOREGROUND_REMOVE);if(requestStop)stopSelf(lastStartId);
    }
    @Override public void onTaskRemoved(Intent rootIntent){finish("app_closed");super.onTaskRemoved(rootIntent);}
    @Override public void onDestroy(){if(!finished)endRecording("interrupted",false);if(instance==this)instance=null;super.onDestroy();}
}
