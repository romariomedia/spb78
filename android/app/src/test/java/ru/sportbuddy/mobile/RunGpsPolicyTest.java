package ru.sportbuddy.mobile;

import org.junit.Test;
import static org.junit.Assert.*;

public class RunGpsPolicyTest {
    private final long now=1700000100000L;
    private final double lat=59.94,lng=30.3;
    @Test public void accuracyAndTimestampAreBounded(){
        assertTrue(RunGpsPolicy.valid(lat,lng,5,now,now));
        assertFalse(RunGpsPolicy.valid(lat,lng,36,now,now));
        assertFalse(RunGpsPolicy.valid(Double.NaN,lng,5,now,now));
        assertFalse(RunGpsPolicy.valid(lat,lng,5,now-61000,now));
        assertFalse(RunGpsPolicy.valid(lat,lng,5,now+31000,now));
    }
    @Test public void noisyOrImpossibleFixesDoNotAdvance(){
        assertEquals(-1,RunGpsPolicy.segment(now,lat,lng,5,1,now+4000,lat+.000001,lng,5,1));
        assertEquals(-1,RunGpsPolicy.segment(now,lat,lng,5,1,now+1000,lat+.01,lng,5,1));
        assertEquals(-1,RunGpsPolicy.segment(now,lat,lng,5,1,now,lat+.0001,lng,5,1));
        assertEquals(1,RunGpsPolicy.segment(now,lat,lng,5,1,now+4000,lat+.0001,lng,5,1));
    }
    @Test public void signalHealthDistinguishesStartupAndStationaryValidFixes(){
        assertFalse(RunGpsPolicy.signalWeak(15000,0,-1));
        assertTrue(RunGpsPolicy.signalWeak(22000,0,-1));
        assertFalse(RunGpsPolicy.signalWeak(50000,0,49000));
        assertTrue(RunGpsPolicy.signalWeak(70000,0,49000));
    }
    @Test public void resumedOrDiscontinuousFixesStartNewSegments(){
        assertEquals(2,RunGpsPolicy.segment(now,lat,lng,5,1,now+61000,lat+.01,lng,5,1));
        assertEquals(3,RunGpsPolicy.segment(now,lat,lng,5,1,now+1000,lat+.01,lng,5,3));
        assertEquals(4,RunGpsPolicy.segment(0,0,0,0,0,now,lat,lng,5,4));
    }
    @Test public void cyclingUsesSeparateSpeedBound(){
        double fast=lat+60d/111195d;
        assertEquals(-1,RunGpsPolicy.segment(now,lat,lng,3,1,now+4000,fast,lng,3,1,"run"));
        assertEquals(1,RunGpsPolicy.segment(now,lat,lng,3,1,now+4000,fast,lng,3,1,"bike"));
        assertEquals(-1,RunGpsPolicy.segment(now,lat,lng,3,1,now+4000,lat+100d/111195d,lng,3,1,"bike"));
        assertEquals(-1,RunGpsPolicy.segment(now,lat,lng,3,1,now+4000,fast,lng,3,1,"car"));
    }
}
