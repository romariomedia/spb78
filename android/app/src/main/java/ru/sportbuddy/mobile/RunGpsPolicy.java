package ru.sportbuddy.mobile;

/** Mirrors the client run bounds. Native fixes are still re-validated by the web client and server. */
final class RunGpsPolicy {
    static final double MAX_ACCURACY=35, MAX_SPEED=10, MAX_BIKE_SPEED=22;
    static final long MAX_GAP_MS=60000;
    static boolean validActivity(String activity){return "run".equals(activity)||"bike".equals(activity);}
    static double speedLimit(String activity){return "bike".equals(activity)?MAX_BIKE_SPEED:MAX_SPEED;}
    static boolean valid(double lat,double lng,double accuracy,long at,long now){return Double.isFinite(lat)&&Double.isFinite(lng)&&Double.isFinite(accuracy)&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&accuracy>=0&&accuracy<=MAX_ACCURACY&&at>0&&at<=now+30000&&at>=now-MAX_GAP_MS;}
    static boolean signalWeak(long nowElapsed,long startElapsed,long lastSignalElapsed){return nowElapsed-startElapsed>=20000&&(lastSignalElapsed<0||nowElapsed-lastSignalElapsed>=20000);}
    static double meters(double aLat,double aLng,double bLat,double bLng){double r=Math.PI/180,dl=(bLat-aLat)*r,dg=(bLng-aLng)*r;double h=Math.sin(dl/2)*Math.sin(dl/2)+Math.cos(aLat*r)*Math.cos(bLat*r)*Math.sin(dg/2)*Math.sin(dg/2);return 6371000*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));}
    /** -1 rejects a sample, a long gap gets a new segment without connecting distance. */
    static int segment(long previousAt,double prevLat,double prevLng,double prevAccuracy,int previousSegment,long at,double lat,double lng,double accuracy,int requestedSegment){return segment(previousAt,prevLat,prevLng,prevAccuracy,previousSegment,at,lat,lng,accuracy,requestedSegment,"run");}
    static int segment(long previousAt,double prevLat,double prevLng,double prevAccuracy,int previousSegment,long at,double lat,double lng,double accuracy,int requestedSegment,String activity){
        if(!validActivity(activity))return -1;
        if(previousAt==0)return requestedSegment;if(at<=previousAt)return -1;if(requestedSegment>previousSegment)return requestedSegment;
        long dt=at-previousAt;if(dt>MAX_GAP_MS)return previousSegment+1;
        double distance=meters(prevLat,prevLng,lat,lng);return distance<Math.max(4,(prevAccuracy+accuracy)/3)||distance/(dt/1000d)>speedLimit(activity)?-1:previousSegment;
    }
}
