package ru.sportbuddy.mobile;

import android.content.Context;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import java.util.UUID;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class RunGpsStoreTest {
    @Test public void journalIsAccountScopedAndLateTokensCannotWrite() throws Exception {
        Context c=InstrumentationRegistry.getInstrumentation().getTargetContext();RunGpsStore store=RunGpsStore.get(c);
        String a="run-test-a-"+UUID.randomUUID(),b="run-test-b-"+UUID.randomUUID(),id="same",token="first";
        long t=System.currentTimeMillis();
        try{
            store.prepare(a,id,token,1,t,0,null,null,null);assertTrue(store.activate(a,id,token));
            assertTrue(store.append(a,id,token,new RunGpsStore.Fix(t,59.94,30.3,5,1),0));
            assertTrue(store.append(a,id,token,new RunGpsStore.Fix(t+4000,59.9401,30.3,5,1),4000));
            assertEquals(2,store.snapshot(a,0,0).getJSONArray("points").length());
            store.checkpoint(a,id,token,4500);assertEquals(4500,store.snapshot(a,0,0).getLong("elapsedMs"));
            assertFalse(store.snapshot(b,0,0).getBoolean("exists"));assertFalse(store.clear(a,id));
            store.pause(a,id,token,"paused",5000);assertFalse(store.append(a,id,token,new RunGpsStore.Fix(t+5000,59.9402,30.3,5,1),5000));
            RunGpsStore.Session resumed=store.prepare(a,id,"second",2,t,5000,null,null,null);assertEquals(2,resumed.segment);assertTrue(store.activate(a,id,"second"));
            assertFalse(store.append(a,id,token,new RunGpsStore.Fix(t+6000,59.9402,30.3,5,2),6000));
            assertTrue(store.append(a,id,"second",new RunGpsStore.Fix(t+6000,59.9402,30.3,5,2),6000));
            store.prepare(b,id,"btoken",1,t,0,null,null,null);assertTrue(store.activate(b,id,"btoken"));
            assertEquals(1,store.snapshot(a,t+4000,0).getJSONArray("points").length());assertEquals(0,store.snapshot(b,0,0).getJSONArray("points").length());
            store.pause(a,id,"second","paused",7000);assertTrue(store.clear(a,id));assertFalse(store.snapshot(a,0,0).getBoolean("exists"));assertTrue(store.snapshot(b,0,0).getBoolean("exists"));
        }finally{for(String uid:new String[]{a,b}){RunGpsStore.Session s=store.session(uid);if(s!=null){store.pause(uid,s.id,s.token,"test_cleanup",s.elapsed);store.clear(uid,s.id);}}}
    }
    @Test public void supabaseJournalDoesNotReuseLegacyOwner() throws Exception {
        Context c=InstrumentationRegistry.getInstrumentation().getTargetContext();RunGpsStore store=RunGpsStore.get(c);
        String raw="fixture-"+UUID.randomUUID(),fresh="supabase:"+raw,id="same";long t=System.currentTimeMillis();
        assertTrue(RunGpsStore.validOwner("supabase:"+"a".repeat(128)));
        assertFalse(RunGpsStore.validOwner("supabase:"));
        assertFalse(RunGpsStore.validOwner("supabase:bad/owner"));
        try{
            store.prepare(raw,id,"old",1,t,0,null,null,null);assertTrue(store.activate(raw,id,"old"));
            assertTrue(store.append(raw,id,"old",new RunGpsStore.Fix(t,59.94,30.3,5,1),0));
            assertFalse(store.snapshot(fresh,0,0).getBoolean("exists"));
            store.prepare(fresh,id,"new",1,t,0,null,null,null);assertTrue(store.activate(fresh,id,"new"));
            assertFalse(store.append(fresh,id,"old",new RunGpsStore.Fix(t,59.94,30.3,5,1),0));
            assertEquals(0,store.snapshot(fresh,0,0).getJSONArray("points").length());
            assertEquals(1,store.snapshot(raw,0,0).getJSONArray("points").length());
        }finally{for(String uid:new String[]{raw,fresh}){RunGpsStore.Session s=store.session(uid);if(s!=null){store.pause(uid,s.id,s.token,"test_cleanup",s.elapsed);store.clear(uid,s.id);}}}
    }
    @Test public void rideModeIsPersistedAndCannotChangeOnResume() throws Exception {
        Context c=InstrumentationRegistry.getInstrumentation().getTargetContext();RunGpsStore store=RunGpsStore.get(c);
        String uid="ride-test-"+UUID.randomUUID(),id="ride";long t=System.currentTimeMillis();
        try{
            store.prepare(uid,id,"bike-token",1,t,0,null,null,null,"bike");assertTrue(store.activate(uid,id,"bike-token"));
            store.append(uid,id,"bike-token",new RunGpsStore.Fix(t,59.94,30.3,5,1),0);store.pause(uid,id,"bike-token","paused",5000);
            assertEquals("bike",store.snapshot(uid,0,0).getString("activity"));
            try{store.prepare(uid,id,"run-token",2,t,5000,null,null,null,"run");fail("Mode change must be rejected");}catch(IllegalStateException expected){}
            store.prepare(uid,id,"bike-resume",2,t,5000,null,null,null,"bike");assertEquals("bike",store.session(uid).activity);
        }finally{RunGpsStore.Session s=store.session(uid);if(s!=null){store.pause(uid,s.id,s.token,"test_cleanup",s.elapsed);store.clear(uid,s.id);}}
    }
}
