package ru.sportbuddy.mobile;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

/** Platform-independent canonical representation, mirrored by the server. */
final class TrainingAttestationPayload {
    static byte[] encode(String trainingId,String challenge,double lat,double lng,double accuracy,long age,boolean mocked){
        if(trainingId==null||!trainingId.matches("[A-Za-z0-9_-]{1,180}")||challenge==null||!challenge.matches("[a-f0-9]{64}"))throw new IllegalArgumentException("Invalid challenge");
        if(!Double.isFinite(lat)||Math.abs(lat)>90||!Double.isFinite(lng)||Math.abs(lng)>180||!Double.isFinite(accuracy)||accuracy<0.01||accuracy>100||age<0||age>10000)throw new IllegalArgumentException("Invalid fix");
        byte[] prefix="SB78-CHECKIN-ATTEST-V1\0".getBytes(StandardCharsets.US_ASCII),id=trainingId.getBytes(StandardCharsets.US_ASCII);
        ByteBuffer b=ByteBuffer.allocate(prefix.length+32+2+id.length+33);
        b.put(prefix);
        for(int i=0;i<64;i+=2)b.put((byte)Integer.parseInt(challenge.substring(i,i+2),16));
        return b.putShort((short)id.length).put(id).putDouble(lat==0?0:lat).putDouble(lng==0?0:lng).putDouble(accuracy).putLong(age).put((byte)(mocked?1:0)).array();
    }
}
