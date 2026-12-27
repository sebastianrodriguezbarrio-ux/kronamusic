package com.kronamusic.app;
import java.util.Arrays;

/** Run with javac + java; no Android device required. */
public final class KronaTrackFxTest {
    static final int RATE = 44100;
    static void check(boolean ok, String name) { if (!ok) throw new AssertionError(name); System.out.println("OK " + name); }
    static float[] sine(double hz, double amplitude) {
        float[] out = new float[RATE * 2];
        for (int i=0; i<RATE; i++) out[i*2] = out[i*2+1] = (float)(amplitude * Math.sin(i*2*Math.PI*hz/RATE));
        return out;
    }
    static double rms(float[] a) { double sum=0; int start=RATE; for(int i=start;i<a.length;i++) sum+=a[i]*a[i]; return Math.sqrt(sum/(a.length-start)); }
    static float[] render(float[] a, KronaTrackFx.Settings s) { float[] out=a.clone(); new KronaTrackFx(RATE,s).process(out); return out; }
    public static void main(String[] args) {
        float[] dry=sine(1000,.1);
        check(Arrays.equals(dry,render(dry,new KronaTrackFx.Settings())),"dry keeps samples unchanged below safety ceiling");
        KronaTrackFx.Settings s=new KronaTrackFx.Settings(); s.mid=6;
        check(rms(render(dry,s))/rms(dry)>1.9,"EQ boosts mid band");
        s=new KronaTrackFx.Settings(); s.gate=1; float[] quiet=new float[RATE*2]; Arrays.fill(quiet,.0001f);
        check(rms(render(quiet,s))<.000001,"gate closes on quiet background");
        s=new KronaTrackFx.Settings(); s.saturation=1;
        check(rms(render(dry,s))>rms(dry)*2,"saturation adds drive");
        s=new KronaTrackFx.Settings(); s.phone=1; float[] bass=sine(50,.1);
        check(rms(render(bass,s))<rms(bass)*.1,"phone removes low frequencies");
        s=new KronaTrackFx.Settings(); s.deess=1; float[] esses=sine(6500,.1);
        check(rms(render(esses,s))<rms(esses)*.3,"de-esser reduces 6.5 kHz");
        s=new KronaTrackFx.Settings(); s.comp=1; float[] loud=sine(1000,.5);
        check(rms(render(loud,s))<rms(loud)*.6,"compressor reduces loud dynamics");
        s=new KronaTrackFx.Settings(); s.limit=1; float[] limited=render(loud,s); double peak=0;
        for(float n:limited) peak=Math.max(peak,Math.abs(n));
        check(peak<=Math.pow(10,-12.0/20)+.000001,"limiter respects knob ceiling");
        s=new KronaTrackFx.Settings(); s.delayMix=.5; s.delayTime=.01; s.delayFeedback=.5;
        float[] impulse=new float[2000]; impulse[0]=.1f; float[] echo=render(impulse,s);
        check(Math.abs(echo[882]-.05)<.000001 && Math.abs(echo[1764]-.025)<.000001,"delay preserves time and feedback");
        boolean rightSilent=true; for(int i=1;i<echo.length;i+=2) if(echo[i]!=0) rightSilent=false;
        check(rightSilent,"stereo channels stay separate");
        s=new KronaTrackFx.Settings(); s.comp=.5; s.gate=.3; s.high=3; s.delayMix=.3;
        float[] whole=render(dry,s), split=new float[dry.length]; KronaTrackFx engine=new KronaTrackFx(RATE,s);
        for(int from=0;from<dry.length;from+=2000) {
            float[] part=Arrays.copyOfRange(dry,from,Math.min(dry.length,from+2000)); engine.process(part); System.arraycopy(part,0,split,from,part.length);
        }
        check(Arrays.equals(whole,split),"DSP state survives arbitrary chunk boundaries");
        float[] malformed={Float.NaN,Float.POSITIVE_INFINITY}; new KronaTrackFx(RATE,new KronaTrackFx.Settings()).process(malformed);
        check(malformed[0]==0 && malformed[1]==0,"invalid samples cannot poison the chain");
    }
}
