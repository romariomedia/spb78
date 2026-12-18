package ru.sportbuddy.mobile;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.content.ContextCompat;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;

/** Foreground, one-shot training check-in. Never stores or records a location trail. */
@CapacitorPlugin(name="SB78TrainingLocation",permissions={
    @Permission(alias="location",strings={Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION})
})
public final class TrainingLocationPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private PluginCall active;
    private String activeId;
    private LocationManager manager;
    private LocationListener listener;
    private Runnable timeout;
    private long requestedAt;
    // Shared single worker keeps keystore operations serialized even across activity recreation.
    private static final ThreadPoolExecutor attestWorker=new ThreadPoolExecutor(0,1,30,TimeUnit.SECONDS,new SynchronousQueue<>());

    private static long elapsedMs(){return SystemClock.elapsedRealtimeNanos()/1_000_000L;}
    private boolean hasFine(){return ContextCompat.checkSelfPermission(getContext(),Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;}
    private boolean visible(){return getActivity()!=null && getActivity().getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.STARTED);}
    private void stopLocation(){
        if(timeout!=null)main.removeCallbacks(timeout);
        if(manager!=null && listener!=null)try{manager.removeUpdates(listener);}catch(RuntimeException ignored){}
        timeout=null;listener=null;manager=null;
    }
    private void cleanup(){stopLocation();active=null;activeId=null;}
    private void fail(String message,String code){PluginCall call=active;cleanup();if(call!=null)call.reject(message,code);}
    private void begin(PluginCall call){
        if(active!=call)return;
        if(!visible()){fail("Откройте приложение для подтверждения места.","TRAINING_NATIVE_NOT_VISIBLE");return;}
        if(!hasFine()){fail("Разрешите точное местоположение для подтверждения тренировки.","TRAINING_NATIVE_PERMISSION");return;}
        manager=(LocationManager)getContext().getSystemService(Context.LOCATION_SERVICE);
        if(manager==null){fail("Служба геолокации недоступна.","TRAINING_NATIVE_UNAVAILABLE");return;}
        requestedAt=elapsedMs();
        listener=new LocationListener(){
            @Override public void onLocationChanged(Location location){
                if(active!=call||listener!=this||location==null)return;
                if(!visible()){fail("Откройте приложение для подтверждения места.","TRAINING_NATIVE_NOT_VISIBLE");return;}
                long now=elapsedMs(),fixMs=location.getElapsedRealtimeNanos()/1_000_000L;
                if(!location.hasAccuracy()||!TrainingLocationPolicy.valid(location.getLatitude(),location.getLongitude(),location.getAccuracy(),fixMs,requestedAt,now))return;
                boolean mocked=Build.VERSION.SDK_INT>=31?location.isMock():location.isFromMockProvider();
                JSObject output=new JSObject().put("requestId",activeId).put("lat",location.getLatitude()).put("lng",location.getLongitude())
                    .put("accuracyMeters",(double)location.getAccuracy()).put("ageMs",now-fixMs).put("mocked",mocked);
                if(!Boolean.TRUE.equals(call.getBoolean("attest"))){cleanup();call.resolve(output);return;}
                // Capture primitive values now; the worker cannot sign JS-supplied coordinates.
                String trainingId=call.getString("trainingId"),challenge=call.getString("challenge");
                double lat=location.getLatitude(),lng=location.getLongitude(),accuracy=location.getAccuracy();
                long age=now-fixMs;
                stopLocation();
                timeout=()->{if(active==call)fail("Не удалось подтвердить подлинность приложения. Повторите попытку.","TRAINING_NATIVE_ATTESTATION_UNAVAILABLE");};
                main.postDelayed(timeout,25000L);
                try{attestWorker.execute(()->{
                    JSObject proof=null;
                    try{proof=TrainingAttestation.create(trainingId,challenge,lat,lng,accuracy,age,mocked);}catch(Exception ignored){}
                    final JSObject result=proof;
                    main.post(()->{if(active!=call)return;if(!visible()||result==null){fail("Не удалось подтвердить подлинность приложения на этом устройстве. Обратитесь в поддержку.","TRAINING_NATIVE_ATTESTATION_UNAVAILABLE");return;}output.put("attestation",result);cleanup();call.resolve(output);});
                });}catch(RuntimeException e){fail("Проверка подлинности ещё выполняется. Повторите попытку.","TRAINING_NATIVE_ATTESTATION_UNAVAILABLE");}
            }
            @Override public void onProviderEnabled(String provider){}
            @Override public void onProviderDisabled(String provider){}
            @Override public void onStatusChanged(String provider,int status,Bundle extras){}
        };
        boolean registered=false;
        for(String provider:new String[]{LocationManager.GPS_PROVIDER,LocationManager.NETWORK_PROVIDER}){
            try{
                if(manager.isProviderEnabled(provider)){
                    manager.requestLocationUpdates(provider,1000L,0f,listener,Looper.getMainLooper());
                    registered=true;
                }
            }catch(RuntimeException ignored){/* The other system provider may still be available. */}
        }
        if(!registered){fail("Включите геолокацию на устройстве.","TRAINING_NATIVE_UNAVAILABLE");return;}
        timeout=()->{if(active==call)fail("Не удалось получить свежую точную геолокацию. Повторите на открытом месте.","TRAINING_NATIVE_TIMEOUT");};
        main.postDelayed(timeout,20000L);
    }
    @PluginMethod public void getFix(PluginCall call){
        String requestId=call.getString("requestId");
        if(requestId==null||!requestId.matches("[A-Za-z0-9_-]{8,100}")){call.reject("Некорректный запрос.","TRAINING_NATIVE_INVALID");return;}
        if(Boolean.TRUE.equals(call.getBoolean("attest"))){String id=call.getString("trainingId"),challenge=call.getString("challenge");if(id==null||!id.matches("[A-Za-z0-9_-]{1,180}")||challenge==null||!challenge.matches("[a-f0-9]{64}")){call.reject("Некорректное подтверждение.","TRAINING_NATIVE_INVALID");return;}}
        main.post(()->{
            if(active!=null){call.reject("Проверка местоположения уже выполняется.","TRAINING_NATIVE_BUSY");return;}
            if(!visible()){call.reject("Откройте приложение для подтверждения места.","TRAINING_NATIVE_NOT_VISIBLE");return;}
            active=call;activeId=requestId;
            try{
                if(!hasFine()){requestPermissionForAlias("location",call,"locationPermission");return;}
                begin(call);
            }catch(RuntimeException e){fail("Не удалось начать проверку местоположения.","TRAINING_NATIVE_ERROR");}
        });
    }
    @PermissionCallback private void locationPermission(PluginCall call){
        main.post(()->{if(active!=call)return;try{begin(call);}catch(RuntimeException e){fail("Не удалось начать проверку местоположения.","TRAINING_NATIVE_ERROR");}});
    }
    @PluginMethod public void cancel(PluginCall call){
        String requestId=call.getString("requestId");
        main.post(()->{if(active!=null&&activeId.equals(requestId))fail("Проверка отменена.","TRAINING_NATIVE_CANCELLED");call.resolve();});
    }
    @Override public void handleOnStop(){main.post(()->{if(active!=null)fail("Откройте приложение для подтверждения места.","TRAINING_NATIVE_NOT_VISIBLE");});super.handleOnStop();}
    @Override public void handleOnDestroy(){main.post(()->{if(active!=null)fail("Проверка отменена.","TRAINING_NATIVE_CANCELLED");});super.handleOnDestroy();}
}
