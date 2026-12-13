package ru.sportbuddy.mobile;

import android.Manifest;
import android.os.Build;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.UUID;

/** Narrow bridge; every journal method is scoped to the supplied authenticated app account and run ID. */
@CapacitorPlugin(name="SB78RunGps",permissions={@Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS})})
public final class RunGpsPlugin extends Plugin {
    private static volatile String selectedOwner;
    private void onMain(PluginCall call,Runnable task){if(getActivity()==null){call.reject("Android activity unavailable");return;}getActivity().runOnUiThread(()->{try{task.run();}catch(Exception e){call.reject("Не удалось выполнить операцию GPS", "RUN_NATIVE_ERROR");}});}
    private String owner(PluginCall call){String uid=call.getString("uid");if(!RunGpsStore.validOwner(uid)||!uid.equals(selectedOwner))throw new IllegalArgumentException("active owner");return uid;}
    private String id(PluginCall call){String value=call.getString("runId");if(!RunGpsStore.validId(value))throw new IllegalArgumentException("run ID");return value;}
    private RunGpsStore store(){return RunGpsStore.get(getContext());}
    private void resolveSnapshot(PluginCall call,String uid,long after){try{
        RunGpsStore.Session s=store().session(uid);
        if(s!=null&&!s.state.equals("paused")&&!RunGpsService.isRunning(uid,s.id)&&!RunGpsService.isPending(uid,s.id,s.token))store().pause(uid,s.id,s.token,"interrupted",s.elapsed);
        s=store().session(uid);JSObject snapshot=JSObject.fromJSONObject(store().snapshot(uid,after,s==null?0:RunGpsService.liveElapsed(uid,s.id)));
        if(s!=null)snapshot.put("signalWeak",RunGpsService.weakSignal(uid,s.id));call.resolve(snapshot);
    }catch(Exception e){call.reject("Не удалось прочитать GPS-черновик", "RUN_NATIVE_STORAGE");}}
    @PluginMethod public void capabilities(PluginCall call){call.resolve(new JSObject().put("bike",true));}
    @PluginMethod public void enableNotification(PluginCall call){onMain(call,()->{
        RunGpsService.ensureChannel(getContext());
        if(Build.VERSION.SDK_INT>=33&&getPermissionState("notifications")!=PermissionState.GRANTED){requestPermissionForAlias("notifications",call,"notificationPermissionCallback");return;}
        call.resolve(new JSObject().put("granted",RunGpsService.notificationsAllowed(getContext())));
    });}
    @PermissionCallback private void notificationPermissionCallback(PluginCall call){call.resolve(new JSObject().put("granted",RunGpsService.notificationsAllowed(getContext())));}
    @PluginMethod public void start(PluginCall call){onMain(call,()->{
        String uid=owner(call),id=id(call);
        if(!getActivity().getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.RESUMED)){call.reject("Откройте приложение для запуска GPS", "RUN_NOT_VISIBLE");return;}
        if(!RunGpsService.canRecord(getContext())){call.reject("Для фоновой записи нужны точное местоположение и уведомления", "RUN_PERMISSION");return;}
        RunGpsService.stopOther(getContext(),uid);
        RunGpsStore.Session existing=store().session(uid);
        if(existing!=null&&!existing.state.equals("paused")&&!RunGpsService.isRunning(uid,existing.id)&&!RunGpsService.isPending(uid,existing.id,existing.token))store().pause(uid,existing.id,existing.token,"interrupted",existing.elapsed);
        RunGpsStore.Session s=store().prepare(uid,id,UUID.randomUUID().toString(),call.getInt("segment",0),call.getData().optLong("firstAt",0L),call.getData().optLong("elapsedMs",0L),call.getString("routeId"),call.getString("courseId"),call.getString("courseRevision"),call.getString("activity","run"));
        RunGpsService.requestStart(getContext(),s);call.resolve(new JSObject().put("accepted",true));
    });}
    @PluginMethod public void snapshot(PluginCall call){onMain(call,()->resolveSnapshot(call,owner(call),Math.max(0,call.getData().optLong("after",0L))));}
    @PluginMethod public void pause(PluginCall call){onMain(call,()->{String uid=owner(call),id=id(call);RunGpsService.stopFor(getContext(),uid,id,"paused");resolveSnapshot(call,uid,Math.max(0,call.getData().optLong("after",0L)));});}
    @PluginMethod public void clear(PluginCall call){onMain(call,()->{if(!store().clear(owner(call),id(call))){call.reject("Черновик ещё записывается или принадлежит другой пробежке", "RUN_NATIVE_BUSY");return;}call.resolve();});}
    @PluginMethod public void stopOther(PluginCall call){onMain(call,()->{String keep=call.getString("keepUid");if(keep!=null&&!RunGpsStore.validOwner(keep))throw new IllegalArgumentException("uid");selectedOwner=keep;RunGpsService.stopOther(getContext(),keep);call.resolve();});}
}
