package ru.sportbuddy.mobile;
import org.junit.Test;
import java.security.MessageDigest;
import static org.junit.Assert.*;

public class TrainingAttestationPayloadTest {
    @Test public void matchesServerFixture() throws Exception {
        byte[] raw=TrainingAttestationPayload.encode("tr_demo","ab".repeat(32),59.9386,30.3141,12,200,false);
        byte[] digest=MessageDigest.getInstance("SHA-256").digest(raw);
        StringBuilder hex=new StringBuilder();for(byte b:digest)hex.append(String.format(java.util.Locale.ROOT,"%02x",b&255));
        assertEquals("23cee964a8c0b17cbbece9d911991862799d3d1583cd4088d384967f072e0faf",hex.toString());
        assertArrayEquals(TrainingAttestationPayload.encode("tr_demo","ab".repeat(32),0,30.3141,12,200,false),TrainingAttestationPayload.encode("tr_demo","ab".repeat(32),-0.0,30.3141,12,200,false));
    }
    @Test(expected=IllegalArgumentException.class) public void rejectsInvalidChallenge(){TrainingAttestationPayload.encode("tr_demo","bad",59,30,12,200,false);}
}
