package ru.sportbuddy.mobile;

import org.junit.Test;
import static org.junit.Assert.*;

public class TrainingLocationPolicyTest {
    private static final long NOW=120000L, REQUEST=115000L;
    @Test public void freshnessIsMonotonicAndBoundToTheCurrentRequest(){
        assertTrue(TrainingLocationPolicy.valid(59.94,30.31,15,119500,REQUEST,NOW));
        assertTrue(TrainingLocationPolicy.valid(59.94,30.31,100,114000,REQUEST,NOW));
        assertFalse(TrainingLocationPolicy.valid(59.94,30.31,15,113999,REQUEST,NOW));
        assertFalse(TrainingLocationPolicy.valid(59.94,30.31,15,120001,REQUEST,NOW));
        assertFalse(TrainingLocationPolicy.valid(59.94,30.31,15,109999,100000,NOW));
        assertFalse(TrainingLocationPolicy.valid(59.94,30.31,15,0,REQUEST,NOW));
    }
    @Test public void coordinatesAndAccuracyMustBeFiniteAndUseful(){
        assertFalse(TrainingLocationPolicy.valid(Double.NaN,30.31,10,NOW,REQUEST,NOW));
        assertFalse(TrainingLocationPolicy.valid(91,30.31,10,NOW,REQUEST,NOW));
        assertFalse(TrainingLocationPolicy.valid(59.94,181,10,NOW,REQUEST,NOW));
        assertFalse(TrainingLocationPolicy.valid(59.94,30.31,0,NOW,REQUEST,NOW));
        assertFalse(TrainingLocationPolicy.valid(59.94,30.31,100.1,NOW,REQUEST,NOW));
        assertFalse(TrainingLocationPolicy.valid(59.94,30.31,Double.POSITIVE_INFINITY,NOW,REQUEST,NOW));
    }
}
