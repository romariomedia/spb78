package ru.sportbuddy.mobile;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** Only registered for the bundled migratedProduction client. No password or access token. */
@CapacitorPlugin(name="SB78SessionVault")
public final class SessionVaultPlugin extends Plugin {
    private static final String ALIAS = "sb78.session.v1";
    private static final String STORE = "AndroidKeyStore";
    private static final Object LOCK = new Object();

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(ALIAS, Context.MODE_PRIVATE);
    }
    private KeyStore store() throws Exception {
        KeyStore ks = KeyStore.getInstance(STORE);
        ks.load(null);
        return ks;
    }
    private SecretKey key(boolean create) throws Exception {
        SecretKey existing = (SecretKey) store().getKey(ALIAS, null);
        if (existing != null || !create) return existing;
        KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        gen.init(new KeyGenParameterSpec.Builder(ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return gen.generateKey();
    }
    private void erase() throws Exception {
        boolean deleted = prefs().edit().clear().commit();
        try { store().deleteEntry(ALIAS); }
        catch (Exception ex) { if (!deleted) throw ex; }
    }
    @PluginMethod public void forget(PluginCall call) {
        synchronized (LOCK) {
            try { erase(); call.resolve(); }
            catch (Exception ex) { call.reject("SESSION_ERASE_FAILED"); }
        }
    }
    @PluginMethod public void remember(PluginCall call) {
        synchronized (LOCK) {
            try {
                String uid = call.getString("uid"), token = call.getString("refreshToken");
                if (uid == null || !uid.matches("[A-Za-z0-9_-]{1,128}") || token == null ||
                    token.isEmpty() || token.length() > 8192 || token.matches("(?s).*\\s.*"))
                    throw new IllegalArgumentException();
                byte[] plain = new JSONObject().put("uid", uid).put("refreshToken", token)
                    .toString().getBytes(StandardCharsets.UTF_8);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, key(true));
                String iv = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP);
                String data = Base64.encodeToString(cipher.doFinal(plain), Base64.NO_WRAP);
                if (!prefs().edit().putString("iv", iv).putString("data", data).commit())
                    throw new IllegalStateException();
                call.resolve();
            } catch (Exception ex) { call.reject("SESSION_WRITE_FAILED"); }
        }
    }
    @PluginMethod public void recall(PluginCall call) {
        synchronized (LOCK) {
            try {
                String data = prefs().getString("data", null);
                JSObject result = new JSObject();
                if (data != null) {
                    byte[] iv = Base64.decode(prefs().getString("iv", ""), Base64.NO_WRAP);
                    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                    cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128, iv));
                    byte[] plain = cipher.doFinal(Base64.decode(data, Base64.NO_WRAP));
                    JSONObject obj = new JSONObject(new String(plain, StandardCharsets.UTF_8));
                    result.put("uid", obj.getString("uid"));
                    result.put("refreshToken", obj.getString("refreshToken"));
                }
                call.resolve(result);
            } catch (Exception ex) { call.reject("SESSION_READ_FAILED"); }
        }
    }
}
