package ru.sportbuddy.mobile;

/** One-shot attendance fix bounds; deliberately independent of the Android framework. */
final class TrainingLocationPolicy {
    static final long MAX_AGE_MS = 10_000L;
    static final long START_TOLERANCE_MS = 1_000L;
    static final double MAX_ACCURACY_METERS = 100d;
    private TrainingLocationPolicy() {}
    static boolean valid(double lat,double lng,double accuracy,long fixMs,long requestMs,long nowMs) {
        return Double.isFinite(lat) && Double.isFinite(lng) && Double.isFinite(accuracy)
            && Math.abs(lat)<=90 && Math.abs(lng)<=180 && accuracy>=0.01 && accuracy<=MAX_ACCURACY_METERS
            && fixMs>0 && requestMs>=0 && nowMs>=requestMs && fixMs<=nowMs
            && nowMs-fixMs<=MAX_AGE_MS && fixMs>=requestMs-START_TOLERANCE_MS;
    }
}
