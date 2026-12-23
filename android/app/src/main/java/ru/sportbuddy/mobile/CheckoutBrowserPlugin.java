package ru.sportbuddy.mobile;

import android.content.Intent;
import android.net.Uri;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="SB78CheckoutBrowser")
public final class CheckoutBrowserPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        String url=call.getString("url");
        if (!"ru.sportbuddy.mobile".equals(getContext().getPackageName()) ||
            !CheckoutUrlPolicy.allowed(url)) {
            call.reject("Недопустимый адрес оплаты."); return;
        }
        if(getActivity()==null) {call.reject("Откройте приложение."); return;}
        getActivity().runOnUiThread(() -> {
            if (!getActivity().getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.STARTED)) {
                call.reject("Откройте приложение."); return;
            }
            try {
                Intent intent=new Intent(Intent.ACTION_VIEW,Uri.parse(url));
                intent.addCategory(Intent.CATEGORY_BROWSABLE);
                getActivity().startActivity(intent);
                call.resolve();
            } catch (RuntimeException e) {
                call.reject("Не удалось открыть браузер.");
            }
        });
    }
}
