package ru.sportbuddy.mobile;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import org.json.JSONArray;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.Signature;
import java.security.cert.Certificate;
import java.security.spec.ECGenParameterSpec;

/** Per-request key: no installation identifier, no attestation IDs requested.
 * The server has sole authority over certificate trust and hardware policy. */
final class TrainingAttestation {
    private static final String ALIAS="sb78_training_ephemeral_v1";
    static JSObject create(String trainingId,String challenge,double lat,double lng,double accuracy,long age,boolean mocked) throws Exception {
        byte[] payload=TrainingAttestationPayload.encode(trainingId,challenge,lat,lng,accuracy,age,mocked);
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");store.load(null);
        try{
            store.deleteEntry(ALIAS); // Also removes a leftover from a terminated prior operation.
            KeyPairGenerator generator=KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC,"AndroidKeyStore");
            generator.initialize(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_SIGN)
                .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256)
                .setAttestationChallenge(MessageDigest.getInstance("SHA-256").digest(payload))
                .build());
            KeyPair key=generator.generateKeyPair();
            Certificate[] chain=store.getCertificateChain(ALIAS);
            if(chain==null||chain.length<2||chain.length>6)throw new IllegalStateException("Unsupported certificate chain");
            JSONArray encoded=new JSONArray();int size=0;
            for(Certificate cert:chain){String entry=Base64.encodeToString(cert.getEncoded(),Base64.NO_WRAP);size+=entry.length();if(entry.length()>8000||size>12000)throw new IllegalStateException("Unsupported certificate size");encoded.put(entry);}
            Signature signature=Signature.getInstance("SHA256withECDSA");
            signature.initSign(key.getPrivate());signature.update(payload);
            return new JSObject().put("version",1).put("chain",encoded).put("signature",Base64.encodeToString(signature.sign(),Base64.NO_WRAP));
        }finally{store.deleteEntry(ALIAS);}
    }
}
